from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy import delete, select, update, asc , desc, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from src.auth.models import User
from src.auth.security import get_current_user
from src.cart.models import CartItem
from src.database import get_db
from src.orders.models import Order, OrderItem
from src.orders.schemas import OrderRead
from src.products.models import Product
from src.products.models import Product, ProductVariant
from src.orders.service import return_stock
from typing import Literal
from src.orders.schemas import OrderRead, OrderStatus
from src.pagination import Page, SortOrder

router = APIRouter(prefix="/orders", tags=["orders"])

OrderSort = Literal["id", "total", "created_at"]

ORDER_SORT_COLUMNS = {
    "id": Order.id,
    "total": Order.total,
    "created_at": Order.created_at,
}

@router.post("/checkout", response_model=OrderRead, status_code=status.HTTP_201_CREATED)
async def checkout(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        result = await db.execute(
            select(CartItem, ProductVariant, Product)
            .join(ProductVariant, CartItem.variant_id == ProductVariant.id)
            .join(Product, ProductVariant.product_id == Product.id)
            .where(CartItem.user_id == current_user.id)
            .order_by(CartItem.id)
        )
        cart_rows = result.all()

        if not cart_rows:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cart is empty",
            )

        # STEP 1: Validate every cart item BEFORE modifying any stock.
        for cart_item, variant, product in cart_rows:
            if cart_item.quantity > variant.stock:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        f"Not enough stock for '{product.name}' "
                        f"size {variant.size}: only {variant.stock} left"
                    ),
                )

        # STEP 2: All items have sufficient stock.
        # Now build the order and deduct stock.
        order = Order(user_id=current_user.id, total=Decimal("0"))

        for cart_item, variant, product in cart_rows:
            price = variant.price if variant.price is not None else product.price

            order.items.append(
                OrderItem(
                    product_id=product.id,
                    variant_id=variant.id,
                    name=product.name,
                    size=variant.size,
                    price=price,
                    quantity=cart_item.quantity,
                )
            )

            order.total += price * cart_item.quantity
            variant.stock -= cart_item.quantity

        # STEP 3: Delete the cart and persist the order.
        await db.execute(
            delete(CartItem).where(CartItem.user_id == current_user.id)
        )

        db.add(order)
        await db.flush()
        order_id = order.id  # capture the order ID before commit
        await db.commit()

        result = await db.execute(
            select(Order)
            .where(Order.id == order_id)
            .options(selectinload(Order.items))
        )
        order = result.scalar_one()
        return order

    except Exception:
        # Any failure before a successful commit must roll back
        # stock updates, order creation, and cart deletion.
        await db.rollback()
        raise



@router.get("", response_model=Page[OrderRead])
async def list_orders(
    order_status: OrderStatus | None = Query(default=None, alias="status"),
    sort: OrderSort = "id",
    order: SortOrder = "desc",  # newest first — the sensible default for history
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    conditions = [Order.user_id == current_user.id]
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


@router.get("/{order_id}", response_model=OrderRead)
async def get_order(
    order_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    order = await db.scalar(
        select(Order)
        .where(Order.id == order_id, Order.user_id == current_user.id)
        .options(selectinload(Order.items))
    )
    if order is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Order not found"
        )
    return order

@router.post("/{order_id}/cancel", response_model=OrderRead)
async def cancel_order(
    order_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    order = await db.scalar(
        select(Order)
        .where(Order.id == order_id, Order.user_id == current_user.id)
        .options(selectinload(Order.items))
    )
    if order is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Order not found"
        )

    # Conditional UPDATE — the reaper might have cancelled this order a moment
    # ago. Win the transition atomically or refuse: never return stock twice.
    won = await db.execute(
        update(Order)
        .where(Order.id == order.id, Order.status == "pending")
        .values(status="cancelled")
    )
    if won.rowcount == 0:
        await db.refresh(order)  # reload the TRUE status for the message
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Only pending orders can be cancelled (this one is '{order.status}')",
        )
    await return_stock(db, order)
    await db.commit()
    await db.refresh(order)
    return order