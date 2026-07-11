"""In-process power dialer (Phase 4).

A single asyncio loop (started in the FastAPI lifespan) that, each tick, advances
every running campaign: reconciles in-flight calls, respects the concurrency cap,
calling-hours window and retry backoff, then places new calls via
``calls.place_call``. DNC is enforced at ingestion time.

This is the local-dev engine. For production scale it would be replaced by a
Redis/Arq queue with dedicated dialer workers (Phase 10) — the campaign state
machine here is the same logic those workers would run.
"""
from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import func, select

from app import abuse
from app import billing
from app import calls as calls_svc
from app import dnc
from app.core import locks
from app.core.config import settings
from app.core.database import SessionLocal
from app.core.livekit import livekit_configured
from app.models import (
    Account,
    Agent,
    Call,
    CallerId,
    CallMode,
    CallStatus,
    Campaign,
    CampaignStatus,
    Contact,
    ContactStatus,
)

logger = logging.getLogger("phino.dialer")

TICK_SECONDS = 5
# Only one instance may dial at a time (else replicas double-dial). A Redis lock
# enforces this across a horizontally-scaled deployment; no-op on a single instance.
DIALER_LOCK = "phino:dialer:lock"
_ACTIVE_CONTACT = (ContactStatus.PENDING, ContactStatus.QUEUED, ContactStatus.DIALING)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _within_calling_hours(c: Campaign) -> bool:
    try:
        tz = ZoneInfo(c.timezone or "Asia/Kolkata")
    except Exception:
        tz = ZoneInfo("Asia/Kolkata")
    hour = datetime.now(tz).hour
    start, end = c.quiet_start_hour, c.quiet_end_hour
    if start == end:
        return True                      # 24h calling
    if start < end:
        return start <= hour < end
    return hour >= start or hour < end   # overnight window


def _reconcile(db, campaign: Campaign, contact: Contact) -> None:
    """Resolve a DIALING contact whose call has reached a terminal state."""
    call = db.get(Call, contact.last_call_id) if contact.last_call_id else None
    if call is None:
        contact.status = ContactStatus.PENDING
        return
    if call.status not in CallStatus.TERMINAL:
        return  # still in flight
    answered = call.answered_at is not None or call.status == CallStatus.COMPLETED
    if answered:
        contact.status = ContactStatus.DONE
        campaign.connected += 1
    elif contact.attempts < campaign.max_attempts:
        contact.status = ContactStatus.PENDING
        contact.next_attempt_at = _now() + timedelta(minutes=campaign.retry_minutes)
    else:
        contact.status = ContactStatus.FAILED
        campaign.failed += 1


def _maybe_complete(db, campaign: Campaign) -> None:
    active = db.scalar(
        select(func.count()).select_from(Contact).where(
            Contact.campaign_id == campaign.id, Contact.status.in_(_ACTIVE_CONTACT)
        )
    ) or 0
    if active == 0:
        campaign.status = CampaignStatus.COMPLETED
        campaign.completed_at = _now()
        db.commit()


