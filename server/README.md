# Phino AI — Backend API

Python backend for the Phino AI outbound voice-agent platform. **Phase 1 of the
backend covers the admin panel: accounts, subscriptions and a credit ledger.**

## Stack

- **FastAPI** — async API framework with automatic OpenAPI docs
- **SQLAlchemy 2.0** + **Alembic** — ORM + migrations *(the Python equivalent of
  Prisma; Prisma itself is Node-native)*
- **Pydantic v2** — request/response validation, serialized as **camelCase** to
  match the frontend's TypeScript types
- **PyJWT** + **bcrypt** — admin authentication
- **PostgreSQL** in production; **SQLite** by default for zero-setup local dev

## Run it

Dependencies are managed with [`uv`](https://docs.astral.sh/uv/).

```powershell
# from the repo root
uv sync --directory server                 # install deps into server/.venv
copy server\.env.example server\.env       # optional; sensible defaults exist

# initialize + seed the database (also happens automatically on first start)
uv run --directory server python -m app.seed

# start the API
uv run --directory server uvicorn app.main:app --reload --port 8000
```

- API base: `http://127.0.0.1:8000`
- Interactive docs: `http://127.0.0.1:8000/docs`
- Seeded admin login: **admin@phino.ai** / **admin12345**

## Switching to Postgres

The DB is a single env var. Install Postgres natively, or grab a free serverless
URL from [Neon](https://neon.tech) — no local install — then set in `server/.env`:

```
DATABASE_URL=postgresql://user:password@host:5432/phino
```

A plain `postgresql://` URL is auto-upgraded to the psycopg v3 driver. The models
and ledger logic are identical on both engines.

## API (all under `/api/admin`, JWT-protected except login)

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/auth/login` | Admin login → JWT + admin profile |
| GET | `/auth/me` | Current admin |
| GET | `/overview` | Platform stats (accounts by status, total MRR, credits outstanding) |
| GET | `/accounts` | List accounts — filters: `status`, `q`; paging: `page`, `pageSize` |
| GET | `/accounts/{id}` | Account detail — usage, credit history, invoices |
| PATCH | `/accounts/{id}/status` | Suspend / reactivate / set trial |
| POST | `/accounts/{id}/plan` | Change subscription plan |
| GET | `/accounts/{id}/credits` | Balance + full ledger |
| POST | `/accounts/{id}/credits` | Grant / debit / adjust credits |
| GET | `/plans` | Plan catalog with live subscriber counts + MRR |

## Migrations (Alembic)

The schema is managed by **Alembic** — `app.metadata.create_all` is no longer used.
Tables are created by migrations, which **run automatically on startup**
(`run_migrations()` → `alembic upgrade head`), then demo data is seeded.

```bash
# apply latest (also happens on startup)
uv run --directory server alembic upgrade head

# after changing models, generate a migration
uv run --directory server alembic revision --autogenerate -m "describe change"

# inspect
uv run --directory server alembic current
uv run --directory server alembic history
```

Migrations live in `server/alembic/versions/`. The baseline creates all tables;
a follow-up migration enables **Postgres row-level security** (tenant isolation
keyed on the `app.phino_account_id` session GUC, set per-request in `app/deps.py`).
RLS is a **no-op on SQLite** and, under Postgres owner-bypass, is inert until the
app role is locked down — full enforcement is finalized in Phase 9.

## The credit ledger

Credits are **never** a mutable counter. Every change is an immutable row in
`credit_transactions`:

- `kind` — `grant` / `purchase` / `refund` (positive) · `debit` / `expiry`
  (negative) · `adjustment` (signed)
- `amount` — signed integer (credits are whole units, never floats)
- `balance_after` — the running balance recorded at write time
- `created_by_admin_id`, `reason`, `reference`, `idempotency_key`

`services.post_credit_transaction` is the only write path. It locks the account
row (`SELECT … FOR UPDATE` on Postgres; a safe no-op on SQLite), computes the new
balance, refuses to go negative, writes the ledger row, and updates the
denormalized `account.credit_balance` — all in one transaction. The denormalized
balance gives O(1) reads; the ledger gives a full, replayable audit trail.

## Layout

```
server/
├── pyproject.toml          # uv-managed dependencies
├── .env.example
└── app/
    ├── main.py             # FastAPI app, CORS, router wiring, startup seeding
    ├── seed.py             # create tables + idempotent demo data
    ├── deps.py             # get_current_admin (JWT auth dependency)
    ├── models.py           # SQLAlchemy models (Account, Plan, CreditTransaction, …)
    ├── schemas.py          # Pydantic camelCase DTOs
    ├── services.py         # credit ledger + account/plan queries
    ├── core/               # config, database engine, security (hashing + JWT)
    └── routers/            # auth, accounts, plans, overview
```

## Next steps

- Alembic migration baseline (currently tables are auto-created for dev)
- User-facing API (the customer dashboard) + customer auth
- Wire the React admin panel to these endpoints (replace mock data)
- Outreach/campaign + conversation/extractor endpoints
