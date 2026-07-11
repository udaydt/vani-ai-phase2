# Phino AI — Voice Calling Integration Plan (Production-Grade)

> Status: **planning only — no implementation yet.**
> Scope: turn the **user panel** into a working **outbound** voice-calling product.
> Stack: **Vobiz** (telephony / SIP trunk) · **LiveKit** (real-time sessions + SIP bridge) ·
> **STT** Deepgram / Azure / Saamvad(Sarvam) · **LLM** OpenAI · **TTS** Cartesia / Sarvam Bulbul v3.
> We are building "another Vapi AI." Created 2026-06-13.

## Decisions (locked 2026-06-13)

1. **Telephony — Vobiz via SIP trunking.** Confirmed Vobiz supports SIP trunking → LiveKit SIP bridge design holds.
2. **Sessions — LiveKit** (rooms + SIP + Agents worker).
3. **Pipeline — cascaded STT → LLM → TTS** (not speech-to-speech). Full multi-vendor control.
4. **Region/language — India-first: English + Hindi/Hinglish** (confirmed). Sarvam/Saamvad for Indian languages, Deepgram for English; Indian DIDs → **DLT/TRAI** registration applies before production dialing.
5. **Dialer — power dialing** (one call per available agent slot). Predictive deferred.
6. **Telephony model — both, from day one (full Vapi parity):** a **platform-managed** Vobiz trunk (admin-configured → zero-setup numbers for casual users) **and self-serve BYO SIP trunk** per workspace, added in the user dashboard (Connections → Telephony). Per-tenant SIP creds encrypted; every Caller ID routes via its owning trunk; the dialer picks the trunk per call.

---

## Architecture at a glance

```mermaid
flowchart LR
  UP[User Panel\nOutreach / Playground] -->|start run / WS progress| BE[Backend + Dialer\nFastAPI · queue]
  BE -->|create room + dispatch + dial| LK[LiveKit\nRoom + SIP]
  LK -->|SIP INVITE| VB[Vobiz\nSIP trunk]
  VB -->|PSTN| CU[Customer\nphone]
  CU -. audio RTP/Opus .-> LK
  LK -. joins room .-> AG

  subgraph AG[AI Agent — LiveKit Agents worker]
    STT[STT\nDeepgram/Sarvam] --> LLM[LLM\nOpenAI] --> TTS[TTS\nCartesia/Sarvam]
    TTS -. turn loop · VAD · barge-in .-> STT
  end

  LK -. webhooks/events .-> BE
  LK -. egress .-> S3[(Recordings · S3)]
  BE --> EX[Extractors\npost-call]
  BE --> CR[Credit ledger\nper-minute debit]
```

Legend: solid = control/API · dashed = audio/media · the amber cluster is the AI voice pipeline.

---

## 1. The outbound call lifecycle (one call)

1. **Trigger** — Dialer pulls the next contact from a running Outreach campaign (respecting pacing, concurrency, schedule window, DNC).
2. **Provision session** — Backend calls LiveKit: create a `room`, **dispatch the agent** to it, then **`CreateSIPParticipant`** on the Vobiz outbound trunk with the contact's number and the campaign's Caller ID as the "from".
3. **Dial-out** — LiveKit SIP sends a SIP INVITE through Vobiz → PSTN → customer's phone rings.
4. **Answer + AMD** — On answer, audio (RTP/Opus or G.711) bridges into the room. Answering-machine detection decides: talk to a human, leave/skip on voicemail.
5. **Conversation** — The agent worker (already in the room) speaks the first message, then runs the **STT → LLM → TTS** loop with VAD/endpointing, barge-in (interruptions), and tool calls. Transcripts stream out as events.
6. **Outcome + end** — Goal reached (meeting booked, payment promised) or call ends. LiveKit fires webhooks; SIP participant disconnects.
7. **Post-call** — Recording finalizes to object storage; transcript persists; **Extractor** runs the LLM over the transcript to produce structured data; **credits debit** by billed duration; outcome + sentiment computed.
8. **Surface** — Live feed updated during the call (WS/SSE); the finished call lands in Conversations with transcript, recording, captured data, cost.

---

## 2. Components to stand up

