from pydantic import BaseModel

from src.products.schemas import ProductRead


class WishlistRead(BaseModel):
    items: list[ProductRead]  # full product cards — same shape as the storefront
    total: int