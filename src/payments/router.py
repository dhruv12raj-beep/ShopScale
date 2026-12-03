import json

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select , update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from src.auth.models import User
from src.auth.security import get_current_user
from src.config import settings
from src.database import get_db
from src.orders.models import Order
from src.orders.schemas import OrderRead
from src.payments import razorpay_client
from src.payments.schemas import PaymentInit, PaymentVerify



router = APIRouter(tags=["payments"])


async def get_own_order(db: AsyncSession, user_id: int, order_id: int) -> Order:
    order = await db.scalar(
        select(Order)
        .where(Order.id == order_id, Order.user_id == user_id)
        .options(selectinload(Order.items))
    )
    if order is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Order not found"
        )
    return order


@router.post("/orders/{order_id}/pay", response_model=PaymentInit)
async def create_payment(
    order_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not settings.razorpay_key_id:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Payments are not configured",
        )

    order = await get_own_order(db, current_user.id, order_id)
    if order.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Only pending orders can be paid (this one is '{order.status}')",
        )

    if order.razorpay_order_id is None:
        rp_order = await razorpay_client.create_order(
            amount_paise=int(order.total * 100),  # rupees → paise, Decimal-safe
            receipt=f"order_{order.id}",
            notes={"order_id": str(order.id)},
        )
        order.razorpay_order_id = rp_order["id"]
        await db.commit()
        await db.refresh(order)
    # else: reuse the existing Razorpay order — retried /pay calls
    # must not create orphan Razorpay orders

    return PaymentInit(
        order_id=order.id,
        razorpay_order_id=order.razorpay_order_id,
        amount=int(order.total * 100),
        currency="INR",
        key_id=settings.razorpay_key_id,
    )


@router.post("/orders/{order_id}/verify-payment", response_model=OrderRead)
async def verify_payment(
    order_id: int,
    payload: PaymentVerify,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    
    order = await get_own_order(db, current_user.id, order_id)

    if order.status == "paid":
        return order  # idempotent — the webhook may have gotten here first

    # A REAL signature for a DIFFERENT order must not unlock this one
    if payload.razorpay_order_id != order.razorpay_order_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Payment does not belong to this order",
        )

    if not razorpay_client.verify_payment_signature(
        payload.razorpay_order_id,
        payload.razorpay_payment_id,
        payload.razorpay_signature,
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid payment signature"
        )

    # Conditional UPDATE — the reaper might have expired this order while the
    # user was typing their UPI PIN. Win atomically or refuse: money never
    # flips a cancelled order back to paid.
    won = await db.execute(
        update(Order)
        .where(Order.id == order.id, Order.status == "pending")
        .values(status="paid", razorpay_payment_id=payload.razorpay_payment_id)
    )
    if won.rowcount == 0:
        await db.refresh(order)
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cannot pay an order that is '{order.status}' — it expired or was cancelled",
        )
    await db.commit()
    await db.refresh(order)
    return order


@router.post("/webhooks/razorpay")
async def razorpay_webhook(request: Request, db: AsyncSession = Depends(get_db)):
    # No auth dependency here — the SIGNATURE is the authentication.
    # Webhooks are public by design and verified by shared secret.
    body = await request.body()  # raw bytes — the signature covers these exactly
    signature = request.headers.get("X-Razorpay-Signature", "")

    if not razorpay_client.verify_webhook_signature(body, signature):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid webhook signature"
        )

    event = json.loads(body)  # parse only AFTER verification
    if event.get("event") == "payment.captured":
        payment = event["payload"]["payment"]["entity"]
        order = await db.scalar(
            select(Order).where(Order.razorpay_order_id == payment.get("order_id"))
        )
        
        if order is not None:
            # Conditional UPDATE: only a STILL-pending order flips to paid.
            # Frontend beat us here? 0 rows, no harm. Reaper expired it a
            # moment ago? 0 rows — a captured payment on a cancelled order
            # becomes a refund case, never a fake 'paid'.
            await db.execute(
                update(Order)
                .where(Order.id == order.id, Order.status == "pending")
                .values(status="paid", razorpay_payment_id=payment.get("id"))
            )
            await db.commit()

    return {"status": "ok"}