from datetime import datetime, timedelta, timezone
from src.orders.models import Order
from src.orders.reaper import expire_stale_orders

PASSWORD = "supersecret123"


async def auth_headers(client, email="alice@example.com"):
    await client.post(
        "/api/v1/auth/register", json={"email": email, "password": PASSWORD}
    )
    token = (
        await client.post(
            "/api/v1/auth/login", data={"username": email, "password": PASSWORD}
        )
    ).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


async def buy_pending(client, headers, product_id, quantity=1):
    await client.post(
        "/api/v1/cart/items",
        json={"product_id": product_id, "quantity": quantity},
        headers=headers,
    )
    return (await client.post("/api/v1/orders/checkout", headers=headers)).json()


async def get_stock(client, product_id):
    return (await client.get(f"/api/v1/products/{product_id}")).json()["stock"]


async def test_reaper_expires_stale_pending_order(client, db_session, create_product):
    headers = await auth_headers(client)
    product_id = await create_product(stock=5)
    await buy_pending(client, headers, product_id, quantity=2)
    assert await get_stock(client, product_id) == 3  # reserved

    reaped = await expire_stale_orders(db_session, expiry_minutes=0)

    assert reaped == 1
    orders = (await client.get("/api/v1/orders", headers=headers)).json()
    assert orders["items"][0]["status"] == "cancelled"
    assert await get_stock(client, product_id) == 5  # back on the shelf


async def test_reaper_leaves_fresh_pending_orders(client, db_session, create_product):
    headers = await auth_headers(client)
    product_id = await create_product()
    await buy_pending(client, headers, product_id)

    reaped = await expire_stale_orders(db_session, expiry_minutes=30)

    assert reaped == 0
    orders = (await client.get("/api/v1/orders", headers=headers)).json()
    assert orders["items"][0]["status"] == "pending"


async def test_reaper_never_touches_paid_orders(
    client, db_session, create_product, admin_headers
):
    headers = await auth_headers(client)
    product_id = await create_product(stock=5)
    order = await buy_pending(client, headers, product_id)
    await client.patch(
        f"/api/v1/admin/orders/{order['id']}/status",
        json={"status": "paid"},
        headers=admin_headers,
    )

    reaped = await expire_stale_orders(db_session, expiry_minutes=0)

    assert reaped == 0
    orders = (await client.get("/api/v1/orders", headers=headers)).json()
    assert orders["items"][0]["status"] == "paid"
    assert await get_stock(client, product_id) == 4  # still reserved — money moved


async def test_reaper_does_not_double_return_cancelled_stock(
    client, db_session, create_product
):
    """The invariant the conditional UPDATE protects: cancel returns stock,
    and the reaper must NEVER return it a second time."""
    headers = await auth_headers(client)
    product_id = await create_product(stock=5)
    order = await buy_pending(client, headers, product_id, quantity=2)
    await client.post(f"/api/v1/orders/{order['id']}/cancel", headers=headers)
    assert await get_stock(client, product_id) == 5

    reaped = await expire_stale_orders(db_session, expiry_minutes=0)

    assert reaped == 0
    assert await get_stock(client, product_id) == 5  # NOT 7


async def test_reaper_reaps_only_stale_orders(client, db_session, create_product):
    """A mixed shelf: one genuinely old pending order, one fresh. Only the
    stale one is reaped — fresh reservations are honored."""
    alice = await auth_headers(client, "alice@example.com")
    bob = await auth_headers(client, "bob@example.com")
    product_id = await create_product(stock=10)
    stale_order = await buy_pending(client, alice, product_id, quantity=2)
    await buy_pending(client, bob, product_id, quantity=1)

    # Backdate alice's order by an hour — make it genuinely stale
    order_obj = await db_session.get(Order, stale_order["id"])
    order_obj.created_at = datetime.now(timezone.utc) - timedelta(hours=1)
    await db_session.commit()

    reaped = await expire_stale_orders(db_session, expiry_minutes=30)

    assert reaped == 1
    alice_orders = (await client.get("/api/v1/orders", headers=alice)).json()
    bob_orders = (await client.get("/api/v1/orders", headers=bob)).json()
    assert alice_orders["items"][0]["status"] == "cancelled"
    assert bob_orders["items"][0]["status"] == "pending"
    # 10 - 2 (alice, returned) - 1 (bob, still reserved) + 2 = 9
    assert await get_stock(client, product_id) == 9


async def test_reaper_with_no_pending_orders_is_a_noop(client, db_session):
    reaped = await expire_stale_orders(db_session, expiry_minutes=0)
    assert reaped == 0