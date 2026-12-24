"""advanced intelligence v0.3.0

Revision ID: b3a1c9e7d42f
Revises: 55209e283fb2
Create Date: 2026-12-22
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "b3a1c9e7d42f"
down_revision: Union[str, None] = "55209e283fb2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    inspector = sa.inspect(op.get_bind())

    if not inspector.has_table("ocr_extractions"):
        op.create_table(
            "ocr_extractions",
            sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
            sa.Column("evidence_id", sa.Integer(), nullable=False),
            sa.Column("extracted_text", sa.Text(), nullable=False),
            sa.Column("indicators_json", sa.JSON(), nullable=False),
            sa.Column("officer_verified", sa.Boolean(), nullable=False),
            sa.Column("verified_by", sa.Integer(), nullable=True),
            sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["evidence_id"], ["evidence.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["verified_by"], ["users.id"]),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_ocr_extractions_evidence_id", "ocr_extractions", ["evidence_id"])

    if not inspector.has_table("case_embeddings"):
        op.create_table(
            "case_embeddings",
            sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
            sa.Column("complaint_id", sa.Integer(), nullable=False),
            sa.Column("embedding_json", sa.JSON(), nullable=False),
            sa.Column("source_hash", sa.String(length=64), nullable=False),
            sa.Column("model_name", sa.String(length=64), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["complaint_id"], ["complaints.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("complaint_id"),
        )
        op.create_index("ix_case_embeddings_complaint_id", "case_embeddings", ["complaint_id"])
        op.create_index("ix_case_embeddings_source_hash", "case_embeddings", ["source_hash"])

    if not inspector.has_table("investigation_events"):
        op.create_table(
            "investigation_events",
            sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
            sa.Column("complaint_id", sa.Integer(), nullable=False),
            sa.Column("event_type", sa.String(length=48), nullable=False),
            sa.Column("title", sa.String(length=255), nullable=False),
            sa.Column("details_json", sa.JSON(), nullable=False),
            sa.Column("actor_id", sa.Integer(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["complaint_id"], ["complaints.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["actor_id"], ["users.id"]),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_investigation_events_complaint_id", "investigation_events", ["complaint_id"])
        op.create_index("ix_investigation_events_event_type", "investigation_events", ["event_type"])
        op.create_index("ix_investigation_events_created_at", "investigation_events", ["created_at"])

    if not inspector.has_table("intelligence_alerts"):
        op.create_table(
            "intelligence_alerts",
            sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
            sa.Column("alert_type", sa.String(length=48), nullable=False),
            sa.Column("title", sa.String(length=255), nullable=False),
            sa.Column("message", sa.Text(), nullable=False),
            sa.Column("severity", sa.String(length=24), nullable=False),
            sa.Column("complaint_id", sa.Integer(), nullable=True),
            sa.Column("details_json", sa.JSON(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["complaint_id"], ["complaints.id"], ondelete="SET NULL"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_intelligence_alerts_alert_type", "intelligence_alerts", ["alert_type"])
        op.create_index("ix_intelligence_alerts_complaint_id", "intelligence_alerts", ["complaint_id"])
        op.create_index("ix_intelligence_alerts_created_at", "intelligence_alerts", ["created_at"])

    if not inspector.has_table("alert_reads"):
        op.create_table(
            "alert_reads",
            sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
            sa.Column("alert_id", sa.Integer(), nullable=False),
            sa.Column("user_id", sa.Integer(), nullable=False),
            sa.Column("read_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["alert_id"], ["intelligence_alerts.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("alert_id", "user_id", name="uq_alert_read"),
        )
        op.create_index("ix_alert_reads_alert_id", "alert_reads", ["alert_id"])
        op.create_index("ix_alert_reads_user_id", "alert_reads", ["user_id"])

    if not inspector.has_table("report_verifications"):
        op.create_table(
            "report_verifications",
            sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
            sa.Column("report_id", sa.Integer(), nullable=False),
            sa.Column("verification_code", sa.String(length=64), nullable=False),
            sa.Column("document_sha256", sa.String(length=64), nullable=False),
            sa.Column("qr_payload", sa.String(length=255), nullable=False),
            sa.Column("qr_file_path", sa.String(length=512), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["report_id"], ["reports.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("verification_code"),
        )
        op.create_index("ix_report_verifications_report_id", "report_verifications", ["report_id"])
        op.create_index("ix_report_verifications_document_sha256", "report_verifications", ["document_sha256"])
        op.create_index("ix_report_verifications_verification_code", "report_verifications", ["verification_code"])


def downgrade() -> None:
    op.drop_table("report_verifications")
    op.drop_table("alert_reads")
    op.drop_table("intelligence_alerts")
    op.drop_table("investigation_events")
    op.drop_table("case_embeddings")
    op.drop_table("ocr_extractions")
