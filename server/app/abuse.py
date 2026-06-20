"""Outbound-call abuse controls (Phase 9).

Destination-country allowlist, a per-account concurrent-call cap, and a rolling
24-hour dial cap. Shared by the test-call endpoint (which raises) and the power
dialer (which skips/suppresses), so both honor the same limits.

All limits are config-driven ([core/config.py]); a value of 0 / empty disables
that particular check.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import Account, Call, CallStatus

_ACTIVE = (CallStatus.QUEUED, CallStatus.DIALING, CallStatus.RINGING, CallStatus.IN_PROGRESS)

# Result codes from dial_allowed (so callers can branch without string-matching).
OK = ""
COUNTRY = "country"
CONCURRENCY = "concurrency"
DAILY = "daily"


def country_allowed(e164: str) -> bool:
    allow = settings.dialable_country_list
    if not allow:
        return True
    num = e164[1:] if e164.startswith("+") else e164
    return any(num.startswith(code) for code in allow)


def active_call_count(db: Session, account_id: str) -> int:
    return db.scalar(
        select(func.count()).select_from(Call).where(
            Call.account_id == account_id, Call.status.in_(_ACTIVE)
        )
    ) or 0


def calls_last_24h(db: Session, account_id: str) -> int:
    since = datetime.now(timezone.utc) - timedelta(hours=24)
    return db.scalar(
        select(func.count()).select_from(Call).where(
            Call.account_id == account_id, Call.created_at >= since
        )
    ) or 0


def dial_allowed(db: Session, account: Account, to_number: str) -> tuple[bool, str, str]:
    """Return (allowed, reason, code). code is one of OK/COUNTRY/CONCURRENCY/DAILY."""
    if not country_allowed(to_number):
        return False, "Destination country is not enabled for dialing", COUNTRY

    cap = settings.max_concurrent_calls_per_account
    if cap and active_call_count(db, account.id) >= cap:
        return False, f"Too many concurrent calls (max {cap})", CONCURRENCY

    daily = settings.daily_call_cap_per_account
    if daily and calls_last_24h(db, account.id) >= daily:
        return False, f"Daily call cap reached (max {daily} in 24h)", DAILY

    return True, "", OK
