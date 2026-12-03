from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select , update, asc, desc, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from src.auth.models import User
from src.auth.schemas import UserRead
from src.auth.security import require_admin
from src.database import get_db
from src.orders.models import ALLOWED_TRANSITIONS, Order
from src.orders.schemas import OrderRead, OrderStatusUpdate
from src.orders.service import return_stock
from src.orders.schemas import OrderRead, OrderStatus, OrderStatusUpdate
from src.orders.router import ORDER_SORT_COLUMNS, OrderSort
from src.orders.service import return_stock
from src.pagination import Page, SortOrder

router = APIRouter(prefix="/admin", tags=["admin"])


# ---------- users ----------


@router.get("/users", response_model=Page[UserRead])
async def list_users(
    search: str | None = None,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    conditions = []
    if search:
        conditions.append(User.email.ilike(f"%{search}%"))
    total = await db.scalar(
        select(func.count()).select_from(User).where(*conditions)
    )
    result = await db.execute(
        select(User).where(*conditions).order_by(User.id).limit(limit).offset(offset)
    )
    return Page[UserRead](items=result.scalars().all(), total=total)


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


@router.get("/orders", response_model=Page[OrderRead])
async def list_orders(
    order_status: OrderStatus | None = Query(default=None, alias="status"),
    sort: OrderSort = "id",
    order: SortOrder = "desc",
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    conditions = []
    if order_status is not None:
        conditions.append(Order.status == order_status)
    total = await db.scalar(
        select(func.count()).select_from(Order).where(*conditions)
    )
    direction = desc if order == "desc" else asc
    result = await db.execute(
        select(Order)
        .where(*conditions)
        .options(selectinload(Order.items))
        .order_by(direction(ORDER_SORT_COLUMNS[sort]), Order.id)
        .limit(limit)
        .offset(offset)
    )
    return Page[OrderRead](items=result.scalars().all(), total=total)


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

        # Optimistic concurrency: apply the transition only if the order is STILL
    # in the state we just read. Reaper, user, or webhook moved it a moment
    # ago? 0 rows → "changed under you" — reload and retry, never double-apply.
    expected = order.status
    won = await db.execute(
        update(Order)
        .where(Order.id == order.id, Order.status == expected)
        .values(status=status_in.status)
    )
    if won.rowcount == 0:
        await db.refresh(order)
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Order changed to '{order.status}' while you were updating — reload and retry",
        )

    if status_in.status == "cancelled":
        await return_stock(db, order)

    await db.commit()
    await db.refresh(order)
    return order