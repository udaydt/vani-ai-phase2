"""Do-Not-Call (DNC) helpers — dial-time suppression + opt-out capture (Phase 9).

Previously DNC was applied only at CSV ingest (app/campaigns.py), so a number added
to the list after import, or a one-off test call, wasn't blocked. These helpers let
every dial path (test call, power dialer, and place_call itself) honor the
per-workspace DNC list at dial time, and let the post-call runner auto-add a number
when the caller asks to opt out.
"""
from __future__ import annotations

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.campaigns import normalize_e164
from app.models import Contact, ContactStatus, DncEntry


def is_suppressed(db: Session, account_id: str, e164: str) -> bool:
    """True if an exact-match DNC entry exists for this workspace + E.164 number."""
    if not e164:
        return False
    return db.scalar(
        select(DncEntry.id)
        .where(DncEntry.account_id == account_id, DncEntry.e164 == e164)
        .limit(1)
    ) is not None


def suppress(db: Session, account_id: str, raw_number: str, reason: str = "") -> DncEntry | None:
    """Add a number to the workspace DNC list (idempotent) and suppress its pending
    contacts. Returns the entry (existing or new), or None if the number is invalid.
    Caller commits.
    """
    e164 = normalize_e164(raw_number)
    if not e164:
        return None
    existing = db.scalar(
        select(DncEntry).where(DncEntry.account_id == account_id, DncEntry.e164 == e164)
    )
    if existing:
        return existing
    entry = DncEntry(account_id=account_id, e164=e164, reason=(reason or "")[:160])
    db.add(entry)
    db.execute(
        update(Contact)
        .where(
            Contact.account_id == account_id,
            Contact.e164 == e164,
            Contact.status == ContactStatus.PENDING,
        )
        .values(status=ContactStatus.SUPPRESSED)
    )
    return entry
