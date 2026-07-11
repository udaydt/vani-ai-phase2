# Phino AI — Go-Live Checklist

> Everything required to take Phino AI from its current state (feature-complete
> through Phase 9 + Phase 10 code-side hardening) to a **live production deployment**
> that can legally dial real Indian numbers at scale.
>
> Work top to bottom. Items are grouped by track; **🔴 = blocker for launch**,
> **🟠 = strongly recommended**, **🟢 = nice-to-have / post-launch**.
> Anything marked **(external)** depends on a third party and has lead time — start those first.

---

## 0. Start these NOW (long lead time)

- [ ] 🔴 **(external) DLT / TRAI registration** — legally required before dialing Indian
      numbers at volume. Register the entity, headers, consent templates, and content
      templates. Follow [`docs/compliance-dlt-trai.md`](./compliance-dlt-trai.md). This can
      take **weeks**, so file it before anything else.
- [ ] 🔴 **Rotate ALL live credentials.** The keys currently in `server/.env` and `agent/.env`
      have existed in a dev workspace and must be considered compromised. Rotate and re-issue:
  - [ ] OpenAI API key (`OPENAI_API_KEY`)
  - [ ] AWS access key/secret (`S3_ACCESS_KEY` / `S3_SECRET_KEY`) — issue a new IAM user
  - [ ] LiveKit API key/secret (`LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET`)
  - [ ] Vobiz SIP password (`VOBIZ_SIP_PASSWORD`)
  - [ ] Deepgram / Cartesia / Sarvam keys (`agent/.env`)
- [ ] 🟠 **(external) Book a third-party penetration test.** Scope + rules of engagement are
      in [`docs/security-pentest-readiness.md`](./security-pentest-readiness.md).

---

## 1. Cloud accounts & managed infrastructure

- [ ] 🔴 Choose a host (AWS ECS/Fargate, Kubernetes/EKS, Fly.io, or a VM). The provided
      `docker-compose.prod.yml` runs on any of them as a reference.
- [ ] 🔴 **Managed Postgres** (AWS RDS / Neon / Supabase) — production database. Do **not**
      run the bundled `postgres` container for real load.
- [ ] 🔴 **Managed Redis** (AWS ElastiCache / Upstash) — required for the dialer lock,
      rate limiting, and the Arq dialer workers at scale.
- [ ] 🔴 **AWS S3 bucket** for call recordings (private; `ap-south-1` for India). The IAM
      user needs `s3:PutObject`, `s3:GetObject`, `s3:DeleteObject` on the bucket.
- [ ] 🟠 **Secrets manager** (AWS Secrets Manager / SSM / Vault) — inject env vars at deploy
      time instead of committing `.env` files.
- [ ] 🟠 **A registered domain + TLS** (e.g. `app.phino.ai` for web, `api.phino.ai` for the API).
      Terminate HTTPS at a load balancer / reverse proxy.
- [ ] 🟢 **KMS key** (AWS KMS) if you want managed envelope encryption of tenant secrets
      (set `KMS_KEY_ID`) instead of the local Fernet key.

---

## 2. Telephony & voice providers

- [ ] 🔴 **(external) Vobiz production trunk** — confirm with Vobiz:
  - [ ] Channel / concurrency limit (drives `MAX_CONCURRENT_CALLS_PER_ACCOUNT` + dialer pacing)
  - [ ] Codec (Opus vs G.711) and DTMF method
  - [ ] CDR access for billing reconciliation
  - [ ] At least one **outbound-enabled DID** (Caller ID) approved for your DLT header
- [ ] 🔴 **LiveKit Cloud production project** — key/secret/URL for the region closest to India.
- [ ] 🔴 **Provision the LiveKit-side SIP outbound trunk** from the Vobiz creds:
      ```bash
      uv run --directory server python -m app.provision_trunk
      ```
      Copy the resulting `ST_...` id into `LIVEKIT_OUTBOUND_TRUNK_ID`.
- [ ] 🔴 **Provider keys for the agent** (`agent/.env`): Deepgram (STT), OpenAI (LLM),
      Cartesia (TTS), and Sarvam for Hindi/Hinglish.
- [ ] 🟠 Add a **consenting test DID + destination** to run a live smoke call before opening up.

---

## 3. Backend configuration (`server/.env`)

Production **refuses to boot** unless these are set correctly (`Settings.validate_production`):

