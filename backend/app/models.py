from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from .database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Role(Base):
    __tablename__ = "roles"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String(64), unique=True, nullable=False, index=True)
    description = Column(String(255), nullable=False, default="")
    permissions_json = Column(JSON, nullable=False, default=list)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    users = relationship("User", back_populates="role")


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, autoincrement=True)
    username = Column(String(64), unique=True, nullable=False, index=True)
    full_name = Column(String(128), nullable=False)
    email = Column(String(128), unique=True, nullable=True)
    password_hash = Column(String(255), nullable=False)
    role_id = Column(Integer, ForeignKey("roles.id"), nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    must_change_password = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    last_login_at = Column(DateTime(timezone=True), nullable=True)

    role = relationship("Role", back_populates="users")
    sessions = relationship("UserSession", back_populates="user", cascade="all, delete-orphan")


class UserSession(Base):
    __tablename__ = "user_sessions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token_hash = Column(String(128), unique=True, nullable=False, index=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    ip_address = Column(String(64), nullable=True)
    user_agent = Column(String(255), nullable=True)
    revoked = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    user = relationship("User", back_populates="sessions")


class LoginAttempt(Base):
    __tablename__ = "login_attempts"

    id = Column(Integer, primary_key=True, autoincrement=True)
    username = Column(String(64), nullable=False, index=True)
    ip_address = Column(String(64), nullable=True, index=True)
    success = Column(Boolean, default=False, nullable=False)
    attempted_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)


