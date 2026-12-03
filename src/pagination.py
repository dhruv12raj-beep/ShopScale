from typing import Generic, Literal, TypeVar

from pydantic import BaseModel

T = TypeVar("T")

SortOrder = Literal["asc", "desc"]


class Page(BaseModel, Generic[T]):
    """The envelope every list endpoint returns: one page of items + the total
    (so the frontend can build page buttons without a second request)."""
    items: list[T]
    total: int