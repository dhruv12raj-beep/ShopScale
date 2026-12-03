import hashlib
import hmac
import json

import pytest

from src.config import settings
from src.payments import razorpay_client

PASSWORD = "supersecret123"
KEY_SECRET = "test_key_secret"
WEBHOOK_SECRET = "test_webhook_secret"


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


def sign_payment(rp_order_id, rp_payment_id, secret=KEY_SECRET):
    """A GENUINE Razorpay payment signature — same formula the real one uses."""
    message = f"{rp_order_id}|{rp_payment_id}".encode()
    return hmac.new(secret.encode(), message, hashlib.sha256).hexdigest()


def webhook_body(rp_order_id, rp_payment_id="pay_test_1"):
    return json.dumps(
        {
            "event": "payment.captured",
            "payload": {
                "payment": {
                    "entity": {
                        "id": rp_payment_id,
                        "order_id": rp_order_id,
                        "status": "captured",
                    }
                }
            },
        }
    ).encode()


def sign_webhook(body, secret=WEBHOOK_SECRET):
    return hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()


@pytest.fixture
def payment_env(monkeypatch):
    """Known test secrets — no real keys, no network."""
    monkeypatch.setattr(settings, "razorpay_key_id", "rzp_test_fake")
    monkeypatch.setattr(settings, "razorpay_key_secret", KEY_SECRET)
    monkeypatch.setattr(settings, "razorpay_webhook_secret", WEBHOOK_SECRET)


@pytest.fixture
def fake_razorpay(monkeypatch):
    """Replace the one HTTP call with a deterministic fake."""
    created = []

    async def fake_create_order(amount_paise, receipt, notes):
        rp_id = f"order_test_{len(created) + 1}"
        created.append(rp_id)
        return {
            "id": rp_id,
            "amount": amount_paise,
            "currency": "INR",
            "status": "created",
            "receipt": receipt,
        }

    monkeypatch.setattr(razorpay_client, "create_order", fake_create_order)
    return created


async def test_pay_returns_checkout_params(client, create_product, payment_env, fake_razorpay):
    headers = await auth_headers(client)
    product_id = await create_product()  # ₹10.00
    order = await buy_pending(client, headers, product_id)

    response = await client.post(f"/api/v1/orders/{order['id']}/pay", headers=headers)
    assert response.status_code == 200
    data = response.json()
    assert data["order_id"] == order["id"]
    assert data["razorpay_order_id"] == "order_test_1"
    assert data["amount"] == 1000  # ₹10.00 in paise
    assert data["currency"] == "INR"
    assert data["key_id"] == "rzp_test_fake"

    # Initiating payment doesn't PAY — only verification does
    orders = (await client.get("/api/v1/orders", headers=headers)).json()
    assert orders["items"][0]["status"] == "pending"


async def test_pay_reuses_existing_razorpay_order(client, create_product, payment_env, fake_razorpay):
    headers = await auth_headers(client)
    product_id = await create_product()
    order = await buy_pending(client, headers, product_id)

    first = (await client.post(f"/api/v1/orders/{order['id']}/pay", headers=headers)).json()
    second = (await client.post(f"/api/v1/orders/{order['id']}/pay", headers=headers)).json()

    assert second["razorpay_order_id"] == first["razorpay_order_id"]
    assert len(fake_razorpay) == 1  # one Razorpay order, not two


async def test_pay_requires_order_owner(client, create_product, payment_env, fake_razorpay):
    alice = await auth_headers(client, "alice@example.com")
    bob = await auth_headers(client, "bob@example.com")
    product_id = await create_product()
    order = await buy_pending(client, alice, product_id)
    response = await client.post(f"/api/v1/orders/{order['id']}/pay", headers=bob)
    assert response.status_code == 404


async def test_pay_rejects_non_pending_order(client, create_product, payment_env, fake_razorpay):
    headers = await auth_headers(client)
    product_id = await create_product()
    order = await buy_pending(client, headers, product_id)
    await client.post(f"/api/v1/orders/{order['id']}/cancel", headers=headers)
    response = await client.post(f"/api/v1/orders/{order['id']}/pay", headers=headers)
    assert response.status_code == 409


async def test_verify_payment_marks_order_paid(client, create_product, payment_env, fake_razorpay):
    headers = await auth_headers(client)
    product_id = await create_product()
    order = await buy_pending(client, headers, product_id)
    await client.post(f"/api/v1/orders/{order['id']}/pay", headers=headers)

    response = await client.post(
        f"/api/v1/orders/{order['id']}/verify-payment",
        json={
            "razorpay_order_id": "order_test_1",
            "razorpay_payment_id": "pay_test_1",
            "razorpay_signature": sign_payment("order_test_1", "pay_test_1"),
        },
        headers=headers,
    )
    assert response.status_code == 200
    assert response.json()["status"] == "paid"