class ComplaintImport(Base):
    __tablename__ = "complaint_imports"

    id = Column(Integer, primary_key=True, autoincrement=True)
    filename = Column(String(255), nullable=False)
    file_type = Column(String(16), nullable=False)
    file_hash = Column(String(64), nullable=False, index=True)
    total_rows = Column(Integer, default=0, nullable=False)
    added_rows = Column(Integer, default=0, nullable=False)
    skipped_rows = Column(Integer, default=0, nullable=False)
    imported_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class Complaint(Base):
    __tablename__ = "complaints"

    id = Column(Integer, primary_key=True, autoincrement=True)
    complaint_ref = Column(String(80), unique=True, nullable=False, index=True)
    title = Column(String(255), nullable=False, default="")
    raw_text = Column(Text, nullable=False)
    suspect_details = Column(Text, nullable=False, default="")
    district = Column(String(64), nullable=True, index=True)
    language_detected = Column(String(32), nullable=False, default="Unknown")
    fraud_category = Column(String(128), nullable=False, default="Unclassified")
    reported_loss_amount = Column(Float, nullable=True)
    reported_loss_currency = Column(String(16), nullable=False, default="INR")
    status = Column(String(32), nullable=False, default="Pending", index=True)
    review_priority = Column(String(32), nullable=False, default="Low", index=True)
    ai_status = Column(String(32), nullable=False, default="Not Analyzed")
    import_id = Column(Integer, ForeignKey("complaint_imports.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    indicators = relationship("ComplaintIndicator", back_populates="complaint", cascade="all, delete-orphan")
    analyses = relationship("AIAnalysis", back_populates="complaint", cascade="all, delete-orphan")
    evidence_items = relationship("Evidence", back_populates="complaint", cascade="all, delete-orphan")
    risk_assessments = relationship("RiskAssessment", back_populates="complaint", cascade="all, delete-orphan")
    reviews = relationship("OfficerReview", back_populates="complaint", cascade="all, delete-orphan")


class DigitalIndicator(Base):
    __tablename__ = "digital_indicators"
    __table_args__ = (UniqueConstraint("indicator_type", "normalized_value", name="uq_indicator_type_val"),)

    id = Column(Integer, primary_key=True, autoincrement=True)
    indicator_type = Column(String(48), nullable=False, index=True)
    value = Column(String(512), nullable=False)
    normalized_value = Column(String(512), nullable=False, index=True)
    source = Column(String(32), nullable=False, default="observed")
    is_blacklisted = Column(Boolean, default=False, nullable=False)
    confidence = Column(Float, default=1.0, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    complaints = relationship("ComplaintIndicator", back_populates="indicator", cascade="all, delete-orphan")


class ComplaintIndicator(Base):
    __tablename__ = "complaint_indicators"
    __table_args__ = (UniqueConstraint("complaint_id", "indicator_id", "origin", name="uq_comp_ind_origin"),)

    id = Column(Integer, primary_key=True, autoincrement=True)
    complaint_id = Column(Integer, ForeignKey("complaints.id", ondelete="CASCADE"), nullable=False, index=True)
    indicator_id = Column(Integer, ForeignKey("digital_indicators.id", ondelete="CASCADE"), nullable=False, index=True)
    evidence_id = Column(Integer, ForeignKey("evidence.id", ondelete="SET NULL"), nullable=True)
    origin = Column(String(24), nullable=False, default="observed")  # observed | ai_inferred
    context_snippet = Column(String(255), nullable=False, default="")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    complaint = relationship("Complaint", back_populates="indicators")
    indicator = relationship("DigitalIndicator", back_populates="complaints")


class AIAnalysis(Base):
    __tablename__ = "ai_analyses"

    id = Column(Integer, primary_key=True, autoincrement=True)
    complaint_id = Column(Integer, ForeignKey("complaints.id", ondelete="CASCADE"), nullable=False, index=True)
    model_name = Column(String(64), nullable=False)
    language = Column(String(32), nullable=False, default="Unknown")
    summary = Column(Text, nullable=False, default="")
    fraud_category = Column(String(128), nullable=False, default="Unclassified")
    reported_loss = Column(JSON, nullable=True)
    indicators_json = Column(JSON, nullable=False, default=list)
    evidence_refs_json = Column(JSON, nullable=False, default=list)
    agent_trace_json = Column(JSON, nullable=False, default=list)
    raw_json = Column(JSON, nullable=False, default=dict)
    status = Column(String(32), nullable=False, default="completed")
    error_message = Column(Text, nullable=True)
    duration_ms = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    complaint = relationship("Complaint", back_populates="analyses")


class AgentExecution(Base):
    __tablename__ = "agent_executions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    complaint_id = Column(Integer, ForeignKey("complaints.id", ondelete="CASCADE"), nullable=False, index=True)
    analysis_id = Column(Integer, ForeignKey("ai_analyses.id", ondelete="CASCADE"), nullable=True, index=True)
    agent_name = Column(String(64), nullable=False, index=True)
    step_order = Column(Integer, nullable=False)
    status = Column(String(32), nullable=False)  # pending | running | completed | failed | needs_review
    input_summary = Column(Text, nullable=False, default="")
    output_json = Column(JSON, nullable=False, default=dict)
    error_message = Column(Text, nullable=True)
    duration_ms = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class Evidence(Base):
    __tablename__ = "evidence"

    id = Column(Integer, primary_key=True, autoincrement=True)
    reference_number = Column(String(64), unique=True, nullable=False, index=True)
    complaint_id = Column(Integer, ForeignKey("complaints.id", ondelete="CASCADE"), nullable=False, index=True)
    filename = Column(String(255), nullable=False)
    mime_type = Column(String(128), nullable=False)
    file_size = Column(Integer, nullable=False)
    sha256_hash = Column(String(64), nullable=False, index=True)
    storage_path = Column(String(512), nullable=False)
    ocr_text = Column(Text, nullable=False, default="")
    notes = Column(Text, nullable=False, default="")
    uploaded_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    complaint = relationship("Complaint", back_populates="evidence_items")
    custody_logs = relationship("EvidenceCustodyLog", back_populates="evidence", cascade="all, delete-orphan")


class EvidenceCustodyLog(Base):
    __tablename__ = "evidence_custody_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    evidence_id = Column(Integer, ForeignKey("evidence.id", ondelete="CASCADE"), nullable=False, index=True)
    action = Column(String(64), nullable=False)
    actor_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    details = Column(Text, nullable=False, default="")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    evidence = relationship("Evidence", back_populates="custody_logs")


class BlacklistRecord(Base):
    __tablename__ = "blacklist_records"
    __table_args__ = (UniqueConstraint("indicator_type", "value", name="uq_blacklist_type_val"),)

    id = Column(Integer, primary_key=True, autoincrement=True)
    indicator_type = Column(String(48), nullable=False, index=True)
    value = Column(String(512), nullable=False, index=True)
    source_name = Column(String(128), nullable=False, default="Authorized Import")
    severity = Column(String(32), nullable=False, default="High")
    notes = Column(Text, nullable=False, default="")
    added_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class RiskAssessment(Base):
    __tablename__ = "risk_assessments"

    id = Column(Integer, primary_key=True, autoincrement=True)
    complaint_id = Column(Integer, ForeignKey("complaints.id", ondelete="CASCADE"), nullable=False, index=True)
    assessment_type = Column(String(32), nullable=False, index=True)  # payment | website | priority
    score = Column(Float, nullable=False)
    max_score = Column(Float, nullable=False, default=100.0)
    level = Column(String(24), nullable=False)  # Low | Medium | High | Critical
    applicable_criteria_count = Column(Integer, default=0, nullable=False)
    red_flags_json = Column(JSON, nullable=False, default=list)
    supporting_evidence_json = Column(JSON, nullable=False, default=list)
    missing_info_json = Column(JSON, nullable=False, default=list)
    explanation = Column(Text, nullable=False, default="")
    officer_confirmed = Column(Boolean, default=False, nullable=False)
    false_positive = Column(Boolean, default=False, nullable=False)
    confirmed_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    confirmed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    complaint = relationship("Complaint", back_populates="risk_assessments")


class OfficerReview(Base):
    __tablename__ = "officer_reviews"

    id = Column(Integer, primary_key=True, autoincrement=True)
    complaint_id = Column(Integer, ForeignKey("complaints.id", ondelete="CASCADE"), nullable=False, index=True)
    reviewer_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    decision = Column(String(32), nullable=False)  # Pending | Escalated | Dismissed | Verified
    remarks = Column(Text, nullable=False, default="")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    complaint = relationship("Complaint", back_populates="reviews")


class ReportRecord(Base):
    __tablename__ = "reports"

    id = Column(Integer, primary_key=True, autoincrement=True)
    report_uid = Column(String(64), unique=True, nullable=False, index=True)
    report_type = Column(String(64), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    complaint_id = Column(Integer, ForeignKey("complaints.id", ondelete="SET NULL"), nullable=True)
    generated_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    format = Column(String(16), nullable=False)  # pdf | csv | xlsx | json
    file_path = Column(String(512), nullable=False)
    metadata_json = Column(JSON, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    username = Column(String(64), nullable=False, default="system")
    action = Column(String(64), nullable=False, index=True)
    resource_type = Column(String(64), nullable=False, default="")
    resource_id = Column(String(64), nullable=False, default="")
    details_json = Column(JSON, nullable=False, default=dict)
    ip_address = Column(String(64), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)


class AppSetting(Base):
    __tablename__ = "app_settings"

    key = Column(String(128), primary_key=True)
    value_json = Column(JSON, nullable=False, default=dict)
    description = Column(String(255), nullable=False, default="")
    updated_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class OCRExtraction(Base):
    __tablename__ = "ocr_extractions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    evidence_id = Column(Integer, ForeignKey("evidence.id", ondelete="CASCADE"), nullable=False, index=True)
    extracted_text = Column(Text, nullable=False, default="")
    indicators_json = Column(JSON, nullable=False, default=dict)
    officer_verified = Column(Boolean, default=False, nullable=False)
    verified_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    verified_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class CaseEmbedding(Base):
    __tablename__ = "case_embeddings"

    id = Column(Integer, primary_key=True, autoincrement=True)
    complaint_id = Column(Integer, ForeignKey("complaints.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    embedding_json = Column(JSON, nullable=False, default=list)
    source_hash = Column(String(64), nullable=False, index=True)
    model_name = Column(String(64), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class InvestigationEvent(Base):
    __tablename__ = "investigation_events"

    id = Column(Integer, primary_key=True, autoincrement=True)
    complaint_id = Column(Integer, ForeignKey("complaints.id", ondelete="CASCADE"), nullable=False, index=True)
    event_type = Column(String(48), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    details_json = Column(JSON, nullable=False, default=dict)
    actor_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)


class IntelligenceAlert(Base):
    __tablename__ = "intelligence_alerts"

    id = Column(Integer, primary_key=True, autoincrement=True)
    alert_type = Column(String(48), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    message = Column(Text, nullable=False)
    severity = Column(String(24), nullable=False, default="Medium")
    complaint_id = Column(Integer, ForeignKey("complaints.id", ondelete="SET NULL"), nullable=True, index=True)
    details_json = Column(JSON, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)


class AlertRead(Base):
    __tablename__ = "alert_reads"

    id = Column(Integer, primary_key=True, autoincrement=True)
    alert_id = Column(Integer, ForeignKey("intelligence_alerts.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    read_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    __table_args__ = (UniqueConstraint("alert_id", "user_id", name="uq_alert_read"),)


class ReportVerification(Base):
    __tablename__ = "report_verifications"

    id = Column(Integer, primary_key=True, autoincrement=True)
    report_id = Column(Integer, ForeignKey("reports.id", ondelete="CASCADE"), nullable=False, index=True)
    verification_code = Column(String(64), unique=True, nullable=False, index=True)
    document_sha256 = Column(String(64), nullable=False, index=True)
    qr_payload = Column(String(255), nullable=False)
    qr_file_path = Column(String(512), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class ScheduledEmailDelivery(Base):
    __tablename__ = "kaval_phase4_delivery"

    event_key = Column(String(180), primary_key=True)
    status = Column(String(24), nullable=False)
    created_at = Column(String(40), nullable=False)


# KAVAL ACCOUNT RECOVERY

class EmailVerification(Base):
    __tablename__ = "email_verifications"

    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    email = Column(String(128), nullable=False)
    verified_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)


class AccountRecoveryToken(Base):
    __tablename__ = "account_recovery_tokens"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    email = Column(String(128), nullable=False)
    purpose = Column(String(32), nullable=False)
    token_hash = Column(String(64), unique=True, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    used_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)


class AccountRecoveryAttempt(Base):
    __tablename__ = "account_recovery_attempts"

    id = Column(Integer, primary_key=True)
    identifier_hash = Column(String(64), nullable=False, index=True)
    ip_address = Column(String(64), nullable=False, index=True)
    purpose = Column(String(32), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, index=True)
