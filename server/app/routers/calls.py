"""Customer-facing calls API (Phase 3 — outbound calling).

`POST /calls/test` places one outbound PSTN call: it dispatches the agent worker
into a fresh LiveKit room, then asks LiveKit SIP to dial the destination through
the Vobiz outbound trunk (presenting the chosen Caller ID as the "from").
`GET /calls` and `GET /calls/{id}` surface them in Conversations.
"""
from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from livekit import api as lk
from livekit.protocol.egress import EgressStatus
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import abuse
from app import billing
from app import calls as calls_svc
from app import dnc
from app.core.config import settings
from app.core.database import get_db
from app.core.livekit import (
    get_egress_info,
    livekit_api,
    livekit_configured,
    recording_configured,
    recording_filepath,
    stop_recording,
)
from app.core.storage import presign_get
from app.campaigns import normalize_e164
from app.deps import get_current_account, get_current_user
from app.models import Account, Agent, Call, CallerId, CallMode, CallStatus, TranscriptSegment, User
from app.ratelimit import limit_by_account
from app.schemas import (
    CallDetail,
    CallListItem,
    MonitorTokenIn,
    MonitorTokenOut,
    TestCallIn,
    TransferIn,
)

# Statuses for a call that is still live (monitorable / transferable).
_ACTIVE_STATUSES = (
    CallStatus.QUEUED, CallStatus.DIALING, CallStatus.RINGING, CallStatus.IN_PROGRESS,
)

router = APIRouter(prefix="/calls", tags=["calls"])

# Per-workspace throttle on the dial action (defense against runaway dialing).
_dial_rate = limit_by_account("calls", settings.account_action_rate_per_minute, 60)


def _owned_call(db: Session, account: Account, call_id: str) -> Call:
    call = db.get(Call, call_id)
    if call is None or call.account_id != account.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Call not found")
    return call


def _agent_names(db: Session, account_id: str) -> dict[str, str]:
    rows = db.execute(
        select(Agent.id, Agent.name).where(Agent.account_id == account_id)
    ).all()
    return {r[0]: r[1] for r in rows}


@router.get("", response_model=list[CallListItem])
def list_calls(
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> list[CallListItem]:
    rows = db.scalars(
        select(Call)
        .where(Call.account_id == account.id)
        .order_by(Call.created_at.desc())
        .limit(200)
    ).all()
    names = _agent_names(db, account.id)
    return [calls_svc.call_to_list_item(c, names.get(c.agent_id or "", "")) for c in rows]


@router.get("/active", response_model=list[CallListItem])
def list_active_calls(
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> list[CallListItem]:
    """Live calls — the realtime monitor feed."""
    rows = db.scalars(
        select(Call)
        .where(Call.account_id == account.id, Call.status.in_(_ACTIVE_STATUSES))
        .order_by(Call.created_at.desc())
    ).all()
    names = _agent_names(db, account.id)
    return [calls_svc.call_to_list_item(c, names.get(c.agent_id or "", "")) for c in rows]


@router.get("/{call_id}", response_model=CallDetail)
def get_call(
    call_id: str,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> CallDetail:
    call = _owned_call(db, account, call_id)
    agent_name = ""
    if call.agent_id:
        agent = db.get(Agent, call.agent_id)
        agent_name = agent.name if agent else ""
    return calls_svc.call_to_detail(db, call, agent_name)


@router.post(
    "/test",
    response_model=CallDetail,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(_dial_rate)],
)
async def test_call(
    body: TestCallIn,
    user: User = Depends(get_current_user),
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> CallDetail:
    if not livekit_configured():
        raise HTTPException(status_code=503, detail="LiveKit is not configured on the server")
    if not settings.livekit_outbound_trunk_id:
        raise HTTPException(
            status_code=503,
            detail="Outbound trunk not provisioned. Run: python -m app.provision_trunk",
        )

    if not billing.has_credits(account):
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail="Insufficient credits. Top up to make calls.",
        )

    agent = db.get(Agent, body.agent_id)
    if agent is None or agent.account_id != account.id:
        raise HTTPException(status_code=404, detail="Agent not found")

    to_number = body.to_number.strip().replace(" ", "")
    if not to_number.startswith("+") or not to_number[1:].isdigit():
        raise HTTPException(status_code=400, detail="Number must be E.164, e.g. +919876543210")

    # Compliance: never dial a number on the workspace Do-Not-Call list.
    if dnc.is_suppressed(db, account.id, to_number):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This number is on your Do-Not-Call list.",
        )

    # Abuse controls: destination allowlist + concurrency / daily caps.
    ok, reason, code = abuse.dial_allowed(db, account, to_number)
    if not ok:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST
            if code == abuse.COUNTRY
            else status.HTTP_429_TOO_MANY_REQUESTS,
            detail=reason,
        )

    # Resolve the "from" Caller ID (explicit, else the workspace's first one).
    caller: CallerId | None = None
    if body.caller_id_id:
        caller = db.get(CallerId, body.caller_id_id)
        if caller is None or caller.account_id != account.id:
            raise HTTPException(status_code=404, detail="Caller ID not found")
    else:
        caller = db.scalar(
            select(CallerId)
            .where(CallerId.account_id == account.id, CallerId.status == "active")
            .order_by(CallerId.created_at.asc())
            .limit(1)
        )
    from_number = caller.e164 if caller else ""

    call = await calls_svc.place_call(
        db,
        account=account,
        agent=agent,
        to_number=to_number,
        from_number=from_number,
        caller_id_id=caller.id if caller else None,
        mode=CallMode.TEST,
    )
    return calls_svc.call_to_detail(db, call, agent.name)


