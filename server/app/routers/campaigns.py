"""Customer-facing campaigns (Outreach) API — Phase 4 dialer.

Create a campaign, ingest a mapped CSV into contacts (E.164 normalized, deduped,
DNC-filtered), then start/pause/stop it. The in-process dialer (app/dialer.py)
power-dials running campaigns. Plus a per-workspace DNC suppression list.
"""
from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app import campaigns as camp_svc
from app.campaigns import normalize_e164
from app.core.config import settings
from app.core.database import get_db
from app.deps import get_current_account
from app.ratelimit import limit_by_account
from app.models import (
    Account,
    Agent,
    CallerId,
    Campaign,
    CampaignStatus,
    Contact,
    ContactStatus,
    DncEntry,
)
from app.schemas import (
    CampaignCreateIn,
    CampaignDetail,
    CampaignOut,
    ContactsIngestIn,
    DncEntryIn,
    DncEntryOut,
    IngestResultOut,
)

router = APIRouter(prefix="/campaigns", tags=["campaigns"])

_start_rate = limit_by_account("campaign_start", settings.account_action_rate_per_minute, 60)


def _owned(db: Session, account: Account, campaign_id: str) -> Campaign:
    c = db.get(Campaign, campaign_id)
    if c is None or c.account_id != account.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Campaign not found")
    return c


@router.get("", response_model=list[CampaignOut])
def list_campaigns(
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> list[CampaignOut]:
    rows = db.scalars(
        select(Campaign).where(Campaign.account_id == account.id).order_by(Campaign.created_at.desc())
    ).all()
    return [camp_svc.campaign_to_out(db, c) for c in rows]


@router.post("", response_model=CampaignOut, status_code=status.HTTP_201_CREATED)
def create_campaign(
    body: CampaignCreateIn,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> CampaignOut:
    agent = db.get(Agent, body.agent_id)
    if agent is None or agent.account_id != account.id:
        raise HTTPException(status_code=404, detail="Agent not found")
    if body.caller_id_id:
        caller = db.get(CallerId, body.caller_id_id)
        if caller is None or caller.account_id != account.id:
            raise HTTPException(status_code=404, detail="Caller ID not found")

    c = Campaign(
        account_id=account.id,
        name=body.name.strip() or "Untitled Outreach",
        agent_id=agent.id,
        caller_id_id=body.caller_id_id,
        status=CampaignStatus.DRAFT,
        concurrency=max(1, min(body.concurrency, 50)),
        max_attempts=max(1, min(body.max_attempts, 10)),
        retry_minutes=max(1, body.retry_minutes),
        quiet_start_hour=body.quiet_start_hour % 24,
        quiet_end_hour=body.quiet_end_hour % 24,
        scheduled_at=body.scheduled_at,
    )
    db.add(c)
    db.commit()
    db.refresh(c)
    return camp_svc.campaign_to_out(db, c)


@router.get("/{campaign_id}", response_model=CampaignDetail)
def get_campaign(
    campaign_id: str,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> CampaignDetail:
    c = _owned(db, account, campaign_id)
    return camp_svc.campaign_to_detail(db, c)


@router.post("/{campaign_id}/contacts", response_model=IngestResultOut)
def ingest_contacts(
    campaign_id: str,
    body: ContactsIngestIn,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> IngestResultOut:
    c = _owned(db, account, campaign_id)
    if c.status in (CampaignStatus.COMPLETED,):
        raise HTTPException(status_code=400, detail="Campaign is already completed")
    if len(body.contacts) > 50000:
        raise HTTPException(status_code=400, detail="Up to 50,000 contacts per upload")
    return camp_svc.ingest_contacts(db, account, c, body.contacts)


def _set_status(
    db: Session, account: Account, campaign_id: str, new_status: str
) -> CampaignOut:
    c = _owned(db, account, campaign_id)
    c.status = new_status
    if new_status == CampaignStatus.RUNNING and c.started_at is None:
        c.started_at = datetime.now(timezone.utc)
    if new_status == CampaignStatus.COMPLETED:
        c.completed_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(c)
    return camp_svc.campaign_to_out(db, c)


@router.post(
    "/{campaign_id}/start",
    response_model=CampaignOut,
    dependencies=[Depends(_start_rate)],
)
def start_campaign(
    campaign_id: str,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> CampaignOut:
    c = _owned(db, account, campaign_id)
    if c.agent_id is None:
        raise HTTPException(status_code=400, detail="Assign an agent before starting")
    pending = db.scalar(
        select(Contact.id).where(
            Contact.campaign_id == c.id, Contact.status == ContactStatus.PENDING
        ).limit(1)
    )
    if pending is None:
        raise HTTPException(status_code=400, detail="No pending contacts to dial")
    return _set_status(db, account, campaign_id, CampaignStatus.RUNNING)


@router.post("/{campaign_id}/pause", response_model=CampaignOut)
def pause_campaign(
    campaign_id: str,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> CampaignOut:
    return _set_status(db, account, campaign_id, CampaignStatus.PAUSED)


@router.post("/{campaign_id}/stop", response_model=CampaignOut)
def stop_campaign(
    campaign_id: str,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> CampaignOut:
    return _set_status(db, account, campaign_id, CampaignStatus.COMPLETED)


@router.delete("/{campaign_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_campaign(
    campaign_id: str,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> None:
    c = _owned(db, account, campaign_id)
    db.delete(c)
    db.commit()


# --------------------------------------------------------------------------- #
# DNC (do-not-call) suppression list
# --------------------------------------------------------------------------- #

dnc_router = APIRouter(prefix="/dnc", tags=["dnc"])


@dnc_router.get("", response_model=list[DncEntryOut])
def list_dnc(
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> list[DncEntryOut]:
    rows = db.scalars(
        select(DncEntry).where(DncEntry.account_id == account.id).order_by(DncEntry.created_at.desc())
    ).all()
    return [DncEntryOut.model_validate(r) for r in rows]


@dnc_router.post("", response_model=DncEntryOut, status_code=status.HTTP_201_CREATED)
def add_dnc(
    body: DncEntryIn,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> DncEntryOut:
    e164 = normalize_e164(body.e164)
    if not e164:
        raise HTTPException(status_code=400, detail="Invalid phone number")
    existing = db.scalar(
        select(DncEntry).where(DncEntry.account_id == account.id, DncEntry.e164 == e164)
    )
    if existing:
        return DncEntryOut.model_validate(existing)
    entry = DncEntry(account_id=account.id, e164=e164, reason=body.reason.strip()[:160])
    db.add(entry)
    # Suppress any not-yet-dialed contacts matching this number.
    db.execute(
        update(Contact)
        .where(
            Contact.account_id == account.id,
            Contact.e164 == e164,
            Contact.status == ContactStatus.PENDING,
        )
        .values(status=ContactStatus.SUPPRESSED)
    )
    db.commit()
    db.refresh(entry)
    return DncEntryOut.model_validate(entry)


@dnc_router.delete("/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_dnc(
    entry_id: str,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> None:
    entry = db.get(DncEntry, entry_id)
    if entry is None or entry.account_id != account.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Entry not found")
    db.delete(entry)
    db.commit()
