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


async def create_sized_product(client, admin_headers):
    return (
        await client.post(
            "/api/v1/products",
            json={
                "name": "Shirt",
                "price": "10.00",
                "variants": [{"size": "S", "stock": 5}, {"size": "M", "stock": 5}],
            },
            headers=admin_headers,
        )
    ).json()


async def test_add_to_wishlist(client, create_product):
    headers = await auth_headers(client)
    product_id = await create_product()
    response = await client.post(f"/api/v1/wishlist/{product_id}", headers=headers)
    assert response.status_code == 201
    body = response.json()
    assert body["total"] == 1
    assert body["items"][0]["id"] == product_id
    assert body["items"][0]["name"] == "Mouse"


async def test_wishlist_requires_login(client, create_product):
    product_id = await create_product()
    response = await client.post(f"/api/v1/wishlist/{product_id}")
    assert response.status_code == 401


async def test_add_unknown_product(client):
    headers = await auth_headers(client)
    response = await client.post("/api/v1/wishlist/999", headers=headers)
    assert response.status_code == 404


async def test_add_twice_conflict(client, create_product):
    headers = await auth_headers(client)
    product_id = await create_product()
    await client.post(f"/api/v1/wishlist/{product_id}", headers=headers)
    response = await client.post(f"/api/v1/wishlist/{product_id}", headers=headers)
    assert response.status_code == 409


async def test_wishlist_is_private(client, create_product):
    alice = await auth_headers(client, "alice@example.com")
    bob = await auth_headers(client, "bob@example.com")
    product_id = await create_product()
    await client.post(f"/api/v1/wishlist/{product_id}", headers=alice)
    body = (await client.get("/api/v1/wishlist", headers=bob)).json()
    assert body["items"] == []
    assert body["total"] == 0


async def test_can_wishlist_out_of_stock_product(client, create_product):
    """No stock check at save time — interest is free, commitment costs."""
    headers = await auth_headers(client)
    product_id = await create_product(stock=0)
    response = await client.post(f"/api/v1/wishlist/{product_id}", headers=headers)
    assert response.status_code == 201


async def test_wishlist_newest_first(client, create_product):
    headers = await auth_headers(client)
    p1 = await create_product(name="First")
    p2 = await create_product(name="Second")
    await client.post(f"/api/v1/wishlist/{p1}", headers=headers)
    await client.post(f"/api/v1/wishlist/{p2}", headers=headers)
    body = (await client.get("/api/v1/wishlist", headers=headers)).json()
    assert [i["name"] for i in body["items"]] == ["Second", "First"]


async def test_wishlist_shows_product_details(client, create_product):
    headers = await auth_headers(client)
    product_id = await create_product(price="19.99")
    await client.post(f"/api/v1/wishlist/{product_id}", headers=headers)
    body = (await client.get("/api/v1/wishlist", headers=headers)).json()
    item = body["items"][0]
    assert item["price"] == "19.99"
    assert item["rating_avg"] is None
    assert item["rating_count"] == 0
    assert len(item["variants"]) == 1  # the auto "One Size"


async def test_remove_from_wishlist(client, create_product):
    headers = await auth_headers(client)
    product_id = await create_product()
    await client.post(f"/api/v1/wishlist/{product_id}", headers=headers)
    response = await client.delete(f"/api/v1/wishlist/{product_id}", headers=headers)
    assert response.status_code == 204
    assert (await client.get("/api/v1/wishlist", headers=headers)).json()["total"] == 0


async def test_remove_not_in_wishlist(client, create_product):
    headers = await auth_headers(client)
    product_id = await create_product()
    response = await client.delete(f"/api/v1/wishlist/{product_id}", headers=headers)
    assert response.status_code == 404


async def test_move_to_cart_single_size(client, create_product):
    headers = await auth_headers(client)
    product_id = await create_product()
    await client.post(f"/api/v1/wishlist/{product_id}", headers=headers)
    response = await client.post(
        f"/api/v1/wishlist/{product_id}/move-to-cart", headers=headers
    )
    assert response.status_code == 201
    cart = (await client.get("/api/v1/cart", headers=headers)).json()
    assert len(cart["items"]) == 1
    wishlist = (await client.get("/api/v1/wishlist", headers=headers)).json()
    assert wishlist["total"] == 0  # it left the wishlist


