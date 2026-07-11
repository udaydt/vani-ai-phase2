"""enable postgres row-level security

Defense-in-depth tenant isolation. Each tenant table gets RLS enabled and a
policy that only exposes rows whose account matches the per-request session GUC
`app.phino_account_id` (set by the API in app/deps.py on Postgres).

Postgres-only — a no-op on SQLite (dev). Table owners bypass RLS unless FORCE is
set, so this is safe to enable even before the app role is locked down; full
enforcement (non-owner role) is finalized in Phase 9.

Revision ID: 4eac98fb19fa
Revises: b43d4aff6613
Create Date: 2026-06-16 02:44:01.205520
"""
from typing import Sequence, Union

from alembic import op

revision: str = "4eac98fb19fa"
down_revision: Union[str, None] = "b43d4aff6613"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

# Tables scoped by account_id (the tenant key).
ACCOUNT_SCOPED = [
    "users",
    "provider_connections",
    "sip_trunks",
    "caller_ids",
    "agents",
    "agent_versions",
    "credit_transactions",
    "invoices",
]
# The accounts table is the tenant root — scoped by its own id.
GUC = "app.phino_account_id"


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return  # RLS is a Postgres feature; no-op elsewhere (e.g. SQLite dev)

    # accounts: match on id
    op.execute("ALTER TABLE accounts ENABLE ROW LEVEL SECURITY")
    op.execute(
        f"CREATE POLICY tenant_isolation ON accounts "
        f"USING (id = current_setting('{GUC}', true))"
    )

    for table in ACCOUNT_SCOPED:
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
        op.execute(
            f"CREATE POLICY tenant_isolation ON {table} "
            f"USING (account_id = current_setting('{GUC}', true))"
        )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    for table in [*ACCOUNT_SCOPED, "accounts"]:
        op.execute(f"DROP POLICY IF EXISTS tenant_isolation ON {table}")
        op.execute(f"ALTER TABLE {table} DISABLE ROW LEVEL SECURITY")
