from fastapi import APIRouter, Depends, HTTPException, status , Query
from sqlalchemy import func, select, asc, desc, nullslast
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from src.auth.models import User
from src.auth.security import require_admin
from src.categories.models import Category, product_categories
from src.categories.schemas import CategoryRead
from src.database import get_db
from src.products.models import Product, ProductVariant
from src.products.schemas import (
    ProductCreate,
    ProductRead,
    ProductUpdate,
    ProductVariantIn,
    ProductVariantUpdate,
    VariantRead,
)
from decimal import Decimal
from src.reviews.models import Review
from typing import Literal
from src.pagination import Page, SortOrder


router = APIRouter(prefix="/products", tags=["products"])

ProductSort = Literal["id", "name", "price", "created_at", "rating"]

# The ONLY columns a user may ever sort by — the string never touches SQL
PRODUCT_SORT_COLUMNS = {
    "id": Product.id,
    "name": Product.name,
    "price": Product.price,
    "created_at": Product.created_at,
}

async def get_ratings(db: AsyncSession, product_ids: list[int]) -> dict:
    """ONE aggregate query for a whole page of products — never one per product."""
    if not product_ids:
        return {}
    result = await db.execute(
        select(Review.product_id, func.avg(Review.rating), func.count(Review.id))
        .where(Review.product_id.in_(product_ids))
        .group_by(Review.product_id)
    )
    return {
        product_id: (Decimal(str(avg)).quantize(Decimal("0.01")), count)
        for product_id, avg, count in result.all()
    }


def product_to_read(product: Product, ratings: dict | None = None) -> ProductRead:
    """Serialize a product. ratings: {product_id: (avg, count)} — optional."""
    ratings = ratings or {}
    avg, count = ratings.get(product.id, (None, 0))
    return ProductRead(
        id=product.id,
        name=product.name,
        price=product.price,
        stock=product.stock,
        created_at=product.created_at,
        categories=[CategoryRead.model_validate(c) for c in product.categories],
        variants=[
            VariantRead(
                id=v.id,
                size=v.size,
                price=v.price if v.price is not None else product.price,
                stock=v.stock,
            )
            for v in product.variants
        ],
        rating_avg=avg,
        rating_count=count,
    )


async def serialize_product(db: AsyncSession, product: Product) -> ProductRead:
    ratings = await get_ratings(db, [product.id])
    return product_to_read(product, ratings)


async def serialize_products(
    db: AsyncSession, products: list[Product]
) -> list[ProductRead]:
    ratings = await get_ratings(db, [p.id for p in products])
    return [product_to_read(p, ratings) for p in products]


async def get_product_or_404(db: AsyncSession, product_id: int) -> Product:
    product = await db.scalar(
        select(Product)
        .options(selectinload(Product.categories), selectinload(Product.variants))
        .where(Product.id == product_id)
    )
    if product is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Product not found"
        )
    return product


async def get_categories_or_404(
    db: AsyncSession, category_ids: list[int]
) -> list[Category]:
    if not category_ids:
        return []
    result = await db.execute(select(Category).where(Category.id.in_(category_ids)))
    categories = result.scalars().all()
    if len(categories) != len(set(category_ids)):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="One or more categories not found",
        )
    return list(categories)


@router.get("", response_model=Page[ProductRead])
async def list_products(
    search: str | None = None,
    min_price: Decimal | None = None,
    max_price: Decimal | None = None,
    category_id: int | None = None,
    sort: ProductSort = "id",
    order: SortOrder = "asc",
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: AsyncSession = Depends(get_db),
):
    # --- idea ②: collect filters, apply at the end ---
    conditions = []
    if search:
        conditions.append(Product.name.ilike(f"%{search}%"))
    if min_price is not None:
        conditions.append(Product.price >= min_price)
    if max_price is not None:
        conditions.append(Product.price <= max_price)
    if category_id is not None:
        conditions.append(product_categories.c.category_id == category_id)

    count_query = select(func.count()).select_from(Product)
    query = select(Product)
    if conditions:
        count_query = count_query.where(*conditions)
        query = query.where(*conditions)
    if category_id is not None:
        count_query = count_query.join(
            product_categories, product_categories.c.product_id == Product.id
        )
        query = query.join(
            product_categories, product_categories.c.product_id == Product.id
        )
    total = await db.scalar(count_query)

    # --- idea ③⑤: turn the sort string into a real column ---
    if sort == "rating":
        ratings = (
            select(Review.product_id, func.avg(Review.rating).label("avg_rating"))
            .group_by(Review.product_id)
            .subquery()
        )
        query = query.outerjoin(ratings, Product.id == ratings.c.product_id)
        sort_col = ratings.c.avg_rating
    else:
        sort_col = PRODUCT_SORT_COLUMNS[sort]

    direction = desc if order == "desc" else asc
    ordering = direction(sort_col)
    if sort == "rating":
        ordering = nullslast(ordering)  # unrated products sink last, both engines

    result = await db.execute(
        query.options(selectinload(Product.categories), selectinload(Product.variants))
        .order_by(ordering, Product.id)  # idea ⑥: id tiebreaker → stable pages
        .limit(limit)
        .offset(offset)
    )
    return Page[ProductRead](
        items=await serialize_products(db, result.scalars().all()), total=total
    )


