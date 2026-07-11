"""Phino AI voice agent worker (LiveKit Agents) — cascaded STT -> LLM -> TTS.

Run (after `uv sync` in agent/ and filling agent/.env):
    uv run --directory agent python -m app.worker download-files   # one-time: VAD model
    uv run --directory agent python -m app.worker dev              # connect + await dispatch

The worker registers as agent_name="phino-agent". It joins both Playground rooms
(WebRTC) and outbound phone calls (LiveKit SIP) — the job metadata says which.
On a job it fetches the agent's config + tenant provider keys from the backend and
builds the pipeline per the agent's chosen providers (Deepgram/Cartesia for English,
Sarvam Saamvad/Bulbul for Hindi/Hinglish), falling back to keys in agent/.env. For
outbound calls it also reports lifecycle + transcript back to the backend.
"""
import asyncio
import json
import logging
import os
import re

from dotenv import load_dotenv
from livekit.agents import Agent, AgentSession, JobContext, WorkerOptions, cli
from livekit.plugins import cartesia, deepgram, openai, sarvam, silero

from app.config import fetch_runtime, report_event, report_transcript

load_dotenv()
logger = logging.getLogger("phino-agent")

# Answering-machine detection (AMD) baseline — heuristic on the callee's first
# utterance. Full acoustic AMD (beep/greeting-length modelling) is a later upgrade;
# this catches the common voicemail greetings for English + Hindi so the platform
# can mark the call a machine instead of burning agent talk-time on it.
_VOICEMAIL_PATTERNS = [
    r"leave a (message|voicemail)",
    r"after the (beep|tone)",
    r"record your message",
    r"not available (right now|at the moment)",
    r"unable to (take|answer) your call",
    r"please try (again|your call) later",
    r"has been (forwarded|diverted)",
    r"voice ?mail",
    r"call has been forwarded",
    r"संदेश छोड़",          # "leave a message" (Hindi)
    r"उपलब्ध नहीं",         # "not available" (Hindi)
]
_VOICEMAIL_RE = re.compile("|".join(_VOICEMAIL_PATTERNS), re.IGNORECASE)


def _looks_like_voicemail(text: str) -> bool:
    return bool(_VOICEMAIL_RE.search(text or ""))


async def _hangup_voicemail(ctx: JobContext) -> None:
    """End the call when AMD flags a machine and hangup policy is enabled."""
    try:
        await ctx.room.disconnect()
    except Exception as exc:  # noqa: BLE001 — best-effort
        logger.warning("AMD hangup failed: %s", exc)

# Known Sarvam Bulbul speakers; agent's `voice` is used when it names one of these.
_SARVAM_SPEAKERS = {
    "anushka", "manisha", "vidya", "arya", "abhilash", "karun", "hitesh",
    "shubh", "ritu", "rahul", "pooja", "simran",
}


def _lang_code(language: str) -> str:
    """Map the agent's language label to a Sarvam BCP-47 code."""
    low = (language or "").lower()
    if "hindi" in low or "hinglish" in low:
        return "hi-IN"
    return "en-IN"


def _build_stt(rc: dict, keys: dict):
    provider = (rc.get("sttProvider") or "").lower()
    if "sarvam" in provider or "saamvad" in provider:
        return sarvam.STT(
            language=_lang_code(rc.get("language", "")),
            api_key=keys.get("sarvam") or os.environ.get("SARVAM_API_KEY"),
        )
    return deepgram.STT(
        model="nova-2",
        api_key=keys.get("deepgram") or os.environ.get("DEEPGRAM_API_KEY"),
    )


def _build_tts(rc: dict, keys: dict):
    provider = (rc.get("ttsProvider") or "").lower()
    if "sarvam" in provider or "bulbul" in provider:
        voice = (rc.get("voice") or "").strip().lower()
        speaker = voice if voice in _SARVAM_SPEAKERS else "anushka"
        return sarvam.TTS(
            target_language_code=_lang_code(rc.get("language", "")),
            model="bulbul:v2",
            speaker=speaker,
            api_key=keys.get("sarvam") or os.environ.get("SARVAM_API_KEY"),
        )
    return cartesia.TTS(api_key=keys.get("cartesia") or os.environ.get("CARTESIA_API_KEY"))


async def entrypoint(ctx: JobContext) -> None:
    await ctx.connect()

    meta: dict = {}
    try:
        meta = json.loads(ctx.job.metadata or "{}")
    except Exception:
        logger.warning("no/invalid job metadata")

    call_id = meta.get("callId", "")
    is_outbound = meta.get("mode") == "outbound"

    rc = await fetch_runtime(meta.get("agentId", ""), meta.get("accountId", ""))
    keys = rc.get("providerKeys", {})

    stt = _build_stt(rc, keys)
    llm = openai.LLM(
        model=rc.get("llmModel") or "gpt-4o",
        api_key=keys.get("openai") or os.environ.get("OPENAI_API_KEY"),
    )
    tts = _build_tts(rc, keys)
    logger.info(
        "pipeline: stt=%s tts=%s lang=%s",
        type(stt).__module__, type(tts).__module__, rc.get("language"),
    )

    session = AgentSession(stt=stt, llm=llm, tts=tts, vad=silero.VAD.load())

    # For phone calls, mirror the conversation + lifecycle into the backend so the
    # call is live in Conversations. (Playground transcripts stream over LiveKit.)
    amd_enabled = bool(rc.get("amdEnabled", True))
    amd_hangup = bool(rc.get("amdHangup", False))
    amd_state = {"checked": False}

    if is_outbound and call_id:

        @session.on("conversation_item_added")
        def _on_item(ev) -> None:
            item = ev.item
            role = getattr(item, "role", "")
            text = getattr(item, "text_content", None) or ""
            if role in ("user", "assistant") and text.strip():
                # AMD baseline: inspect the callee's FIRST utterance for a voicemail
                # greeting. Report it to the timeline (and optionally end the call).
                if role == "user" and amd_enabled and not amd_state["checked"]:
                    amd_state["checked"] = True
                    if _looks_like_voicemail(text):
                        logger.info("AMD: voicemail detected on call %s", call_id)
                        asyncio.create_task(
                            report_event(
                                call_id,
                                detail="Answering machine detected",
                                ended_reason="voicemail" if amd_hangup else None,
                                kind="amd",
                            )
                        )
                        if amd_hangup:
                            asyncio.create_task(_hangup_voicemail(ctx))
                asyncio.create_task(
                    report_transcript(
                        call_id,
                        role="user" if role == "user" else "agent",
                        text=text.strip(),
                    )
                )

        async def _on_shutdown() -> None:
            await report_event(call_id, status="completed", detail="Agent session ended")

        ctx.add_shutdown_callback(_on_shutdown)

    await session.start(
        room=ctx.room,
        agent=Agent(instructions=rc.get("systemPrompt") or "You are a helpful voice assistant."),
    )

    if is_outbound and call_id:
        await report_event(call_id, status="in-progress", detail="Agent connected", answered=True)

    # Compliance: on recorded outbound calls, disclose recording before anything else.
    disclosure = (rc.get("recordingDisclosure") or "").strip()
    if is_outbound and disclosure:
        await session.say(disclosure, allow_interruptions=False)

    first_message = rc.get("firstMessage")
    if first_message:
        await session.say(first_message, allow_interruptions=True)


def main() -> None:
    cli.run_app(WorkerOptions(entrypoint_fnc=entrypoint, agent_name="phino-agent"))


if __name__ == "__main__":
    main()
