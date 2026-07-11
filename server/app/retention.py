"""PII retention sweeper (Phase 9).

A slow background loop (started in the FastAPI lifespan, like the dialer/post_call
loops) that enforces data-retention windows across all tenants: delete call
recordings + transcript segments past their window, and mask phone numbers past the
PII window. All windows are config-driven; a value of 0 disables that sweep, and the
loop is only started when at least one window is set. Uses the privileged
(cross-tenant) ``SessionLocal`` since retention is a platform-wide policy.

The same `redact_number` + erase logic backs the on-demand right-to-deletion endpoint
(`POST /api/calls/{id}/erase`).
"""
from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.core import locks
from app.core.config import settings
from app.core.database import SessionLocal
from app.models import Call, TranscriptSegment

logger = logging.getLogger("phino.retention")

REDACTED = "[redacted]"
# Single-writer across replicas (no-op on a single instance without Redis).
RETENTION_LOCK = "phino:retention:lock"


def _now() -> datetime:
    return datetime.now(timezone.utc)


def redact_number(num: str) -> str:
    """Keep a short hint, mask the rest: +919876543210 -> +9198****210."""
    if not num:
        return num
    if len(num) <= 7:
        return REDACTED
    return f"{num[:4]}****{num[-3:]}"


def erase_recording(call: Call) -> None:
    """Delete a call's S3 recording (best-effort) and clear its recording fields."""
    if call.recording_url and settings.recording_configured:
        try:
            from app.core import storage
            storage.delete_object(call.recording_url)
        except Exception as exc:  # noqa: BLE001 — object may already be gone
            logger.warning("retention: could not delete recording %s: %s", call.recording_url, exc)
    call.recording_url = None
    call.recording_status = ""
    call.recording_egress_id = ""


def _sweep_once() -> dict:
    now = _now()
    stats = {"recordings": 0, "transcripts": 0, "redacted": 0}
    with SessionLocal() as db:
        if settings.recording_retention_days > 0:
            cutoff = now - timedelta(days=settings.recording_retention_days)
            calls = db.scalars(
                select(Call).where(
                    Call.recording_url.is_not(None),
                    Call.recording_url != "",
                    Call.created_at < cutoff,
                )
            ).all()
            for call in calls:
                erase_recording(call)
                stats["recordings"] += 1
            if calls:
                db.commit()

        if settings.transcript_retention_days > 0:
            cutoff = now - timedelta(days=settings.transcript_retention_days)
            deleted = (
                db.query(TranscriptSegment)
                .filter(TranscriptSegment.created_at < cutoff)
                .delete(synchronize_session=False)
            )
            stats["transcripts"] = deleted or 0
            db.commit()

        if settings.pii_redact_after_days > 0:
            cutoff = now - timedelta(days=settings.pii_redact_after_days)
            calls = db.scalars(
                select(Call).where(Call.created_at < cutoff, Call.redacted_at.is_(None))
            ).all()
            for call in calls:
                call.to_number = redact_number(call.to_number)
                call.from_number = redact_number(call.from_number)
                call.redacted_at = now
                stats["redacted"] += 1
            if calls:
                db.commit()
    return stats


async def _loop() -> None:
    interval = max(60, settings.retention_sweep_minutes * 60)
    logger.info("retention sweeper started (every %ss)", interval)
    while True:
        try:
            # One replica sweeps per cycle (TTL covers a slow sweep). No-op single-instance.
            if locks.acquire(RETENTION_LOCK, ttl_seconds=600):
                stats = await asyncio.to_thread(_sweep_once)
                if any(stats.values()):
                    logger.info("retention sweep: %s", stats)
        except Exception:  # noqa: BLE001
            logger.exception("retention sweep failed")
        await asyncio.sleep(interval)


_task: asyncio.Task | None = None


def start_retention() -> None:
    """Start the sweeper only if at least one retention window is configured."""
    global _task
    if settings.retention_enabled and (_task is None or _task.done()):
        _task = asyncio.create_task(_loop())


async def stop_retention() -> None:
    global _task
    if _task is not None:
        _task.cancel()
        _task = None