- [ ] 🔴 `ENVIRONMENT=production`
- [ ] 🔴 `JWT_SECRET` — unique, **≥ 32 chars** (generate: `python -c "import secrets;print(secrets.token_urlsafe(48))"`)
- [ ] 🔴 `ENCRYPTION_KEYS` — at least one Fernet key
      (generate: `python -c "from cryptography.fernet import Fernet;print(Fernet.generate_key().decode())"`).
      Comma-separate multiple for rotation. *(Or set `KMS_KEY_ID` to use AWS KMS.)*
- [ ] 🔴 `INTERNAL_API_TOKEN` — unique, **≥ 16 chars** (shared with the agent worker).
- [ ] 🔴 `CORS_ORIGINS` — your real web origin(s), **no localhost** (e.g. `https://app.phino.ai`).
- [ ] 🔴 `DATABASE_URL` — managed Postgres owner connection.
- [ ] 🔴 `TENANT_DATABASE_URL` + `TENANT_DB_PASSWORD` — the non-owner `phino_app` role for RLS
      (provision it: `TENANT_DB_PASSWORD=... uv run --directory server python -m app.provision_db_role`).
- [ ] 🔴 `REDIS_URL` — managed Redis.
- [ ] 🔴 `S3_BUCKET` / `S3_REGION` / `S3_ACCESS_KEY` / `S3_SECRET_KEY` — recordings.
- [ ] 🟠 `DIALER_BACKEND=arq` — so dialing runs in dedicated workers and the API can scale.
- [ ] 🟠 `LOG_FORMAT=json` — structured logs for your aggregator.
- [ ] 🟠 Abuse/compliance guardrails: `DIALABLE_COUNTRY_CODES=91`, `MAX_CONCURRENT_CALLS_PER_ACCOUNT`
      (match Vobiz limit), `DAILY_CALL_CAP_PER_ACCOUNT`.
- [ ] 🟠 Retention windows: `RECORDING_RETENTION_DAYS`, `TRANSCRIPT_RETENTION_DAYS`,
      `PII_REDACT_AFTER_DAYS` (per your privacy policy).
- [ ] 🟠 `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` — set a real strong admin password, or
      disable auto-seed (`AUTO_SEED=false`) and create the admin manually.
- [ ] 🟢 `SENTRY_DSN`, `OTEL_EXPORTER_OTLP_ENDPOINT` — error tracking + tracing.

### Agent worker (`agent/.env`)
- [ ] 🔴 `LIVEKIT_URL` / `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` (production project)
- [ ] 🔴 `PHINO_API_URL` — the internal URL of the backend (e.g. `http://api:8000`)
- [ ] 🔴 `PHINO_AGENT_TOKEN` — must equal the backend's `INTERNAL_API_TOKEN`
- [ ] 🔴 Provider keys (Deepgram / OpenAI / Cartesia / Sarvam)

### Web (`.env` / build arg)
- [ ] 🔴 `VITE_API_BASE_URL` — the public API URL (baked in at build time).

---

## 4. Payments & billing

- [ ] 🔴 **(external) Razorpay or Stripe merchant account** (Razorpay for India).
- [ ] 🔴 Wire the real payment gateway into `billing.topup` (currently dev-simulated) and add
      the provider's **webhook** to credit the ledger on successful payment.
- [ ] 🟠 Confirm the rate config (`CREDITS_PER_MINUTE`, `CENTS_PER_MINUTE`, `MIN_BALANCE_CREDITS`)
      matches your pricing.
- [ ] 🟠 Set up a **billing reconciliation** job against Vobiz CDRs.

---

## 5. Database migration & data

- [ ] 🔴 Run migrations against production Postgres: `uv run --directory server alembic upgrade head`
      (also runs automatically on API startup).
- [ ] 🔴 Verify **RLS tenant isolation** on Postgres:
      ```bash
      TENANT_DATABASE_URL=postgresql://phino_app:<pw>@host/db \
      uv run --directory server python -m pytest tests/test_tenant_isolation.py -q
      ```
      All 4 assertions must pass.
- [ ] 🟠 Configure **automated backups** + point-in-time recovery on the managed DB.
- [ ] 🟢 Rotate the `phino_app` role password used during any dev/staging verification.

---

## 6. Build, deploy & networking

- [ ] 🔴 Build and push the three images:
      ```bash
      docker build -t <registry>/phino-api ./server
      docker build -t <registry>/phino-agent ./agent
      docker build -t <registry>/phino-web --build-arg VITE_API_BASE_URL=https://api.phino.ai .
      ```
- [ ] 🔴 Deploy: API (behind HTTPS LB), **web** (behind HTTPS/CDN), **agent worker(s)**, and
      **dialer worker(s)** (`arq app.arq_worker.WorkerSettings`). Reference: `docker-compose.prod.yml`.
- [ ] 🔴 Wire orchestrator health checks to `/api/health/ready` (readiness) and
      `/api/health/live` (liveness).
