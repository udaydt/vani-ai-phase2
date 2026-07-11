"""Billing & metering (Phase 6).

Credits are the prepaid unit (1 credit = 1 billable minute of AI calling). Calls
are gated on balance before dialing and metered on completion: billed minutes are
debited from the workspace's balance through the immutable ledger (services.py),
and the per-call dollar cost is recorded for display.

Telephony split (decision #6): we meter the platform/AI minutes here; for BYO-trunk
calls the carrier bills the customer for telephony separately, so the credit charge
is the same AI-minute rate either way.
"""
from __future__ import annotations

import math
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app import services
from app.core.config import settings
from app.models import Account, Call, CreditKind, CreditTransaction


def has_credits(account: Account) -> bool:
    """True when the workspace can afford to start at least one billed minute."""
    return account.credit_balance >= settings.min_balance_credits


def _billed_minutes(call: Call) -> int:
    """Billable minutes — only answered calls bill, rounded up, minimum 1."""
    if call.answered_at is None or (call.duration_seconds or 0) <= 0:
        return 0
    return max(1, math.ceil(call.duration_seconds / 60))


def meter_call(db: Session, call: Call) -> None:
    """Charge a completed call: set cost, debit credits via the ledger, bump usage.

    Idempotent — the ledger debit carries a per-call idempotency key, so repeated
    calls (e.g. a status re-transition) never double-charge.
    """
    minutes = _billed_minutes(call)
    if minutes <= 0:
        return
    account = db.get(Account, call.account_id)
    if account is None:
        return

    # Fully idempotent: if this call already produced a debit, do nothing.
    idem = f"call-debit-{call.id}"
    if db.scalar(select(CreditTransaction.id).where(CreditTransaction.idempotency_key == idem)):
        return

    credits = minutes * settings.credits_per_minute
    call.cost_cents = minutes * settings.cents_per_minute
    account.minutes_used = (account.minutes_used or 0) + minutes

    try:
        services.post_credit_transaction(
            db, account, kind=CreditKind.DEBIT, amount=credits,
            reason=f"Call {call.id[:8]} · {minutes} min", reference=call.id, idempotency_key=idem,
        )
    except services.LedgerError:
        # Balance was drained by concurrent calls — debit whatever remains (never negative).
        remaining = account.credit_balance
        if remaining > 0:
            services.post_credit_transaction(
                db, account, kind=CreditKind.DEBIT, amount=remaining,
                reason=f"Call {call.id[:8]} · {minutes} min (partial)", reference=call.id,
                idempotency_key=idem,
            )


def topup(
    db: Session,
    account: Account,
    credits: int,
    reason: str = "Top-up",
    idempotency_key: str | None = None,
) -> CreditTransaction | None:
    """Grant purchased credits. A real payment webhook passes the payment id as the
    idempotency key so a re-delivered webhook never double-credits."""
    if credits <= 0:
        raise services.LedgerError("Top-up amount must be positive")
    if idempotency_key and db.scalar(
        select(CreditTransaction).where(CreditTransaction.idempotency_key == idempotency_key)
    ):
        return None  # already processed this payment
    txn = services.post_credit_transaction(
        db, account, kind=CreditKind.PURCHASE, amount=credits, reason=reason,
        idempotency_key=idempotency_key,
    )
    db.commit()
    return txn


def billing_summary(db: Session, account: Account) -> dict:
    txns = db.scalars(
        select(CreditTransaction)
        .where(CreditTransaction.account_id == account.id)
        .order_by(CreditTransaction.created_at.desc())
        .limit(20)
    ).all()
    spent = -sum(t.amount for t in txns if t.amount < 0)  # rough, last-20 window
    return {
        "balance": account.credit_balance,
        "plan": account.plan.name if account.plan else account.plan_id,
        "plan_code": account.plan_id,
        "status": account.status,
        "minutes_used": account.minutes_used,
        "minutes_included": account.minutes_included,
        "credits_per_minute": settings.credits_per_minute,
        "cents_per_minute": settings.cents_per_minute,
        "low_balance": not has_credits(account),
        "recent_debits": spent,
        "payments_enabled": settings.payments_configured,
        "dev_topup_enabled": not settings.is_production,
        "transactions": [
            {
                "id": t.id,
                "kind": t.kind,
                "amount": t.amount,
                "balance_after": t.balance_after,
                "reason": t.reason,
                "created_at": t.created_at,
            }
            for t in txns
        ],
    }
