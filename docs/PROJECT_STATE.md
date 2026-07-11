# Phino AI — Project State & Handoff

> **Purpose:** single source of truth for an AI agent (or developer) picking up this
> project in a new session. Read this first. It covers what Phino AI is, the locked
> decisions, the full tech stack, the file layout, exactly what's built and verified,
> how to run everything, and what each remaining phase entails.
>
> Companion docs: [`docs/voice-calling-plan.md`](./voice-calling-plan.md) (voice design),
> [`docs/implementation-roadmap.md`](./implementation-roadmap.md) (phase roadmap).
> Last updated: **Phase 3** (outbound-call backend slice + Conversations live; real
> PSTN dial pending provider keys + a test number).

---

## 1. What Phino AI is

A **Vapi-style platform for AI voice agents that make outbound phone calls** — a
business signs up, configures an AI agent (voice + brain + script), connects its
provider accounts, and runs outbound calling campaigns; every call is transcribed,
scored, and mined for structured data. **Outbound-only** for now (inbound is future).

Two apps in one product:
- **User dashboard** (`/dashboard/*`) — for customers.
- **Admin dashboard** (`/admin/*`) — for the Phino AI internal team (manage accounts,
  subscriptions, credits, providers).

We are explicitly building "another Vapi AI," but with **our own product vocabulary**
(see §6) and a **sales-focused, premium light theme** (FluxReal-inspired).

---

## 2. Locked decisions (do not relitigate)

| Decision | Choice |
|---|---|
| Frontend | Vite + React 18 + TypeScript + Tailwind + Framer Motion |
| Backend | Python + FastAPI + SQLAlchemy 2.0 + Alembic + Pydantic v2 |
| DB | **Postgres** in prod; **SQLite** for local dev (single `DATABASE_URL`) |
| Telephony | **Vobiz** via **SIP trunking** (confirmed) |
| Realtime media / sessions | **LiveKit** (Cloud to start) + LiveKit SIP + LiveKit Agents worker |
| Voice pipeline | **Cascaded** STT → LLM → TTS (not speech-to-speech) |
| STT | Deepgram · Azure · Saamvad (Sarvam) |
| LLM | OpenAI |
| TTS | Cartesia · Sarvam Bulbul v3 |
| Region / language | **India-first**: English + Hindi/Hinglish (→ DLT/TRAI applies before prod dialing) |
| Dialer | **Power dialing** first (predictive later) |
| Telephony model | **Both, day one (full Vapi parity):** platform-managed Vobiz trunk **and** self-serve **BYO SIP trunk** per workspace |
| Plans | Launch / Scale / Enterprise |

**Product rules:**
- **Landing page:** sales/outcome copy only — **never** mention the tech stack
  (LiveKit/OpenAI/Deepgram/Cartesia/Sarvam/STT/TTS/CSV/API). Premium, animated.
- **Vocabulary must differ from Vapi's** (see §6).

---

## 3. Repo layout (monorepo)

```
Phino AI Phase 2/
├── src/                      # WEB app (React) — lives at repo root
│   ├── App.tsx               # routes (providers + guards)
│   ├── main.tsx              # entry (StrictMode + BrowserRouter)
│   ├── lib/                  # api.ts, adminAuth.tsx, userAuth.tsx, types.ts, mockData.ts, utils.ts
│   ├── hooks/useApi.ts       # tiny fetch hook (loading/error/refetch)
│   ├── components/           # layout/ (AppShell, Navbar, Footer), shared/, ui/, admin/, auth/
│   └── pages/                # landing/, auth/, dashboard/, admin/
├── server/                   # BACKEND API (FastAPI)
│   ├── app/
│   │   ├── main.py           # app, CORS, routers, lifespan(=migrate+seed)
│   │   ├── core/             # config.py, database.py, security.py, crypto.py
│   │   ├── models.py         # all SQLAlchemy models
│   │   ├── schemas.py        # all Pydantic schemas (camelCase out)
│   │   ├── services.py       # credit ledger + account/plan logic
│   │   ├── deps.py           # auth deps (admin + user + tenant GUC)
│   │   ├── migrate.py        # run_migrations() = alembic upgrade head
│   │   ├── seed.py           # init_db() + demo data
│   │   └── routers/          # auth, accounts, plans, overview (admin);
│   │                         # customer_auth, agents, connections, sip_trunks,
│   │                         # caller_ids, playground, internal (customer/worker)
│   ├── alembic/              # env.py + versions/ (baseline + RLS)
│   ├── alembic.ini
│   ├── pyproject.toml        # uv-managed
│   ├── .env / .env.example   # .env is gitignored and holds real creds
│   └── phino_dev.db           # local SQLite (gitignored)
├── agent/                    # VOICE WORKER (LiveKit Agents, Python)
│   ├── app/worker.py         # entrypoint: cascaded STT→LLM→TTS pipeline
│   ├── app/config.py         # fetch runtime config from backend
│   ├── pyproject.toml
│   └── .env / .env.example
├── infra/README.md + docker-compose.yml   # local Postgres+Redis+MinIO (needs Docker)
├── .github/workflows/ci.yml  # web build + server migrate/import
└── docs/                     # this file + voice-calling-plan.md + implementation-roadmap.md
```

