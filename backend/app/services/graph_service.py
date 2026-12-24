from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session
from ..models import Complaint, ComplaintIndicator, DigitalIndicator, Evidence


def build_relationship_graph(
    db: Session,
    *,
    search: str = "",
    indicator_type: Optional[str] = None,
    origin_filter: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Build an intelligence relationship graph between authorized complaints,
    digital/payment indicators, and evidence references.
    Clearly distinguishes observed vs ai_inferred edges.
    """
    complaints = db.query(Complaint).order_by(Complaint.created_at.desc()).all()
    links = (
        db.query(ComplaintIndicator, DigitalIndicator)
        .join(DigitalIndicator, DigitalIndicator.id == ComplaintIndicator.indicator_id)
        .all()
    )
    evidences = db.query(Evidence).all()

    nodes: Dict[str, Dict[str, Any]] = {}
    edges: List[Dict[str, Any]] = []
    indicator_counts: Dict[int, int] = {}
    complaint_by_id = {c.id: c for c in complaints}

    for ci, ind in links:
        indicator_counts[ind.id] = indicator_counts.get(ind.id, 0) + 1

    q = search.strip().lower()

    for c in complaints:
        if q and q not in c.complaint_ref.lower() and q not in c.raw_text.lower() and q not in c.fraud_category.lower():
            continue
        nid = f"complaint-{c.id}"
        nodes[nid] = {
            "id": nid,
            "kind": "complaint",
            "label": c.complaint_ref,
            "status": c.status,
            "priority": c.review_priority,
            "fraud_category": c.fraud_category,
            "created_at": c.created_at.isoformat() if c.created_at else None,
        }

    for ci, ind in links:
        if indicator_type and ind.indicator_type.lower() != indicator_type.lower():
            continue
        if origin_filter and ci.origin != origin_filter:
            continue
        comp_nid = f"complaint-{ci.complaint_id}"
        if q and comp_nid not in nodes and q not in ind.value.lower():
            continue
        if comp_nid not in nodes:
            c = complaint_by_id.get(ci.complaint_id)
            if c:
                nodes[comp_nid] = {
                    "id": comp_nid,
                    "kind": "complaint",
                    "label": c.complaint_ref,
                    "status": c.status,
                    "priority": c.review_priority,
                    "fraud_category": c.fraud_category,
                    "created_at": c.created_at.isoformat() if c.created_at else None,
                }

        ind_nid = f"indicator-{ind.id}"
        if ind_nid not in nodes:
            nodes[ind_nid] = {
                "id": ind_nid,
                "kind": "indicator",
                "indicator_type": ind.indicator_type,
                "label": ind.value,
                "connected_count": indicator_counts.get(ind.id, 1),
                "is_repeated": indicator_counts.get(ind.id, 1) > 1,
                "is_blacklisted": ind.is_blacklisted,
            }
        edges.append(
            {
                "id": f"edge-ci-{ci.id}",
                "source": comp_nid,
                "target": ind_nid,
                "relationship": ci.origin,  # observed | ai_inferred
                "label": "Observed" if ci.origin == "observed" else "AI-Inferred",
                "animated": ci.origin == "ai_inferred",
            }
        )

    for ev in evidences:
        comp_nid = f"complaint-{ev.complaint_id}"
        if comp_nid not in nodes:
            continue
        ev_nid = f"evidence-{ev.id}"
        nodes[ev_nid] = {
            "id": ev_nid,
            "kind": "evidence",
            "label": ev.reference_number,
            "filename": ev.filename,
            "created_at": ev.created_at.isoformat() if ev.created_at else None,
        }
        edges.append(
            {
                "id": f"edge-ev-{ev.id}",
                "source": comp_nid,
                "target": ev_nid,
                "relationship": "observed",
                "label": "Evidence Attached",
                "animated": False,
            }
        )

    repeated = [
        n for n in nodes.values() if n["kind"] == "indicator" and n.get("is_repeated")
    ]
    return {
        "nodes": list(nodes.values()),
        "edges": edges,
        "summary": {
            "total_nodes": len(nodes),
            "total_edges": len(edges),
            "repeated_indicators": len(repeated),
        },
    }