- [ ] 🔴 **LiveKit webhooks:** set `PUBLIC_BASE_URL` to your public API URL and register
      `<PUBLIC_BASE_URL>/api/webhooks/livekit` in the LiveKit project (production source of truth
      for call state).
- [ ] 🟠 Scale agent workers to your target concurrent-call count; keep spare capacity for cold starts.
- [ ] 🟠 Put the API/web behind a WAF + rate limiting at the edge.

---

## 7. Security hardening (final pass)

- [ ] 🔴 Confirm production boot **fails closed** with weak secrets (it will refuse to start —
      test by intentionally leaving `JWT_SECRET` default in staging).
- [ ] 🔴 HTTPS everywhere; HSTS is auto-enabled in production.
- [ ] 🟠 Least-privilege IAM for the S3/KMS user; no wildcard `*` resources.
- [ ] 🟠 Ensure `.env` files are **never** in the image or git (they're gitignored + dockerignored).
- [ ] 🟠 Run the CI security job (pip-audit, bandit, npm audit, gitleaks) green on the release commit.
- [ ] 🟢 Move tenant-secret encryption to KMS (`KMS_KEY_ID`) and re-encrypt:
      `uv run --directory server python -m app.rotate_secrets`.
- [ ] 🟢 Complete the pen-test and remediate findings.

---

## 8. Compliance & privacy (India)

- [ ] 🔴 DLT/TRAI approved (from §0) and headers/templates live.
- [ ] 🔴 **Recording disclosure** configured on every agent that records (agent builder field).
- [ ] 🔴 **DNC enforcement** active (it is, at ingestion + dial time); import any regulatory DNC lists.
- [ ] 🔴 **Calling-hours** windows set per campaign (quiet hours + timezone).
- [ ] 🟠 Data **retention + right-to-deletion** windows set (§3) and the retention sweeper running.
- [ ] 🟠 Publish a privacy policy + consent language consistent with the in-product disclosure.

---

## 9. Observability & operations

- [ ] 🟠 Ship structured logs (`LOG_FORMAT=json`) to a log aggregator (CloudWatch / Loki / Datadog).
- [ ] 🟠 `SENTRY_DSN` set for error tracking; alerts routed to the on-call channel.
- [ ] 🟠 `OTEL_EXPORTER_OTLP_ENDPOINT` set; dashboards for connect rate, per-call latency,
      queue depth, and error rate.
- [ ] 🟠 Define **SLOs + alerting** (call connect rate, API p95 latency, worker availability).
- [ ] 🟠 Write **runbooks** (worker down, DB failover, Vobiz outage) and set an on-call rotation.
- [ ] 🟢 Status page for customers.

---

## 10. Pre-launch QA & beta

- [ ] 🔴 **End-to-end smoke on staging:** sign up → connect providers → publish agent →
      place a real test call → recording + transcript + extractor + billing all land.
- [ ] 🟠 **Load/soak test** at target concurrency; confirm dialer pacing respects Vobiz channels.
- [ ] 🟠 UAT across every dashboard page (empty/loading/error states).
- [ ] 🟠 Accessibility + responsive pass on the web app.
- [ ] 🟠 Test **restore-from-backup** on the database.
- [ ] 🟢 Private beta with a few real customers under supervision before GA.

---

## 11. Launch

- [ ] 🔴 Final config review (all §3 values are production, no dev defaults).
- [ ] 🔴 DNS cutover to production; verify TLS.
- [ ] 🔴 Smoke test on production (one supervised live call).
- [ ] 🟠 On-call + support workflow active.
- [ ] 🟢 Announce GA; begin the post-launch backlog (inbound calls, predictive dialing, more
      languages, CRM integrations, customer-facing API/webhooks).

---

## Quick reference — minimum viable "can we dial legally" set

If you want the shortest path to a **legal, working** production dial (not full scale):

1. DLT/TRAI approved (§0) + rotated credentials
2. Managed Postgres + Redis + S3 (§1)
3. Vobiz prod trunk + DID + LiveKit prod project + provisioned SIP trunk (§2)
4. `server/.env` + `agent/.env` production values, `ENVIRONMENT=production` (§3)
5. Payment gateway wired (§4)
6. Migrations + RLS test pass (§5)
7. Deploy API + web + agent + dialer, webhooks registered (§6)
8. Recording disclosure + DNC + calling hours on (§8)
9. Staging end-to-end smoke, then production smoke (§10–11)

Everything else (observability, load tests, pen-test, KMS, beta) hardens and de-risks —
do it before real volume, but it isn't strictly blocking a first supervised live call.
