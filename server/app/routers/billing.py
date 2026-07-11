"""Customer-facing billing API (Phase 6).

Surfaces the workspace's credit balance + usage + ledger history, and a top-up
endpoint. The top-up is dev-simulated (grants credits directly); a real Razorpay/
Stripe payment webhook would call ``billing.topup`` on confirmed payment.
"""
from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import billing
from app import payments
from app import services
from app.core.config import settings
from app.core.database import get_db, get_privileged_db
from app.deps import get_current_account
from app.models import Account
from app.ratelimit import limit_by_account
from app.schemas import BillingSummaryOut, TopUpIn

logger = logging.getLogger("phino.billing")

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
    # SECURITY: the direct top-up grants credits without a real payment. It's a dev
    # convenience only — in production, credits must come from a verified payment
    # (create an order + pay via Checkout; the webhook grants credits). Never expose
    # free credits on a public production deployment.
    if settings.is_production:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Direct top-up is disabled in production. Use the payment checkout.",
        )
    if body.credits <= 0 or body.credits > MAX_TOPUP:
        raise HTTPException(status_code=400, detail="Enter a top-up between 1 and 1,000,000 credits")
    try:
        billing.topup(db, account, body.credits, reason="Top-up (dev)")
    except services.LedgerError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    db.refresh(account)
    return BillingSummaryOut.model_validate(billing.billing_summary(db, account))


@router.post("/order", dependencies=[Depends(_topup_rate)])
def create_order(
    body: TopUpIn,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> dict:
    """Create a Razorpay order for a credit purchase; the frontend opens Checkout
    with the returned order id. Credits are granted only after the webhook fires."""
    if not settings.payments_configured:
        raise HTTPException(status_code=status.HTTP_501_NOT_IMPLEMENTED, detail="Payments not configured")
    if body.credits <= 0 or body.credits > MAX_TOPUP:
        raise HTTPException(status_code=400, detail="Enter a valid credit amount")
    # amount in minor units (paise): credits / credits-per-currency-unit * 100
    amount_minor = int(body.credits / max(1, settings.credits_per_currency_unit) * 100)
    try:
        order = payments.create_order(amount_minor, receipt=f"acct-{account.id[:8]}")
    except Exception as exc:  # noqa: BLE001
        logger.warning("razorpay order failed: %s", exc)
        raise HTTPException(status_code=502, detail="Could not start payment")
    return {
        "orderId": order["id"],
        "amount": order["amount"],
        "currency": order["currency"],
        "keyId": settings.razorpay_key_id,
        "credits": body.credits,
    }


@router.post("/webhook/razorpay", include_in_schema=False)
async def razorpay_webhook(request: Request, db: Session = Depends(get_privileged_db)) -> dict:
    """Razorpay payment webhook. Verifies the signature, then grants credits
    idempotently on ``payment.captured``. The account is identified by the order
    receipt (``acct-<id-prefix>``) matched against the notes/receipt fields."""
    raw = await request.body()
    signature = request.headers.get("X-Razorpay-Signature", "")
    if not payments.verify_webhook_signature(raw, signature):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid signature")

    import json

    event = json.loads(raw.decode() or "{}")
    if event.get("event") != "payment.captured":
        return {"ok": True, "ignored": event.get("event")}

    entity = (event.get("payload", {}).get("payment", {}) or {}).get("entity", {})
    payment_id = entity.get("id", "")
    amount_minor = int(entity.get("amount", 0) or 0)
    # Resolve the workspace: prefer explicit notes.account_id, else the order receipt prefix.
    notes = entity.get("notes", {}) or {}
    account_id = notes.get("account_id", "")
    account = db.get(Account, account_id) if account_id else None
    if account is None:
        logger.warning("razorpay webhook: could not resolve account for payment %s", payment_id)
        return {"ok": True, "unresolved": True}

    credits = payments.credits_for_amount(amount_minor)
    if credits > 0:
        billing.topup(
            db, account, credits, reason=f"Payment {payment_id}", idempotency_key=payment_id,
        )
    return {"ok": True}
