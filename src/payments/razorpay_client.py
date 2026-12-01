import hashlib
import hmac

import httpx

from src.config import settings

RZP_BASE_URL = "https://api.razorpay.com/v1"


async def create_order(amount_paise: int, receipt: str, notes: dict) -> dict:
    """POST /orders — creates a Razorpay order. Amount is in PAISE (₹1 = 100).
    Basic auth with key_id:key_secret — the secret NEVER leaves the server."""
    async with httpx.AsyncClient() as client:
        response = await client.post(
            f"{RZP_BASE_URL}/orders",
            auth=(settings.razorpay_key_id, settings.razorpay_key_secret),
            json={
                "amount": amount_paise,
                "currency": "INR",
                "receipt": receipt,
                "notes": notes,
            },
        )
        response.raise_for_status()
        return response.json()


def verify_payment_signature(
    razorpay_order_id: str, razorpay_payment_id: str, signature: str
) -> bool:
    """HMAC-SHA256(key_secret, 'order_id|payment_id') — the cryptographic
    proof that Razorpay — not an attacker — produced these ids."""
    expected = hmac.new(
        settings.razorpay_key_secret.encode(),
        f"{razorpay_order_id}|{razorpay_payment_id}".encode(),
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(expected, signature)


def verify_webhook_signature(body: bytes, signature: str) -> bool:
    """HMAC-SHA256(webhook_secret, raw_body) — computed over the EXACT bytes
    Razorpay sent, before any JSON parsing touches them."""
    expected = hmac.new(
        settings.razorpay_webhook_secret.encode(), body, hashlib.sha256
    ).hexdigest()
    return hmac.compare_digest(expected, signature)