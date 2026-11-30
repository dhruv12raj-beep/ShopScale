from sqlalchemy.ext.asyncio import AsyncSession

from src.orders.models import Order
from src.products.models import ProductVariant


async def return_stock(db: AsyncSession, order: Order) -> None:
    """Put a cancelled order's items back on the shelves.

    Uses the variant_id snapshotted on each order item. If the variant was
    deleted since the purchase, there's no shelf to return to — skip it.
    """
    for item in order.items:
        variant = await db.get(ProductVariant, item.variant_id)
        if variant is not None:
            variant.stock += item.quantity