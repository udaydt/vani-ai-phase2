"""Business logic: the credit ledger and account/plan queries.

The ledger is the source of truth for credits. Every change to a balance goes
through ``post_credit_transaction``, which:
  * locks the account row (``FOR UPDATE`` on Postgres; a no-op on SQLite),
  * computes the new running balance,
  * refuses to go negative,
  * writes an immutable ``CreditTransaction`` with ``balance_after`` recorded,
  * updates the denormalized ``account.credit_balance``.
Callers commit the surrounding transaction.
"""
from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import (
    Account,
    AccountStatus,
    Call,
    CallStatus,
    CreditKind,
    CreditTransaction,
    Invoice,
    Plan,
)
from app.schemas import (
    AccountDetail,
    AccountListItem,
    CreditsOut,
    CreditTransactionOut,
    InvoiceOut,
    OverviewStats,
    PlanOut,
)


class LedgerError(Exception):
    """Raised when a credit operation is invalid (e.g. insufficient balance)."""


# --------------------------------------------------------------------------- #
# Credit ledger
# --------------------------------------------------------------------------- #

def _normalize_amount(kind: str, amount: int) -> int:
    """Force the sign to match the transaction kind."""
    magnitude = abs(amount)
    if kind in CreditKind.NEGATIVE:
        return -magnitude
    if kind in CreditKind.POSITIVE:
        return magnitude
    # adjustment keeps the caller's sign
    return amount


def post_credit_transaction(
    db: Session,
    account: Account,
    *,
    kind: str,
    amount: int,
    reason: str = "",
    admin_id: str | None = None,
    idempotency_key: str | None = None,
    reference: str | None = None,
) -> CreditTransaction:
    if kind not in CreditKind.ALL:
        raise LedgerError(f"Unknown credit kind: {kind}")

    if idempotency_key:
        existing = db.scalar(
            select(CreditTransaction).where(
                CreditTransaction.idempotency_key == idempotency_key
            )
        )
        if existing:
            return existing

    amount = _normalize_amount(kind, amount)
    if amount == 0:
        raise LedgerError("Amount must be non-zero")

    locked = db.scalar(
        select(Account).where(Account.id == account.id).with_for_update()
    )
    if locked is None:
        raise LedgerError("Account not found")

    new_balance = locked.credit_balance + amount
    if new_balance < 0:
        raise LedgerError("Insufficient credit balance")

    txn = CreditTransaction(
        account_id=locked.id,
        kind=kind,
        amount=amount,
        balance_after=new_balance,
        reason=reason,
        reference=reference,
        created_by_admin_id=admin_id,
        idempotency_key=idempotency_key,
    )
    locked.credit_balance = new_balance
    db.add(txn)
    db.flush()
    return txn


def get_credits(db: Session, account_id: str) -> CreditsOut | None:
    account = db.get(Account, account_id)
    if account is None:
        return None
    txns = db.scalars(
        select(CreditTransaction)
        .where(CreditTransaction.account_id == account_id)
        .order_by(CreditTransaction.created_at.desc())
    ).all()
    return CreditsOut(
        balance=account.credit_balance,
        transactions=[CreditTransactionOut.model_validate(t) for t in txns],
    )


# --------------------------------------------------------------------------- #
# Assemblers (ORM -> response schema)
# --------------------------------------------------------------------------- #

def _account_payload(acc: Account) -> dict:
    return {
        "id": acc.id,
        "company": acc.company,
        "name": acc.owner_name,
        "email": acc.email,
        "status": acc.status,
        "agents": acc.agents_count,
        "minutes_used": acc.minutes_used,
        "minutes_included": acc.minutes_included,
        "credits": acc.credit_balance,
        "joined_at": acc.joined_at,
        "renews_at": acc.renews_at,
        "plan": acc.plan.name if acc.plan else acc.plan_id,
        "plan_code": acc.plan_id,
        "spend": acc.lifetime_spend_cents / 100,
        "mrr": acc.monthly_value_cents / 100,
    }


def account_to_list_item(acc: Account) -> AccountListItem:
    return AccountListItem.model_validate(_account_payload(acc))


def account_to_detail(db: Session, acc: Account) -> AccountDetail:
    usage_pct = (
        min(round(acc.minutes_used / acc.minutes_included * 100), 100)
        if acc.minutes_included
        else 0
    )
    txns = db.scalars(
        select(CreditTransaction)
        .where(CreditTransaction.account_id == acc.id)
        .order_by(CreditTransaction.created_at.desc())
        .limit(50)
    ).all()
    invoices = db.scalars(
        select(Invoice)
        .where(Invoice.account_id == acc.id)
        .order_by(Invoice.issued_at.desc())
    ).all()

    payload = _account_payload(acc)
    payload.update(
        usage_pct=usage_pct,
        transactions=[CreditTransactionOut.model_validate(t) for t in txns],
        invoices=[
            InvoiceOut.model_validate(
                {
                    "id": i.id,
                    "number": i.number,
                    "amount": i.amount_cents / 100,
                    "status": i.status,
                    "period_label": i.period_label,
                    "issued_at": i.issued_at,
                }
            )
            for i in invoices
        ],
    )
    return AccountDetail.model_validate(payload)


