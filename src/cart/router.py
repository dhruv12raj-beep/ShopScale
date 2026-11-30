from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from src.auth.models import User
from src.auth.security import get_current_user
from src.cart.models import CartItem
from src.cart.schemas import CartItemAdd, CartItemRead, CartItemUpdate, CartRead
from src.database import get_db
from src.products.models import Product, ProductVariant

router = APIRouter(prefix="/cart", tags=["cart"])


def effective_price(variant: ProductVariant, product: Product) -> Decimal:
    """What a variant costs: its own price, or the product's if it has none."""
    return variant.price if variant.price is not None else product.price


async def get_cart(db: AsyncSession, user_id: int) -> CartRead:
    result = await db.execute(
        select(CartItem, ProductVariant, Product)
        .join(ProductVariant, CartItem.variant_id == ProductVariant.id)
        .join(Product, ProductVariant.product_id == Product.id)
        .where(CartItem.user_id == user_id)
        .order_by(CartItem.id)
    )
    items: list[CartItemRead] = []
    total = Decimal("0")
    for cart_item, variant, product in result.all():
        price = effective_price(variant, product)
        line_total = price * cart_item.quantity
        items.append(
            CartItemRead(
                variant_id=variant.id,
                product_id=product.id,
                name=product.name,
                size=variant.size,
                price=price,
                quantity=cart_item.quantity,
                line_total=line_total,
            )
        )
        total += line_total
    return CartRead(items=items, total=total)


async def get_cart_item_or_404(
    db: AsyncSession, user_id: int, variant_id: int
) -> CartItem:
    cart_item = await db.scalar(
        select(CartItem).where(
            CartItem.user_id == user_id,
            CartItem.variant_id == variant_id,
        )
    )
    if cart_item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Item not in cart"
        )
    return cart_item


async def resolve_variant(
    db: AsyncSession, product_id: int, size: str | None
) -> ProductVariant:
    """Turn 'product + size' into a concrete variant — the human-facing lookup."""
    product = await db.scalar(
        select(Product)
        .options(selectinload(Product.variants))
        .where(Product.id == product_id)
    )
    if product is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Product not found"
        )
    if size is None:
        if len(product.variants) == 1:
            return product.variants[0]
        sizes = ", ".join(v.size for v in product.variants)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"This product has multiple sizes ({sizes}) — specify 'size'",
        )
    variant = next((v for v in product.variants if v.size == size), None)
    if variant is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Size '{size}' not available for this product",
        )
    return variant


def check_stock(variant: ProductVariant, quantity: int) -> None:
    if quantity > variant.stock:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Not enough stock: only {variant.stock} left",
        )


@router.get("", response_model=CartRead)
async def view_cart(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await get_cart(db, current_user.id)


@router.post("/items", response_model=CartRead, status_code=status.HTTP_201_CREATED)
async def add_to_cart(
    item_in: CartItemAdd,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    variant = await resolve_variant(db, item_in.product_id, item_in.size)

    cart_item = await db.scalar(
        select(CartItem).where(
            CartItem.user_id == current_user.id,
            CartItem.variant_id == variant.id,
        )
    )
    if cart_item:
        cart_item.quantity += item_in.quantity  # same size again → just add more
        check_stock(variant, cart_item.quantity)
    else:
        check_stock(variant, item_in.quantity)
        db.add(
            CartItem(
                user_id=current_user.id,
                variant_id=variant.id,
                quantity=item_in.quantity,
            )
        )
    await db.commit()
    return await get_cart(db, current_user.id)


@router.patch("/items/{variant_id}", response_model=CartRead)
async def update_quantity(
    variant_id: int,
    item_in: CartItemUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    cart_item = await get_cart_item_or_404(db, current_user.id, variant_id)
    variant = await db.get(ProductVariant, variant_id)
    check_stock(variant, item_in.quantity)
    cart_item.quantity = item_in.quantity
    await db.commit()
    return await get_cart(db, current_user.id)


@router.delete("/items/{variant_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_from_cart(
    variant_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    cart_item = await get_cart_item_or_404(db, current_user.id, variant_id)
    await db.delete(cart_item)
    await db.commit()


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
async def clear_cart(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await db.execute(delete(CartItem).where(CartItem.user_id == current_user.id))
    await db.commit()