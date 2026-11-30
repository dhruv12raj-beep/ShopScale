from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from src.auth.models import User
from src.auth.schemas import UserRead
from src.auth.security import require_admin
from src.database import get_db
from src.orders.models import ALLOWED_TRANSITIONS, Order
from src.orders.schemas import OrderRead, OrderStatusUpdate
from src.orders.service import return_stock

router = APIRouter(prefix="/admin", tags=["admin"])


# ---------- users ----------


@router.get("/users", response_model=list[UserRead])
async def list_users(
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(User).order_by(User.id))
    return result.scalars().all()


@router.post("/users/{user_id}/promote", response_model=UserRead)
async def promote_user(
    user_id: int,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    user = await db.get(User, user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="User not found"
        )
    user.is_admin = True
    await db.commit()
    await db.refresh(user)
    return user


# ---------- orders ----------


@router.get("/orders", response_model=list[OrderRead])
async def list_orders(
    order_status: str | None = Query(default=None, alias="status"),
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    query = (
        select(Order)
        .options(selectinload(Order.items))
        .order_by(Order.id.desc())  # newest first
    )
    if order_status is not None:
        query = query.where(Order.status == order_status)
    result = await db.execute(query)
    return result.scalars().all()


@router.patch("/orders/{order_id}/status", response_model=OrderRead)
async def update_order_status(
    order_id: int,
    status_in: OrderStatusUpdate,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    order = await db.scalar(
        select(Order)
        .where(Order.id == order_id)
        .options(selectinload(Order.items))
    )
    if order is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Order not found"
        )

    allowed = ALLOWED_TRANSITIONS.get(order.status, set())
    if status_in.status not in allowed:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cannot move order from '{order.status}' to '{status_in.status}'",
        )

    if status_in.status == "cancelled":
        await return_stock(db, order)

    order.status = status_in.status
    await db.commit()
    await db.refresh(order)
    return order