| Component | Role | Build vs buy |
|---|---|---|
| **LiveKit server** | Real-time media SFU + rooms | LiveKit Cloud (recommended to start) or self-host |
| **LiveKit SIP** | Bridges Vobiz trunk ↔ LiveKit rooms | Managed in Cloud; container if self-host |
| **LiveKit Agents worker** | Runs the voice agent (STT/LLM/TTS pipeline) in each room | Build (Python, `livekit-agents`) |
| **Dialer / orchestrator** | Queue, pacing, concurrency, retries | Build (worker + Redis queue) |
| **Backend API** | Extends current FastAPI: campaigns, calls, tokens, webhooks, metering | Build |
| **Egress / recording** | Records room audio to S3 | LiveKit Egress |
| **Object storage** | Recordings, CSV uploads | S3 / R2 / GCS |
| **Redis** | Job queue + rate limiters + realtime pub/sub | Managed |
| **Vobiz** | SIP trunk + DID numbers (carrier to PSTN) | Buy |

---

## 3. Telephony: Vobiz integration

LiveKit talks to Vobiz over **SIP**, so what we need is standard trunk plumbing. Vobiz's exact API is an **open item to confirm against their docs** — but functionally we need:

- **Outbound (termination) trunk** — SIP host/IP, auth (IP-allowlist or user/pass), termination URI → configure as a LiveKit **outbound trunk**.
- **Inbound (origination) trunk** — for future inbound; maps a DID → LiveKit inbound trunk + dispatch rule.
- **DID numbers (Caller IDs)** — purchase/provision numbers; these become the Caller IDs records and the "from" on each call. Need their provisioning API or portal export.
- **Concurrency / channel limit** — max simultaneous calls (caps dialer concurrency per account).
- **Codecs** — confirm Opus support (best) or fall back to G.711 (µ-law/A-law); transcoding cost/latency.
- **DTMF** — RFC 2833 / SIP INFO (IVR navigation, "press 1").
- **CDRs / call status** — their call detail records for billing reconciliation against our own metering.
- **Caller-ID/CNAM & regulatory** — number registration, allowed regions, spam-label mitigation.