> **Environment notes (Windows):** Docker is **not** installed (compose is config-only).
> `uv` and Node are installed. Network installs (`uv sync`, `npm install`) need the
> sandbox disabled. Console is cp1252 — **no non-ASCII in `print()`**. PowerShell
> `-replace` is case-insensitive; in `-f`/format strings avoid `${n}` (parsed as a var).

---

## 4. How to run everything

```bash
# 1) WEB (repo root)
npm install
npm run dev                                  # http://localhost:5173

# 2) API (server/)  — defaults to SQLite, auto-migrates + seeds on startup
uv sync --directory server
uv run --directory server uvicorn app.main:app --reload --port 8000   # http://127.0.0.1:8000  (/docs)

# 3) VOICE WORKER (agent/) — needs provider keys to actually converse
uv sync --directory agent
uv run --directory agent python -m livekit.agents download-files      # once
uv run --directory agent python -m app.worker dev

# Optional local infra (needs Docker Desktop)
docker compose up -d                         # Postgres:5432 Redis:6379 MinIO:9000/9001
```

**Logins (seeded):**
- Admin: `admin@phino.ai` / `admin12345` (at `/admin`)
- Customers: self-signup at `/login` (creates a workspace + 50 welcome credits)

**Env:** `web` uses `VITE_API_BASE_URL` (default `http://127.0.0.1:8000`).
`server/.env` and `agent/.env` hold LiveKit + Vobiz creds (already filled). The app
loads `.env`, **not** `.env.example` — keep real secrets in `.env` (gitignored) and
scrub them from `.env.example` before any public git push.

---

## 5. Architecture — outbound call lifecycle (target design)

```
User panel → Backend + Dialer → LiveKit (Room + SIP) → Vobiz SIP trunk → PSTN → Customer
                                     ↕ media                                   ↕ audio
                          AI Agent worker (LiveKit Agents): STT → LLM → TTS, VAD, barge-in
```
Supporting: LiveKit Egress → S3 recordings · webhooks → backend · post-call Extractors ·
per-minute credit debit via the ledger · realtime (WS/SSE) progress to the panel.

**Playground (Phase 2, built):** same pipeline but **WebRTC** — the browser joins a
LiveKit room and talks to the agent; no telephony. This de-risks the voice loop.

---

## 6. Product vocabulary (Vapi term → our term)

| Vapi | Phino AI | Route |
|---|---|---|
| Assistants | **AI Agents** | `/dashboard/agents` |
| Campaigns | **Outreach** | `/dashboard/outreach` |
| Test / Talk to Assistant | **Playground** | `/dashboard/playground` |
| Call Logs | **Conversations** | `/dashboard/conversations` |
| Phone Numbers | **Caller IDs** | `/dashboard/caller-ids` |
| Structured Outputs | **Extractors** | `/dashboard/extractors` |
| Integrations | **Connections** | `/dashboard/connections` |

> Internal code identifiers may still say Campaign/CallLogs/etc. — only UI strings +
> routes were renamed.

