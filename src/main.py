from fastapi import FastAPI
from sqlalchemy import text

from src.config import settings
from src.database import engine
from src.products.router import router as products_router
from src.auth.router import router as auth_router
from src.cart.router import router as cart_router
from src.orders.router import router as orders_router
from src.admin.router import router as admin_router
from src.categories.router import router as categories_router
from src.reviews.router import router as reviews_router
from fastapi.middleware.cors import CORSMiddleware
from src.payments.router import router as payments_router
import asyncio
import logging
from contextlib import asynccontextmanager, suppress
from src.orders.reaper import reaper_loop
from src.wishlist.router import router as wishlist_router
from fastapi.middleware.cors import CORSMiddleware


logging.basicConfig(level=logging.INFO)  # see the reaper's logs in the console

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: launch the reaper as a background task on the event loop
    task = asyncio.create_task(reaper_loop())
    yield
    # Shutdown: cancel it and let the cancellation land before exit
    task.cancel()
    with suppress(asyncio.CancelledError):
        await task

app = FastAPI(title="Shop Scale", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(products_router, prefix="/api/v1")
app.include_router(auth_router, prefix="/api/v1")
app.include_router(cart_router, prefix="/api/v1")
app.include_router(orders_router, prefix="/api/v1")
app.include_router(admin_router, prefix="/api/v1")
app.include_router(categories_router, prefix="/api/v1")
app.include_router(reviews_router, prefix="/api/v1")
app.include_router(payments_router, prefix="/api/v1")
app.include_router(wishlist_router, prefix="/api/v1")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    #allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health")
async def health():
    return {"status": "ok", "environment": settings.ENVIRONMENT}


@app.get("/health/db")
async def health_db():
    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        return {"database": "ok"}
    except Exception as e:
        return {"database": "unreachable", "error": str(e)}


