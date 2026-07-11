# Phino AI — Action Plan (Remaining items)

> What's left to launch, split between **you (owner/ops)** and **Kiro (coding agent)**.
> Completed items have been removed. Companion runbooks: `docs/BETA_LAUNCH.md`,
> `docs/GO_LIVE_CHECKLIST.md`.

## ✅ Already done
- Code: rebrand, Phases 0–9, Phase 10 hardening (Docker, observability, health probes,
  Redis-locked loops + Arq worker, KMS option, AMD baseline, Vite 8, Razorpay payments,
  beta invite-gating). Committed + pushed → branch `release/beta-phino-phase10`.
- **Production database (AWS RDS):** connected, all migrations applied, `phino_app` RLS
  role provisioned, plans seeded, **RLS isolation verified 4/4 on RDS**, `AUTO_SEED=false`.
  `DATABASE_URL` + `TENANT_DATABASE_URL` + `TENANT_DB_PASSWORD` wired in `server/.env`.

---

# PART A — YOUR TASKS (owner / ops)

## Step 1 — Remaining infrastructure
- [ ] **Redis** (Upstash/ElastiCache) → set `REDIS_URL`.
- [ ] **S3 bucket** (private, `ap-south-1`) + IAM user (`s3:PutObject/GetObject/DeleteObject`) → set `S3_*`.
- [ ] **Domain + TLS** — `app.phino.ai` (web) + `api.phino.ai` (API), HTTPS at the load balancer.

## Step 2 — Finish production secrets in `server/.env`
The DB is set; these are still dev defaults and block a production boot:
- [ ] `ENVIRONMENT=production`
- [ ] `JWT_SECRET` (≥32 chars), `ENCRYPTION_KEYS` (Fernet key), `INTERNAL_API_TOKEN` (≥16 chars)
      — *Kiro can generate + wire these on request.*
- [ ] `CORS_ORIGINS=https://app.phino.ai` (no localhost)
- [ ] `SIGNUP_INVITE_CODE=...` (share only with beta testers)
- [ ] `DIALER_BACKEND=arq`, `LOG_FORMAT=json`
- [ ] Dial guardrails: `DIALABLE_COUNTRY_CODES=91`, `MAX_CONCURRENT_CALLS_PER_ACCOUNT=<=Vobiz limit>`,
      `DAILY_CALL_CAP_PER_ACCOUNT=100`
- [ ] `PUBLIC_BASE_URL=https://api.phino.ai`
- [ ] **Rotate** the still-shared credentials: LiveKit, Vobiz, Deepgram, OpenAI, Cartesia, Sarvam, AWS.
- [ ] Give `phino_app` its own **distinct password** (not the master pw), then re-run
      `provision_db_role` + update `TENANT_DATABASE_URL`.
- [ ] `agent/.env`: `PHINO_API_URL`, `PHINO_AGENT_TOKEN` (= `INTERNAL_API_TOKEN`), provider keys.

## Step 3 — Seed the admin account
- [ ] Set a **strong** `SEED_ADMIN_PASSWORD` (+ your real `SEED_ADMIN_EMAIL`), then tell Kiro to
      seed the admin (not auto-seeded, to avoid the weak default in production).

## Step 4 — Telephony
- [ ] Confirm with **Vobiz**: channel/concurrency limit, codec, DTMF, CDR access, outbound-enabled DID.
- [ ] Verify `LIVEKIT_OUTBOUND_TRUNK_ID` is the production trunk (re-run
      `python -m app.provision_trunk` against prod LiveKit if the project changed).

## Step 5 — (Optional for beta) Enable Razorpay
- [ ] Razorpay account → set `RAZORPAY_KEY_ID/KEY_SECRET/WEBHOOK_SECRET`, `CREDITS_PER_CURRENCY_UNIT`.
- [ ] Register webhook `https://api.phino.ai/api/billing/webhook/razorpay` (event `payment.captured`).
- [ ] Or skip and grant tester credits from the admin panel.

## Step 6 — Deploy
```bash
docker build -t <registry>/phino-api ./server
docker build -t <registry>/phino-agent ./agent
docker build -t <registry>/phino-web --build-arg VITE_API_BASE_URL=https://api.phino.ai .
```
- [ ] Run API (HTTPS) + ≥1 Arq dialer worker (`arq app.arq_worker.WorkerSettings`) + ≥1 agent worker + web.
      Reference: `docker-compose.prod.yml`.
- [ ] Health checks → `/api/health/ready`. Register `https://api.phino.ai/api/webhooks/livekit` in LiveKit.

## Step 7 — Staging smoke test
- [ ] App boots (refuses to start if a prod secret is weak — expected).
- [ ] Sign up with invite code → create + publish agent → add Vobiz DID as Caller ID →
      test call to **your own** phone → confirm transcript + recording + billing.
- [ ] `/billing/topup` returns 403 in prod; admin credit grant works.

## Step 8 — Onboard testers (beta)
- [ ] Share beta URL + invite code; grant each tester starter credits (admin → Accounts → manage).
- [ ] Testers dial only consenting numbers. Monitor admin Call Oversight + Audit + logs.

## Step 9 — For FULL public launch (external, start now)
- [ ] **DLT/TRAI registration** — required to dial the general public (long lead time). `docs/compliance-dlt-trai.md`.
- [ ] **Third-party penetration test**. `docs/security-pentest-readiness.md`.
- [ ] Load/soak test at target concurrency; Postgres backups + DR restore drill.
- [ ] Publish privacy policy + consent language.

---

# PART B — KIRO's REMAINING TASKS (code)

| # | Task | Priority | Needs from you |
|---|------|----------|----------------|
| 1 | Generate + wire production secrets (JWT/Fernet/internal token), flip `ENVIRONMENT=production`, seed admin | 🔴 Now | A strong admin password + your web origin |
| 2 | Frontend code-splitting (split the ~1.5 MB JS chunk) | 🟠 Medium | — (ready to do) |
| 3 | Password-reset flow ("forgot password" via email token) | 🟠 Medium | Email provider (SMTP/SES) choice |
| 4 | Acoustic AMD upgrade (beyond the voicemail-text heuristic) | 🟢 Low | — |
| 5 | Billing reconciliation vs Vobiz CDRs | 🟢 Low | Vobiz CDR access details |
| 6 | Prometheus `/metrics` endpoint | 🟢 Low | Only if you use Prometheus |
| 7 | Terraform/IaC scaffolding for repeatable deploys | 🟢 Low | Target cloud (AWS assumed) |
| 8 | Open PR `release/beta-phino-phase10` → `main` | 🟢 Low | `gh` auth (or you open it) |
| 9 | Scrub the test phone number from committed `memory.md` | 🟢 Low | — |

**Ready to do immediately:** #1 (once you give an admin password + web origin), #2, #8, #9.

---

## Bottom line
- **Beta** is blocked only on Your Steps 1–8 (Redis + S3 + secrets + deploy). The DB is done.
- **Public GA** additionally needs DLT/TRAI (Step 9, external).
