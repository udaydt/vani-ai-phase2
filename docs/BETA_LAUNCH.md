# Phino AI — Beta Launch Runbook

> The **minimum** to put Phino AI in front of internal + a few external testers safely.
> This is a controlled beta, not a public GA — see `docs/GO_LIVE_CHECKLIST.md` for the
> full public-launch gate (DLT/TRAI, pen-test, load tests, etc.).
>
> Scope of a safe beta: **only dial phone numbers whose owners have consented to be test
> subjects** (your own team + testers who agreed). This keeps you clear of TRAI cold-call
> rules while DLT registration is in flight. Do **not** dial the general public yet.

---

## What's already built for the beta
- **Invite-only signup** — set `SIGNUP_INVITE_CODE`; testers enter it on the signup form.
- **No free credits in production** — `/billing/topup` is 403 in prod; grant credits from
  the admin panel, or enable Razorpay (below) for self-serve top-ups.
- **Razorpay checkout** — wired end-to-end (Settings → Billing → Buy credits). Inert until
  keys are set; when off, the UI tells testers the admin grants credits.
- **Multi-tenant isolation (RLS), rate limiting, abuse caps, DNC, recording disclosure,
  PII retention/erase** — all on. Health probes + structured logs + optional Sentry/OTel.

---

## 1. Provision (managed, not the bundled containers)
- [ ] **Postgres** (Neon/RDS). Set `DATABASE_URL` (owner) + `TENANT_DATABASE_URL` +
      `TENANT_DB_PASSWORD`, then: `uv run --directory server python -m app.provision_db_role`.
- [ ] **Redis** (Upstash/ElastiCache). Set `REDIS_URL`.
- [ ] **S3 bucket** (private, `ap-south-1`) for recordings — set `S3_*`.

## 2. Configure `server/.env` (production values)
- [ ] `ENVIRONMENT=production`
- [ ] `JWT_SECRET` (≥32 chars), `ENCRYPTION_KEYS`, `INTERNAL_API_TOKEN` (≥16 chars)
- [ ] `CORS_ORIGINS` = your beta web origin (no localhost)
- [ ] `SIGNUP_INVITE_CODE` = a code you share only with testers
- [ ] `DIALER_BACKEND=arq`, `LOG_FORMAT=json`
- [ ] Conservative guardrails: `DIALABLE_COUNTRY_CODES=91`,
      `MAX_CONCURRENT_CALLS_PER_ACCOUNT` (≤ your Vobiz channel limit),
      `DAILY_CALL_CAP_PER_ACCOUNT` (keep low for beta, e.g. 100)
- [ ] LiveKit + Vobiz creds; `LIVEKIT_OUTBOUND_TRUNK_ID`; `PUBLIC_BASE_URL=https://api.<domain>`
- [ ] **Rotate** any credentials that lived in the dev `.env`.
- [ ] `agent/.env`: `PHINO_API_URL`, `PHINO_AGENT_TOKEN` (= `INTERNAL_API_TOKEN`), provider keys.

## 3. (Optional for beta) Enable real payments
- [ ] Razorpay account → set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`,
      `CREDITS_PER_CURRENCY_UNIT`.
- [ ] Register the webhook: `https://api.<domain>/api/billing/webhook/razorpay` (event
      `payment.captured`).
- [ ] Skip this and just grant credits from the admin panel if you don't need self-serve top-ups yet.

## 4. Deploy
- [ ] Build + push images (`server`, `agent`, web with `--build-arg VITE_API_BASE_URL=https://api.<domain>`).
- [ ] Run API (behind HTTPS), ≥1 **Arq dialer worker** (`arq app.arq_worker.WorkerSettings`),
      ≥1 **agent worker**, and the web container. Reference: `docker-compose.prod.yml`.
- [ ] Point orchestrator health checks at `/api/health/ready`.
- [ ] Register `PUBLIC_BASE_URL/api/webhooks/livekit` in the LiveKit project.

## 5. Verify (staging smoke)
- [ ] RLS isolation test on the real DB:
      `TENANT_DATABASE_URL=... uv run --directory server python -m pytest tests/test_tenant_isolation.py -q`
- [ ] Confirm the app **boots** (fails closed if any prod secret is weak — that's expected).
- [ ] Sign up with the invite code → create + publish an agent → add a Caller ID (your Vobiz DID)
      → place a test call to **your own** phone → confirm transcript, recording, and billing land.
- [ ] Confirm `/billing/topup` returns 403 (no free credits); admin credit-grant works.

## 6. Onboard testers
- [ ] Share the beta URL + the invite code with internal + external testers.
- [ ] For each tester workspace: grant starter credits from the admin panel (Accounts → manage → grant).
- [ ] Tell testers to only dial numbers they own/consent to. Recording disclosure is spoken automatically.
- [ ] Watch: Sentry (if enabled), logs, and the admin Call Oversight + Audit pages.

## Beta guardrails already enforced
- Invite-gated signup · zero-balance dialing gate · per-account concurrency + daily dial caps ·
  country allowlist · DNC (import + dial-time + auto opt-out) · recording disclosure ·
  rate limiting + login lockout · tenant isolation (RLS) · PII retention + right-to-deletion.

## Known limitations during beta (communicate to testers)
- **India dialing is consent-only** until DLT/TRAI approval (in progress).
- **Answering-machine detection** is a heuristic baseline (voicemail greetings), not acoustic.
- Not yet load-tested at high concurrency — keep campaign sizes small.
- Web bundle is a single ~1.5 MB chunk (fine for beta; code-split later).