Design system: light theme; `night` (#0e0f13) text, **brand amber** #f5a623, glow
orange #f97316, navy for product mockups. Fonts: **Archivo** (display) + **Inter** (body).
Custom components in `src/components/shared`: `AnimatedSection`, `AnimatedIcons`
(IconTile/Sonar/TypingDots), `VoiceWave`, `GradientOrb`, `SpotlightCard`, etc.

> **Framer-motion gotcha (important):** `AnimatePresence mode="wait"` STALLS in this
> app (exit-complete never fires → tab/route content never swaps; NOT StrictMode).
> Fix used everywhere: drop `AnimatePresence` + `exit`, keep a **keyed `motion.div`**
> (instant swap + fade-in). The app's route transitions also avoid AnimatePresence
> for this reason. **Do not reintroduce `mode="wait"` for keyed content swaps.**

---

## 7. Data model (SQLAlchemy — `server/app/models.py`)

- **Account** = the workspace/tenant (company, owner_name, email, status
  active|trial|suspended, plan_id, minutes_used/included, monthly_value_cents,
  lifetime_spend_cents, **credit_balance**, joined_at/renews_at). The admin panel
  and customer side share this table.
- **User** — customer login (account_id, email unique, password_hash, role owner|admin|member).
- **AdminUser** — Phino team (separate from User; global, no tenant).
- **Plan** — launch/scale/enterprise (price_label, minutes_included, features JSON, mrr math).
- **CreditTransaction** — **immutable ledger** (kind grant/purchase/refund/debit/expiry/adjustment,
  signed amount, balance_after, reason, idempotency_key). Source of truth for credits.
- **Invoice** — number, amount_cents, status.
- **ProviderConnection** — BYO provider key (provider, category voice|transcription|model,
  `secret_encrypted` via Fernet, secret_last4).
- **SipTrunk** — platform or BYO carrier (name, provider, direction, sip_host,
  auth_username, `auth_password_encrypted`, is_platform, livekit_trunk_id).
- **CallerId** — number (e164, label, trunk_id→SipTrunk, billing platform|byo).
- **Agent** — editable `draft_config` (JSON) + status + published_version_no + stats.
- **AgentVersion** — immutable published config snapshot.

All tenant tables carry `account_id` and are filtered app-side; **Postgres RLS**
policies (migration `4eac98fb19fa`) add defense-in-depth keyed on the
`app.phino_account_id` GUC (set per-request in `deps.get_current_user`; no-op on SQLite,
inert under Postgres owner-bypass until a non-owner role is set in Phase 9).

---

## 8. API surface (all under `/api`)

**Admin** (`/api/admin/*`, JWT scope=admin):
`auth/login`, `auth/me`, `overview`, `accounts` (list/detail/status/plan), `accounts/{id}/credits` (GET + grant), `plans`.

**Customer** (`/api/*`, JWT scope=user, tenant-scoped):
- `auth/signup` (creates Account+owner User+50 welcome credits), `auth/login`, `auth/me`
- `agents` (CRUD + `{id}/publish`)
- `connections` (CRUD + `{id}/test`) — encrypted keys, never returned (last4 only)
- `sip-trunks` (CRUD) · `caller-ids` (CRUD)
- `playground/token` → LiveKit join JWT + agent-dispatch config

**Internal** (`/api/internal/*`, header `X-Internal-Token`): `agent-runtime` → agent
config + decrypted tenant provider keys (used by the worker).

Auth: JWT carries `scope` ("admin" vs "user") + `account_id`. Tokens are HS256.
Provider/SIP secrets encrypted with **Fernet** (`core/crypto.py`; key from
`ENCRYPTION_KEY` else derived from `JWT_SECRET` in dev). Pydantic responses are
**camelCase** to match the frontend types.

---

## 9. STATUS — what's built & verified

### ✅ Frontend (Phase 2 frontend complete)
- Landing page: sales-focused, premium, animated; no tech-stack mentions. Sections:
  Hero, LogoStrip, UseCases, Features, Showcase, HowItWorks, Testimonials, Pricing, CTA.
- **Admin dashboard — wired to API:** login + guard, Accounts (list/filter/search/paginate
  + manage drawer: plan change, **grant credits**, suspend), Plans, Overview (stats + top accounts).
  Other admin pages (Agents/Campaigns/Providers/Billing) still illustrative.
- **User dashboard — wired to API:** customer auth (signup/login/guard), AppShell
  (workspace + real credits), **Agents** (list + builder create/edit/**publish**),
  **Connections** (provider keys + BYO SIP trunks), **Caller IDs** (add/delete, trunk+billing),
  **Settings** (profile/keys/billing/team from `/me`), **Playground** (live LiveKit call).
  Still mock (need call data → Phase 4/5): Overview, Conversations, Extractors, Outreach.

### ✅ Backend
- Admin API (auth, accounts, subscriptions, **credit ledger**, plans, overview) — verified.
- Customer API (auth/tenancy, agents+publish, connections, sip-trunks, caller-ids) — verified.
- **Alembic** is the schema source of truth (baseline `b43d4aff6613` + RLS `4eac98fb19fa`);
  migrations + seed run on startup. CI runs `alembic upgrade head`.
- Encryption (Fernet), token scopes, tenant isolation (app-layer + Postgres RLS scaffold).

### ✅ Voice (Phase 2)
- `POST /api/playground/token` mints LiveKit JWT + dispatch config — **verified** (decoded).
- Browser **joins a live LiveKit Cloud room** via `livekit-client` — **verified**.
- Agent worker (livekit-agents 1.6.0): cascaded Deepgram→OpenAI→Cartesia + Silero VAD —
  **registers with LiveKit Cloud** (id AW_…, region India West) and, on a Playground call,
  **was dispatched into the room + fetched config**, failing only at the missing
  `DEEPGRAM_API_KEY`. End-to-end wiring proven.

### 🟡 Voice (Phase 3 — outbound call) — backend slice built + verified, live PSTN leg pending creds
- **Schema:** `calls`, `call_events`, `transcript_segments` tables + migration
  `cb0f2b9d689e` (RLS-policied; applied on SQLite). Models in `server/app/models.py`.
- **LiveKit SIP outbound trunk** registered from the Vobiz creds (id `ST_PHpr4adgky26`,
  stored as `LIVEKIT_OUTBOUND_TRUNK_ID` in `server/.env`). Helper `app/core/livekit.py`;
  re-runnable provisioner `python -m app.provision_trunk` (reuses an existing match).
- **Dial service** `POST /api/calls/test` (agentId, toNumber, callerIdId?) — dispatches
  the agent into a fresh room then `CreateSIPParticipant` on the Vobiz trunk. Plus
  `GET /api/calls`, `GET /api/calls/{id}` (events+transcript), `POST /api/calls/{id}/hangup`.
- **State machine + audit** in `app/calls.py` (`apply_status` funnels timestamps + events).
  Driven by: the dial endpoint, the **signed LiveKit webhook receiver**
  (`POST /api/webhooks/livekit`, prod), and the **agent worker** reporting over internal
  endpoints (`/api/internal/calls/{id}/events` + `/transcript`) — the dev path, since
  LiveKit Cloud can't reach localhost (set `PUBLIC_BASE_URL` to a tunnel to use webhooks).
- **Worker** (`agent/app/worker.py`) handles `mode:"outbound"`: posts answered/ended
  lifecycle + final transcript turns back to the backend (Playground path unchanged).
- **Frontend:** Conversations (`src/pages/dashboard/CallLogs.tsx`) is **off mock** — live
  list (polls while a call is active), detail drawer (status, transcript, call timeline,
  error), and a **"Place test call"** modal (agent + number + caller ID). `userApi` gains
  `listCalls/getCall/placeTestCall/hangupCall`.
- **Verified (2026-06-16):** migration applies; trunk provisions; dial endpoint validates
  (bad number→400, no real dial); the full call pipeline (create→answered→transcript→
  completed via the real internal endpoints) renders live in Conversations (list + drawer
  + transcript + timeline) in the browser, zero console errors. Found+fixed a real bug:
  SQLite returns naive datetimes → terminal-state duration math (`aware_now - naive`) 500'd
  (normalized in `apply_status`); and `timeAgo` now treats tz-less timestamps as UTC.
- **NOT yet done (needs your input):** an actual phone ringing — requires a consenting
  **destination number** + provider keys (Deepgram/OpenAI/Cartesia) for the agent to talk.
  Also a confirmed outbound-enabled **Caller ID DID** on the Vobiz trunk, and Vobiz
  codec/DTMF/concurrency confirmation. Egress→S3 recording deferred (your call).

### ✅ First real outbound call — DONE (2026-06-16)
Provider keys (Deepgram/OpenAI/Cartesia) in `agent/.env`; worker registered
(`AW_…`, India West). Placed a call from a workspace (Caller ID `+917971542862`,
Vobiz DID) to a real mobile (`+91…`): the phone **rang**, was answered (SIP
participant joined the room), and the agent **conversed** — agent spoke its first
message, Deepgram transcribed the human reply, OpenAI+Cartesia replied. Backend
recorded status `queued→dialing→in-progress`, the event timeline, and the live
transcript via the worker's internal reporting; visible in the API + Conversations.
Cascaded STT→LLM→TTS over the Vobiz SIP trunk is proven end-to-end.

### ✅ Sarvam (Hindi/Hinglish) + call recording — built & VERIFIED LIVE (2026-06-16)
> Verified on a real call to a mobile: agent spoke Hindi via **Sarvam Bulbul** (`bulbul:v2`,
> speaker `anushka`, `hi-IN`), **Sarvam Saamvad** (`saarika:v2.5`, `hi-IN`) transcribed the
> caller's Hindi (Devanagari), and the call audio was recorded by **LiveKit Egress → private
> AWS S3** (`phino-call-recordings`, ap-south-1) and played back in-app via a **presigned URL**
> (HTTP 200, valid OGG/Opus). IAM gotcha: the egress IAM user needs `s3:PutObject` (a missing
> policy caused AccessDenied — caught by a pre-flight check). Also fixed a status-race where the
> dial endpoint's late commit could clobber the worker's "answered" update (now commits "dialing"
> before the egress step + refreshes before persisting recording fields).

- **Sarvam wired into the worker:** `livekit-plugins-sarvam` installed; the worker
  now builds STT/TTS **from the agent's configured provider** — `Deepgram`/`Cartesia`
  for English, `Saamvad (Sarvam)`/`Sarvam Bulbul v3` for Hindi/Hinglish (language label
  → BCP-47, e.g. "Hindi + English" → hi-IN). Verified: plugin loads + provider selection
  picks the right classes. Live Hindi conversation just needs a Sarvam-configured agent
  on a call. `SARVAM_API_KEY` in `agent/.env`.
- **Call recording (LiveKit Egress → S3):** on dial, an audio-only room-composite egress
  uploads to S3-compatible storage (`app/core/livekit.start_call_recording`, OGG);
  `calls.recording_egress_id`/`recording_status`/`recording_url` (migration `f44e519213f5`);
  egress webhooks capture the final URL; hangup stops egress; Conversations drawer shows a
  real `<audio>` player + Download (UI verified). **Config-driven** via `S3_*` — gracefully
  skipped (call still works) until a bucket is set. Endpoint covers AWS S3 / Cloudflare R2 /
  MinIO. **Needs S3/R2 creds to store + verify a real recording.**

### 🟡 Phase 4 — Dialer / campaign engine — built (2026-06-16)
- **Model:** `Campaign` (agent/caller/status/concurrency/max_attempts/retry_minutes/
  quiet-hours+timezone/stats), `Contact` (e164/status/attempts/next_attempt_at/fields),
  `DncEntry` (account+e164 unique). Migration `2de21d931001` (RLS-policied).
- **API:** `/api/campaigns` (list/create/detail/start/pause/stop/delete),
  `/api/campaigns/{id}/contacts` (CSV rows → E.164-normalized/deduped/DNC-filtered contacts),
  `/api/dnc` (list/add/remove). Reusable `calls.place_call()` extracted from the test-call
  endpoint and shared with the dialer.
- **Dialer:** in-process asyncio loop (`app/dialer.py`, started in lifespan) — per running
  campaign: reconciles in-flight calls, enforces **power-dialing concurrency**, IST
  **calling-hours** window, **retry w/ backoff** (max_attempts), DNC; auto-completes.
  (Redis/Arq + dedicated workers is the Phase 10 swap; same state machine.)
- **Frontend:** Outreach list (`Campaigns.tsx`) + 4-step create wizard (`CampaignCreate.tsx`)
  wired off mock — real agents/caller IDs, CSV upload → ingest → launch, live progress
  polling, pause/resume/stop. Verified in the browser.
- **Verified LIVE (2026-06-16):** started a 1-contact campaign → the dialer placed a
  `mode=campaign` call to a real mobile, it connected (37s, recorded), the dialer reconciled
  it to `done` + `connected=1` and **auto-completed** the campaign; the DNC-listed number was
  suppressed (never dialed). Create/ingest (normalize/dedupe/invalid)/DNC + Outreach UI also verified.

### ✅ Phase 5 — Post-call intelligence — built & verified (2026-06-16)
- **Model:** `Extractor` (name/description/typed fields JSON/attached agent_ids/status),
  `ExtractorResult` (call_id/extractor_id/data); `Call.disposition` + `Call.processed_at`.
  Migration `68bbe84bd92f` (RLS-policied).
- **API:** `/api/extractors` (CRUD, captures count + latest capture); call detail now
  carries `disposition` + `captured[]` (per-extractor results).
- **Runner** (`app/post_call.py`, background loop in lifespan): for each completed call
  not yet processed, runs OpenAI (`gpt-4o-mini`, off the event loop via threads) over the
  transcript → summary + sentiment + disposition, then fills each active attached
  extractor's schema → ExtractorResult. OpenAI key: tenant connection else server `OPENAI_API_KEY`.
- **Frontend:** Extractors page off mock (list, summary strip, detail drawer, **New
  Extractor** modal with a field builder, delete); Conversations drawer gains **Call
  analysis** (summary + sentiment + disposition) and **Captured data** sections.
- **Verified:** created `call_outcome` extractor → reprocessed real completed calls →
  summary/sentiment/disposition + captured data appear in the API and the Conversations +
  Extractors UI (screenshot).

### ✅ Phase 6 — Billing & metering — built & verified (2026-06-16)
- **Rates** (config): `credits_per_minute=1` (1 credit = 1 billed minute), `cents_per_minute=8`
  (≈$0.08/min blended, for the per-call dollar cost), `min_balance_credits=1`.
- **Metering** (`app/billing.py`): `meter_call` runs from `apply_status` when a call goes
  terminal — answered calls debit `billed_minutes` credits via the **immutable ledger**
  (idempotency key `call-debit-{id}`, fully idempotent), set `call.cost_cents`, bump
  `account.minutes_used`. Telephony split (decision #6): same AI-minute rate for platform
  & BYO (carrier bills BYO telephony separately).
- **Gate**: out-of-credits blocks dialing — test-call endpoint returns **402**, dialer skips
  the campaign until top-up. "Zero balance stops dialing."
- **API**: `/api/billing/summary` (balance, plan, minutes, rate, recent ledger txns) +
  `/api/billing/topup` (dev-simulated credit grant via `kind=purchase`; a real Razorpay/
  Stripe webhook calls the same `billing.topup`).
- **Frontend**: Settings → Billing off mock (real balance, low-balance warning, top-up
  buttons, minutes bar, transaction history); per-call cost shows in Conversations.
- **Verified:** metered a real 37s call → 1 credit debited + $0.080 cost + minutes_used,
  idempotent on repeat; 0-balance account → 402 (no dial); summary + top-up (549→649) live
  in the Settings UI (screenshot).

### ✅ Phase 7 — Realtime monitoring & control — built & verified (2026-06-16)
- **API:** `GET /api/calls/active` (live-call feed); `POST /api/calls/{id}/monitor-token`
  (LiveKit join token — **listen** = subscribe-only + `hidden`, **takeover** = `can_publish`);
  `POST /api/calls/{id}/transfer` (warm transfer the SIP leg via REFER → `tel:` number);
  reuses `/hangup`.
- **Frontend:** new **Live Monitor** page (`/dashboard/monitor`, nav under Observe) — active
  feed (polls 2.5s), selected call's live transcript (polls), **Listen in** (joins the room
  subscribe-only via livekit-client, plays audio), **Take over** (publishes mic / barge-in),
  **Transfer** to a number, **End call**.
- **Verified:** active feed (200); monitor-token grants decoded — listen=`canPublish:false`
  +`hidden:true`, takeover=`canPublish:true`+`hidden:false`; transfer rejects non-live (400);
  Monitor page renders (empty state, nav, no console errors). Full live listen-in/takeover/
  transfer audio needs a call held in progress (paths mirror the proven Playground join).

### ✅ Phase 8 — Admin platform ops — built & verified (2026-06-16)
- **Model:** `AuditLog` (admin_id/admin_email/action/target/account_id/detail/data) — global
  admin table (no RLS). Migration `e6c3ec43a65a`.
- **API (admin):** `GET /api/admin/calls` (cross-tenant call oversight + company + filters),
  `POST /api/admin/accounts/{id}/impersonate` (mints a scope=user token for the account owner +
  audit), `GET /api/admin/audit`, `GET /api/admin/platform-health` (livekit/vobiz/s3/openai
  configured + live counts); `/overview` extended with total/active calls, minutes, credits
  consumed. Grant-credits / plan-change / suspend now write **audit** entries.
- **Frontend (admin):** Overview gains real call/usage stat cards + a Platform-health panel
  (replacing the mock provider list); new **Call Oversight** (`/admin/calls`) + **Audit Log**
  (`/admin/audit`) pages under Operate; **"Log in as customer"** (impersonate) button in the
  Accounts manage drawer (opens the customer dashboard in a new tab).
- **Verified:** overview analytics, platform health (all 4 services configured), cross-tenant
  calls (with company), impersonation token (scope=user + matching account), audit entry written;
  admin Calls/Audit/Overview pages render in the browser (DOM-verified).

### 🟢 Phase 9 — Security hardening (technical scope) — built & verified (2026-06-20)
> Per decision, this pass is **technical security only**; the India-regulatory / consent
> track (DLT-TRAI, recording disclosure, dial-time DNC, PII retention/right-to-deletion,
> pen-test, full KMS) is **deferred to a later compliance milestone** (tracked, not lost).

- **WS2 — Secrets fail-closed + rotation:** `Settings.validate_production()` refuses to
  boot in prod with a default `JWT_SECRET` / empty `ENCRYPTION_KEYS` / default
  `INTERNAL_API_TOKEN` / localhost CORS (called in `main.lifespan`). `core/crypto.py`
  switched Fernet→**MultiFernet** reading `ENCRYPTION_KEYS` (primary encrypts, all tried on
  decrypt; dev JWT-derived fallback only when not production). New `python -m
  app.rotate_secrets` re-encrypts ProviderConnection + SipTrunk secrets to the new primary.
- **WS3 — Auth/transport:** JWT now carries a `jti`; `SignupIn` enforces a password policy
  (≥10 chars, not all-numeric → 422); security-headers middleware (nosniff, X-Frame-Options
  DENY, Referrer-Policy; HSTS in prod) in `main.py`.
- **WS4 — Rate limiting & abuse controls:** `app/ratelimit.py` (in-process token-bucket +
  login lockout, Redis-ready) — per-IP throttle + 5-failure lockout on `/auth/login`,
  per-IP signup cap, per-account caps on `/calls/test`, `/campaigns/{id}/start`,
  `/billing/topup`. `app/abuse.py` — destination-country allowlist + per-account concurrency
  & rolling-24h dial caps, enforced in the test-call endpoint (raises) and the dialer (skips/
  suppresses). All knobs in `config.py` / `.env.example`.
- **WS1 — Postgres cutover + REAL RLS enforcement (verified on Neon Postgres 18):** new
  migration `d9f4a1c7e2b8` recreates all **17** `tenant_isolation` policies with
  **USING + WITH CHECK** (closes the forged-`account_id` insert hole). Two engines in
  `core/database.py` — a **tenant engine** (non-owner `phino_app` role, RLS-enforced) for
  customer routes and a **privileged engine** (owner, bypasses RLS) for admin/internal/
  webhook/auth + background loops, via a new `get_privileged_db` dep (admin/internal/webhook/
  customer-auth routers aliased to it; `get_current_admin` too). Leak-free per-tx GUC via a
  session **`after_begin`** event that re-stamps `app.phino_account_id` on every transaction
  (survives mid-request commits). `python -m app.provision_db_role` creates `phino_app`
  (NOBYPASSRLS) with **selective grants** — DML on tenant tables + SELECT on `plans`, and
  intentionally **no grant on `admin_users`/`audit_logs`**. `server/tests/test_tenant_isolation.py`
  (4 assertions) **passes on Postgres**: tenant sees only own rows; empty GUC → 0 rows
  (fail-closed); forged-account insert rejected by WITH CHECK; privileged engine spans
  tenants. Full admin+customer app smoke green on Postgres. **Bug caught by the role split
  (invisible on SQLite):** `get_current_admin` read `admin_users` on the tenant engine →
  permission denied; fixed to use `get_privileged_db`.
- **WS5 — CI dependency/secret scanning (done & pushed):** repo **git-init'd + committed +
  synced to GitHub** (`udaydt/phino-ai-phase2`, branch `main`); pre-commit secret scan + the
  `.gitignore` confirm no `.env`/`.db`/secrets are tracked. New `security` job in
  `.github/workflows/ci.yml`: **pip-audit** (server+agent), **bandit** SAST (server, fails on
  med/high), **npm audit** (`--omit=dev` → gates production deps), **gitleaks** (full history).
  Triage + fixes: `pydantic-settings` 2.14.1→**2.14.2** (server pip-audit now clean); esbuild
  pinned via package.json `overrides` to **^0.25.0** (resolved 0.25.12; `npm run build` verified)
  → production web deps **0 vulnerabilities**; agent clean; bandit no med/high. **Deferred:** a
  Vite major upgrade (5→8) for 3 remaining **dev-server-only** advisories (`server.fs.deny`
  bypass, optimized-deps path traversal, launch-editor UNC) — they don't affect the prod build.
- **Dev still defaults to SQLite** (RLS inert there); set `DATABASE_URL` + `TENANT_DATABASE_URL`
  + `TENANT_DB_PASSWORD` to run on Postgres (see `.env.example`). Verification used a throwaway
  Neon DB; the `phino_app` password used there should be rotated for any real use.

### 🟢 Phase 9 — Compliance & privacy — built & verified (2026-06-20)
> The deferred compliance bundle, built as in-product features + runbooks. **KMS stays
> Phase 10** (your decision); the DLT/TRAI registration + pen-test are external, driven by
> the docs below. Migration `a3c8e1f0b9d2` adds `calls.consent_disclosed` + `calls.redacted_at`.

- **WS-A Recording disclosure:** per-agent `recording_disclosure` (in `AgentConfig`/draft_config)
  → returned by `agent_runtime` → the worker speaks it **before** the first message on outbound
  calls ([agent/app/worker.py](../agent/app/worker.py)); `place_call` stamps `Call.consent_disclosed`
  when a disclosure + recording are configured. UI: "Recording disclosure" field in the agent
  builder (+ "Use recommended") and a **"Recording disclosed"** badge in the Conversations drawer.
- **WS-B Dial-time DNC + auto opt-out:** `app/dnc.py` (`is_suppressed`/`suppress`); test-call
  endpoint → **409** on a DNC number, the dialer suppresses, and `place_call` has a last-line
  guard (records a canceled "dnc-suppressed" call). Post-call `do_not_call` disposition →
  **auto-adds the number to DNC** + suppresses its pending contacts.
- **WS-C PII retention + right-to-deletion:** config windows `RECORDING_/TRANSCRIPT_RETENTION_DAYS`
  + `PII_REDACT_AFTER_DAYS` (0 = off); `app/retention.py` sweeper loop (lifespan, privileged
  session, only runs if a window is set) deletes recordings (S3 `storage.delete_object`) +
  transcripts and masks numbers past their window. On-demand **`POST /api/calls/{id}/erase`**
  (deletes recording + transcript, masks numbers, stamps `redacted_at`); UI "Delete recording &
  transcript" action + "PII erased" state in the drawer.
- **WS-D Docs:** [compliance-dlt-trai.md](./compliance-dlt-trai.md) (registration runbook +
  the in-product controls that support it) and [security-pentest-readiness.md](./security-pentest-readiness.md)
  (scope, trust boundaries, controls, known gaps, test accounts, rules of engagement).
- **Verified:** SQLite TestClient (disclosure flow, DNC→409, erase, retention sweep, auto-opt-out)
  + browser (agent-builder field, drawer badge + erase, zero console errors) + **Neon Postgres
  under RLS** (isolation 4/4 still green, DNC→409, erase works through the tenant engine).

### 🟢 Phase 10 (partial) — Production hardening: infra, observability, scale (2026-07-07)
> Code-side production-readiness pass. Cloud provisioning (managed Postgres/Redis, IaC,
> autoscaling policies) and the load/DR drills remain ops work; the app-level building
> blocks below are in place and verified (compile + import + boot + build green).

- **Containerization:** `server/Dockerfile` + `agent/Dockerfile` (uv, non-root, byte-compiled;
  agent pre-downloads the Silero VAD model) + web `Dockerfile` (multi-stage Node build → nginx
  with SPA fallback + security headers, `nginx.conf`) + `.dockerignore`s. `docker-compose.prod.yml`
  orchestrates web + api + **dedicated dialer worker** + agent + Postgres + Redis with healthchecks.
- **Observability** (`app/core/observability.py`): structured logging (`LOG_FORMAT=json|text`),
  **Sentry** (guarded — inert without `SENTRY_DSN`), **OpenTelemetry** FastAPI tracing (guarded —
  inert without `OTEL_EXPORTER_OTLP_ENDPOINT`); optional deps in `[project.optional-dependencies].observability`
  (`uv sync --extra observability`). Wired in `main.lifespan`.
- **Health probes:** `/api/health/live` (liveness) + `/api/health/ready` (readiness → 503 when DB
  down) for k8s/ECS; `/api/health` kept for back-compat.
- **Dialer scale-out:** Redis distributed lock (`app/core/locks.py`, no-op single-instance fallback)
  guards the dialer tick so replicas never double-dial; `DIALER_BACKEND=arq` disables the in-process
  loop in favor of dedicated **Arq** workers (`app/arq_worker.py`, 5s cron). Deps: `redis`, `arq`.
- **KMS envelope encryption** (`app/core/crypto.py`): optional AWS KMS backend (`KMS_KEY_ID`) with a
  `kms:` scheme prefix; existing Fernet ciphertext still decrypts (backwards-compatible), re-encrypt
  via `app.rotate_secrets`. Falls back to Fernet/MultiFernet by default.
- **AMD baseline** (`agent/app/worker.py`): heuristic answering-machine detection on the callee's
  first utterance (English + Hindi voicemail patterns) → reports an `amd` event to the call timeline;
  optional `amdHangup` ends the call. Full acoustic AMD is a later upgrade.
- **Vite 5 → 8 upgrade:** cleared the 3 dev-server-only advisories → `npm audit` **0 vulnerabilities**
  (dropped the `--omit=dev` CI workaround + the esbuild override); build green on Vite 8.1.3 (rolldown).
  CI web job now `npm ci` on Node 22.
- **Verified:** `tsc + vite build` green; server `compileall` + full lifespan boot (migrations +
  observability + dialer) + `/health/ready` green; agent `compileall` + AMD unit check; crypto Fernet
  roundtrip + KMS-prefix back-compat; `npm ci` green.

### Phases done: **0–8** fully; **Phase 9 COMPLETE & verified** — technical security (RLS on Postgres, fail-closed secrets + rotation, auth/transport, rate-limiting & abuse, CI scanning) **and** compliance/privacy (recording disclosure, dial-time DNC + auto opt-out, PII retention + right-to-deletion, DLT-TRAI + pen-test runbooks). **Only Phase-9-adjacent item parked in Phase 10:** KMS envelope encryption. **External (driven by the runbooks):** the actual DLT/TRAI registration + a third-party pen-test. Cross-cutting remainder before production: AMD; real payment gateway; a planned **Vite major upgrade** (dev-server advisories). Next per roadmap: Phase 10 (infra/scale/observability: the full SQLite→Postgres cutover lands here) → 11 (QA/beta) → 12 (launch).

---

## 10. KNOWN GAPS / things to provide

- **To place a real outbound call (finish Phase 3):**
  - **Provider API keys** so the agent can converse: **Deepgram (STT), OpenAI (LLM),
    Cartesia (TTS)** — fill `agent/.env` or connect per-workspace via Connections.
  - A **consenting destination number** to dial (e.g. your own phone) — trigger it from
    Conversations → "Place test call", or `POST /api/calls/test`.
  - A **Caller ID DID** that is outbound-enabled on the Vobiz trunk (add under Caller IDs).
  - **Webhooks (optional in dev):** set `PUBLIC_BASE_URL` to an https tunnel (ngrok) and
    register `…/api/webhooks/livekit` in the LiveKit project; otherwise the worker reports
    call state via the internal API.
- **Vobiz specifics** still to confirm: channel/concurrency limit, codec (Opus vs G.711),
  DTMF method, CDR access. (Termination host/user/pass/trunk id already in `.env`; the
  LiveKit-side outbound trunk is provisioned: `ST_PHpr4adgky26`.)
- **Git repo live** — initialized + pushed to GitHub `udaydt/phino-ai-phase2` (branch `main`,
  initial commit `5ac5464`); CI (web build + server smoke + **security** scanning) runs on push.
  `.env` is gitignored; `*.env.example` are scrubbed (real creds live only in gitignored `.env`).
- **Postgres/Docker** not installed locally — running on SQLite; switch via `DATABASE_URL`.

---

## 11. Remaining roadmap (Phases 3–12)

From [`docs/implementation-roadmap.md`](./implementation-roadmap.md):

- **Phase 3 — First outbound call:** Vobiz outbound trunk + LiveKit SIP;
  `CreateSIPParticipant`; webhook receiver → call state machine; Egress recording → S3;
  `calls`/`call_events`/`transcripts` tables; AMD baseline. *Backend slice + Conversations
  UI built & verified (see §9). Remaining: real PSTN dial (needs keys + a test number),
  Egress→S3 recording (deferred), AMD.*
- **Phase 4 — Dialer engine:** CSV ingestion, Redis queue + power dialing, pacing,
  retries, timezone scheduling, DNC; live progress via WS. (`contact_lists`, `contacts`,
  `campaign_runs`.)
- **Phase 5 — Post-call intelligence:** recordings, transcripts, **Extractors** runner
  (LLM structured output), sentiment/summary; Conversations + Extractors go live.
- **Phase 6 — Billing & metering:** reserve + per-minute credit debit via ledger,
  plan limits, payments/top-ups (Razorpay/Stripe), telephony billing split
  (platform metered vs BYO carrier-billed).
- **Phase 7 — Realtime monitoring:** live feed, listen-in, barge-in, warm transfer (SIP REFER).
- **Phase 8 — Admin platform ops:** provider health, cross-tenant call oversight,
  refunds, impersonation, audit logs.
- **Phase 9 — Compliance & security:** DLT/TRAI, consent, DNC, retention; RLS
  enforcement (non-owner role + GUC), KMS, pen-test.
- **Phase 10 — Infra/scale/observability:** IaC, autoscaling workers, OTel/Grafana,
  SLOs, backups/DR.
- **Phase 11 — Pre-launch QA & beta:** load tests, eval suites, UAT, docs.
- **Phase 12 — Production launch:** runbooks, on-call, GA.

**Working style that's been used:** build backend slice → verify via API smoke →
wire frontend → verify in browser (use the preview tools; screenshots sometimes time
out, so DOM/`preview_eval` + network checks are the reliable verification). Track work
with the Task tools. Update the memory files after each meaningful step. Restart the
backend after server code changes (it runs without `--reload`); HMR covers the web.
```
