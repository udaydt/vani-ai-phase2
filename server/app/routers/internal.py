"""Service-to-service endpoints for the agent worker (not user-facing).

Protected by a shared secret (X-Internal-Token). Returns an agent's runtime
config plus the tenant's decrypted provider keys so the worker can build the
STT/LLM/TTS pipeline. Lock down at the network level in production.
"""
from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import calls as calls_svc
from app.core.config import settings
from app.core.crypto import decrypt_secret
from app.core.database import get_privileged_db as get_db  # worker: cross-tenant
from app.models import Agent, Call, ProviderConnection
from app.schemas import CallEventIn, CamelModel, TranscriptIn

router = APIRouter(prefix="/internal", tags=["internal"])


def _require_internal(x_internal_token: str = Header(default="")) -> None:
    if not settings.internal_api_token or x_internal_token != settings.internal_api_token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid internal token")


class AgentRuntimeOut(CamelModel):
    agent_id: str
    name: str
    language: str
    first_message: str
    system_prompt: str
    llm_model: str
    stt_provider: str
    tts_provider: str
    voice: str
    temperature: float
    recording_disclosure: str = ""
    provider_keys: dict[str, str]


@router.get("/agent-runtime", response_model=AgentRuntimeOut, dependencies=[Depends(_require_internal)])
def agent_runtime(
    agent_id: str,
    account_id: str,
    db: Session = Depends(get_db),
) -> AgentRuntimeOut:
    agent = db.get(Agent, agent_id)
    if agent is None or agent.account_id != account_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Agent not found")

    c = agent.draft_config or {}
    conns = db.scalars(
        select(ProviderConnection).where(ProviderConnection.account_id == account_id)
    ).all()
    keys: dict[str, str] = {}
    for con in conns:
        try:
            keys[con.provider] = decrypt_secret(con.secret_encrypted)
        except Exception:
            pass

    return AgentRuntimeOut.model_validate(
        {
            "agent_id": agent.id,
            "name": agent.name,
            "language": c.get("language", ""),
            "first_message": c.get("first_message", ""),
            "system_prompt": c.get("system_prompt", "You are a helpful assistant."),
            "llm_model": c.get("llm_model", "gpt-4o"),
            "stt_provider": c.get("stt_provider", "Deepgram"),
            "tts_provider": c.get("tts_provider", "Cartesia"),
            "voice": c.get("voice", ""),
            "temperature": c.get("temperature", 0.6),
            "recording_disclosure": c.get("recording_disclosure", ""),
            "provider_keys": keys,
        }
    )


# --------------------------------------------------------------------------- #
# Call reporting from the agent worker. In local dev LiveKit Cloud can't reach
# our webhook on localhost, so the worker reports call lifecycle + transcript
# here directly. (Webhooks remain the source of truth in production.)
# --------------------------------------------------------------------------- #

def _get_call(db: Session, call_id: str) -> Call:
    call = db.get(Call, call_id)
    if call is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Call not found")
    return call


@router.post("/calls/{call_id}/events", dependencies=[Depends(_require_internal)])
def report_call_event(call_id: str, body: CallEventIn, db: Session = Depends(get_db)) -> dict:
    call = _get_call(db, call_id)
    if body.status:
        calls_svc.apply_status(
            db,
            call,
            body.status,
            detail=body.detail,
            ended_reason=body.ended_reason,
            answered=body.answered,
        )
    else:
        calls_svc.record_event(db, call, kind=body.kind, detail=body.detail)
    db.commit()
    return {"ok": True, "status": call.status}


@router.post("/calls/{call_id}/transcript", dependencies=[Depends(_require_internal)])
def report_transcript(call_id: str, body: TranscriptIn, db: Session = Depends(get_db)) -> dict:
    call = _get_call(db, call_id)
    calls_svc.add_transcript(
        db, call, role=body.role, text=body.text, is_final=body.is_final, start_ms=body.start_ms
    )
    db.commit()
    return {"ok": True}
