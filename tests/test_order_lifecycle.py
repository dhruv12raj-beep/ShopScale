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
    """Checkout without paying — leaves a PENDING order behind."""
    await client.post(
        "/api/v1/cart/items",
        json={"product_id": product_id, "quantity": quantity},
        headers=headers,
    )
    return (await client.post("/api/v1/orders/checkout", headers=headers)).json()


async def mark_paid(client, admin_headers, order_id):
    return await client.patch(
        f"/api/v1/admin/orders/{order_id}/status",
        json={"status": "paid"},
        headers=admin_headers,
    )


async def test_checkout_creates_pending_order(client, create_product):
    headers = await auth_headers(client)
    product_id = await create_product(stock=5)
    order = await buy_pending(client, headers, product_id)
    assert order["status"] == "pending"


async def test_cancel_pending_returns_stock(client, create_product):
    headers = await auth_headers(client)
    product_id = await create_product(stock=5)
    order = await buy_pending(client, headers, product_id, quantity=3)

    # stock dropped when the order was placed — items are reserved
    assert (await client.get(f"/api/v1/products/{product_id}")).json()["stock"] == 2

    response = await client.post(
        f"/api/v1/orders/{order['id']}/cancel", headers=headers
    )
    assert response.status_code == 200
    assert response.json()["status"] == "cancelled"

    # ...and comes back when it's cancelled
    assert (await client.get(f"/api/v1/products/{product_id}")).json()["stock"] == 5


async def test_cannot_cancel_twice(client, create_product):
    headers = await auth_headers(client)
    product_id = await create_product()
    order = await buy_pending(client, headers, product_id)
    first = await client.post(f"/api/v1/orders/{order['id']}/cancel", headers=headers)
    assert first.status_code == 200
    second = await client.post(f"/api/v1/orders/{order['id']}/cancel", headers=headers)
    assert second.status_code == 409


async def test_cannot_cancel_paid_order(client, create_product, admin_headers):
    headers = await auth_headers(client)
    product_id = await create_product()
    order = await buy_pending(client, headers, product_id)
    await mark_paid(client, admin_headers, order["id"])

    response = await client.post(f"/api/v1/orders/{order['id']}/cancel", headers=headers)
    assert response.status_code == 409


async def test_cannot_cancel_other_users_order(client, create_product):
    alice = await auth_headers(client, "alice@example.com")
    bob = await auth_headers(client, "bob@example.com")
    product_id = await create_product()
    order = await buy_pending(client, alice, product_id)
    response = await client.post(f"/api/v1/orders/{order['id']}/cancel", headers=bob)
    assert response.status_code == 404


async def test_cancel_unknown_order_404(client):
    headers = await auth_headers(client)
    response = await client.post("/api/v1/orders/999/cancel", headers=headers)
    assert response.status_code == 404


async def test_admin_lists_all_orders(client, create_product, admin_headers):
    alice = await auth_headers(client, "alice@example.com")
    bob = await auth_headers(client, "bob@example.com")
    product_id = await create_product()
    await buy_pending(client, alice, product_id)
    await buy_pending(client, bob, product_id)

    response = await client.get("/api/v1/admin/orders", headers=admin_headers)
    assert response.status_code == 200
    assert len(response.json()["items"]) == 2


async def test_admin_filters_by_status(client, create_product, admin_headers):
    alice = await auth_headers(client)
    product_id = await create_product()
    order1 = await buy_pending(client, alice, product_id)
    order2 = await buy_pending(client, alice, product_id)
    await mark_paid(client, admin_headers, order1["id"])

    response = await client.get(
        "/api/v1/admin/orders", params={"status": "pending"}, headers=admin_headers
    )
    body = response.json()
    assert len(body["items"]) == 1
    assert body["items"][0]["id"] == order2["id"]
    assert body["items"][0]["status"] == "pending"


async def test_admin_walks_full_lifecycle(client, create_product, admin_headers):
    headers = await auth_headers(client)
    product_id = await create_product()
    order = await buy_pending(client, headers, product_id)

    for next_status in ("paid", "shipped", "delivered"):
        response = await client.patch(
            f"/api/v1/admin/orders/{order['id']}/status",
            json={"status": next_status},
            headers=admin_headers,
        )
        assert response.status_code == 200
        assert response.json()["status"] == next_status


async def test_invalid_transition_rejected(client, create_product, admin_headers):
    headers = await auth_headers(client)
    product_id = await create_product()
    order = await buy_pending(client, headers, product_id)

    # pending → delivered? No skipping steps.
    response = await client.patch(
        f"/api/v1/admin/orders/{order['id']}/status",
        json={"status": "delivered"},
        headers=admin_headers,
    )
    assert response.status_code == 409

    # Walk to delivered, then try to move again — terminal.
    await mark_paid(client, admin_headers, order["id"])
    await client.patch(
        f"/api/v1/admin/orders/{order['id']}/status",
        json={"status": "shipped"},
        headers=admin_headers,
    )
    await client.patch(
        f"/api/v1/admin/orders/{order['id']}/status",
        json={"status": "delivered"},
        headers=admin_headers,
    )
    response = await client.patch(
        f"/api/v1/admin/orders/{order['id']}/status",
        json={"status": "shipped"},
        headers=admin_headers,
    )
    assert response.status_code == 409


async def test_admin_cancel_returns_stock(client, create_product, admin_headers):
    alice = await auth_headers(client)
    product_id = await create_product(stock=5)
    order = await buy_pending(client, alice, product_id, quantity=2)

    response = await client.patch(
        f"/api/v1/admin/orders/{order['id']}/status",
        json={"status": "cancelled"},
        headers=admin_headers,
    )
    assert response.status_code == 200
    assert response.json()["status"] == "cancelled"
    assert (await client.get(f"/api/v1/products/{product_id}")).json()["stock"] == 5


async def test_admin_order_endpoints_require_admin(client, create_product):
    headers = await auth_headers(client)
    product_id = await create_product()
    order = await buy_pending(client, headers, product_id)

    assert (await client.get("/api/v1/admin/orders")).status_code == 401
    assert (await client.get("/api/v1/admin/orders", headers=headers)).status_code == 403
    response = await client.patch(
        f"/api/v1/admin/orders/{order['id']}/status",
        json={"status": "paid"},
        headers=headers,
    )
    assert response.status_code == 403


async def test_admin_update_unknown_order_404(client, admin_headers):
    response = await client.patch(
        "/api/v1/admin/orders/999/status",
        json={"status": "paid"},
        headers=admin_headers,
    )
    assert response.status_code == 404


async def test_invalid_status_value_422(client, create_product, admin_headers):
    headers = await auth_headers(client)
    product_id = await create_product()
    order = await buy_pending(client, headers, product_id)
    response = await client.patch(
        f"/api/v1/admin/orders/{order['id']}/status",
        json={"status": "flying"},
        headers=admin_headers,
    )
    assert response.status_code == 422


async def test_review_unlocks_only_after_payment(client, create_product, admin_headers):
    headers = await auth_headers(client)
    product_id = await create_product()
    order = await buy_pending(client, headers, product_id)

    # Pending order → not a purchase yet
    response = await client.post(
        f"/api/v1/products/{product_id}/reviews", json={"rating": 5}, headers=headers
    )
    assert response.status_code == 403

    # Admin marks paid → the review gate opens
    await mark_paid(client, admin_headers, order["id"])
    response = await client.post(
        f"/api/v1/products/{product_id}/reviews", json={"rating": 5}, headers=headers
    )
    assert response.status_code == 201