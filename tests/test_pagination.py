from decimal import Decimal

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


async def buy_and_review(client, headers, admin_headers, product_id, rating):
    """Purchase (admin marks paid) then review — unlocks the rating sort."""
    await client.post(
        "/api/v1/cart/items",
        json={"product_id": product_id, "quantity": 1},
        headers=headers,
    )
    order = (await client.post("/api/v1/orders/checkout", headers=headers)).json()
    await client.patch(
        f"/api/v1/admin/orders/{order['id']}/status",
        json={"status": "paid"},
        headers=admin_headers,
    )
    await client.post(
        f"/api/v1/products/{product_id}/reviews",
        json={"rating": rating},
        headers=headers,
    )


async def test_products_sort_by_price(client, create_product):
    await create_product(price="5.00", name="Cheap")
    await create_product(price="50.00", name="Pricey")
    await create_product(price="20.00", name="Middle")

    asc_body = (await client.get("/api/v1/products?sort=price&order=asc")).json()
    assert [i["name"] for i in asc_body["items"]] == ["Cheap", "Middle", "Pricey"]

    desc_body = (await client.get("/api/v1/products?sort=price&order=desc")).json()
    assert [i["name"] for i in desc_body["items"]] == ["Pricey", "Middle", "Cheap"]


async def test_products_sort_by_name(client, create_product):
    await create_product(name="Banana")
    await create_product(name="Apple")
    await create_product(name="Cherry")

    body = (await client.get("/api/v1/products?sort=name&order=asc")).json()
    assert [i["name"] for i in body["items"]] == ["Apple", "Banana", "Cherry"]


async def test_products_pagination_pages(client, create_product):
    for i in range(5):
        await create_product(name=f"Item {i}")

    page1 = (await client.get("/api/v1/products?limit=2&offset=0")).json()
    page2 = (await client.get("/api/v1/products?limit=2&offset=2")).json()
    page3 = (await client.get("/api/v1/products?limit=2&offset=4")).json()

    assert len(page1["items"]) == 2
    assert len(page2["items"]) == 2
    assert len(page3["items"]) == 1
    assert page1["total"] == page2["total"] == page3["total"] == 5
    # every product exactly once across pages — no overlaps, no gaps
    ids = [i["id"] for p in (page1, page2, page3) for i in p["items"]]
    assert len(ids) == len(set(ids)) == 5


async def test_products_search_with_pagination(client, create_product):
    """Filters and pagination compose: total counts only MATCHING rows."""
    for i in range(4):
        await create_product(name=f"Widget {i}")
    await create_product(name="Unrelated")

    body = (
        await client.get("/api/v1/products?search=Widget&limit=2&offset=2")
    ).json()
    assert body["total"] == 4
    assert len(body["items"]) == 2


async def test_products_limit_validation(client):
    assert (await client.get("/api/v1/products?limit=0")).status_code == 422
    assert (await client.get("/api/v1/products?limit=1000")).status_code == 422
    assert (await client.get("/api/v1/products?offset=-1")).status_code == 422


async def test_products_sort_validation(client):
    assert (await client.get("/api/v1/products?sort=banana")).status_code == 422
    assert (await client.get("/api/v1/products?order=sideways")).status_code == 422


async def test_products_sort_by_rating(client, create_product, admin_headers):
    headers = await auth_headers(client)
    loved = await create_product(price="5.00", name="Loved")   # will get 5 stars
    meh = await create_product(price="10.00", name="Meh")     # will get 1 star
    await create_product(price="20.00", name="Unrated")      # never touched

    await buy_and_review(client, headers, admin_headers, loved, rating=5)
    await buy_and_review(client, headers, admin_headers, meh, rating=1)

    desc_body = (await client.get("/api/v1/products?sort=rating&order=desc")).json()
    assert [i["name"] for i in desc_body["items"]] == ["Loved", "Meh", "Unrated"]

    asc_body = (await client.get("/api/v1/products?sort=rating&order=asc")).json()
    # Unrated STILL sinks last — NULLS LAST in both directions, both engines
    assert [i["name"] for i in asc_body["items"]] == ["Meh", "Loved", "Unrated"]


