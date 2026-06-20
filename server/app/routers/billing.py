"""Customer-facing billing API (Phase 6).

Surfaces the workspace's credit balance + usage + ledger history, and a top-up
endpoint. The top-up is dev-simulated (grants credits directly); a real Razorpay/
Stripe payment webhook would call ``billing.topup`` on confirmed payment.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app import billing
from app import services
from app.core.config import settings
from app.core.database import get_db
from app.deps import get_current_account
from app.models import Account
from app.ratelimit import limit_by_account
from app.schemas import BillingSummaryOut, TopUpIn

router = APIRouter(prefix="/billing", tags=["billing"])

MAX_TOPUP = 1_000_000

_topup_rate = limit_by_account("topup", settings.account_action_rate_per_minute, 60)


@router.get("/summary", response_model=BillingSummaryOut)
def summary(
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> BillingSummaryOut:
    return BillingSummaryOut.model_validate(billing.billing_summary(db, account))


@router.post("/topup", response_model=BillingSummaryOut, dependencies=[Depends(_topup_rate)])
def topup(
    body: TopUpIn,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> BillingSummaryOut:
    if body.credits <= 0 or body.credits > MAX_TOPUP:
        raise HTTPException(status_code=400, detail="Enter a top-up between 1 and 1,000,000 credits")
    try:
        billing.topup(db, account, body.credits, reason="Top-up (dev)")
    except services.LedgerError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    db.refresh(account)
    return BillingSummaryOut.model_validate(billing.billing_summary(db, account))
