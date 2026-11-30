from datetime import datetime

from pydantic import BaseModel, EmailStr, Field


class ReviewCreate(BaseModel):
    rating: int = Field(ge=1, le=5)
    comment: str | None = Field(default=None, max_length=1000)


class ReviewUpdate(BaseModel):
    rating: int | None = Field(default=None, ge=1, le=5)
    comment: str | None = Field(default=None, max_length=1000)


class ReviewRead(BaseModel):
    id: int
    product_id: int
    user_id: int
    email: EmailStr
    rating: int
    comment: str | None
    created_at: datetime