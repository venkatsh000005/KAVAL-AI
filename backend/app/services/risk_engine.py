from typing import Any, Dict, List
from sqlalchemy.orm import Session
from ..models import AppSetting, BlacklistRecord, Complaint, ComplaintIndicator, DigitalIndicator, RiskAssessment

DEFAULT_RISK_THRESHOLDS = {
    "low_max": 24,
    "medium_max": 49,
    "high_max": 74,
    "payment_weights": {
        "upi_present": 20,
        "payment_link": 25,
        "crypto_present": 30,
        "gift_card_present": 25,
        "bank_ref_present": 15,
        "blacklisted_payment": 40,
        "repeated_payment_indicator": 20,
    },
    "website_weights": {
        "url_present": 15,
        "multiple_domains": 15,
        "blacklisted_domain": 45,
        "repeated_domain": 25,
        "suspicious_tld_or_keyword": 20,
    },
    "priority_weights": {
        "payment_score_factor": 0.4,
        "website_score_factor": 0.35,
        "linked_complaints_bonus": 15,
        "loss_above_50k_bonus": 15,
        "evidence_present_bonus": 10,
    },
}

SUSPICIOUS_DOMAIN_KEYWORDS = ("verify", "kyc", "reward", "claim", "bonus", "secure-", "login-", "workdesk", "cash", "lend")


def get_risk_config(db: Session) -> Dict[str, Any]:
    row = db.query(AppSetting).filter(AppSetting.key == "risk_thresholds").first()
    if row and isinstance(row.value_json, dict):
        merged = {**DEFAULT_RISK_THRESHOLDS, **row.value_json}
        return merged
    return DEFAULT_RISK_THRESHOLDS


def score_to_level(score: float, cfg: Dict[str, Any]) -> str:
    if score <= cfg.get("low_max", 24):
        return "Low"
    if score <= cfg.get("medium_max", 49):
        return "Medium"
    if score <= cfg.get("high_max", 74):
        return "High"
    return "Critical"