# --------------------------------------------------------------------------- #
# Account queries / mutations
# --------------------------------------------------------------------------- #

def list_accounts(
    db: Session,
    *,
    status: str | None = None,
    q: str | None = None,
    page: int = 1,
    page_size: int = 25,
) -> tuple[list[AccountListItem], int]:
    filters = []
    if status and status.lower() != "all":
        filters.append(Account.status == status.lower())
    if q:
        like = f"%{q.lower()}%"
        filters.append(
            func.lower(Account.company).like(like)
            | func.lower(Account.email).like(like)
            | func.lower(Account.owner_name).like(like)
        )

    total = db.scalar(select(func.count()).select_from(Account).where(*filters)) or 0
    rows = db.scalars(
        select(Account)
        .where(*filters)
        .order_by(Account.company)
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return [account_to_list_item(a) for a in rows], total


def set_account_status(db: Session, account: Account, status: str) -> Account:
    if status not in AccountStatus.ALL:
        raise LedgerError(f"Unknown status: {status}")
    account.status = status
    db.flush()
    return account


def change_account_plan(db: Session, account: Account, plan: Plan) -> Account:
    account.plan_id = plan.id
    account.minutes_included = plan.minutes_included
    # Free plan has no recurring value; otherwise adopt the plan's default.
    if plan.default_monthly_value_cents or plan.id != "enterprise":
        account.monthly_value_cents = plan.default_monthly_value_cents
    db.flush()
    return account


# --------------------------------------------------------------------------- #
# Plans + overview stats
# --------------------------------------------------------------------------- #

def list_plans_with_stats(db: Session) -> list[PlanOut]:
    plans = db.scalars(select(Plan).order_by(Plan.sort_order)).all()

    sub_counts = dict(
        db.execute(
            select(Account.plan_id, func.count()).group_by(Account.plan_id)
        ).all()
    )
    mrr_by_plan = dict(
        db.execute(
            select(Account.plan_id, func.sum(Account.monthly_value_cents))
            .where(Account.status == AccountStatus.ACTIVE)
            .group_by(Account.plan_id)
        ).all()
    )

    out: list[PlanOut] = []
    for p in plans:
        out.append(
            PlanOut.model_validate(
                {
                    "id": p.id,
                    "name": p.name,
                    "price_label": p.price_label,
                    "price_note": p.price_note,
                    "minutes_label": p.minutes_label,
                    "features": p.features or [],
                    "is_popular": p.is_popular,
                    "subscribers": int(sub_counts.get(p.id, 0)),
                    "mrr": (mrr_by_plan.get(p.id) or 0) / 100,
                }
            )
        )
    return out


def overview_stats(db: Session) -> OverviewStats:
    by_status = dict(
        db.execute(
            select(Account.status, func.count()).group_by(Account.status)
        ).all()
    )
    total_mrr_cents = (
        db.scalar(
            select(func.sum(Account.monthly_value_cents)).where(
                Account.status == AccountStatus.ACTIVE
            )
        )
        or 0
    )
    credits_outstanding = db.scalar(select(func.sum(Account.credit_balance))) or 0

    total_calls = db.scalar(select(func.count()).select_from(Call)) or 0
    active_calls = db.scalar(
        select(func.count()).select_from(Call).where(
            Call.status.in_(
                (CallStatus.QUEUED, CallStatus.DIALING, CallStatus.RINGING, CallStatus.IN_PROGRESS)
            )
        )
    ) or 0
    total_minutes = db.scalar(select(func.sum(Account.minutes_used))) or 0
    credits_consumed = -(
        db.scalar(select(func.sum(CreditTransaction.amount)).where(CreditTransaction.amount < 0)) or 0
    )

    return OverviewStats.model_validate(
        {
            "total_accounts": sum(by_status.values()),
            "active_accounts": by_status.get(AccountStatus.ACTIVE, 0),
            "trial_accounts": by_status.get(AccountStatus.TRIAL, 0),
            "suspended_accounts": by_status.get(AccountStatus.SUSPENDED, 0),
            "total_mrr": total_mrr_cents / 100,
            "credits_outstanding": int(credits_outstanding),
            "total_calls": int(total_calls),
            "active_calls": int(active_calls),
            "total_minutes": int(total_minutes),
            "credits_consumed": int(credits_consumed),
        }
    )
