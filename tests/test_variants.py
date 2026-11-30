PASSWORD = "supersecret123"

SIZES = [
    {"size": "S", "stock": 10},
    {"size": "M", "stock": 5},
    {"size": "L", "stock": 2},
]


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


async def create_sized_product(client, admin_headers, variants=None):
    if variants is None:
        variants = SIZES
    response = await client.post(
        "/api/v1/products",
        json={"name": "T-Shirt", "price": "19.99", "variants": variants},
        headers=admin_headers,
    )
    return response.json()


async def test_create_product_with_variants(client, admin_headers):
    product = await create_sized_product(client, admin_headers)
    assert product["stock"] == 17  # sum of variant stock
    assert [v["size"] for v in product["variants"]] == ["S", "M", "L"]
    assert all(v["price"] == "19.99" for v in product["variants"])


async def test_create_rejects_stock_and_variants_together(client, admin_headers):
    response = await client.post(
        "/api/v1/products",
        json={"name": "X", "price": "1.00", "stock": 5, "variants": SIZES},
        headers=admin_headers,
    )
    assert response.status_code == 422


async def test_create_rejects_neither_stock_nor_variants(client, admin_headers):
    response = await client.post(
        "/api/v1/products",
        json={"name": "X", "price": "1.00"},
        headers=admin_headers,
    )
    assert response.status_code == 422


async def test_create_rejects_duplicate_sizes(client, admin_headers):
    response = await client.post(
        "/api/v1/products",
        json={
            "name": "X",
            "price": "1.00",
            "variants": [{"size": "M", "stock": 1}, {"size": "M", "stock": 2}],
        },
        headers=admin_headers,
    )
    assert response.status_code == 422


async def test_single_size_product_gets_one_size_variant(client, admin_headers):
    response = await client.post(
        "/api/v1/products",
        json={"name": "Mug", "price": "5.00", "stock": 7},
        headers=admin_headers,
    )
    data = response.json()
    assert data["variants"][0]["size"] == "One Size"
    assert data["variants"][0]["stock"] == 7
    assert data["stock"] == 7


async def test_variant_price_override(client, admin_headers):
    product = await create_sized_product(
        client,
        admin_headers,
        variants=[{"size": "M", "stock": 5}, {"size": "XXL", "stock": 5, "price": "24.99"}],
    )
    prices = {v["size"]: v["price"] for v in product["variants"]}
    assert prices["M"] == "19.99"     # inherits the product price
    assert prices["XXL"] == "24.99"   # override


async def test_add_duplicate_size_conflict(client, admin_headers):
    product = await create_sized_product(client, admin_headers)
    response = await client.post(
        f"/api/v1/products/{product['id']}/variants",
        json={"size": "M", "stock": 1},
        headers=admin_headers,
    )
    assert response.status_code == 409


async def test_update_variant_stock(client, admin_headers):
    product = await create_sized_product(client, admin_headers)
    variant_id = product["variants"][0]["id"]
    response = await client.patch(
        f"/api/v1/products/{product['id']}/variants/{variant_id}",
        json={"stock": 99},
        headers=admin_headers,
    )
    assert response.status_code == 200
    assert response.json()["stock"] == 106  # 99 + 5 + 2


async def test_delete_variant(client, admin_headers):
    product = await create_sized_product(client, admin_headers)
    variant_id = product["variants"][2]["id"]  # L
    response = await client.delete(
        f"/api/v1/products/{product['id']}/variants/{variant_id}",
        headers=admin_headers,
    )
    assert response.status_code == 204
    data = (await client.get(f"/api/v1/products/{product['id']}")).json()
    assert [v["size"] for v in data["variants"]] == ["S", "M"]


async def test_cannot_delete_last_variant(client, admin_headers):
    product = (
        await client.post(
            "/api/v1/products",
            json={"name": "Mug", "price": "5.00", "stock": 7},
            headers=admin_headers,
        )
    ).json()
    response = await client.delete(
        f"/api/v1/products/{product['id']}/variants/{product['variants'][0]['id']}",
        headers=admin_headers,
    )
    assert response.status_code == 409


async def test_cart_lines_per_size(client, admin_headers):
    headers = await auth_headers(client)
    product = await create_sized_product(client, admin_headers)
    await client.post(
        "/api/v1/cart/items",
        json={"product_id": product["id"], "size": "M", "quantity": 2},
        headers=headers,
    )
    await client.post(
        "/api/v1/cart/items",
        json={"product_id": product["id"], "size": "L", "quantity": 1},
        headers=headers,
    )
    cart = (await client.get("/api/v1/cart", headers=headers)).json()
    assert len(cart["items"]) == 2
    assert {i["size"] for i in cart["items"]} == {"M", "L"}


async def test_cart_requires_size_for_multi_size_product(client, admin_headers):
    headers = await auth_headers(client)
    product = await create_sized_product(client, admin_headers)
    response = await client.post(
        "/api/v1/cart/items",
        json={"product_id": product["id"], "quantity": 1},
        headers=headers,
    )
    assert response.status_code == 400


async def test_cart_unknown_size(client, admin_headers):
    headers = await auth_headers(client)
    product = await create_sized_product(client, admin_headers)
    response = await client.post(
        "/api/v1/cart/items",
        json={"product_id": product["id"], "size": "Z", "quantity": 1},
        headers=headers,
    )
    assert response.status_code == 404


async def test_checkout_snapshots_size_and_decrements_variant_stock(
    client, admin_headers
):
    headers = await auth_headers(client)
    product = await create_sized_product(client, admin_headers)
    await client.post(
        "/api/v1/cart/items",
        json={"product_id": product["id"], "size": "M", "quantity": 2},
        headers=headers,
    )
    order = (await client.post("/api/v1/orders/checkout", headers=headers)).json()

    item = order["items"][0]
    assert item["size"] == "M"
    assert item["name"] == "T-Shirt"

    data = (await client.get(f"/api/v1/products/{product['id']}")).json()
    stocks = {v["size"]: v["stock"] for v in data["variants"]}
    assert stocks["M"] == 3   # 5 - 2
    assert stocks["S"] == 10  # untouched
    assert stocks["L"] == 2   # untouched