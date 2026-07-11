"""Call helpers: the state machine, event log, and ORM -> response assembly.

Status transitions are driven from three places — the dial endpoint (queued ->
dialing), LiveKit webhooks (ringing/answered/ended in prod), and the agent worker
reporting over the internal API (answered/ended in local dev). All of them funnel
through ``apply_status`` so timestamps + the event audit stay consistent.
"""
from __future__ import annotations

import json
import secrets
from datetime import datetime, timezone

from livekit import api as lk
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.livekit import (
    livekit_api,
    recording_configured,
    start_call_recording,
)
from app.models import (
    Account,
    Agent,
    Call,
    CallEvent,
    CallMode,
    CallStatus,
    Extractor,
    ExtractorResult,
    TranscriptSegment,
)
from app.schemas import (
    CallDetail,
    CallEventOut,
    CallListItem,
    CapturedDataOut,
    TranscriptSegmentOut,
)

# Worker agents register under this name; the dispatch + token request it.
AGENT_NAME = "phino-agent"


def _now() -> datetime:
    return datetime.now(timezone.utc)


def record_event(
    db: Session,
    call: Call,
    *,
    kind: str,
    status: str = "",
    detail: str = "",
    data: dict | None = None,
) -> CallEvent:
    event = CallEvent(
        account_id=call.account_id,
        call_id=call.id,
        kind=kind,
        status=status,
        detail=detail,
        data=data or {},
    )
    db.add(event)
    return event


def apply_status(
    db: Session,
    call: Call,
    status: str,
    *,
    detail: str = "",
    ended_reason: str | None = None,
    answered: bool = False,
) -> Call:
    """Transition a call to ``status`` (no-op once terminal) + log the event."""
    if call.status in CallStatus.TERMINAL:
        return call
    if status not in CallStatus.ALL:
        raise ValueError(f"Unknown call status: {status}")

    now = _now()
    if status == CallStatus.DIALING and call.started_at is None:
        call.started_at = now
    if (answered or status == CallStatus.IN_PROGRESS) and call.answered_at is None:
        call.answered_at = now

    if status in CallStatus.TERMINAL:
        call.ended_at = now
        if ended_reason:
            call.ended_reason = ended_reason
        # Bill from answer when answered, else from dial-out. SQLite returns naive
        # datetimes for tz-aware columns, so normalize before subtracting.
        anchor = call.answered_at or call.started_at
        if anchor is not None:
            if anchor.tzinfo is None:
                anchor = anchor.replace(tzinfo=timezone.utc)
            call.duration_seconds = max(0, int((now - anchor).total_seconds()))

    call.status = status
    record_event(db, call, kind="status", status=status, detail=detail)

    # Meter the call once it ends (answered calls debit credits via the ledger).
    if status in CallStatus.TERMINAL:
        from app import billing  # local import avoids any import cycle
        billing.meter_call(db, call)
    return call


def add_transcript(
    db: Session, call: Call, *, role: str, text: str, is_final: bool, start_ms: int
) -> TranscriptSegment:
    seg = TranscriptSegment(
        account_id=call.account_id,
        call_id=call.id,
        role="user" if role == "user" else "agent",
        text=text,
        is_final=is_final,
        start_ms=start_ms,
    )
    db.add(seg)
    return seg


# --- assemblers ---------------------------------------------------------- #

def call_to_list_item(call: Call, agent_name: str = "") -> CallListItem:
    return CallListItem.model_validate(
        {
            "id": call.id,
            "direction": call.direction,
            "mode": call.mode,
            "status": call.status,
            "to_number": call.to_number,
            "from_number": call.from_number,
            "agent_id": call.agent_id,
            "agent_name": agent_name,
            "duration_seconds": call.duration_seconds,
            "ended_reason": call.ended_reason,
            "sentiment": call.sentiment,
            "disposition": call.disposition,
            "cost": call.cost_cents / 100,
            "recording_status": call.recording_status,
            "recording_url": call.recording_url,
            "consent_disclosed": call.consent_disclosed,
            "redacted_at": call.redacted_at,
            "started_at": call.started_at,
            "ended_at": call.ended_at,
            "created_at": call.created_at,
        }
    )


# --- placing an outbound call (shared by the test endpoint + the dialer) - #

