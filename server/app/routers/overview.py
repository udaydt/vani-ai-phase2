from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_privileged_db as get_db  # admin: cross-tenant
from app.deps import get_current_admin
from app.models import AdminUser
from app.schemas import MonthPoint, OverviewStats
from app import services

router = APIRouter(prefix="/overview", tags=["overview"])


@router.get("", response_model=OverviewStats)
def get_overview(
    db: Session = Depends(get_db),
    _: AdminUser = Depends(get_current_admin),
) -> OverviewStats:
    return services.overview_stats(db)


@router.get("/series", response_model=list[MonthPoint])
def get_overview_series(
    months: int = Query(default=6, ge=1, le=24),
    db: Session = Depends(get_db),
    _: AdminUser = Depends(get_current_admin),
) -> list[MonthPoint]:
    """Monthly platform history: paid-invoice revenue + call minutes."""
    return services.platform_month_series(db, months=months)
