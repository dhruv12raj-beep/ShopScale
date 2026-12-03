from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from src.categories.schemas import CategoryRead


class ProductVariantIn(BaseModel):
    size: str = Field(min_length=1, max_length=20)
    stock: int = Field(ge=0)
    price: Decimal | None = Field(default=None, gt=0)  # optional price override


class ProductCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    price: Decimal = Field(gt=0)
    # Used only when 'variants' is empty — becomes the stock of the
    # auto-created "One Size" variant
    stock: int | None = Field(default=None, ge=0)
    variants: list[ProductVariantIn] = Field(default_factory=list)
    category_ids: list[int] = Field(default_factory=list)

    @model_validator(mode="after")
    def check_stock_or_variants(self) -> "ProductCreate":
        if self.variants and self.stock is not None:
            raise ValueError("Provide either 'stock' or 'variants', not both")
        if not self.variants and self.stock is None:
            raise ValueError("Provide 'stock' (single-size product) or 'variants'")
        sizes = [v.size for v in self.variants]
        if len(sizes) != len(set(sizes)):
            raise ValueError("Duplicate sizes in 'variants'")
        return self


class ProductUpdate(BaseModel):
    # 'stock' is GONE — it lives on variants now. Use
    # PATCH /products/{id}/variants/{variant_id} instead.
    # extra="forbid" makes sending 'stock' a loud 422, not a silent ignore.
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=1, max_length=255)
    price: Decimal | None = Field(default=None, gt=0)
    category_ids: list[int] | None = None


class ProductVariantUpdate(BaseModel):
    size: str | None = Field(default=None, min_length=1, max_length=20)
    stock: int | None = Field(default=None, ge=0)
    price: Decimal | None = Field(default=None, gt=0)


class VariantRead(BaseModel):
    id: int
    size: str
    price: Decimal  # the EFFECTIVE price (override, or the product's)
    stock: int


class ProductRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    price: Decimal
    stock: int
    created_at: datetime
    categories: list[CategoryRead] = Field(default_factory=list)
    variants: list[VariantRead] = Field(default_factory=list)
    rating_avg: Decimal | None = None  # None = no reviews yet
    rating_count: int = 0


# class ProductList(BaseModel):
#     items: list[ProductRead]
#     total: int