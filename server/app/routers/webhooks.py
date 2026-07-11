"""LiveKit webhook receiver — the production source of truth for call state.

LiveKit Cloud POSTs signed events (room_started, participant_joined/left,
room_finished, egress_*) to ``/api/webhooks/livekit``. We verify the signature,
correlate the event to a Call by room name, and drive the call state machine.

In local dev LiveKit can't reach localhost, so set PUBLIC_BASE_URL to an https
tunnel (e.g. ngrok) and register it in the LiveKit project to exercise this; the
agent worker also reports lifecycle via the internal API as a dev fallback.
"""
from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, Request, status
from fastapi.responses import JSONResponse
from livekit import api as lk
from livekit.protocol.egress import EgressStatus
from livekit.protocol.models import DisconnectReason, ParticipantInfo
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import calls as calls_svc
from app.core.config import settings
from app.core.database import get_privileged_db as get_db  # webhooks: cross-tenant
from app.models import Call, CallStatus

router = APIRouter(prefix="/webhooks", tags=["webhooks"])
logger = logging.getLogger("phino.webhooks")


def _is_sip(participant: ParticipantInfo | None) -> bool:
    if participant is None:
        return False
    if participant.identity.startswith("sip-"):
        return True
    return participant.kind == ParticipantInfo.Kind.SIP


@router.post("/livekit")
async def livekit_webhook(request: Request, db: Session = Depends(get_db)) -> JSONResponse:
    if not (settings.livekit_api_key and settings.livekit_api_secret):
        return JSONResponse({"detail": "LiveKit not configured"}, status_code=503)

    body = (await request.body()).decode("utf-8")
    auth = request.headers.get("Authorization", "")
    receiver = lk.WebhookReceiver(lk.TokenVerifier(settings.livekit_api_key, settings.livekit_api_secret))
    try:
        event = receiver.receive(body, auth)
    except Exception as exc:  # noqa: BLE001 — bad signature / malformed payload
        logger.warning("rejected webhook: %s", exc)
        return JSONResponse({"detail": "invalid signature"}, status_code=status.HTTP_401_UNAUTHORIZED)

    kind = event.event

    # Egress (recording) lifecycle — correlate by egress id, capture the file URL.
    if kind.startswith("egress_") and event.egress_info and event.egress_info.egress_id:
        info = event.egress_info
        call = db.scalar(select(Call).where(Call.recording_egress_id == info.egress_id))
        if call is not None:
            if info.status == EgressStatus.EGRESS_COMPLETE:
                # Store the object key (not the URL) — playback is presigned on demand.
                key = info.file_results[0].filename if info.file_results else ""
                if key:
                    call.recording_url = key
                call.recording_status = "completed"
                calls_svc.record_event(db, call, kind="webhook", detail="Recording ready")
            elif info.status in (EgressStatus.EGRESS_FAILED, EgressStatus.EGRESS_ABORTED):
                call.recording_status = "failed"
                calls_svc.record_event(db, call, kind="webhook", detail=f"Recording {kind}")
            db.commit()
        return JSONResponse({"ok": True})

    room_name = event.room.name if event.room and event.room.name else ""
    if not room_name:
        return JSONResponse({"ok": True})

    call = db.scalar(select(Call).where(Call.room_name == room_name))
    if call is None:
        return JSONResponse({"ok": True})  # unrelated room (e.g. Playground)

    if kind == "participant_joined" and _is_sip(event.participant):
        # The callee picked up — conversation is live.
        calls_svc.apply_status(db, call, CallStatus.IN_PROGRESS, detail="Callee answered", answered=True)
    elif kind == "participant_left" and _is_sip(event.participant):
        reason = DisconnectReason.Name(event.participant.disconnect_reason)
        terminal = CallStatus.COMPLETED if call.answered_at else CallStatus.NO_ANSWER
        calls_svc.apply_status(db, call, terminal, detail=f"Callee left ({reason})", ended_reason=reason)
    elif kind == "room_finished":
        terminal = CallStatus.COMPLETED if call.answered_at else CallStatus.NO_ANSWER
        calls_svc.apply_status(db, call, terminal, detail="Room finished")
    else:
        calls_svc.record_event(db, call, kind="webhook", detail=kind)

    db.commit()
    return JSONResponse({"ok": True})