async def test_verify_rejects_invalid_signature(client, create_product, payment_env, fake_razorpay):
    headers = await auth_headers(client)
    product_id = await create_product()
    order = await buy_pending(client, headers, product_id)
    await client.post(f"/api/v1/orders/{order['id']}/pay", headers=headers)

    response = await client.post(
        f"/api/v1/orders/{order['id']}/verify-payment",
        json={
            "razorpay_order_id": "order_test_1",
            "razorpay_payment_id": "pay_test_1",
            "razorpay_signature": "deadbeef",  # forged
        },
        headers=headers,
    )
    assert response.status_code == 400
    orders = (await client.get("/api/v1/orders", headers=headers)).json()
    assert orders["items"][0]["status"] == "pending"  # no free lunches


async def test_verify_rejects_mismatched_razorpay_order(client, create_product, payment_env, fake_razorpay):
    """A REAL signature for a DIFFERENT order must not unlock this one."""
    headers = await auth_headers(client)
    product_id = await create_product()
    order = await buy_pending(client, headers, product_id)
    await client.post(f"/api/v1/orders/{order['id']}/pay", headers=headers)

    response = await client.post(
        f"/api/v1/orders/{order['id']}/verify-payment",
        json={
            "razorpay_order_id": "order_test_999",  # not ours
            "razorpay_payment_id": "pay_test_999",
            "razorpay_signature": sign_payment("order_test_999", "pay_test_999"),
        },
        headers=headers,
    )
    assert response.status_code == 400


async def test_verify_idempotent_when_already_paid(client, create_product, payment_env, fake_razorpay):
    headers = await auth_headers(client)
    product_id = await create_product()
    order = await buy_pending(client, headers, product_id)
    await client.post(f"/api/v1/orders/{order['id']}/pay", headers=headers)
    payload = {
        "razorpay_order_id": "order_test_1",
        "razorpay_payment_id": "pay_test_1",
        "razorpay_signature": sign_payment("order_test_1", "pay_test_1"),
    }
    first = await client.post(
        f"/api/v1/orders/{order['id']}/verify-payment", json=payload, headers=headers
    )
    second = await client.post(
        f"/api/v1/orders/{order['id']}/verify-payment", json=payload, headers=headers
    )
    assert first.status_code == 200
    assert second.status_code == 200  # not 409 — replaying a real payment is fine
    assert second.json()["status"] == "paid"


async def test_webhook_marks_order_paid(client, create_product, payment_env, fake_razorpay):
    headers = await auth_headers(client)
    product_id = await create_product()
    order = await buy_pending(client, headers, product_id)
    await client.post(f"/api/v1/orders/{order['id']}/pay", headers=headers)

    body = webhook_body("order_test_1")
    response = await client.post(
        "/api/v1/webhooks/razorpay",
        content=body,
        headers={"X-Razorpay-Signature": sign_webhook(body)},
    )
    assert response.status_code == 200
    orders = (await client.get("/api/v1/orders", headers=headers)).json()
    assert orders["items"][0]["status"] == "paid"


async def test_webhook_rejects_invalid_signature(client, create_product, payment_env, fake_razorpay):
    headers = await auth_headers(client)
    product_id = await create_product()
    order = await buy_pending(client, headers, product_id)
    await client.post(f"/api/v1/orders/{order['id']}/pay", headers=headers)

    body = webhook_body("order_test_1")
    response = await client.post(
        "/api/v1/webhooks/razorpay",
        content=body,
        headers={"X-Razorpay-Signature": "forged"},
    )
    assert response.status_code == 400
    orders = (await client.get("/api/v1/orders", headers=headers)).json()
    assert orders["items"][0]["status"] == "pending"


async def test_webhook_idempotent(client, create_product, payment_env, fake_razorpay):
    """Webhooks are delivered MORE than once — receiving twice must be safe."""
    headers = await auth_headers(client)
    product_id = await create_product()
    order = await buy_pending(client, headers, product_id)
    await client.post(f"/api/v1/orders/{order['id']}/pay", headers=headers)

    body = webhook_body("order_test_1")
    signed = {"X-Razorpay-Signature": sign_webhook(body)}
    first = await client.post("/api/v1/webhooks/razorpay", content=body, headers=signed)
    second = await client.post("/api/v1/webhooks/razorpay", content=body, headers=signed)
    assert first.status_code == 200
    assert second.status_code == 200


async def test_webhook_unknown_order_returns_ok(client, payment_env):
    """Signed but unfamiliar event: acknowledge it. Making Razorpay retry
    forever on an order we don't know helps nobody."""
    body = webhook_body("order_test_ghost")
    response = await client.post(
        "/api/v1/webhooks/razorpay",
        content=body,
        headers={"X-Razorpay-Signature": sign_webhook(body)},
    )
    assert response.status_code == 200