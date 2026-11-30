"""product variants move stock off products

Revision ID: 29a627ca099c
Revises: 9240438bee8f
Create Date: 2026-11-30 10:14:43.423296

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '29a627ca099c'
down_revision: Union[str, Sequence[str], None] = '9240438bee8f'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. The new table
    op.create_table(
        "product_variants",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "product_id",
            sa.Integer(),
            sa.ForeignKey("products.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("size", sa.String(20), nullable=False),
        sa.Column("price", sa.Numeric(10, 2), nullable=True),
        sa.Column("stock", sa.Integer(), nullable=False),
        sa.UniqueConstraint("product_id", "size"),
    )

    # 2. Every existing product inherits its stock as one "One Size" variant
    op.execute(
        "INSERT INTO product_variants (product_id, size, price, stock) "
        "SELECT id, 'One Size', NULL, stock FROM products"
    )

    # 3. Order history is sacred — backfill size and variant onto old receipts
    op.add_column("order_items", sa.Column("size", sa.String(20), nullable=True))
    op.add_column("order_items", sa.Column("variant_id", sa.Integer(), nullable=True))
    op.execute(
        "UPDATE order_items SET size = 'One Size', variant_id = pv.id "
        "FROM product_variants pv "
        "WHERE pv.product_id = order_items.product_id"
    )
    op.alter_column("order_items", "size", nullable=False)
    op.alter_column("order_items", "variant_id", nullable=False)

    # 4. Carts are ephemeral — rebuilding the table is acceptable
    #    (worst case: a few users re-add an item)
    op.drop_table("cart_items")
    op.create_table(
        "cart_items",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "variant_id",
            sa.Integer(),
            sa.ForeignKey("product_variants.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("quantity", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.UniqueConstraint("user_id", "variant_id"),
    )

    # 5. Stock moves off the product for good
    op.drop_column("products", "stock")


def downgrade() -> None:
    op.add_column(
        "products", sa.Column("stock", sa.Integer(), nullable=False, server_default="0")
    )
    op.execute(
        "UPDATE products SET stock = COALESCE("
        "(SELECT SUM(stock) FROM product_variants pv WHERE pv.product_id = products.id), 0)"
    )
    op.drop_table("cart_items")
    op.create_table(
        "cart_items",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "product_id",
            sa.Integer(),
            sa.ForeignKey("products.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("quantity", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.UniqueConstraint("user_id", "product_id"),
    )
    op.drop_column("order_items", "variant_id")
    op.drop_column("order_items", "size")
    op.drop_table("product_variants")