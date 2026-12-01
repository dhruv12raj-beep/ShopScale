from pydantic import BaseModel


class PaymentInit(BaseModel):
    """Everything the browser needs to open the Razorpay modal."""

    order_id: int
    razorpay_order_id: str
    amount: int  # paise
    currency: str
    key_id: str  # PUBLIC key — safe to hand to the browser


class PaymentVerify(BaseModel):
    """What checkout.js hands back after a successful payment."""

    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str