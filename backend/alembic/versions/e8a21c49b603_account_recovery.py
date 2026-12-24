
"""Add account recovery and email verification tables."""

from alembic import op
import sqlalchemy as sa

revision = "e8a21c49b603"
down_revision = "c4d2e8f9a731"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "email_verifications",
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("email", sa.String(128), nullable=False),
        sa.Column("verified_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "account_recovery_tokens",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("email", sa.String(128), nullable=False),
        sa.Column("purpose", sa.String(32), nullable=False),
        sa.Column("token_hash", sa.String(64), unique=True, nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_index(
        "ix_account_recovery_tokens_user_id",
        "account_recovery_tokens",
        ["user_id"],
    )

    op.create_table(
        "account_recovery_attempts",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("identifier_hash", sa.String(64), nullable=False),
        sa.Column("ip_address", sa.String(64), nullable=False),
        sa.Column("purpose", sa.String(32), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )

    for column in ("identifier_hash", "ip_address", "created_at"):
        op.create_index(
            "ix_account_recovery_attempts_" + column,
            "account_recovery_attempts",
            [column],
        )


def downgrade():
    op.drop_table("account_recovery_attempts")
    op.drop_table("account_recovery_tokens")
    op.drop_table("email_verifications")
