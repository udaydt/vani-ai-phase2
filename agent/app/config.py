"""Talk to the backend's internal API: resolve runtime config + report call state.

The worker authenticates with the shared ``X-Internal-Token`` (PHINO_AGENT_TOKEN).
Reporting helpers are best-effort — a backend hiccup must never crash a live call.
"""
import logging
import os

import httpx

logger = logging.getLogger("phino-agent")


def _base() -> str:
    return os.environ.get("PHINO_API_URL", "http://127.0.0.1:8000").rstrip("/")


def _headers() -> dict[str, str]:
    return {"X-Internal-Token": os.environ.get("PHINO_AGENT_TOKEN", "")}


async def fetch_runtime(agent_id: str, account_id: str) -> dict:
    async with httpx.AsyncClient(timeout=10) as client:
        resp = await client.get(
            f"{_base()}/api/internal/agent-runtime",
            params={"agent_id": agent_id, "account_id": account_id},
            headers=_headers(),
        )
        resp.raise_for_status()
        return resp.json()


async def report_event(
    call_id: str,
    *,
    status: str | None = None,
    detail: str = "",
    answered: bool = False,
    ended_reason: str | None = None,
    kind: str = "system",
) -> None:
    """Report a call lifecycle transition (answered, in-progress, completed...)."""
    if not call_id:
        return
    payload: dict = {"kind": kind, "detail": detail, "answered": answered}
    if status:
        payload["status"] = status
    if ended_reason:
        payload["endedReason"] = ended_reason
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.post(
                f"{_base()}/api/internal/calls/{call_id}/events",
                json=payload,
                headers=_headers(),
            )
            resp.raise_for_status()
    except Exception as exc:  # noqa: BLE001 — best-effort reporting
        logger.warning("report_event failed: %s", exc)


async def report_transcript(
    call_id: str, *, role: str, text: str, is_final: bool = True, start_ms: int = 0
) -> None:
    """Persist one final transcript utterance (agent or user)."""
    if not call_id or not text.strip():
        return
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.post(
                f"{_base()}/api/internal/calls/{call_id}/transcript",
                json={"role": role, "text": text, "isFinal": is_final, "startMs": start_ms},
                headers=_headers(),
            )
            resp.raise_for_status()
    except Exception as exc:  # noqa: BLE001 — best-effort reporting
        logger.warning("report_transcript failed: %s", exc)
