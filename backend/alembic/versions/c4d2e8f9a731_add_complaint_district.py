"""add complaint district

Revision ID: c4d2e8f9a731
Revises: b3a1c9e7d42f
Create Date: 2026-12-22
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "c4d2e8f9a731"
down_revision: Union[str, None] = "b3a1c9e7d42f"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    inspector = sa.inspect(op.get_bind())
    complaint_columns = {c["name"] for c in inspector.get_columns("complaints")}
    if "district" not in complaint_columns:
        op.add_column("complaints", sa.Column("district", sa.String(length=64), nullable=True))
        op.create_index("ix_complaints_district", "complaints", ["district"])


def downgrade() -> None:
    op.drop_index("ix_complaints_district", table_name="complaints")
    op.drop_column("complaints", "district")
