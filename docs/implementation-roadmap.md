# Phino AI — Production Implementation Roadmap

> The master plan to take Phino AI from its current state (polished frontend + admin backend)
> to a **production-ready outbound voice-AI calling platform**. India-first.
> Voice-calling internals are detailed in [voice-calling-plan.md](./voice-calling-plan.md);
> this doc sequences **everything** into phases. Planning only — build begins on per-phase approval.
> Created 2026-06-13.

## Locked stack & decisions

- **Frontend:** Vite + React + TS + Tailwind + Framer Motion (light/amber theme). Done (mock data).
- **Backend:** Python + FastAPI + SQLAlchemy + Alembic + Pydantic. Admin API live; SQLite dev → **Postgres** prod.
- **Telephony:** **Vobiz** SIP trunking. **Sessions:** **LiveKit** (Cloud to start) + LiveKit SIP + Agents worker.
- **Pipeline (cascaded):** STT (Deepgram / Sarvam Saamvad / Azure) → LLM (OpenAI) → TTS (Cartesia / Sarvam Bulbul v3).
- **Region:** **India-first**, English + Hindi/Hinglish → **DLT/TRAI** compliance required pre-launch.
- **Dialer:** power dialing.

## Where we are today (baseline)

| Area | State |
|---|---|
| Landing page | ✅ Done (sales-focused, animated) |
| User dashboard UI | ✅ Built, **mock data** (Agents, Outreach, Playground, Conversations, Caller IDs, Extractors, Connections, Settings) |
| Admin dashboard | ✅ Built **and wired** to backend (accounts, plans, credit ledger, auth) |
| Backend — admin | ✅ FastAPI: auth (JWT), accounts, subscriptions, credit ledger, plans, overview |
| Backend — customer/user | ❌ Not built |
| Voice calling | ❌ Not built |
| Infra / CI / observability / compliance | ❌ Not built |

## Guiding principles

1. **De-risk hardest-first within reason:** prove the voice pipeline in the browser (Playground) before telephony.
2. **Vertical slices:** each phase ships something demoable end-to-end, frontend↔backend.
3. **Wire off mock incrementally:** every phase replaces mock data on a real page.
4. **Cross-cutting workstreams run continuously** (security, infra, observability, compliance) — not left to the end.
5. **No production dialing until compliance (DLT) + metering + guardrails are real.**

---

## Phase overview

| # | Phase | Outcome | Rough size |
|---|---|---|---|
| 0 | Accounts & ops setup | LiveKit + Vobiz creds, environments, CI skeleton | S |
| 1 | Platform foundations | Customer auth + tenancy; user API; dashboard off mock; Connections; Caller IDs; Agents persist/publish; Alembic | L |
| 2 | Playground (WebRTC) | Talk to an agent in the browser — full cascaded pipeline | L |
| 3 | First outbound call | One real PSTN call via Vobiz + LiveKit SIP, recorded + transcribed | M |
| 4 | Dialer / campaign engine | Power-dial a CSV list at scale with pacing, retries, scheduling, DNC | L |
| 5 | Post-call intelligence | Recordings, transcripts, extractors, sentiment/summary live | M |
| 6 | Billing & metering | Per-minute credit debit, plan limits, top-ups/payments | M |
| 7 | Realtime monitoring & control | Live feed, listen-in, barge-in, transfer | M |
| 8 | Admin platform ops | Provider health, call oversight, refunds, impersonation, audit | M |
| 9 | Compliance & security hardening | DLT/TRAI, consent, DNC, retention, RLS audit, KMS, pen-test | L |
| 10 | Infra, scale & observability | IaC, autoscaling workers, monitoring, SLOs, backups/DR | L |
| 11 | Pre-launch QA & private beta | Load tests, eval suites, UAT, docs, onboarding | M |
| 12 | Production launch & iterate | Runbooks, on-call, support, GA | M |

(S ≈ days, M ≈ 1–2 weeks, L ≈ 2–4 weeks for a small team — indicative, not commitments.)

---

## Phase 0 — Accounts & ops setup

**Objective:** unblock everything; stand up environments.
- **You:** LiveKit Cloud project (key/secret/URL); Vobiz termination host/auth + ≥1 test DID + channel limit + codec/DTMF/CDR details.
- **Eng:** repo structure for `server/` + `agent/` (worker) + `web/`; `.env` management per env; dev/staging/prod environments; Postgres + Redis provisioned (managed); object storage bucket; CI skeleton (lint, typecheck, test on PR).
- **Exit:** a developer can run web + API + Postgres locally and deploy to staging via CI.

## Phase 1 — Platform foundations

