from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, select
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

router = APIRouter(prefix="/orders", tags=["orders"])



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



@router.get("", response_model=list[OrderRead])
async def list_my_orders(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Order)
        .where(Order.user_id == current_user.id)
        .options(selectinload(Order.items))  # load items eagerly — see tip below
        .order_by(Order.id.desc())  # newest first
    )
    return result.scalars().all()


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
    if order.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Only pending orders can be cancelled (this one is '{order.status}')",
        )
    order.status = "cancelled"
    await return_stock(db, order)
    await db.commit()
    await db.refresh(order)
    return order