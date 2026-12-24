from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import User
from ..security import get_current_user
from ..services.graph_service import build_relationship_graph

router = APIRouter(prefix="/api/graph", tags=["Relationship Graph"])


@router.get("")
def get_graph(
    q: str = "",
    indicator_type: str = "",
    origin: str = "",
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return build_relationship_graph(
        db,
        search=q,
        indicator_type=indicator_type or None,
        origin_filter=origin or None,
    )
