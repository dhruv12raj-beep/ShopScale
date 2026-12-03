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

async def buy(client, headers, product_id, admin_headers, quantity=1):
    """Add to cart, check out, then mark the order paid
    (admin stands in for the payment provider until Stripe arrives)."""
    await client.post(
        "/api/v1/cart/items",
        json={"product_id": product_id, "quantity": quantity},
        headers=headers,
    )
    order = (await client.post("/api/v1/orders/checkout", headers=headers)).json()
    await client.patch(
        f"/api/v1/admin/orders/{order['id']}/status",
        json={"status": "paid"},
        headers=admin_headers,
    )
    return order

async def review(client, headers, product_id, rating=5, comment=None):
    payload = {"rating": rating}
    if comment:
        payload["comment"] = comment
    return await client.post(
        f"/api/v1/products/{product_id}/reviews", json=payload, headers=headers
    )


async def test_create_review(client, create_product, admin_headers):
    headers = await auth_headers(client)
    product_id = await create_product()
    await buy(client, headers, product_id, admin_headers)
    response = await review(client, headers, product_id, rating=5, comment="Great!")
    assert response.status_code == 201
    data = response.json()
    assert data["rating"] == 5
    assert data["comment"] == "Great!"
    assert data["email"] == "alice@example.com"


async def test_review_requires_login(client, create_product):
    product_id = await create_product()
    response = await client.post(
        f"/api/v1/products/{product_id}/reviews", json={"rating": 5}
    )
    assert response.status_code == 401


async def test_review_requires_purchase(client, create_product):
    headers = await auth_headers(client)
    product_id = await create_product()
    response = await review(client, headers, product_id)
    assert response.status_code == 403


async def test_review_unknown_product(client):
    headers = await auth_headers(client)
    response = await review(client, headers, 999)
    assert response.status_code == 404


async def test_review_twice_conflict(client, create_product, admin_headers):
    headers = await auth_headers(client)
    product_id = await create_product()
    await buy(client, headers, product_id, admin_headers)
    await review(client, headers, product_id)
    response = await review(client, headers, product_id)
    assert response.status_code == 409


async def test_review_rating_out_of_range(client, create_product, admin_headers):
    headers = await auth_headers(client)
    product_id = await create_product()
    await buy(client, headers, product_id, admin_headers)
    assert (await review(client, headers, product_id, rating=0)).status_code == 422
    assert (await review(client, headers, product_id, rating=6)).status_code == 422


async def test_list_reviews_public(client, create_product, admin_headers):
    headers = await auth_headers(client)
    product_id = await create_product()
    await buy(client, headers, product_id, admin_headers)
    await review(client, headers, product_id, comment="Nice")

    response = await client.get(f"/api/v1/products/{product_id}/reviews")
    assert response.status_code == 200
    body = response.json()
    assert len(body["items"]) == 1
    assert body["items"][0]["email"] == "alice@example.com"
    assert (await client.get("/api/v1/products/999/reviews")).status_code == 404


async def test_update_own_review(client, create_product, admin_headers):
    headers = await auth_headers(client)
    product_id = await create_product()
    await buy(client, headers, product_id, admin_headers)
    await review(client, headers, product_id, rating=5)
    review_id = (await client.get(f"/api/v1/products/{product_id}/reviews")).json()["items"][0]["id"]

    response = await client.patch(
        f"/api/v1/reviews/{review_id}", json={"rating": 4}, headers=headers
    )
    assert response.status_code == 200
    assert response.json()["rating"] == 4


async def test_update_other_users_review_forbidden(client, create_product, admin_headers):
    alice = await auth_headers(client, "alice@example.com")
    product_id = await create_product()
    await buy(client, alice, product_id, admin_headers)
    await review(client, alice, product_id)
    review_id = (await client.get(f"/api/v1/products/{product_id}/reviews")).json()["items"][0]["id"]

    bob = await auth_headers(client, "bob@example.com")
    response = await client.patch(
        f"/api/v1/reviews/{review_id}", json={"rating": 1}, headers=bob
    )
    assert response.status_code == 403


async def test_delete_own_review(client, create_product, admin_headers):
    headers = await auth_headers(client)
    product_id = await create_product()
    await buy(client, headers, product_id, admin_headers)
    await review(client, headers, product_id)
    review_id = (await client.get(f"/api/v1/products/{product_id}/reviews")).json()["items"][0]["id"]

    response = await client.delete(f"/api/v1/reviews/{review_id}", headers=headers)
    assert response.status_code == 204
    assert (await client.get(f"/api/v1/products/{product_id}/reviews")).json()["items"] == []


async def test_admin_can_delete_any_review(client, create_product, admin_headers):
    alice = await auth_headers(client, "alice@example.com")
    product_id = await create_product()
    await buy(client, alice, product_id, admin_headers)
    await review(client, alice, product_id)
    review_id = (await client.get(f"/api/v1/products/{product_id}/reviews")).json()["items"][0]["id"]

    response = await client.delete(f"/api/v1/reviews/{review_id}", headers=admin_headers)
    assert response.status_code == 204


async def test_product_shows_rating_summary(client, create_product, admin_headers):
    product_id = await create_product()
    alice = await auth_headers(client, "alice@example.com")
    await buy(client, alice, product_id, admin_headers)
    await review(client, alice, product_id, rating=4)
    bob = await auth_headers(client, "bob@example.com")
    await buy(client, bob, product_id, admin_headers)
    await review(client, bob, product_id, rating=5)

    data = (await client.get(f"/api/v1/products/{product_id}")).json()
    assert data["rating_count"] == 2
    assert data["rating_avg"] is not None

    listing = (await client.get("/api/v1/products")).json()
    assert listing["items"][0]["rating_count"] == 2


async def test_product_without_reviews_shows_none(client, create_product):
    product_id = await create_product()
    data = (await client.get(f"/api/v1/products/{product_id}")).json()
    assert data["rating_avg"] is None
    assert data["rating_count"] == 0