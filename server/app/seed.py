"""Create tables and seed demo data (idempotent).

Run directly:  uv run python -m app.seed
Also invoked on startup when AUTO_SEED=true.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.migrate import run_migrations
from app.models import (
    Account,
    AccountStatus,
    AdminRole,
    AdminUser,
    CreditKind,
    Invoice,
    InvoiceStatus,
    Plan,
)
from app import services


def _dt(year: int, month: int, day: int) -> datetime:
    return datetime(year, month, day, tzinfo=timezone.utc)


PLANS = [
    dict(
        id="launch", name="Launch", price_label="$0", price_note="free forever",
        minutes_label="200 min", minutes_included=200, default_monthly_value_cents=0,
        is_popular=False, sort_order=0,
        features=["1 AI agent", "Playground access", "1 caller ID", "Email support"],
    ),
    dict(
        id="scale", name="Scale", price_label="$149", price_note="per month",
        minutes_label="10,000 min", minutes_included=10000, default_monthly_value_cents=14900,
        is_popular=True, sort_order=1,
        features=["Unlimited agents", "Bulk outreach", "Extractors", "5 caller IDs", "Priority support"],
    ),
    dict(
        id="enterprise", name="Enterprise", price_label="Custom", price_note="annual contract",
        minutes_label="Volume", minutes_included=250000, default_monthly_value_cents=0,
        is_popular=False, sort_order=2,
        features=["Volume pricing", "SSO & roles", "Compliance tooling", "99.9% SLA", "Success manager"],
    ),
]

# company, owner, email, plan, status, agents, minutes_used, monthly_value_cents,
# lifetime_spend_cents, initial_credits, joined, renews
ACCOUNTS = [
    ("BrightLoop", "Nidhi Kapoor", "nidhi@brightloop.io", "scale", "active", 6, 6420, 14900, 312000, 1248, _dt(2026, 1, 12), _dt(2026, 7, 12)),
    ("Finovate", "Marcus Lee", "marcus@finovate.co", "enterprise", "active", 14, 192400, 199900, 1180000, 18200, _dt(2025, 11, 3), _dt(2026, 11, 3)),
    ("MediCare Plus", "Priya Desai", "priya@medicare-plus.in", "launch", "trial", 2, 142, 0, 0, 50, _dt(2026, 6, 2), _dt(2026, 7, 2)),
    ("SwiftCollect", "Tom Becker", "tom@swiftcollect.eu", "scale", "active", 9, 8930, 14900, 524000, 412, _dt(2026, 2, 21), _dt(2026, 7, 21)),
    ("EdgeCart", "Sana Rahman", "sana@edgecart.com", "launch", "suspended", 1, 198, 0, 0, 0, _dt(2026, 5, 28), _dt(2026, 6, 28)),
    ("TeleReach", "David Okoro", "david@telereach.africa", "enterprise", "active", 21, 311200, 349900, 1845000, 42100, _dt(2025, 9, 14), _dt(2026, 9, 14)),
    ("Nexlify", "Aarav Sharma", "aarav@nexlify.io", "scale", "active", 4, 3110, 14900, 149000, 760, _dt(2026, 3, 8), _dt(2026, 7, 8)),
    ("Quotient", "Elena Cruz", "elena@quotient.app", "scale", "active", 7, 9210, 14900, 298000, 90, _dt(2026, 1, 30), _dt(2026, 7, 30)),
    ("HealthFirst", "Ravi Menon", "ravi@healthfirst.care", "enterprise", "active", 18, 142800, 159900, 980000, 12400, _dt(2025, 12, 1), _dt(2026, 12, 1)),
    ("PayPilot", "Grace Wong", "grace@paypilot.co", "scale", "trial", 3, 1840, 14900, 0, 200, _dt(2026, 5, 19), _dt(2026, 6, 19)),
    ("LoanLeaf", "Omar Haddad", "omar@loanleaf.io", "launch", "active", 1, 156, 0, 0, 30, _dt(2026, 4, 11), _dt(2026, 7, 11)),
    ("VoltDesk", "Mia Andersen", "mia@voltdesk.com", "scale", "active", 5, 7050, 14900, 447000, 540, _dt(2026, 2, 4), _dt(2026, 7, 4)),
]


def _seed_plans(db: Session) -> None:
    if db.scalar(select(Plan).limit(1)):
        return
    for p in PLANS:
        db.add(Plan(**p))
    db.flush()


def _seed_admin(db: Session) -> None:
    if db.scalar(select(AdminUser).where(AdminUser.email == settings.seed_admin_email.lower())):
        return
    db.add(
        AdminUser(
            name=settings.seed_admin_name,
            email=settings.seed_admin_email.lower(),
            password_hash=hash_password(settings.seed_admin_password),
            role=AdminRole.OWNER,
            is_active=True,
        )
    )
    db.flush()


def _seed_accounts(db: Session) -> None:
    if db.scalar(select(Account).limit(1)):
        return

    plans = {p.id: p for p in db.scalars(select(Plan)).all()}
    inv_seq = 1000

    for (company, owner, email, plan_id, status, agents, minutes_used,
         monthly_cents, spend_cents, init_credits, joined, renews) in ACCOUNTS:
        plan = plans[plan_id]
        account = Account(
            company=company,
            owner_name=owner,
            email=email.lower(),
            status=status,
            plan_id=plan_id,
            agents_count=agents,
            minutes_used=minutes_used,
            minutes_included=plan.minutes_included,
            monthly_value_cents=monthly_cents,
            lifetime_spend_cents=spend_cents,
            credit_balance=0,
            joined_at=joined,
            renews_at=renews,
            trial_ends_at=renews if status == AccountStatus.TRIAL else None,
        )
        db.add(account)
        db.flush()  # assign account.id

        # Build the balance through the ledger so history is real.
        if init_credits > 0:
            services.post_credit_transaction(
                db, account, kind=CreditKind.GRANT, amount=init_credits,
                reason="Welcome credits", reference="seed",
            )
            # a little usage so balances look lived-in
            if minutes_used > 100 and init_credits > 100:
                services.post_credit_transaction(
                    db, account, kind=CreditKind.DEBIT, amount=int(init_credits * 0.18),
                    reason="Call usage", reference="seed",
                )

        # A couple of paid invoices for non-trial paying accounts.
        if monthly_cents > 0 and status == AccountStatus.ACTIVE:
            for n in range(3):
                inv_seq += 1
                db.add(
                    Invoice(
                        account_id=account.id,
                        number=f"INV-2026-{inv_seq}",
                        amount_cents=monthly_cents,
                        status=InvoiceStatus.PAID,
                        period_label=(renews - timedelta(days=30 * (n + 1))).strftime("%b %Y"),
                        issued_at=renews - timedelta(days=30 * (n + 1)),
                    )
                )

    db.flush()


def seed(db: Session) -> None:
    _seed_plans(db)
    _seed_admin(db)
    _seed_accounts(db)
    db.commit()


def init_db(force_seed: bool = False) -> None:
    """Run migrations to head, then seed when empty (or when forced)."""
    run_migrations()
    if not (settings.auto_seed or force_seed):
        return
    with SessionLocal() as db:
        seed(db)


if __name__ == "__main__":
    init_db(force_seed=True)
    print("[ok] Database initialized and seeded.")
