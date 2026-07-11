# Phino AI — Project Memory & Production-Readiness Handoff

> Single, self-contained context doc: what Phino AI is, everything built so far
> (Phases 0–9, all verified), and the exact path left to production.
> (Formerly "Vani AI" — some identifiers/paths/repo still use the old `vani` name.)
> Companion: `docs/PROJECT_STATE.md` (full handoff), `docs/implementation-roadmap.md`
> (phase plan), `docs/voice-calling-plan.md` (voice design). Last updated: Phase 9 complete.

---

## TL;DR — where we are
- **Phino AI** = a Vapi-style platform for **AI voice agents that make outbound phone calls** (India-first, English + Hindi/Hinglish). Outbound-only for now.
- **Phases 0–9 are DONE and verified** — including a real PSTN call, Hindi via Sarvam, call recording to S3, a power dialer, post-call AI, billing/metering, realtime monitoring, admin ops, and a full security + compliance hardening pass (RLS enforced on Postgres, secrets rotation, rate limiting, DNC, PII retention/erase, CI security scanning).
- **Rebrand Vani→Phino done**; **Phase 10 code-side hardening DONE this session** (see §Phase 10): containerization, observability, health probes, Redis-locked background loops + Arq dialer worker, KMS option, AMD baseline, Vite 8, and a **real Razorpay payment path** (webhook-verified top-ups; dev free-topup disabled in production).
- **Remaining to production is now mostly EXTERNAL/OPS, not code:** DLT/TRAI registration, credential rotation, managed Postgres/Redis + deploy, a Razorpay merchant account + frontend checkout button, pen-test, load test/beta. See `docs/GO_LIVE_CHECKLIST.md`.
- Code is on GitHub: **`udaydt/vani-ai-phase2`** (branch `main`), CI runs web build + server smoke + security scans on push.

---

## 1. What it is
A business signs up, configures an AI agent (voice + brain + script), connects provider accounts, and runs outbound calling campaigns; every call is transcribed, scored, and mined for structured data. Two apps in one product:
- **User dashboard** (`/dashboard/*`) — customers.
- **Admin dashboard** (`/admin/*`) — the Phino internal team (accounts, subscriptions, credits, oversight).

Landing page uses sales/outcome copy only (never names the tech stack). Product vocabulary differs from Vapi's: **AI Agents** (Assistants), **Outreach** (Campaigns), **Playground** (Test), **Conversations** (Call Logs), **Caller IDs** (Phone Numbers), **Extractors** (Structured Outputs), **Connections** (Integrations), **Live Monitor** (new). Theme: light + amber (brand `#f5a623`, glow `#f97316`), Archivo/Inter fonts.

## 2. Locked decisions / stack
| Area | Choice |
|---|---|
| Frontend | Vite + React 18 + TS + Tailwind + Framer Motion |
| Backend | Python 3.12 + FastAPI + SQLAlchemy 2.0 + Alembic + Pydantic v2 (managed by `uv`) |
| DB | **Postgres** in prod (Neon used for RLS verification); **SQLite** local dev — single `DATABASE_URL` |
| Telephony | **Vobiz** via SIP trunking |
| Realtime media | **LiveKit** Cloud + LiveKit SIP + LiveKit Agents worker |
| Voice pipeline | **Cascaded** STT → LLM → TTS |
| STT / LLM / TTS | Deepgram · Sarvam Saamvad (Hindi) / OpenAI / Cartesia · Sarvam Bulbul (Hindi) |
| Region | India-first (English + Hindi/Hinglish) → DLT/TRAI before prod dialing |
| Dialer | Power dialing (predictive later) |
| Plans | Launch / Scale / Enterprise |

## 3. Repo layout
```
Phino AI (repo root)
├── src/                # WEB app (React) — App.tsx routes, lib/api.ts, pages/{landing,auth,dashboard,admin}
├── server/             # BACKEND (FastAPI)
│   └── app/  main.py (routers + lifespan: dialer+post_call+retention loops)
│              core/ (config, database[2 engines], security, crypto, livekit, storage)
│              models.py · schemas.py · services.py · deps.py
│              calls.py · campaigns.py · dialer.py · post_call.py · billing.py · dnc.py · retention.py · audit.py
│              routers/ (auth, accounts, admin_ops, plans, overview, agents, connections,
│                        sip_trunks, caller_ids, calls, campaigns, extractors, billing,
│                        playground, internal, webhooks)
│              provision_trunk.py · provision_db_role.py · rotate_secrets.py
│              alembic/versions/ · tests/test_tenant_isolation.py
├── agent/              # VOICE WORKER (LiveKit Agents) — app/worker.py (cascaded pipeline), app/config.py
├── docs/               # PROJECT_STATE.md, implementation-roadmap.md, voice-calling-plan.md,
│                       # compliance-dlt-trai.md, security-pentest-readiness.md
├── infra/  docker-compose.yml   └── .github/workflows/ci.yml (build + smoke + security scan)
```

