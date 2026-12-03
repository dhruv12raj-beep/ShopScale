from fastapi import APIRouter, Depends, HTTPException, status , Query
from sqlalchemy import select , func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from src.auth.models import User
from src.auth.security import get_current_user
from src.cart.models import CartItem
from src.cart.router import check_stock, get_cart, resolve_variant
from src.cart.schemas import CartRead
from src.database import get_db
from src.products.models import Product
from src.products.router import serialize_products
from src.wishlist.models import WishlistItem
from src.wishlist.schemas import WishlistRead
from src.pagination import Page
from src.products.schemas import ProductRead


router = APIRouter(prefix="/wishlist", tags=["wishlist"])


async def get_wishlist(
    db: AsyncSession, user_id: int, limit: int = 20, offset: int = 0
) -> Page[ProductRead]:
    total = await db.scalar(
        select(func.count())
        .select_from(WishlistItem)
        .where(WishlistItem.user_id == user_id)
    )
    result = await db.execute(
        select(WishlistItem, Product)
        .join(Product, WishlistItem.product_id == Product.id)
        .where(WishlistItem.user_id == user_id)
        .order_by(WishlistItem.id.desc())  # newest saved first
        .options(selectinload(Product.categories), selectinload(Product.variants))
        .limit(limit)
        .offset(offset)
    )
    products = [product for _, product in result.all()]
    return Page[ProductRead](
        items=await serialize_products(db, products), total=total
    )


@router.get("", response_model=Page[ProductRead])
async def view_wishlist(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await get_wishlist(db, current_user.id, limit, offset)

@router.post(
    "/{product_id}", response_model=WishlistRead, status_code=status.HTTP_201_CREATED
)
async def add_to_wishlist(
    product_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    product = await db.get(Product, product_id)
    if product is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Product not found"
        )

    existing = await db.scalar(
        select(WishlistItem).where(
            WishlistItem.user_id == current_user.id,
            WishlistItem.product_id == product_id,
        )
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="Already in your wishlist"
        )

    # NOTE: no stock check here — out-of-stock products CAN be wishlisted.
    # Interest is free; commitment (move-to-cart) is where stock matters.
    db.add(WishlistItem(user_id=current_user.id, product_id=product_id))
    await db.commit()
    return await get_wishlist(db, current_user.id)


@router.delete("/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_from_wishlist(
    product_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    item = await db.scalar(
        select(WishlistItem).where(
            WishlistItem.user_id == current_user.id,
            WishlistItem.product_id == product_id,
        )
    )
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Not in your wishlist"
        )
    await db.delete(item)
    await db.commit()


@router.post(
    "/{product_id}/move-to-cart",
    response_model=CartRead,
    status_code=status.HTTP_201_CREATED,
)
async def move_to_cart(
    product_id: int,
    size: str | None = None,  # query param: ?size=M for multi-size products
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    # 1. It must be saved first
    item = await db.scalar(
        select(WishlistItem).where(
            WishlistItem.user_id == current_user.id,
            WishlistItem.product_id == product_id,
        )
    )
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Not in your wishlist"
        )

    # 2-3. The cart's own add logic, reused verbatim:
    #      resolve variant → upsert the line → check stock
    variant = await resolve_variant(db, product_id, size)
    cart_item = await db.scalar(
        select(CartItem).where(
            CartItem.user_id == current_user.id,
            CartItem.variant_id == variant.id,
        )
    )
    if cart_item:
        cart_item.quantity += 1
        check_stock(variant, cart_item.quantity)
    else:
        check_stock(variant, 1)
        db.add(CartItem(user_id=current_user.id, variant_id=variant.id, quantity=1))

    # 4. Leave the wishlist only AFTER the cart accepts it —
    #    a failed move (409) keeps it saved
    await db.delete(item)
    await db.commit()
    return await get_cart(db, current_user.id)