async def test_orders_pagination_and_status_filter(client, create_product):
    headers = await auth_headers(client)
    product_id = await create_product()
    for _ in range(3):
        await client.post(
            "/api/v1/cart/items",
            json={"product_id": product_id, "quantity": 1},
            headers=headers,
        )
        await client.post("/api/v1/orders/checkout", headers=headers)

    body = (await client.get("/api/v1/orders?status=pending", headers=headers)).json()
    assert body["total"] == 3
    assert len(body["items"]) == 3

    page = (await client.get("/api/v1/orders?limit=2", headers=headers)).json()
    assert page["total"] == 3
    assert len(page["items"]) == 2
    assert page["items"][0]["id"] > page["items"][1]["id"]  # newest first


async def test_orders_sort_by_total(client, create_product):
    headers = await auth_headers(client)
    cheap = await create_product(price="5.00")
    pricey = await create_product(price="50.00")
    for pid in (cheap, pricey):
        await client.post(
            "/api/v1/cart/items",
            json={"product_id": pid, "quantity": 1},
            headers=headers,
        )
        await client.post("/api/v1/orders/checkout", headers=headers)

    body = (
        await client.get("/api/v1/orders?sort=total&order=desc", headers=headers)
    ).json()
    assert Decimal(body["items"][0]["total"]) == Decimal("50.00")
    assert Decimal(body["items"][1]["total"]) == Decimal("5.00")


async def test_orders_invalid_status_filter(client):
    headers = await auth_headers(client)
    response = await client.get("/api/v1/orders?status=flying", headers=headers)
    assert response.status_code == 422


async def test_admin_orders_pagination(client, create_product, admin_headers):
    alice = await auth_headers(client, "alice@example.com")
    product_id = await create_product()
    for _ in range(3):
        await client.post(
            "/api/v1/cart/items",
            json={"product_id": product_id, "quantity": 1},
            headers=alice,
        )
        await client.post("/api/v1/orders/checkout", headers=alice)

    page = (
        await client.get("/api/v1/admin/orders?limit=2", headers=admin_headers)
    ).json()
    assert page["total"] == 3
    assert len(page["items"]) == 2
    assert page["items"][0]["id"] > page["items"][1]["id"]  # newest first


async def test_admin_users_search(client, admin_headers):
    await auth_headers(client, "alice@example.com")
    await auth_headers(client, "bob@example.com")

    body = (
        await client.get("/api/v1/admin/users?search=ali", headers=admin_headers)
    ).json()
    assert body["total"] == 1
    assert body["items"][0]["email"] == "alice@example.com"

    nobody = (
        await client.get("/api/v1/admin/users?search=zzz", headers=admin_headers)
    ).json()
    assert nobody["total"] == 0
    assert nobody["items"] == []


async def test_reviews_pagination(client, create_product, admin_headers):
    headers = await auth_headers(client)
    product_id = await create_product()
    await buy_and_review(client, headers, admin_headers, product_id, rating=5)

    page1 = (
        await client.get(f"/api/v1/products/{product_id}/reviews?limit=1&offset=0")
    ).json()
    page2 = (
        await client.get(f"/api/v1/products/{product_id}/reviews?limit=1&offset=1")
    ).json()
    assert page1["total"] == 1
    assert len(page1["items"]) == 1
    assert page2["items"] == []       # past the end — but total still tells the truth
    assert page2["total"] == 1


async def test_wishlist_pagination(client, create_product):
    headers = await auth_headers(client)
    p1 = await create_product(name="First")
    p2 = await create_product(name="Second")
    await client.post(f"/api/v1/wishlist/{p1}", headers=headers)
    await client.post(f"/api/v1/wishlist/{p2}", headers=headers)

    page = (await client.get("/api/v1/wishlist?limit=1", headers=headers)).json()
    assert page["total"] == 2
    assert len(page["items"]) == 1
    assert page["items"][0]["name"] == "Second"  # newest first