## 4. How to run
> Windows note: sandbox blocks spawning `cmd.exe`. Run `npm install` with the sandbox disabled; run local CLIs via node directly (`node ./node_modules/typescript/bin/tsc --noEmit`, `node ./node_modules/vite/bin/vite.js`). Console is cp1252 — avoid non-ASCII in `print()`.
```bash
# Web (repo root)              → http://localhost:5173
npm install ; npm run dev
# API (server/) — SQLite by default, auto-migrates + seeds on startup   → http://127.0.0.1:8000  (/docs)
uv sync --directory server
uv run --directory server uvicorn app.main:app --host 127.0.0.1 --port 8000
#   (runs WITHOUT --reload → restart after server edits. Lifespan starts 3 loops:
#    the power dialer, the post-call runner, and the PII retention sweeper.)
# Voice worker (agent/) — needs provider keys to actually converse
uv run --directory agent python -m app.worker download-files   # once (VAD model)
uv run --directory agent python -m app.worker dev
```
**Logins (seeded):** admin `admin@vani.ai / admin12345` (at `/admin`); test customer `livecall+1193945717@vani.test / test12345`. (Seed email is `SEED_ADMIN_EMAIL` in `server/.env`.)
**Postgres + RLS:** set `DATABASE_URL` (owner) + `TENANT_DATABASE_URL` + `TENANT_DB_PASSWORD` (non-owner `vani_app` role); run `python -m app.provision_db_role` once.