@router.post("/{call_id}/hangup", response_model=CallDetail)
async def hangup_call(
    call_id: str,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> CallDetail:
    call = _owned_call(db, account, call_id)
    agent_name = ""
    if call.agent_id:
        agent = db.get(Agent, call.agent_id)
        agent_name = agent.name if agent else ""

    if call.status in CallStatus.TERMINAL:
        return calls_svc.call_to_detail(db, call, agent_name)

    if call.room_name and livekit_configured():
        try:
            async with livekit_api() as client:
                if call.recording_egress_id:
                    try:
                        await stop_recording(client, call.recording_egress_id)
                    except Exception:  # noqa: BLE001 — egress may already be stopping
                        pass
                await client.room.delete_room(lk.DeleteRoomRequest(room=call.room_name))
        except Exception as exc:  # noqa: BLE001
            calls_svc.record_event(db, call, kind="error", detail=f"hangup: {exc}"[:500])

    calls_svc.apply_status(
        db, call, CallStatus.CANCELED, detail="Ended by user", ended_reason="hung-up"
    )
    db.commit()
    db.refresh(call)
    return calls_svc.call_to_detail(db, call, agent_name)


@router.post("/{call_id}/erase", response_model=CallDetail)
def erase_call(
    call_id: str,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> CallDetail:
    """Right-to-deletion: delete this call's recording + transcript and mask its
    phone numbers. The call row + metering stay intact; only PII is removed."""
    from app.retention import erase_recording, redact_number

    call = _owned_call(db, account, call_id)
    agent_name = ""
    if call.agent_id:
        agent = db.get(Agent, call.agent_id)
        agent_name = agent.name if agent else ""

    erase_recording(call)
    db.query(TranscriptSegment).filter(TranscriptSegment.call_id == call.id).delete(
        synchronize_session=False
    )
    call.to_number = redact_number(call.to_number)
    call.from_number = redact_number(call.from_number)
    call.redacted_at = datetime.now(timezone.utc)
    calls_svc.record_event(db, call, kind="system", detail="PII erased (right-to-deletion)")
    db.commit()
    db.refresh(call)
    return calls_svc.call_to_detail(db, call, agent_name)


@router.post("/{call_id}/monitor-token", response_model=MonitorTokenOut)
def monitor_token(
    call_id: str,
    body: MonitorTokenIn,
    user: User = Depends(get_current_user),
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> MonitorTokenOut:
    """Mint a LiveKit token to join a live call's room — listen-in (hidden,
    subscribe-only) or take over (publish mic / barge-in)."""
    if not livekit_configured():
        raise HTTPException(status_code=503, detail="LiveKit is not configured")
    call = _owned_call(db, account, call_id)
    if call.status not in _ACTIVE_STATUSES or not call.room_name:
        raise HTTPException(status_code=400, detail="Call is not live")

    takeover = body.mode == "takeover"
    grants = lk.VideoGrants(
        room_join=True,
        room=call.room_name,
        can_subscribe=True,
        can_publish=takeover,        # supervisor can speak only when taking over
        can_publish_data=True,
        hidden=not takeover,         # invisible to the callee/agent while listening
    )
    token = (
        lk.AccessToken(settings.livekit_api_key, settings.livekit_api_secret)
        .with_identity(f"sup-{user.id[:8]}")
        .with_name(f"{user.name} (supervisor)")
        .with_grants(grants)
        .to_jwt()
    )
    calls_svc.record_event(
        db, call, kind="system",
        detail="Supervisor took over" if takeover else "Supervisor listening in",
    )
    db.commit()
    return MonitorTokenOut(url=settings.livekit_url, token=token, room=call.room_name, mode=body.mode)


@router.post("/{call_id}/transfer", response_model=CallDetail)
async def transfer_call(
    call_id: str,
    body: TransferIn,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> CallDetail:
    """Warm-transfer the live call's SIP leg to a human number (SIP REFER)."""
    if not livekit_configured():
        raise HTTPException(status_code=503, detail="LiveKit is not configured")
    call = _owned_call(db, account, call_id)
    agent_name = ""
    if call.agent_id:
        agent = db.get(Agent, call.agent_id)
        agent_name = agent.name if agent else ""
    if call.status not in _ACTIVE_STATUSES:
        raise HTTPException(status_code=400, detail="Call is not live")

    to_number = normalize_e164(body.to_number)
    if not to_number:
        raise HTTPException(status_code=400, detail="Enter a valid phone number to transfer to")

    try:
        async with livekit_api() as client:
            await client.sip.transfer_sip_participant(
                lk.TransferSIPParticipantRequest(
                    participant_identity=f"sip-{call.id[:8]}",
                    room_name=call.room_name,
                    transfer_to=f"tel:{to_number}",
                    play_dialtone=True,
                )
            )
        calls_svc.record_event(
            db, call, kind="system", detail=f"Warm transfer to {to_number}",
            data={"transferTo": to_number},
        )
    except Exception as exc:  # noqa: BLE001
        calls_svc.record_event(db, call, kind="error", detail=f"transfer failed: {exc}"[:300])
        db.commit()
        raise HTTPException(status_code=502, detail=f"Transfer failed: {exc}"[:300])

    db.commit()
    db.refresh(call)
    return calls_svc.call_to_detail(db, call, agent_name)


@router.get("/{call_id}/recording")
async def get_recording(
    call_id: str,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> dict:
    """Resolve recording status and a short-lived presigned playback URL.

    Queries the live egress state (so it works without webhooks in local dev),
    persists what it learns, and presigns the private S3 object on completion.
    """
    call = _owned_call(db, account, call_id)
    if not call.recording_egress_id:
        return {"status": call.recording_status or "none", "url": None}

    # Fast path: already finalized -> just presign the stored object key.
    if call.recording_status == "completed" and call.recording_url:
        try:
            return {"status": "completed", "url": presign_get(call.recording_url)}
        except Exception:  # noqa: BLE001
            pass

    status = call.recording_status or "recording"
    key = call.recording_url or recording_filepath(call.id)
    if recording_configured():
        try:
            async with livekit_api() as client:
                info = await get_egress_info(client, call.recording_egress_id)
            if info is not None:
                if info.status == EgressStatus.EGRESS_COMPLETE:
                    status = "completed"
                    if info.file_results and info.file_results[0].filename:
                        key = info.file_results[0].filename
                elif info.status in (EgressStatus.EGRESS_FAILED, EgressStatus.EGRESS_ABORTED):
                    status = "failed"
                else:
                    status = "recording"
        except Exception as exc:  # noqa: BLE001
            calls_svc.record_event(db, call, kind="error", detail=f"recording status: {exc}"[:300])

    if status != call.recording_status or (status == "completed" and call.recording_url != key):
        call.recording_status = status
        if status == "completed":
            call.recording_url = key
        db.commit()

    url = None
    if status == "completed":
        try:
            url = presign_get(key)
        except Exception:  # noqa: BLE001
            url = None
    return {"status": status, "url": url}
