# Phino AI — Voice Agent Worker

The LiveKit Agents worker that joins each call's room and runs the **cascaded
voice pipeline**:

```
STT (Deepgram / Sarvam Saamvad / Azure) → LLM (OpenAI) → TTS (Cartesia / Sarvam Bulbul v3)
```

with Silero VAD, endpointing, barge-in (interruptions), tool calls, and
per-tenant provider/key/voice/prompt injection resolved at dispatch.

> **Status: built + registers with LiveKit (Phase 2 done).** The worker connects
> to LiveKit Cloud as `phino-agent` and is dispatched into Playground rooms. A full
> spoken conversation needs **provider API keys** (Deepgram / OpenAI / Cartesia) —
> add them to `.env` or connect them per-tenant via the dashboard's Connections.

## Run

```bash
uv sync                                              # install deps
copy .env.example .env                               # add LiveKit + provider keys
uv run python -m livekit.agents download-files       # one-time: plugin/model files
uv run python -m app.worker dev                      # connect + await dispatch
```

With the backend + web running, open the dashboard **Playground**, pick a
published agent, and Start — LiveKit dispatches this worker into the room.

## Layout (planned)

```
agent/
├── pyproject.toml
└── app/
    ├── worker.py     # entrypoint: AgentSession per room, dispatch handling
    ├── pipeline.py   # STT/LLM/TTS plugin wiring + VAD/turn detection (Phase 2)
    ├── config.py     # resolve agent config + decrypt provider keys from API
    └── tools.py      # function/tool definitions (book meeting, transfer, hangup)
```