async def _process_campaign(db, campaign: Campaign) -> None:
    now = _now()

    # Scheduled -> running once the time arrives.
    if campaign.status == CampaignStatus.SCHEDULED:
        if campaign.scheduled_at and campaign.scheduled_at > now:
            return
        campaign.status = CampaignStatus.RUNNING
        campaign.started_at = campaign.started_at or now
        db.commit()

    # Reconcile in-flight calls first (frees up concurrency slots).
    for contact in db.scalars(
        select(Contact).where(
            Contact.campaign_id == campaign.id, Contact.status == ContactStatus.DIALING
        )
    ).all():
        _reconcile(db, campaign, contact)
    db.commit()

    if not _within_calling_hours(campaign):
        return

    in_flight = db.scalar(
        select(func.count()).select_from(Contact).where(
            Contact.campaign_id == campaign.id, Contact.status == ContactStatus.DIALING
        )
    ) or 0
    available = campaign.concurrency - in_flight
    if available <= 0:
        return

    pending = db.scalars(
        select(Contact)
        .where(
            Contact.campaign_id == campaign.id,
            Contact.status == ContactStatus.PENDING,
            (Contact.next_attempt_at.is_(None)) | (Contact.next_attempt_at <= now),
        )
        .order_by(Contact.created_at.asc())
        .limit(available)
    ).all()
    if not pending:
        _maybe_complete(db, campaign)
        return

    if not (livekit_configured() and settings.livekit_outbound_trunk_id):
        logger.warning("dialer: LiveKit/trunk not configured; skipping campaign %s", campaign.id)
        return

    agent = db.get(Agent, campaign.agent_id)
    account = db.get(Account, campaign.account_id)
    if agent is None or account is None:
        return

    # Zero-balance gate — stop dialing until the workspace tops up.
    if not billing.has_credits(account):
        logger.warning("dialer: account %s out of credits; pausing campaign %s", account.id, campaign.id)
        return

    # Resolve the "from" caller id (explicit on the campaign, else first active).
    from_number, caller_id_id = "", campaign.caller_id_id
    if caller_id_id:
        cid = db.get(CallerId, caller_id_id)
        from_number = cid.e164 if cid else ""
    else:
        cid = db.scalar(
            select(CallerId)
            .where(CallerId.account_id == account.id, CallerId.status == "active")
            .order_by(CallerId.created_at.asc()).limit(1)
        )
        if cid:
            from_number, caller_id_id = cid.e164, cid.id

    for contact in pending:
        # Compliance: honor DNC at dial time (a number may have been added after import).
        if dnc.is_suppressed(db, account.id, contact.e164):
            contact.status = ContactStatus.SUPPRESSED
            db.commit()
            continue

        # Abuse controls: skip disallowed countries, stop the tick on account caps.
        ok, reason, code = abuse.dial_allowed(db, account, contact.e164)
        if not ok:
            if code == abuse.COUNTRY:
                contact.status = ContactStatus.SUPPRESSED
                db.commit()
                logger.warning("dialer: suppressed %s (%s)", contact.e164, reason)
                continue
            logger.warning("dialer: pausing campaign %s (%s)", campaign.id, reason)
            break

        first_attempt = contact.attempts == 0
        contact.status = ContactStatus.DIALING
        contact.attempts += 1
        db.commit()  # claim the contact before dialing (no double-dial next tick)

        call = await calls_svc.place_call(
            db, account=account, agent=agent, to_number=contact.e164,
            from_number=from_number, caller_id_id=caller_id_id, mode=CallMode.CAMPAIGN,
        )
        contact.last_call_id = call.id
        if first_attempt:
            campaign.dialed += 1
        # An immediate dial failure is terminal — resolve it now.
        if call.status in CallStatus.TERMINAL:
            _reconcile(db, campaign, contact)
        db.commit()


async def _tick() -> None:
    # Skip this tick if another instance currently holds the dialer lock.
    if not locks.acquire(DIALER_LOCK):
        return
    with SessionLocal() as db:
        campaigns = db.scalars(
            select(Campaign).where(
                Campaign.status.in_([CampaignStatus.RUNNING, CampaignStatus.SCHEDULED])
            )
        ).all()
        for campaign in campaigns:
            try:
                await _process_campaign(db, campaign)
            except Exception:  # noqa: BLE001 — never let one campaign kill the loop
                logger.exception("dialer error on campaign %s", campaign.id)
                db.rollback()


async def _loop() -> None:
    logger.info("dialer loop started (tick=%ss)", TICK_SECONDS)
    while True:
        try:
            await _tick()
        except Exception:  # noqa: BLE001
            logger.exception("dialer tick failed")
        await asyncio.sleep(TICK_SECONDS)


_task: asyncio.Task | None = None


def start_dialer() -> None:
    global _task
    if _task is None or _task.done():
        _task = asyncio.create_task(_loop())


async def stop_dialer() -> None:
    global _task
    if _task is not None:
        _task.cancel()
        _task = None
