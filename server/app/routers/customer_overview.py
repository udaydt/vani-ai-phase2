"""Customer dashboard overview: real per-workspace KPIs for the home page."""
from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app import services
from app.core.database import get_db
from app.deps import get_current_account
from app.models import Account
from app.schemas import CustomerOverviewOut

router = APIRouter(prefix="/overview", tags=["overview"])


@router.get("", response_model=CustomerOverviewOut)
def get_customer_overview(
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> CustomerOverviewOut:
    return services.customer_overview(db, account.id)