def run_risk_assessments(db: Session, complaint: Complaint) -> List[RiskAssessment]:
    """
    Compute independent Payment Risk, Website Risk, and Complaint Review Priority.
    Scores represent review indicators only, never proof of criminal activity.
    """
    cfg = get_risk_config(db)
    pw = cfg["payment_weights"]
    ww = cfg["website_weights"]
    prw = cfg["priority_weights"]

    # Gather indicators & repetition counts
    links: List[ComplaintIndicator] = (
        db.query(ComplaintIndicator).filter(ComplaintIndicator.complaint_id == complaint.id).all()
    )
    ind_ids = [li.indicator_id for li in links]
    indicators = db.query(DigitalIndicator).filter(DigitalIndicator.id.in_(ind_ids)).all() if ind_ids else []

    repeat_counts: Dict[int, int] = {}
    for ind in indicators:
        cnt = (
            db.query(ComplaintIndicator.complaint_id)
            .filter(ComplaintIndicator.indicator_id == ind.id)
            .distinct()
            .count()
        )
        repeat_counts[ind.id] = cnt

    blacklist_vals = {
        (b.indicator_type.lower(), b.value.lower()) for b in db.query(BlacklistRecord).all()
    }

    # --- 1. Payment Risk ---
    pay_score = 0.0
    pay_flags: List[str] = []
    pay_evidence: List[str] = []
    pay_missing: List[str] = []

    pay_types = {"UPI ID", "Payment Link", "Bank Transfer Ref", "Bank IFSC", "QR Payment Ref", "Payment Gateway", "Crypto Address", "Gift Card Ref"}
    pay_inds = [i for i in indicators if i.indicator_type in pay_types]

    if not pay_inds:
        pay_missing.append("No payment identifiers extracted from complaint or evidence.")
    if any(i.indicator_type == "UPI ID" for i in pay_inds):
        pay_score += pw["upi_present"]
        pay_flags.append("UPI identifier present in complaint text")
    if any(i.indicator_type == "Payment Link" for i in pay_inds):
        pay_score += pw["payment_link"]
        pay_flags.append("Direct payment link / deep-link detected")
    if any(i.indicator_type == "Crypto Address" for i in pay_inds):
        pay_score += pw["crypto_present"]
        pay_flags.append("Cryptocurrency wallet address referenced")
    if any(i.indicator_type == "Gift Card Ref" for i in pay_inds):
        pay_score += pw["gift_card_present"]
        pay_flags.append("Gift card payment request referenced")
    if any(i.indicator_type in {"Bank Transfer Ref", "Bank IFSC"} for i in pay_inds):
        pay_score += pw["bank_ref_present"]
        pay_flags.append("Bank transfer / IFSC reference present")

    for i in pay_inds:
        pay_evidence.append(f"{i.indicator_type}: {i.value}")
        if i.is_blacklisted or (i.indicator_type.lower(), i.normalized_value.lower()) in blacklist_vals:
            pay_score += pw["blacklisted_payment"]
            pay_flags.append(f"Matched authorized blacklist: {i.value}")
        if repeat_counts.get(i.id, 1) > 1:
            pay_score += pw["repeated_payment_indicator"]
            pay_flags.append(f"Payment indicator '{i.value}' appears in {repeat_counts[i.id]} complaints")

    if complaint.reported_loss_amount is None:
        pay_missing.append("Reported financial loss amount not specified.")

    pay_score = min(100.0, pay_score)
    pay_level = score_to_level(pay_score, cfg)

    # --- 2. Website Risk ---
    web_score = 0.0
    web_flags: List[str] = []
    web_evidence: List[str] = []
    web_missing: List[str] = []

    web_inds = [i for i in indicators if i.indicator_type in {"URL", "Domain"}]
    domains = [i for i in indicators if i.indicator_type == "Domain"]
    if not web_inds:
        web_missing.append("No URLs or domains reported in complaint.")
    else:
        web_score += ww["url_present"]
        web_flags.append(f"{len(web_inds)} web URL/domain indicator(s) reported")
        if len(domains) > 1:
            web_score += ww["multiple_domains"]
            web_flags.append("Multiple distinct domains referenced")
        for d in domains:
            web_evidence.append(f"Domain: {d.value}")
            if d.is_blacklisted or ("domain", d.normalized_value.lower()) in blacklist_vals:
                web_score += ww["blacklisted_domain"]
                web_flags.append(f"Domain '{d.value}' matches authorized blacklist")
            if repeat_counts.get(d.id, 1) > 1:
                web_score += ww["repeated_domain"]
                web_flags.append(f"Domain '{d.value}' linked across {repeat_counts[d.id]} complaints")
            if any(k in d.normalized_value.lower() for k in SUSPICIOUS_DOMAIN_KEYWORDS):
                web_score += ww["suspicious_tld_or_keyword"]
                web_flags.append(f"Domain '{d.value}' contains high-review keyword pattern")

    web_score = min(100.0, web_score)
    web_level = score_to_level(web_score, cfg)

    # --- 3. Complaint Review Priority ---
    prio_score = pay_score * prw["payment_score_factor"] + web_score * prw["website_score_factor"]
    prio_flags: List[str] = []
    prio_evidence: List[str] = []
    prio_missing: List[str] = []

    linked_other = sum(1 for cid in repeat_counts.values() if cid > 1)
    if linked_other > 0:
        prio_score += prw["linked_complaints_bonus"]
        prio_flags.append(f"{linked_other} indicator(s) shared with other complaints")
    if (complaint.reported_loss_amount or 0) >= 50000:
        prio_score += prw["loss_above_50k_bonus"]
        prio_flags.append(f"Reported loss >= 50,000 ({complaint.reported_loss_amount})")
    if complaint.evidence_items:
        prio_score += prw["evidence_present_bonus"]
        prio_evidence.append(f"{len(complaint.evidence_items)} evidence item(s) attached")
    else:
        prio_missing.append("No supporting digital evidence files attached yet.")

    prio_score = min(100.0, round(prio_score, 1))
    prio_level = score_to_level(prio_score, cfg)

    # Replace previous unconfirmed assessments for this complaint
    db.query(RiskAssessment).filter(
        RiskAssessment.complaint_id == complaint.id,
        RiskAssessment.officer_confirmed.is_(False),
    ).delete()

    created: List[RiskAssessment] = []
    specs = [
        (
            "payment",
            round(pay_score, 1),
            pay_level,
            pay_flags,
            pay_evidence,
            pay_missing,
            "Review indicator based on extracted payment handles, repetition, and authorized blacklist matches. Not proof of criminal activity.",
        ),
        (
            "website",
            round(web_score, 1),
            web_level,
            web_flags,
            web_evidence,
            web_missing,
            "Review indicator based on reported domains/URLs, cross-complaint repetition, and authorized blacklist matches. Not proof of criminal activity.",
        ),
        (
            "priority",
            prio_score,
            prio_level,
            prio_flags,
            prio_evidence,
            prio_missing,
            "Triage priority indicator combining payment/website signals, cross-complaint links, and reported loss. Requires officer review.",
        ),
    ]

    for a_type, sc, lvl, flags, ev, miss, expl in specs:
        ra = RiskAssessment(
            complaint_id=complaint.id,
            assessment_type=a_type,
            score=sc,
            max_score=100.0,
            level=lvl,
            applicable_criteria_count=len(flags),
            red_flags_json=flags,
            supporting_evidence_json=ev,
            missing_info_json=miss,
            explanation=expl,
        )
        db.add(ra)
        created.append(ra)

    from ..notify3 import priority
    priority(db, complaint, prio_level)
    db.commit()
    for ra in created:
        db.refresh(ra)
    return created