## 5. Credentials & config (real values live in gitignored `.env`, NOT in git)
- `server/.env` + `agent/.env`: LiveKit Cloud (url/key/secret), Vobiz SIP trunk (host/user/pass + `VOBIZ_OUTBOUND_TRUNK_ID`), **`LIVEKIT_OUTBOUND_TRUNK_ID=ST_PHpr4adgky26`**, Deepgram/OpenAI/Cartesia/Sarvam keys, AWS S3 (bucket `vani-call-recordings`, `ap-south-1`, private + presigned playback), `OPENAI_API_KEY` (post-call runner), `ENCRYPTION_KEY(S)` (Fernet/MultiFernet), rate-limit/abuse settings.
- `*.env.example` are scrubbed of live creds. User's test phone: **+918780120998**.
- `PUBLIC_BASE_URL` empty in dev (LiveKit can't reach localhost → worker reports call state via the internal API); set to an https tunnel/URL in prod for webhooks.

## 6. What's built & verified — Phases 0–9
- **0 Accounts/ops** — creds, monorepo, CI skeleton, docker-compose (config only).
- **1 Foundations** — customer auth + tenancy, Connections (encrypted BYO keys), Caller IDs, Agents + publish/versions, Alembic, Postgres-RLS scaffold.
- **2 Playground (WebRTC)** — cascaded STT→LLM→TTS in the browser.
- **3 First outbound call** ✅ real PSTN — Vobiz SIP trunk, dial service, signed LiveKit webhook receiver, `calls`/`call_events`/`transcript_segments`, Conversations UI.
- **4 Dialer/campaign engine** ✅ live — CSV→contacts (E.164/dedupe/DNC), in-process **power dialer** (concurrency, retries+backoff, IST quiet-hours), Outreach list + wizard.
- **5 Post-call intelligence** — Extractors + OpenAI summary/sentiment/disposition runner (`post_call.py`), captured-data + Extractors page.
- **6 Billing & metering** — per-minute credit debit via the immutable ledger (idempotent), zero-balance gate (402 / dialer pause), dev top-up, Settings → Billing.
- **7 Realtime monitoring** — active-call feed, listen-in (hidden subscribe), take-over (publish), warm transfer (SIP REFER), Live Monitor page.
- **8 Admin platform ops** — AuditLog + audit on admin mutations, cross-tenant Call Oversight, impersonation (login-as), platform health, real overview analytics.
- **9 Compliance & security hardening** ✅ verified on **Neon Postgres**:
  - **RLS real enforcement** — non-owner `vani_app` role (NOBYPASSRLS) + two engines (`get_db` tenant vs `get_privileged_db` admin) + USING/WITH CHECK on 17 tenant tables (migration `d9f4a1c7e2b8`); per-tx GUC via `after_begin`; isolation tests green (`tests/test_tenant_isolation.py`).
  - **Secrets** fail-closed (`validate_production()`) + MultiFernet rotation (`rotate_secrets.py`). **Auth/transport**: JWT `jti`, password policy, security-headers middleware. **Rate limiting** (`app/ratelimit.py`) + **abuse controls** (`app/abuse.py`: country allowlist, concurrency/daily dial caps).
  - **Compliance/privacy** (migration `a3c8e1f0b9d2` adds `calls.consent_disclosed` + `calls.redacted_at`): recording disclosure (agent says it before the first message), dial-time **DNC** + auto opt-out (`app/dnc.py`, caller says "do not call" → auto-suppress), **PII retention** sweeper + **right-to-deletion** (`POST /api/calls/{id}/erase` deletes recording+transcript, masks numbers) — `app/retention.py`.
  - **CI security scanning** pushed to GitHub (`udaydt/vani-ai-phase2`): pip-audit + bandit + npm audit (prod) + gitleaks.
  - **Deferred to Phase 10:** secrets → **KMS**. **External (runbooks provided, you execute):** the actual DLT/TRAI registration + a third-party pen-test.
- **UI de-mocking pass (post-Phase 9)** — every dashboard now shows real data:
  - Customer **Overview** wired to new `GET /api/overview` (per-tenant 7-day KPIs + week-over-week deltas, daily dialed/connected series, sentiment split) + real campaigns/recent calls, with proper loading/error/empty states. Previously 100% mock.
  - Admin: new cross-tenant `GET /api/admin/agents`, `/api/admin/campaigns`, `/api/admin/invoices`, and `GET /api/admin/overview/series` (monthly paid-invoice revenue + call minutes). AdminOverview/AdminBilling charts, AdminAgents/AdminCampaigns tables all real; fabricated “99.98% uptime” banner and AdminProviders pseudo-metrics removed.
  - **404 handling**: catch-all `NotFound` page; unknown `/dashboard/*`, `/admin/*` redirect to their overview (used to render a blank white page).
  - Removed bogus self-referencing `"phino-ai": "file:"` dependency from `package.json` (+ stale `node_modules/phino-ai` self-link).

## 7. Data model & API (high level)
**Tables:** plans, accounts, users, admin_users, credit_transactions (ledger), invoices, provider_connections, sip_trunks, caller_ids, agents, agent_versions, **calls** (+consent_disclosed/redacted_at), call_events, transcript_segments, campaigns, contacts, dnc_entries, extractors, extractor_results, audit_logs. All tenant tables carry `account_id` + RLS policies.
**Customer API** `/api/*`: auth, agents, connections, sip-trunks, caller-ids, **calls** (test/list/detail/active/hangup/monitor-token/transfer/recording/**erase**), **campaigns** (+contacts/start/pause/stop), **dnc**, **extractors**, **billing** (summary/topup), playground/token, internal (agent-runtime + call events/transcript), webhooks/livekit.
**Admin API** `/api/admin/*`: auth, accounts (+status/plan/credits/**impersonate**), plans, overview (analytics), **calls** (oversight), **audit**, **platform-health**.
**Background loops** (server lifespan): dialer · post_call · retention.

---

## 8. ▶️ NEXT STEPS FOR PRODUCTION READY
Prioritized. Phase 10 **code** is largely done (below); what remains is ops/infra + external.

### Phase 10 — CODE DONE this session ✅
- **Containerization:** `server/Dockerfile`, `agent/Dockerfile`, web `Dockerfile` (nginx, `nginx.conf`), `.dockerignore`s, `docker-compose.prod.yml` (web+api+dialer worker+agent+postgres+redis, healthchecks).
- **Observability** (`app/core/observability.py`): JSON structured logging, Sentry (guarded), OpenTelemetry FastAPI tracing (guarded); optional deps `uv sync --extra observability`. Health probes `/api/health/live` + `/api/health/ready`.
- **Scale-out:** Redis distributed lock (`app/core/locks.py`, no-op single-instance) guards ALL THREE background loops (dialer + post_call + retention) so replicas don't double-run; `DIALER_BACKEND=arq` → dedicated Arq dialer worker (`app/arq_worker.py`). Deps `redis`, `arq`.
- **KMS:** optional AWS KMS envelope encryption (`KMS_KEY_ID`) in `crypto.py`, back-compatible with existing Fernet ciphertext.
- **AMD baseline** in `agent/app/worker.py` (voicemail heuristic → `amd` event, optional hangup).
- **Payments (Razorpay):** `app/payments.py` (order create + HMAC webhook verify) + `/api/billing/order` + `/api/billing/webhook/razorpay` (idempotent credit grant); **dev `/billing/topup` now 403 in production** (no free credits). Config `RAZORPAY_*`.
- **Vite 5→8** (npm audit 0 vulns). All verified: web build, server boot + migrations + `/health/ready`, bandit clean, pip-audit clean.

### Phase 10 — REMAINING (ops/infra, not code)
1. **Postgres cutover** — managed Postgres (Neon/RDS); run `provision_db_role` (non-owner `phino_app`); migrate; verify RLS isolation tests per env. (Dev stays SQLite.)
2. **Deploy** the built images (staging → prod) with IaC/CD; wire health probes; set `PUBLIC_BASE_URL` (https) so LiveKit webhooks reach the backend.
3. **Provision managed Redis**; run the API with `DIALER_BACKEND=arq` + ≥1 Arq dialer worker; scale agent workers to target concurrency.
4. **Observability wiring** — set `SENTRY_DSN` + `OTEL_EXPORTER_OTLP_ENDPOINT`; build dashboards + SLOs/alerting.
5. **Capacity + resilience** — LiveKit/Vobiz SIP concurrency plan; Postgres backups + DR restore drill.
6. **(Optional) KMS** — set `KMS_KEY_ID`, then `rotate_secrets.py` to re-encrypt.

### Phase 11 — Pre-launch QA & private beta
- Load/soak tests at target concurrency; eval/Test-Suite replays (regression on prompt/model changes); full UAT across every page; accessibility + responsive pass; user docs + onboarding; a handful of real beta customers under watch. Exit: beta completes real campaigns, no Sev-1s, metrics within SLO.

### Phase 12 — Production launch
- Runbooks + on-call rotation; status page; billing reconciliation job; launch comms; GA. Post-launch backlog: inbound calls, predictive dialing, more languages, CRM integrations, customer-facing API/webhooks.

### Cross-cutting to-do (do alongside the phases)
- ~~**AMD**~~ — **baseline DONE** (`agent/app/worker.py`; heuristic voicemail detection). Acoustic AMD is a later upgrade.
- ~~**Real payment gateway**~~ — **Razorpay DONE end-to-end** (backend order + webhook-verified grant; dev topup blocked in prod; **frontend Razorpay Checkout button** in Settings→Billing, degrades gracefully when payments off). STILL NEEDED: a Razorpay merchant account (keys) + webhook registration.
- **Beta gating DONE** — `SIGNUP_INVITE_CODE` makes signup invite-only (form has an invite-code field; blank config = open signup). Billing summary exposes `paymentsEnabled`/`devTopupEnabled` so the UI shows checkout vs dev-topup vs admin-grant. Runbook: `docs/BETA_LAUNCH.md`.
- ~~**Vite major upgrade** (5→8)~~ — **DONE** (Vite 8.1.3; prod build green).
- Consider code-splitting the web bundle (single ~1.5 MB JS chunk; Vite warns at build).

### External / owner action items (start now — lead time)
- **DLT/TRAI registration** for Indian outbound (entity/header/consent/templates) — **required before production dialing**, long external lead time. Runbook: `docs/compliance-dlt-trai.md`.
- **Third-party pen-test** — schedule it. Runbook: `docs/security-pentest-readiness.md`.
- Provision prod **managed Postgres + KMS** and a **payment gateway** account.

---

## 9. Pointers
- **Read first:** `docs/PROJECT_STATE.md` (canonical handoff), then this file.
- Roadmap: `docs/implementation-roadmap.md`. Compliance/security runbooks: `docs/compliance-dlt-trai.md`, `docs/security-pentest-readiness.md`.
- Claude memory index: `.claude/projects/.../memory/MEMORY.md` → `roadmap-status.md` (status board) + `project-vani-ai.md` (full per-phase build log).
- GitHub: `udaydt/vani-ai-phase2` (branch `main`); CI = build + server smoke + security scan on push.
- Working style used throughout: build backend slice → smoke via API → wire frontend → verify in browser; restart backend after server edits (no `--reload`); real dialing tested only against the owner's own consenting number.
