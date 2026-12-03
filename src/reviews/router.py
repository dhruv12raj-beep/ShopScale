from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.auth.models import User
from src.auth.security import get_current_user
from src.database import get_db
from src.orders.models import Order, OrderItem
from src.products.models import Product
from src.reviews.models import Review
from src.reviews.schemas import ReviewCreate, ReviewRead, ReviewUpdate
from src.pagination import Page


router = APIRouter(tags=["reviews"])


async def get_product_or_404(db: AsyncSession, product_id: int) -> Product:
    product = await db.get(Product, product_id)
    if product is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Product not found"
        )
    return product


async def has_purchased(db: AsyncSession, user_id: int, product_id: int) -> bool:
    """The receipt is the permission: does this user have a PAID (or later)
    order containing this product? Pending doesn't count — money hasn't moved."""
    count = await db.scalar(
        select(func.count())
        .select_from(OrderItem)
        .join(Order, OrderItem.order_id == Order.id)
        .where(
            Order.user_id == user_id,
            OrderItem.product_id == product_id,
            Order.status.in_(("paid", "shipped", "delivered")),
        )
    )
    return count > 0

async def serialize_reviews(db: AsyncSession, reviews: list[Review]) -> list[ReviewRead]:
    """Batch-load author emails — ONE query for all reviews, not one each (no N+1)."""
    if not reviews:
        return []
    user_ids = {r.user_id for r in reviews}
    result = await db.execute(select(User).where(User.id.in_(user_ids)))
    emails = {u.id: u.email for u in result.scalars().all()}
    return [
        ReviewRead(
            id=r.id,
            product_id=r.product_id,
            user_id=r.user_id,
            email=emails[r.user_id],
            rating=r.rating,
            comment=r.comment,
            created_at=r.created_at,
        )
        for r in reviews
    ]


@router.get("/products/{product_id}/reviews", response_model=Page[ReviewRead])
async def list_reviews(
    product_id: int,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: AsyncSession = Depends(get_db),
):
    await get_product_or_404(db, product_id)
    total = await db.scalar(
        select(func.count()).select_from(Review).where(Review.product_id == product_id)
    )
    result = await db.execute(
        select(Review)
        .where(Review.product_id == product_id)
        .order_by(Review.id.desc())  # newest first — the one sort reviews need
        .limit(limit)
        .offset(offset)
    )
    return Page[ReviewRead](
        items=await serialize_reviews(db, result.scalars().all()), total=total
    )


@router.post(
    "/products/{product_id}/reviews",
    response_model=ReviewRead,
    status_code=status.HTTP_201_CREATED,
)
async def create_review(
    product_id: int,
    review_in: ReviewCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await get_product_or_404(db, product_id)

    if not await has_purchased(db, current_user.id, product_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only review products you have purchased",
        )

    existing = await db.scalar(
        select(Review).where(
            Review.user_id == current_user.id,
            Review.product_id == product_id,
        )
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You have already reviewed this product",
        )

    review = Review(
        user_id=current_user.id,
        product_id=product_id,
        rating=review_in.rating,
        comment=review_in.comment,
    )
    db.add(review)
    await db.commit()
    await db.refresh(review)
    return (await serialize_reviews(db, [review]))[0]


async def get_review_or_404(db: AsyncSession, review_id: int) -> Review:
    review = await db.get(Review, review_id)
    if review is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Review not found"
        )
    return review


@router.patch("/reviews/{review_id}", response_model=ReviewRead)
async def update_review(
    review_id: int,
    review_in: ReviewUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    review = await get_review_or_404(db, review_id)
    if review.user_id != current_user.id:
        # Reviews are PUBLIC data — everyone can see they exist, so an
        # honest 403 is correct here. (Carts/orders are private → 404 instead.)
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Not your review"
        )
    if review_in.rating is not None:
        review.rating = review_in.rating
    if review_in.comment is not None:
        review.comment = review_in.comment
    await db.commit()
    await db.refresh(review)
    return (await serialize_reviews(db, [review]))[0]


@router.delete("/reviews/{review_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_review(
    review_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    review = await get_review_or_404(db, review_id)
    # Owner OR admin — admins get moderation powers, everyone else: 403
    if review.user_id != current_user.id and not current_user.is_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Not your review"
        )
    await db.delete(review)
    await db.commit()