**Objective:** a real, multi-tenant backend the user dashboard runs on (no more mock).
- **Backend:**
  - Alembic migration baseline (replace dev `create_all`).
  - **Customer auth** (signup/login/JWT, workspace = tenant), password reset, sessions.
  - **Tenancy & isolation:** `workspace_id` on all tenant rows + Postgres **RLS**; per-request tenant scoping.
  - Data model: `workspaces`, `users`, `agents` + `agent_versions`, `contact_lists`, `contacts`, **`sip_trunks`**, `caller_ids` (with **`trunk_id`** → platform or BYO trunk), `provider_connections` (encrypted), `campaigns` (+ runs scaffold).
  - **Connections service:** save/test BYO provider keys, **encrypted at rest (Fernet/KMS)**, never returned.
  - **SIP trunks (self-serve BYO — decision #6):** Connections → Telephony form to add a workspace's own carrier (name, provider, SIP host/termination URI, auth user/pass or IP-allowlist, direction); encrypted creds. Plus a platform-default trunk (admin). Format-validate now; live trunk test wires in Phase 3.
  - **Caller IDs:** CRUD, each number linked to a trunk (platform-provisioned or a workspace BYO trunk).
  - **Agents:** CRUD + **publish versioned config** (model/voice/STT/prompt/language/tools).
  - User-facing REST API + camelCase responses.
- **Frontend:** real signup/login; wire Agents, Connections, Caller IDs, Settings, Overview off mock; agent builder persists + publishes.
- **Exit:** a customer can sign up, connect providers, configure + publish an agent, all persisted; dashboard shows real (if empty) data.

## Phase 2 — Playground (WebRTC) — the big de-risk

**Objective:** prove the cascaded voice pipeline with zero telephony.
- **Agent worker (`agent/`, `livekit-agents`):** `AgentSession` wiring STT→LLM→TTS, Silero VAD, endpointing, **barge-in**, first-message, tool-call scaffold; per-tenant provider+key+voice+prompt injection; latency instrumentation.
- **Backend:** LiveKit access-token endpoint; room create + **agent dispatch**; resolve agent config + decrypt keys at dispatch.
- **Frontend:** Playground joins room over WebRTC (mic/speaker), live transcript, talk/stop, mic meter.
- **Exit:** user clicks "Talk to agent" and holds a real conversation in-browser; latency breakdown captured.

## Phase 3 — First outbound call

**Objective:** one real phone call, end to end.
- **Backend:** Vobiz outbound trunk + LiveKit SIP config; `CreateSIPParticipant` (to number, from Caller ID); LiveKit **webhook receiver** (signed) → call state machine; **Egress** recording → S3.
- **Agent:** handle SIP audio (codec/DTMF); answering-machine detection (AMD) baseline.
- **Data:** `calls`, `call_events`, `transcripts`, `recordings`.
- **Frontend:** "test call" to a number; call appears in Conversations with status, recording, transcript.
- **Exit:** a real phone rings, the agent converses, and the completed call is stored + viewable.

## Phase 4 — Dialer / campaign engine

**Objective:** power-dial a list at scale, safely.
- **Backend:** CSV ingestion (E.164 normalize, dedupe, column mapping) → contacts; **Redis queue + dialer workers**; power-dialing concurrency capped by Vobiz channels; per-CPS ramp; retries w/ backoff; **timezone-aware scheduling** + quiet hours; **DNC/suppression** gate; run controls (start/pause/stop); idempotent call state from webhooks.
- **Frontend:** Outreach create → upload → map → schedule → launch; live counters (dialed/connected/failed) via **WebSocket/SSE**.
- **Exit:** upload a list, launch a campaign, watch it dial at a safe rate with live progress.

## Phase 5 — Post-call intelligence

**Objective:** every call yields structured value.
- **Backend:** recording finalize + scrub URL; transcript persistence (segments, speakers, timestamps); **Extractor runner** (OpenAI structured output over transcript per extractor schema) → `extractor_results`; sentiment + summary + disposition.
- **Frontend:** Conversations drawer = recording player + transcript + **captured data**; Extractors show real capture counts + latest values.
- **Exit:** finished calls show transcript, recording, and extracted fields automatically.

## Phase 6 — Billing & metering

**Objective:** money is accurate and enforced.
- **Backend:** **reserve** credits at call start; **debit** `billed_minutes × blended_rate` via existing ledger on completion; `usage_records`; plan minute limits + overage; low-balance gates (block/queue new calls); **payment/top-up** (Razorpay/Stripe) → credit grants; invoices.
- **Telephony billing split (decision #6):** for **platform** numbers we meter + mark up telephony minutes; for **BYO trunk** calls the carrier bills the customer directly, so we charge only platform/AI minutes (STT/LLM/TTS/platform). Rate config is per-trunk/number.
- **Frontend:** Settings → Billing (real balance, usage, top-up); per-call cost in Conversations; agent cost/latency bars from real telemetry.
- **Exit:** running calls decrement credits correctly; users can top up; zero-balance stops dialing.

## Phase 7 — Realtime monitoring & control

**Objective:** humans can watch and intervene.
- Live call feed + active-call list (WS); **listen-in** (hidden subscriber); **barge-in / takeover**; **warm transfer** (SIP REFER) to a human/number; whisper/coaching (later).
- **Exit:** a supervisor can monitor a live call and take it over or transfer it.

## Phase 8 — Admin platform ops

**Objective:** your team can operate the platform (extends the live admin panel).
- Real provider-health monitoring; cross-tenant **call oversight** + search; usage/revenue analytics from real data; **refunds/credit adjustments** (ledger); **impersonation** (support login-as) with audit; feature flags; audit log viewer.
- **Exit:** support can diagnose and resolve a customer issue end-to-end from the admin panel.

## Phase 9 — Compliance & security hardening

**Objective:** legal + safe to dial real Indian numbers.
- **DLT/TRAI** registration (entity/header/consent/templates); **DNC** enforcement + scrubbing; **recording consent/disclosure**; data **retention + deletion** (PII); calling-hour rules.
- **Security:** RLS coverage audit; secrets in **KMS**; encryption in transit/at rest; rate limiting + abuse controls; dependency scanning; **third-party pen-test**; SOC2-readiness backlog.
- **Exit:** passes an internal compliance + security review; DLT approved.

## Phase 10 — Infra, scale & observability

**Objective:** it stays up under load.
- **IaC** (Terraform) for all envs; container builds + **CD**; **autoscaling agent workers** by queue depth/concurrency; LiveKit + SIP capacity plan; **observability:** OpenTelemetry traces, Prometheus/Grafana dashboards (connect rate, per-call latency breakdown, queue depth, error rates), Sentry, structured logs; **SLOs + alerting**; Postgres backups + **DR** runbook.
- **Exit:** staging sustains target concurrent-call load; dashboards + alerts green; restore-from-backup tested.

## Phase 11 — Pre-launch QA & private beta

**Objective:** prove it with real users.
- **Load/soak tests** at target concurrency; **eval/Test Suites** replaying call scenarios (regression on prompt/model changes); end-to-end UAT across every page; accessibility + responsive pass; user docs + onboarding flow; pricing/limits finalized.
- **Beta:** a handful of real customers running real campaigns under watch.
- **Exit:** beta customers complete real campaigns; no Sev-1s; metrics within SLO.

## Phase 12 — Production launch & iterate

**Objective:** GA.
- Runbooks + **on-call** rotation; status page; support workflow; billing reconciliation job; launch comms; post-launch backlog (inbound calls, predictive dialing, more languages, analytics, integrations/CRM, webhooks/API for customers).
- **Exit:** GA with monitoring, support, and an iteration loop.

---

## Cross-cutting workstreams (continuous, not phases)

- **Security:** threat-model each phase; secrets hygiene; least privilege; audit logging from Phase 1.
- **DevOps/Infra:** CI from Phase 0; CD + IaC maturing through Phase 10.
- **Observability:** instrument as you build (latency/cost from Phase 2), not retrofitted.
- **Compliance:** DLT process started early (lead time); consent/DNC designed into the dialer (Phase 4), enforced (Phase 9).
- **Design/UX polish:** keep the premium feel as pages go from mock → live; empty/loading/error states everywhere.
- **Docs:** API docs, runbooks, customer help — written alongside features.

## Environments

- **dev** (local: SQLite or local Postgres, mock/test providers) → **staging** (Postgres, LiveKit Cloud, Vobiz test DID) → **prod** (HA Postgres, autoscaled workers, prod trunk).

## Critical path & sequencing notes

- **1 → 2 → 3 → 4** is the spine (foundations → pipeline → telephony → scale). 5–8 layer on top of a working call.
- **9 (DLT) has external lead time** — start the registration paperwork during Phase 1–2, not Phase 9.
- **6 (metering) must precede any real dialing volume** to avoid uncontrolled spend.
- **10/11 gate launch;** don't open to real volume without observability + load proof.

## Definition of "production ready" (launch checklist)

- [ ] Multi-tenant isolation verified (RLS), secrets in KMS, pen-test passed
- [ ] DLT/TRAI approved; DNC + consent + retention enforced
- [ ] Credit metering accurate; payments + low-balance gates working
- [ ] Autoscaling proven at target concurrency; SLOs + alerting live; backups + DR tested
- [ ] Recording/transcript/extractor pipeline reliable; eval suite green
- [ ] On-call + runbooks + status page + support in place
- [ ] Every dashboard page live (no mock) with empty/loading/error states

## Risk register (top items)

| Risk | Mitigation |
|---|---|
| Vobiz SIP/codec/DTMF quirks | Validate early in Phase 3 with test DID; keep trunk config abstracted |
| Latency > 800 ms hurts UX | Stream everything; fast models; pre-warm workers; measure from Phase 2 |
| DLT approval delay | Start registration in Phase 1–2 (long lead time) |
| Runaway call cost | Metering + reserve + caps before scale (Phase 6) |
| Worker scaling/cold starts | Queue-depth autoscaling + pre-warm pool (Phase 10) |
| AMD accuracy (voicemail) | Tunable detection + retry policy; measure in beta |
