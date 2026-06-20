from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_privileged_db as get_db  # admin: cross-tenant
from app.deps import get_current_admin
from app.models import AdminUser
from app.schemas import PlanOut
from app import services

router = APIRouter(prefix="/plans", tags=["plans"])


@router.get("", response_model=list[PlanOut])
def list_plans(
    db: Session = Depends(get_db),
    _: AdminUser = Depends(get_current_admin),
) -> list[PlanOut]:
    return services.list_plans_with_stats(db)
