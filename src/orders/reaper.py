import asyncio
import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from src.config import settings
from src.database import AsyncSessionLocal
from src.orders.models import Order
from src.orders.service import return_stock

logger = logging.getLogger(__name__)


def as_utc(dt: datetime) -> datetime:
    """SQLite hands back naive datetimes (UTC by convention); Postgres hands
    back aware ones. Comparing across that boundary explodes — normalize first."""
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


async def expire_stale_orders(db: AsyncSession, expiry_minutes: float) -> int:
    """Cancel every pending order older than expiry_minutes and put its items
    back on the shelf. Returns how many orders were reaped."""
    cutoff = datetime.now(timezone.utc) - timedelta(minutes=expiry_minutes)

    # Advisory select (like the cart's stock check): find candidates.
    # Pending is a small, TRANSIENT set — bounded by active shoppers,
    # not by order history — so pulling them all is cheap.
    result = await db.execute(
        select(Order).where(Order.status == "pending").options(selectinload(Order.items))
    )
    stale = [o for o in result.scalars().all() if as_utc(o.created_at) < cutoff]

    reaped = 0
    for order in stale:
        # Enforcing conditional UPDATE (like checkout): win the transition
        # atomically. If the user paid or cancelled a split second ago,
        # rowcount is 0 and we skip — no double stock return, no un-paying.
        won = await db.execute(
            update(Order)
            .where(Order.id == order.id, Order.status == "pending")
            .values(status="cancelled")
        )
        if won.rowcount:
            await return_stock(db, order)
            reaped += 1
    await db.commit()
    return reaped


async def reaper_loop() -> None:
    """Sleep, sweep, repeat — forever. A dead reaper means stock leaks
    forever, so no error is ever allowed to kill the loop."""
    logger.info(
        "Reaper started: pending orders expire after %s minutes",
        settings.pending_order_expiry_minutes,
    )
    while True:
        await asyncio.sleep(settings.reaper_interval_seconds)
        try:
            # Background jobs run OUTSIDE requests — no Depends(get_db) here.
            # The job creates and owns its own sessions.
            async with AsyncSessionLocal() as db:
                reaped = await expire_stale_orders(
                    db, settings.pending_order_expiry_minutes
                )
            if reaped:
                logger.info("Reaper cancelled %s stale pending order(s)", reaped)
        except Exception:
            # Log and live — the next sweep is a fresh start.
            # (asyncio.CancelledError is a BaseException — shutdown passes through.)
            logger.exception("Reaper sweep failed — retrying next interval")