async def place_call(
    db: Session,
    *,
    account: Account,
    agent: Agent,
    to_number: str,
    from_number: str = "",
    caller_id_id: str | None = None,
    mode: str = CallMode.TEST,
) -> Call:
    """Create a Call, dispatch the agent into a room, dial out over the Vobiz
    trunk, and (when storage is configured) start recording. Returns the Call.

    On any LiveKit/SIP failure the call is marked failed with the error captured.
    Mirrors the race-safe commit ordering used by the dial endpoint.
    """
    from app import dnc  # local import avoids an import cycle (dnc -> campaigns)

    # Compliance: honor the workspace DNC list at dial time (last-line defense; the
    # test endpoint + dialer also pre-check). A suppressed number is recorded as a
    # canceled, never-dialed call for auditability.
    if dnc.is_suppressed(db, account.id, to_number):
        call = Call(
            account_id=account.id, agent_id=agent.id, caller_id_id=caller_id_id,
            mode=mode, status=CallStatus.QUEUED, to_number=to_number, from_number=from_number,
        )
        db.add(call)
        db.flush()
        record_event(db, call, kind="status", status=CallStatus.QUEUED, detail="Call created")
        apply_status(
            db, call, CallStatus.CANCELED,
            detail="Suppressed: number on Do-Not-Call list", ended_reason="dnc-suppressed",
        )
        db.commit()
        db.refresh(call)
        return call

    # Compliance: a recorded call discloses recording when the agent has disclosure text.
    will_disclose = bool((agent.draft_config or {}).get("recording_disclosure")) and recording_configured()
    call = Call(
        account_id=account.id,
        agent_id=agent.id,
        caller_id_id=caller_id_id,
        mode=mode,
        status=CallStatus.QUEUED,
        to_number=to_number,
        from_number=from_number,
        livekit_trunk_id=settings.livekit_outbound_trunk_id,
        room_name=f"call-{secrets.token_hex(5)}",
        consent_disclosed=will_disclose,
    )
    db.add(call)
    db.flush()  # assign call.id before the first event
    record_event(db, call, kind="status", status=CallStatus.QUEUED, detail="Call created")
    db.commit()
    db.refresh(call)

    metadata = json.dumps(
        {
            "agentId": agent.id,
            "accountId": account.id,
            "callId": call.id,
            "mode": "outbound",
            "toNumber": to_number,
            "fromNumber": from_number,
        }
    )

    try:
        async with livekit_api() as client:
            await client.agent_dispatch.create_dispatch(
                lk.CreateAgentDispatchRequest(
                    agent_name=AGENT_NAME, room=call.room_name, metadata=metadata
                )
            )
            participant = await client.sip.create_sip_participant(
                lk.CreateSIPParticipantRequest(
                    sip_trunk_id=settings.livekit_outbound_trunk_id,
                    sip_call_to=to_number,
                    sip_number=from_number or None,
                    room_name=call.room_name,
                    participant_identity=f"sip-{call.id[:8]}",
                    participant_name=to_number,
                    wait_until_answered=False,
                    play_dialtone=False,
                    krisp_enabled=True,
                )
            )
            call.sip_participant_id = participant.participant_id or ""
            call.sip_call_id = participant.sip_call_id or ""
            apply_status(db, call, CallStatus.DIALING, detail="Dialing via Vobiz trunk")
            record_event(
                db, call, kind="system", detail="SIP participant created",
                data={"participantId": call.sip_participant_id, "sipCallId": call.sip_call_id},
            )
            db.commit()  # commit 'dialing' before the slower egress call (race-safe)

            if recording_configured():
                try:
                    egress_id = await start_call_recording(
                        client, room_name=call.room_name, call_id=call.id
                    )
                    db.refresh(call)
                    call.recording_egress_id = egress_id
                    call.recording_status = "recording"
                    record_event(db, call, kind="system", detail="Recording started",
                                 data={"egressId": egress_id})
                    db.commit()
                except Exception as exc:  # noqa: BLE001 — recording is best-effort
                    db.rollback()
                    db.refresh(call)
                    record_event(db, call, kind="error", detail=f"recording start failed: {exc}"[:300])
                    db.commit()
    except Exception as exc:  # noqa: BLE001 — surface any LiveKit/SIP failure
        db.rollback()
        db.refresh(call)
        apply_status(db, call, CallStatus.FAILED, detail="Dial failed", ended_reason="dial-error")
        call.error = str(exc)[:2000]
        record_event(db, call, kind="error", status=CallStatus.FAILED, detail=str(exc)[:500])
        db.commit()

    db.refresh(call)
    return call


# --- assemblers ---------------------------------------------------------- #


def call_to_detail(db: Session, call: Call, agent_name: str = "") -> CallDetail:
    base = call_to_list_item(call, agent_name).model_dump(by_alias=False)
    events = db.scalars(
        select(CallEvent)
        .where(CallEvent.call_id == call.id)
        .order_by(CallEvent.created_at.asc())
    ).all()
    segments = db.scalars(
        select(TranscriptSegment)
        .where(TranscriptSegment.call_id == call.id)
        .order_by(TranscriptSegment.start_ms.asc(), TranscriptSegment.created_at.asc())
    ).all()
    results = db.execute(
        select(ExtractorResult, Extractor.name)
        .join(Extractor, Extractor.id == ExtractorResult.extractor_id)
        .where(ExtractorResult.call_id == call.id)
        .order_by(ExtractorResult.created_at.asc())
    ).all()
    base.update(
        room_name=call.room_name,
        sip_participant_id=call.sip_participant_id,
        error=call.error,
        summary=call.summary,
        events=[CallEventOut.model_validate(e) for e in events],
        transcript=[TranscriptSegmentOut.model_validate(s) for s in segments],
        captured=[
            CapturedDataOut.model_validate(
                {
                    "extractor_id": r.extractor_id,
                    "extractor_name": name,
                    "data": r.data,
                    "created_at": r.created_at,
                }
            )
            for r, name in results
        ],
    )
    return CallDetail.model_validate(base)
