"""Campaign helpers: phone normalization, CSV ingestion, and ORM -> response.

India-first E.164 normalization (bare 10-digit numbers get +91). Ingestion
dedupes within a campaign and against the workspace DNC list.
"""
from __future__ import annotations

import re

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import (
    Account,
    Agent,
    CallerId,
    Campaign,
    Contact,
    ContactStatus,
    DncEntry,
)
from app.schemas import (
    CampaignDetail,
    CampaignOut,
    ContactIn,
    ContactOut,
    IngestResultOut,
)


def normalize_e164(raw: str) -> str | None:
    """Best-effort E.164 normalization, defaulting bare numbers to India (+91)."""
    if not raw:
        return None
    s = re.sub(r"[^\d+]", "", raw.strip())
    if s.startswith("+"):
        digits = s[1:]
        return f"+{digits}" if digits.isdigit() and 8 <= len(digits) <= 15 else None
    if not s.isdigit():
        return None
    if len(s) == 10:                       # 9876543210
        return f"+91{s}"
    if len(s) == 11 and s.startswith("0"):  # 09876543210
        return f"+91{s[1:]}"
    if len(s) == 12 and s.startswith("91"):  # 919876543210
        return f"+{s}"
    if 8 <= len(s) <= 15:                   # already a full international number
        return f"+{s}"
    return None


def _dialable_count(db: Session, campaign_id: str) -> int:
    return db.scalar(
        select(func.count())
        .select_from(Contact)
        .where(Contact.campaign_id == campaign_id, Contact.status != ContactStatus.SUPPRESSED)
    ) or 0


def ingest_contacts(
    db: Session, account: Account, campaign: Campaign, items: list[ContactIn]
) -> IngestResultOut:
    existing = set(
        db.scalars(select(Contact.e164).where(Contact.campaign_id == campaign.id)).all()
    )
    dnc = set(
        db.scalars(select(DncEntry.e164).where(DncEntry.account_id == account.id)).all()
    )
    added = duplicates = invalid = suppressed = 0
    seen: set[str] = set()

    for it in items:
        e164 = normalize_e164(it.phone)
        if not e164:
            invalid += 1
            continue
        if e164 in existing or e164 in seen:
            duplicates += 1
            continue
        seen.add(e164)
        is_dnc = e164 in dnc
        db.add(
            Contact(
                account_id=account.id,
                campaign_id=campaign.id,
                name=(it.name or "").strip()[:160],
                e164=e164,
                status=ContactStatus.SUPPRESSED if is_dnc else ContactStatus.PENDING,
                fields=it.fields or {},
            )
        )
        if is_dnc:
            suppressed += 1
        else:
            added += 1

    db.flush()
    total = _dialable_count(db, campaign.id)
    campaign.total_contacts = total
    db.commit()
    return IngestResultOut(
        added=added, duplicates=duplicates, invalid=invalid,
        suppressed=suppressed, total_contacts=total,
    )


# --- assemblers ---------------------------------------------------------- #

def _names(db: Session, campaign: Campaign) -> tuple[str | None, str, str]:
    agent_name = ""
    if campaign.agent_id:
        a = db.get(Agent, campaign.agent_id)
        agent_name = a.name if a else ""
    caller = ""
    if campaign.caller_id_id:
        c = db.get(CallerId, campaign.caller_id_id)
        caller = c.e164 if c else ""
    return campaign.agent_id, agent_name, caller


def campaign_payload(db: Session, c: Campaign) -> dict:
    agent_id, agent_name, caller = _names(db, c)
    return {
        "id": c.id,
        "name": c.name,
        "status": c.status,
        "agent_id": agent_id,
        "agent_name": agent_name,
        "caller_id": caller,
        "total_contacts": c.total_contacts,
        "dialed": c.dialed,
        "connected": c.connected,
        "failed": c.failed,
        "concurrency": c.concurrency,
        "max_attempts": c.max_attempts,
        "created_at": c.created_at,
        "started_at": c.started_at,
    }


def campaign_to_out(db: Session, c: Campaign) -> CampaignOut:
    return CampaignOut.model_validate(campaign_payload(db, c))


def contact_to_out(c: Contact) -> ContactOut:
    return ContactOut.model_validate(
        {
            "id": c.id,
            "name": c.name,
            "e164": c.e164,
            "status": c.status,
            "attempts": c.attempts,
            "last_call_id": c.last_call_id,
            "created_at": c.created_at,
        }
    )


def campaign_to_detail(db: Session, c: Campaign, contact_limit: int = 200) -> CampaignDetail:
    payload = campaign_payload(db, c)
    contacts = db.scalars(
        select(Contact)
        .where(Contact.campaign_id == c.id)
        .order_by(Contact.created_at.asc())
        .limit(contact_limit)
    ).all()
    payload.update(
        retry_minutes=c.retry_minutes,
        quiet_start_hour=c.quiet_start_hour,
        quiet_end_hour=c.quiet_end_hour,
        timezone=c.timezone,
        contacts=[contact_to_out(x) for x in contacts],
    )
    return CampaignDetail.model_validate(payload)
