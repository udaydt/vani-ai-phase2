# Phino AI — Outbound Voice Agent Platform

A Vapi-style platform for building, testing and running **AI voice agents for outbound
calling**. This is a monorepo: a React web app, a FastAPI backend, and (from Phase 2)
a LiveKit voice-agent worker.

## Monorepo layout

| Path | App | Status |
|------|-----|--------|
| `/` (`src/`) | **Web** — React + Vite dashboard & landing | Built; admin wired to API, user dashboard still mock |
| `server/` | **API** — FastAPI + SQLAlchemy (auth, accounts, billing/credit ledger) | Admin live; customer API in Phase 1 |
| `agent/` | **Worker** — LiveKit Agents voice pipeline (STT→LLM→TTS) | Scaffold only (Phase 2) |
| `infra/`, `docker-compose.yml` | Local Postgres + Redis + MinIO | Compose ready (needs Docker) |
| `docs/` | [voice-calling-plan.md](docs/voice-calling-plan.md) · [implementation-roadmap.md](docs/implementation-roadmap.md) | Plans |

### Local dev

```bash
# Web (repo root)
npm install && npm run dev          # http://localhost:5173

# API (server/)
uv sync --directory server
uv run --directory server uvicorn app.main:app --reload --port 8000

# Optional local infra (needs Docker Desktop)
docker compose up -d                # Postgres :5432 · Redis :6379 · MinIO :9000/:9001
```

Each app has its own `.env.example`. The API defaults to SQLite so it runs with no infra.

Built to evoke the clean, animated [fluxreal.com](https://www.fluxreal.com/) aesthetic — light/white
surfaces, crisp near-black grotesque headings (Archivo), and a warm amber/orange accent.

## Stack

- **Vite + React 18 + TypeScript**
- **Tailwind CSS** (custom light design system, amber accent)
- **Framer Motion** — page transitions, scroll reveals, micro-interactions
- **React Router** — single app, route groups for landing / dashboard / admin
- **Recharts** — analytics charts
- **PapaParse** — CSV parsing for campaign uploads
- **lucide-react** — icons

## Planned backend providers (referenced in the UI)

| Layer | Providers |
|-------|-----------|
| Realtime media | LiveKit |
| STT | Deepgram · Azure Speech · Saamvad (Sarvam) |
| LLM | OpenAI |
| TTS | Cartesia · Sarvam Bulbul v3 |

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check + production build
npm run preview  # preview the production build
```

## Routes

| Path | Area | Description |
|------|------|-------------|
| `/` | Marketing | Sales-focused animated landing (hero, use cases, live showcase, testimonials, pricing) — intentionally no tech-stack mentions |
| `/login` | Auth | Mock sign-in / sign-up |
| `/dashboard` | User | Overview with live analytics |
| `/dashboard/agents` | User | Agent list + filters |
| `/dashboard/agents/new` · `/:id` | User | **Agent builder** (model / transcriber / voice / advanced) with live preview |
| `/dashboard/outreach` | User | Outreach (bulk calling) list with progress |
| `/dashboard/outreach/new` | User | **CSV upload wizard** (details → upload → column mapping → schedule) |
| `/dashboard/playground` | User | **Playground** — talk to an agent in a local sandbox |
| `/dashboard/conversations` | User | Conversations (call logs) with transcript drawer |
| `/dashboard/caller-ids` | User | Caller-ID management |
| `/dashboard/extractors` | User | **Extractors** — structured data captured from every call (schemas, fields, latest captures) |
| `/dashboard/connections` | User | **Connections** — bring-your-own provider accounts (Cartesia, Sarvam, Deepgram, OpenAI, Twilio…) |
| `/dashboard/settings` | User | Profile, provider keys, billing, team |
| `/admin` | Phino AI | Platform overview (revenue, usage, provider health) |
| `/admin/accounts` | Phino AI | **Accounts** — subscriptions, credits, plan changes, suspend/reactivate |
| `/admin/plans` | Phino AI | **Plans** — subscription catalog with subscriber counts + MRR share |
| `/admin/agents` · `/campaigns` | Phino AI | Cross-tenant oversight |
| `/admin/providers` | Phino AI | Provider configuration (enable/disable, models, keys, latency) |
| `/admin/billing` | Phino AI | Revenue, margins, invoices |

> The **Admin** area is intended for Phino AI internal use; the **User** dashboard is for customers.
> Use the avatar menu (top-right) to switch between the two, or the "Admin" link in the landing footer.

### Product vocabulary (deliberately distinct from Vapi)

| Vapi term | Phino AI term |
|-----------|--------------|
| Assistants | AI Agents |
| Campaigns | Outreach |
| Test Suites / Talk to Assistant | Playground |
| Call Logs | Conversations |
| Phone Numbers | Caller IDs |
| Structured Outputs | Extractors |
| Integrations | Connections |

## Project structure

```
src/
├── App.tsx                 # routes
├── lib/                    # types, mock data, utils
├── components/
│   ├── layout/             # Navbar, Footer, AppShell, PageHeader
│   ├── shared/             # AnimatedSection, GradientOrb, VoiceWave, SpotlightCard, ...
│   └── ui/                 # Badge, StatCard
└── pages/
    ├── landing/            # LandingPage + sections/
    ├── auth/               # LoginPage
    ├── dashboard/          # user app
    └── admin/              # Phino AI admin
```

## Backend & live admin panel

The Python/FastAPI backend lives in [`server/`](server/README.md). The **admin
dashboard (`/admin`) is wired to it** — login, accounts, subscriptions, the
credit ledger and plans are all live. Configure the API base via `.env`:

```
VITE_API_BASE_URL=http://127.0.0.1:8000   # default
```

Run both: start the API (`uv run --directory server uvicorn app.main:app --reload`),
then `npm run dev`. Admin login: **admin@phino.ai / admin12345**.

The **user dashboard (`/dashboard`) is still mock data** — not yet wired.

## Next steps (future phases)

- Wire the user dashboard to a customer-facing API + customer auth
- Wire LiveKit + provider SDKs behind a real dialing engine
- Persist agents/campaigns; real CSV ingestion
- Inbound calls (currently outbound-only by design)
