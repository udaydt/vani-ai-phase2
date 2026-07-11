"""Provision the non-owner tenant DB role for Postgres RLS (Phase 9).

Creates (idempotently) the LOGIN role the API uses to serve customer requests:
full DML on the tenant tables, SELECT on the `plans` reference table, and crucially
**no grant on admin-only tables** (admin_users, audit_logs) and **NOBYPASSRLS** so
row-level security actually applies. Run once per environment after
``alembic upgrade head``, connected as the DB owner:

    TENANT_DB_PASSWORD=...  uv run --directory server python -m app.provision_db_role

Then point the API's tenant connection at it:

    TENANT_DATABASE_URL=postgresql://phino_app:<pw>@host:5432/dbname

No-op on SQLite (RLS is a Postgres concept).
"""
from __future__ import annotations

import re

from sqlalchemy import text

from app.core.config import settings
from app.core.database import engine

# Tenant tables -> full DML (RLS scopes the visible rows).
DML_TABLES = [
    "accounts",
    "users",
    "provider_connections",
    "sip_trunks",
    "caller_ids",
    "agents",
    "agent_versions",
    "credit_transactions",
    "invoices",
    "calls",
    "call_events",
    "transcript_segments",
    "campaigns",
    "contacts",
    "dnc_entries",
    "extractors",
    "extractor_results",
]
# Reference data the customer app reads (account.plan join) -> SELECT only.
READONLY_TABLES = ["plans"]
# Deliberately NOT granted to the tenant role: admin_users, audit_logs (no RLS,
# platform-only) and alembic_version.


def provision() -> int:
    if engine.dialect.name != "postgresql":
        print("Not Postgres - nothing to do (the RLS tenant role is a Postgres concept).")
        return 0

    role = settings.tenant_db_role
    if not re.fullmatch(r"[a-z_][a-z0-9_]*", role or ""):
        print(f"Invalid TENANT_DB_ROLE {role!r}; use lowercase letters/digits/underscore.")
        return 1
    pw = settings.tenant_db_password
    if not pw:
        print("TENANT_DB_PASSWORD is empty - set it before provisioning the tenant role.")
        return 1
    pw_literal = "'" + pw.replace("'", "''") + "'"  # role name validated; password escaped

    with engine.begin() as conn:
        exists = conn.execute(
            text("SELECT 1 FROM pg_roles WHERE rolname = :r"), {"r": role}
        ).scalar()
        if exists:
            conn.execute(text(f"ALTER ROLE {role} WITH LOGIN NOBYPASSRLS PASSWORD {pw_literal}"))
            print(f"Updated role {role} (password reset; LOGIN, NOBYPASSRLS).")
        else:
            conn.execute(text(f"CREATE ROLE {role} WITH LOGIN NOBYPASSRLS PASSWORD {pw_literal}"))
            print(f"Created role {role} (LOGIN, NOBYPASSRLS).")

        db_name = conn.execute(text("SELECT current_database()")).scalar()
        conn.execute(text(f'GRANT CONNECT ON DATABASE "{db_name}" TO {role}'))
        conn.execute(text(f"GRANT USAGE ON SCHEMA public TO {role}"))
        for t in DML_TABLES:
            conn.execute(text(f"GRANT SELECT, INSERT, UPDATE, DELETE ON {t} TO {role}"))
        for t in READONLY_TABLES:
            conn.execute(text(f"GRANT SELECT ON {t} TO {role}"))
        # No sequences today (UUID PKs), but future-proof + harmless if none exist.
        conn.execute(text(f"GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO {role}"))

    print(
        f"Granted DML on {len(DML_TABLES)} tenant tables + SELECT on {READONLY_TABLES} to {role}. "
        "admin_users / audit_logs were intentionally NOT granted."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(provision())