async def test_move_to_cart_requires_size_for_multi_size(client, admin_headers):
    headers = await auth_headers(client)
    product = await create_sized_product(client, admin_headers)
    await client.post(f"/api/v1/wishlist/{product['id']}", headers=headers)
    response = await client.post(
        f"/api/v1/wishlist/{product['id']}/move-to-cart", headers=headers
    )
    assert response.status_code == 400
    # nothing moved — still saved, nothing in the cart
    assert (await client.get("/api/v1/wishlist", headers=headers)).json()["total"] == 1
    assert (await client.get("/api/v1/cart", headers=headers)).json()["items"] == []


async def test_move_to_cart_with_size(client, admin_headers):
    headers = await auth_headers(client)
    product = await create_sized_product(client, admin_headers)
    await client.post(f"/api/v1/wishlist/{product['id']}", headers=headers)
    response = await client.post(
        f"/api/v1/wishlist/{product['id']}/move-to-cart",
        params={"size": "M"},
        headers=headers,
    )
    assert response.status_code == 201
    cart = (await client.get("/api/v1/cart", headers=headers)).json()
    assert cart["items"][0]["size"] == "M"


async def test_move_to_cart_out_of_stock_stays_wishlisted(client, create_product):
    headers = await auth_headers(client)
    product_id = await create_product(stock=0)
    await client.post(f"/api/v1/wishlist/{product_id}", headers=headers)
    response = await client.post(
        f"/api/v1/wishlist/{product_id}/move-to-cart", headers=headers
    )
    assert response.status_code == 409
    # the failed move keeps it saved — that's the design
    assert (await client.get("/api/v1/wishlist", headers=headers)).json()["total"] == 1
    assert (await client.get("/api/v1/cart", headers=headers)).json()["items"] == []


async def test_move_to_cart_increments_existing_line(client, create_product):
    headers = await auth_headers(client)
    product_id = await create_product(stock=5)
    await client.post(
        "/api/v1/cart/items",
        json={"product_id": product_id, "quantity": 2},
        headers=headers,
    )
    await client.post(f"/api/v1/wishlist/{product_id}", headers=headers)
    response = await client.post(
        f"/api/v1/wishlist/{product_id}/move-to-cart", headers=headers
    )
    assert response.status_code == 201
    cart = (await client.get("/api/v1/cart", headers=headers)).json()
    assert cart["items"][0]["quantity"] == 3


async def test_move_to_cart_not_in_wishlist(client, create_product):
    headers = await auth_headers(client)
    product_id = await create_product()
    response = await client.post(
        f"/api/v1/wishlist/{product_id}/move-to-cart", headers=headers
    )
    assert response.status_code == 404


# async def test_deleting_product_clears_wishlist(client, create_product, admin_headers):
#     """Live data follows the catalog — CASCADE sweeps the wishlist row
#     when the product dies. (Order history, as always, survives.)"""
#     headers = await auth_headers(client)
#     product_id = await create_product()
#     await client.post(f"/api/v1/wishlist/{product_id}", headers=headers)
#     await client.delete(f"/api/v1/products/{product_id}", headers=admin_headers)
#     body = (await client.get("/api/v1/wishlist", headers=headers)).json()
#     assert body["total"] == 0

from sqlalchemy import text

async def test_deleting_product_clears_wishlist(client, create_product, admin_headers, db_session):
    """Live data follows the catalog — CASCADE sweeps the wishlist row
    when the product dies. (Order history, as always, survives.)"""

    result = await db_session.scalar(text("PRAGMA foreign_keys"))
    print("SQLite foreign keys enabled:", result)

    headers = await auth_headers(client)
    product_id = await create_product()
    await client.post(f"/api/v1/wishlist/{product_id}", headers=headers)
    await client.delete(f"/api/v1/products/{product_id}", headers=admin_headers)
    body = (await client.get("/api/v1/wishlist", headers=headers)).json()
    assert body["total"] == 0