**Two trunk types (decision #6):**
- **Platform trunk** — one Vobiz trunk the Phino team configures centrally (admin). Powers managed numbers; minutes are metered + marked up by us.
- **BYO workspace trunk** — a customer adds their *own* carrier/SIP credentials self-serve under **Connections → Telephony**; their calls route through it and the carrier bills them directly. Stored encrypted, scoped to the workspace.

Both are just **LiveKit outbound trunks** under the hood; a Caller ID points at exactly one trunk, and the dialer selects the trunk for each call. This is foreseen in the Phase 1 schema (`sip_trunks` + `caller_ids.trunk_id`) so no migration is needed later.

> **Risk / gate:** if Vobiz only offers a non-SIP HTTP API (not SIP trunking), the LiveKit-SIP bridge won't apply and we'd need a different integration path. **Confirm Vobiz provides SIP trunking before building.** (BYO trunks sidestep this per-customer, but the platform trunk still needs it.)

---

## 4. The AI agent worker (the "brain")

A Python service using **`livekit-agents`**. One `AgentSession` per call orchestrates the cascaded pipeline:

- **STT (streaming):** Deepgram (English/Hinglish) · Sarvam Saamvad / Azure for Indian languages. Partial + final transcripts.
- **LLM (streaming):** OpenAI, streamed token-by-token; system prompt + first message from the agent config; **tool/function calling** (book meeting, fetch CRM, transfer, hang up, send SMS link).
- **TTS (streaming):** Cartesia (low-latency English) · Sarvam Bulbul v3 (Indian voices); stream audio frames back into the room.
- **VAD + turn detection:** Silero VAD + endpointing to know when the caller stopped talking.
- **Barge-in:** caller interrupts → cancel in-flight TTS/LLM immediately.
- **Per-tenant config injection:** which providers + **which BYO key** (from Connections), voice, language, prompt, temperature — all resolved from the agent record at dispatch.

**Latency budget (target < 800 ms response):** endpointing + STT-final + LLM time-to-first-token + TTS time-to-first-byte + network. Everything streamed; fast models; pre-warm workers. (This is exactly the cost/latency breakdown the Agent Builder header currently mocks — it becomes real telemetry.)

> **Decision:** **cascaded STT→LLM→TTS** (specified; full control, multi-vendor, Indian voices) vs **speech-to-speech realtime** (e.g. OpenAI Realtime — lower latency, fewer knobs). Recommend cascaded; keep realtime as a per-agent option later.

---

## 5. Campaign / dialer engine

- **Contact ingestion:** CSV upload → object storage → parse/validate (E.164 normalization, dedupe, column mapping) → `contacts` rows. (Frontend wizard exists; needs the backend.)
- **Queue + workers:** Redis-backed job queue (Arq/Celery/RQ). Each job = one call attempt.
- **Pacing & concurrency:** max simultaneous calls per account/trunk (Vobiz channel limit), calls-per-second ramp, **power dialing** first (predictive later).
- **Scheduling:** per-contact timezone, allowed calling windows, quiet hours, holiday calendar.
- **Retries:** configurable on no-answer/busy/voicemail with backoff and max attempts.
- **Compliance gates:** DNC check, consent flag, per-day attempt caps, suppression lists.
- **State machine per call:** queued → dialing → ringing → in-progress → completed/failed/no-answer/voicemail; idempotent transitions driven by LiveKit webhooks.
- **Controls:** pause/resume/stop a run; live counters (dialed, connected, meetings, failed).

---

## 6. Playground (browser test) — lowest-risk first win

Same agent worker, **no telephony**: the browser joins a LiveKit room over **WebRTC** (mic + speaker), agent dispatched as usual. Lets users test an agent before spending a call minute. Build this *before* the dialer — it exercises the entire STT/LLM/TTS pipeline without Vobiz, de-risking the hardest part early.

---

## 7. Post-call intelligence

- **Recording:** LiveKit Egress → S3; store URL on the call; stream/scrub in Conversations.
- **Transcript:** persist STT finals + agent utterances with timestamps + speaker labels.
- **Extractors:** post-call job runs OpenAI over the transcript with the extractor's JSON schema (structured outputs / function calling) → `extractor_results`; powers the "Captured data" panel and capture counts.
- **Derived:** sentiment, summary, outcome classification, success/disposition.

---

## 8. Realtime to the user panel

- **Live campaign progress + outcome feed:** LiveKit webhooks + worker events → Redis pub/sub → **WebSocket/SSE** to the browser.
- **Listen-in (monitor):** supervisor joins the room as a hidden audio subscriber.
- **Barge-in / takeover & warm transfer:** human joins and the AI steps back, or transfers via SIP REFER.

---

## 9. Billing / credit metering (ties into the existing ledger)

- **Reserve** estimated credits when a call starts (avoid overspend on concurrent calls).
- **Debit** on completion: `billed_minutes × rate` via the existing `post_credit_transaction(kind="debit")`.
- **Rate model:** per-minute blended cost (telephony + STT + LLM + TTS + platform).
- **Guardrails:** block/queue new calls at zero balance; low-balance alerts; `usage_records` reconciled against Vobiz CDRs and provider invoices.

---

## 10. Data model additions (Postgres)

`contact_lists`, `contacts`, `campaign_runs` (extends current campaigns), `calls` (status, direction, from/to, timestamps, duration, cost, disposition, recording_url), `call_events` (state-machine audit + webhook log), `transcripts` / `transcript_segments`, `extractor_results`, `caller_ids`/`dids` (Vobiz numbers), `provider_connections` (BYO keys, **encrypted at rest**), `agent_versions` (publishable config snapshots), `usage_records`, `dnc_entries`, `webhook_deliveries`.

---

## 11. Backend additions (extending the current FastAPI app)

- **User-facing API + auth** (mirror the admin auth already built, but for customers/workspaces, with tenant scoping / Postgres RLS).
- Endpoints: agents CRUD + publish, contact-list upload + mapping, campaign create/start/pause/stop, calls list/detail/transcript/recording, extractors CRUD, connections (save/test BYO keys), caller-ids.
- **LiveKit token + dispatch service**, **SIP dial service**, **webhook receiver** (verify LiveKit signatures), **realtime gateway** (WS/SSE), **extractor runner**, **metering service**.
- **Secrets:** encrypt provider keys with Fernet/KMS; never return them; inject into workers at dispatch.

---

## 12. Frontend integration points (existing pages)

- **Connections** → save/validate BYO provider keys; real connected state.
- **Caller IDs** → list/provision Vobiz DIDs.
- **Agent Builder** → persist + publish versions; cost/latency bars fed by real telemetry; "Talk to agent" → Playground.
- **Playground** → WebRTC session with the live agent.
- **Outreach** → CSV upload → start/pause/stop; live progress over WS.
- **Conversations** → real calls: transcript, recording player, captured data, cost, ended-reason.
- **Extractors** → attach to agents; real capture counts.
- **Overview** → live aggregates.

---

## 13. Security, compliance & guardrails

- **Multi-tenant isolation** (workspace scoping + RLS), audit logs.
- **Secrets** encrypted; least-privilege LiveKit/Vobiz creds.
- **Recording consent & disclosure**, configurable per region; retention + deletion policies (PII).
- **Outbound regulations:** **India DLT/TRAI** registration for Indian numbers, **TCPA/quiet-hours** for US; DNC enforcement; rate/abuse limits; spam-label mitigation.
- **Call-level safety:** max duration caps, loop/cost runaway protection, abuse handling, graceful fallback when a provider errors mid-call.

---

## 14. Infra, scaling & observability

- **Agent workers:** autoscale by pending dispatch / concurrent calls (K8s HPA or queue-depth scaling); pre-warm to cut cold-start latency.
- **LiveKit:** Cloud scales media; self-host needs SFU + SIP capacity planning. SIP concurrency bounded by Vobiz channels.
- **Stores:** Postgres (primary), Redis (queue/pubsub/rate-limit), S3 (recordings).
- **Observability:** per-call **latency breakdown** (STT/LLM/TTS/network), connect rate, ASR/interruption metrics; OpenTelemetry traces, Prometheus/Grafana, Sentry; structured call logs.
- **QA / evals:** Test Suites that replay scenarios against an agent; recording spot-checks; regression on prompt changes.

---

## 15. Delivery roadmap

| Phase | Goal | Done when |
|---|---|---|
| **0 — Decisions & accounts** | Confirm Vobiz SIP trunking + DIDs; LiveKit Cloud vs self-host; cascaded vs realtime | Dev trunk + test numbers provisioned |
| **1 — Foundations** | Customer auth + tenancy; Connections (encrypted BYO keys); Caller IDs; agent config persistence + publish | A workspace can save keys, numbers, and a published agent |
| **2 — Playground (WebRTC)** | Prove STT→LLM→TTS end-to-end in the browser | You can talk to an agent in the browser |
| **3 — Single outbound call** | One real PSTN call via Vobiz + LiveKit SIP; recording + transcript stored | A real phone rings and the agent converses |
| **4 — Dialer engine** | CSV → queue → pacing/concurrency/retries/scheduling/DNC; live progress WS | A campaign dials a list at scale |
| **5 — Post-call intelligence** | Extractors, sentiment, summaries; Conversations fully live | Captured data + transcripts appear per call |
| **6 — Billing metering** | Reserve + per-minute debit via ledger; usage records; low-balance gates | Credits decrement accurately per call |
| **7 — Monitoring & control** | Live feed, listen-in, barge-in, transfer | Supervisor can monitor/take over a live call |
| **8 — Compliance & hardening** | DLT/consent/DNC, retention, rate limits, load testing, autoscaling, dashboards | Passes a compliance + load review |
| **9 — Later** | Inbound calls, predictive dialing, batch analytics | — |

---

## 16. Decisions — resolved + still open

**Resolved (see top of doc):** Vobiz SIP trunking ✓ · LiveKit ✓ · cascaded pipeline ✓ · India-first English+Hinglish ✓ · power dialing ✓

**Still to confirm (not blocking Phases 1–2):**
- **LiveKit Cloud vs self-host** — recommend **Cloud** to start (managed SIP + Egress + media scaling), revisit self-host on cost/data-residency grounds.
- **Vobiz specifics** — termination host/auth, DID provisioning API, channel/concurrency limit, Opus vs G.711, DTMF method, CDR access.
- **DLT/TRAI registration** for Indian outbound (sender/template/consent) — required before production dialing, not before Playground.