@router.get("/{product_id}", response_model=ProductRead)
async def get_product(product_id: int, db: AsyncSession = Depends(get_db)):
        return await serialize_product(db, await get_product_or_404(db, product_id))


@router.post("", response_model=ProductRead, status_code=status.HTTP_201_CREATED)
async def create_product(
    product_in: ProductCreate,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    product = Product(name=product_in.name, price=product_in.price)
    if product_in.variants:
        product.variants = [
            ProductVariant(size=v.size, stock=v.stock, price=v.price)
            for v in product_in.variants
        ]
    else:
        # Single-size product: still gets a variant, so ALL stock logic stays uniform
        product.variants = [ProductVariant(size="One Size", stock=product_in.stock)]
    product.categories = await get_categories_or_404(db, product_in.category_ids)
    db.add(product)
    await db.commit()
    await db.refresh(product)
    return await serialize_product(db, product)


@router.patch("/{product_id}", response_model=ProductRead)
async def update_product(
    product_id: int,
    product_in: ProductUpdate,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    product = await get_product_or_404(db, product_id)
    if product_in.name is not None:
        product.name = product_in.name
    if product_in.price is not None:
        product.price = product_in.price
    if product_in.category_ids is not None:
        product.categories = await get_categories_or_404(db, product_in.category_ids)
    await db.commit()
    await db.refresh(product)
    return await serialize_product(db, product)


@router.delete("/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_product(
    product_id: int,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    product = await db.get(Product, product_id)
    if product is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Product not found"
        )
    await db.delete(product)
    await db.commit()


# ---------- Variant management (admin) ----------


@router.post(
    "/{product_id}/variants", response_model=ProductRead, status_code=status.HTTP_201_CREATED
)
async def add_variant(
    product_id: int,
    variant_in: ProductVariantIn,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    product = await get_product_or_404(db, product_id)
    if any(v.size == variant_in.size for v in product.variants):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Size '{variant_in.size}' already exists for this product",
        )
    product.variants.append(
        ProductVariant(size=variant_in.size, stock=variant_in.stock, price=variant_in.price)
    )
    await db.commit()
    await db.refresh(product)
    return await serialize_product(db, product)


@router.patch("/{product_id}/variants/{variant_id}", response_model=ProductRead)
async def update_variant(
    product_id: int,
    variant_id: int,
    variant_in: ProductVariantUpdate,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    product = await get_product_or_404(db, product_id)
    variant = next((v for v in product.variants if v.id == variant_id), None)
    if variant is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Variant not found"
        )
    if variant_in.size is not None:
        if any(v.size == variant_in.size for v in product.variants if v.id != variant_id):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Size '{variant_in.size}' already exists for this product",
            )
        variant.size = variant_in.size
    if variant_in.stock is not None:
        variant.stock = variant_in.stock
    if variant_in.price is not None:
        variant.price = variant_in.price
    await db.commit()
    await db.refresh(product)
    return await serialize_product(db, product)


@router.delete("/{product_id}/variants/{variant_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_variant(
    product_id: int,
    variant_id: int,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    product = await get_product_or_404(db, product_id)
    variant = next((v for v in product.variants if v.id == variant_id), None)
    if variant is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Variant not found"
        )
    if len(product.variants) == 1:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot delete the last variant of a product",
        )
    await db.delete(variant)
    await db.commit()