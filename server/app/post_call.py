"""Post-call intelligence runner (Phase 5).

A background loop that picks up completed calls not yet analyzed and runs OpenAI
over the transcript to produce a summary + sentiment + disposition, then fills
each active attached extractor's schema into an ExtractorResult.

OpenAI calls are synchronous, so each call is processed in a worker thread (with
its own DB session) to keep the event loop free.
"""
from __future__ import annotations

import asyncio
import json
import logging
from datetime import datetime, timezone

from openai import OpenAI
from sqlalchemy import select

from app import dnc
from app.core import locks
from app.core.config import settings
from app.core.crypto import decrypt_secret
from app.core.database import SessionLocal
from app.models import (
    Call,
    CallStatus,
    Extractor,
    ExtractorResult,
    ExtractorStatus,
    ProviderConnection,
    TranscriptSegment,
)

logger = logging.getLogger("phino.postcall")

TICK_SECONDS = 8
BATCH = 5
# Single-writer across replicas (no-op on a single instance without Redis).
POSTCALL_LOCK = "phino:postcall:lock"
DISPOSITIONS = [
    "interested", "not_interested", "callback", "completed",
    "no_answer", "voicemail", "wrong_number", "do_not_call", "unknown",
]


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _openai_key(db, account_id: str) -> str | None:
    for c in db.scalars(
        select(ProviderConnection).where(
            ProviderConnection.account_id == account_id, ProviderConnection.provider == "openai"
        )
    ).all():
        try:
            return decrypt_secret(c.secret_encrypted)
        except Exception:  # noqa: BLE001
            pass
    return settings.openai_api_key or None


def _transcript_text(db, call_id: str) -> str:
    segs = db.scalars(
        select(TranscriptSegment)
        .where(TranscriptSegment.call_id == call_id)
        .order_by(TranscriptSegment.start_ms.asc(), TranscriptSegment.created_at.asc())
    ).all()
    lines = [
        f"{'Agent' if s.role == 'agent' else 'Caller'}: {s.text.strip()}"
        for s in segs if s.text and s.text.strip()
    ]
    return "\n".join(lines)


def _chat_json(client: OpenAI, system: str, prompt: str) -> dict:
    resp = client.chat.completions.create(
        model=settings.post_call_model,
        temperature=0,
        response_format={"type": "json_object"},
        messages=[{"role": "system", "content": system}, {"role": "user", "content": prompt}],
    )
    return json.loads(resp.choices[0].message.content or "{}")


def _analyze(client: OpenAI, transcript: str) -> dict:
    system = "You analyze outbound phone-call transcripts and return strict JSON only."
    prompt = (
        f"Transcript:\n{transcript}\n\n"
        "Return a JSON object with keys:\n"
        '- "summary": a one or two sentence summary of the call\n'
        '- "sentiment": one of "positive", "neutral", "negative"\n'
        f'- "disposition": one of {DISPOSITIONS}\n'
    )
    return _chat_json(client, system, prompt)


def _run_extractor(client: OpenAI, transcript: str, ex: Extractor) -> dict:
    field_lines = []
    keys = []
    for f in ex.fields or []:
        keys.append(f["key"])
        line = f'- "{f["key"]}" ({f.get("type", "string")}): {f.get("description", "")}'
        if f.get("type") == "enum" and f.get("options"):
            line += f' (one of: {", ".join(f["options"])})'
        field_lines.append(line)
    system = (
        "You extract structured data from a phone-call transcript and return strict "
        "JSON only. Use null for any field you cannot determine from the transcript."
    )
    prompt = (
        f"Transcript:\n{transcript}\n\n"
        "Extract these fields:\n" + "\n".join(field_lines) + "\n\n"
        f"Return a JSON object with exactly these keys: {keys}."
    )
    data = _chat_json(client, system, prompt)
    # Keep only declared keys.
    return {k: data.get(k) for k in keys}


def _process_call_sync(call_id: str) -> None:
    with SessionLocal() as db:
        call = db.get(Call, call_id)
        if call is None or call.processed_at is not None:
            return

        transcript = _transcript_text(db, call.id)
        if not transcript:
            call.disposition = "completed" if call.answered_at else "no_answer"
            call.processed_at = _now()
            db.commit()
            return

        key = _openai_key(db, call.account_id)
        if not key:
            logger.warning("no OpenAI key for account %s; marking call processed", call.account_id)
            call.processed_at = _now()
            db.commit()
            return

        client = OpenAI(api_key=key)
        try:
            analysis = _analyze(client, transcript)
            call.summary = str(analysis.get("summary", ""))[:2000]
            sentiment = str(analysis.get("sentiment", "")).lower()
            call.sentiment = sentiment if sentiment in ("positive", "neutral", "negative") else ""
            disposition = str(analysis.get("disposition", "")).lower()
            call.disposition = disposition if disposition in DISPOSITIONS else "unknown"
        except Exception as exc:  # noqa: BLE001
            logger.warning("analysis failed for call %s: %s", call.id, exc)

        if call.agent_id:
            extractors = db.scalars(
                select(Extractor).where(
                    Extractor.account_id == call.account_id,
                    Extractor.status == ExtractorStatus.ACTIVE,
                )
            ).all()
            for ex in extractors:
                if call.agent_id not in (ex.agent_ids or []) or not ex.fields:
                    continue
                try:
                    data = _run_extractor(client, transcript, ex)
                    db.add(
                        ExtractorResult(
                            account_id=call.account_id, call_id=call.id,
                            extractor_id=ex.id, data=data,
                        )
                    )
                except Exception as exc:  # noqa: BLE001
                    logger.warning("extractor %s failed for call %s: %s", ex.id, call.id, exc)

        # Compliance: caller opted out -> add to DNC + suppress their pending contacts.
        if call.disposition == "do_not_call" and call.to_number:
            dnc.suppress(db, call.account_id, call.to_number, reason="Caller opted out on call")

        call.processed_at = _now()
        db.commit()
        logger.info("processed call %s (sentiment=%s disposition=%s)", call.id, call.sentiment, call.disposition)


async def _tick() -> None:
    if not locks.acquire(POSTCALL_LOCK):
        return  # another replica is processing this batch
    with SessionLocal() as db:
        ids = db.scalars(
            select(Call.id)
            .where(Call.status == CallStatus.COMPLETED, Call.processed_at.is_(None))
            .order_by(Call.created_at.asc())
            .limit(BATCH)
        ).all()
    for call_id in ids:
        try:
            await asyncio.to_thread(_process_call_sync, call_id)
        except Exception:  # noqa: BLE001
            logger.exception("post-call processing failed for %s", call_id)


async def _loop() -> None:
    logger.info("post-call runner started (tick=%ss)", TICK_SECONDS)
    while True:
        try:
            await _tick()
        except Exception:  # noqa: BLE001
            logger.exception("post-call tick failed")
        await asyncio.sleep(TICK_SECONDS)


_task: asyncio.Task | None = None


def start_post_call() -> None:
    global _task
    if _task is None or _task.done():
        _task = asyncio.create_task(_loop())


async def stop_post_call() -> None:
    global _task
    if _task is not None:
        _task.cancel()
        _task = None
