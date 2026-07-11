"""phase9: enforce RLS with WITH CHECK on all tenant tables

Recreates every ``tenant_isolation`` policy to add a ``WITH CHECK`` clause (so an
INSERT/UPDATE cannot smuggle a row into another tenant) alongside the existing
``USING`` visibility filter. Both sides key on the per-request session GUC
``app.phino_account_id`` (set in app/deps.py for customer requests).

Postgres-only — a no-op on SQLite (dev). The non-owner application role that these
policies actually constrain (``phino_app``) is created out-of-band by
``python -m app.provision_db_role`` (role + grants are environment/credential
specific, not schema). The owner role used by admin/internal/background code keeps
bypassing RLS (these policies are not FORCEd), which is the intended cross-tenant
path.

Revision ID: d9f4a1c7e2b8
Revises: e6c3ec43a65a
Create Date: 2026-06-20
"""
from typing import Sequence, Union

from alembic import op

revision: str = "d9f4a1c7e2b8"
down_revision: Union[str, None] = "e6c3ec43a65a"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

GUC = "app.phino_account_id"

# Every account-scoped table (the union of all prior RLS migrations). The accounts
# table is handled separately (it keys on its own id, not account_id).
ACCOUNT_SCOPED = [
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


def _policy(table: str, column: str) -> None:
    op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
    op.execute(f"DROP POLICY IF EXISTS tenant_isolation ON {table}")
    op.execute(
        f"CREATE POLICY tenant_isolation ON {table} "
        f"USING ({column} = current_setting('{GUC}', true)) "
        f"WITH CHECK ({column} = current_setting('{GUC}', true))"
    )


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return  # RLS is a Postgres feature; no-op on SQLite
    _policy("accounts", "id")
    for table in ACCOUNT_SCOPED:
        _policy(table, "account_id")


def downgrade() -> None:
    # Revert to the pre-phase9 USING-only policies.
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
    op.execute("DROP POLICY IF EXISTS tenant_isolation ON accounts")
    op.execute(
        f"CREATE POLICY tenant_isolation ON accounts "
        f"USING (id = current_setting('{GUC}', true))"
    )
    for table in ACCOUNT_SCOPED:
        op.execute(f"DROP POLICY IF EXISTS tenant_isolation ON {table}")
        op.execute(
            f"CREATE POLICY tenant_isolation ON {table} "
            f"USING (account_id = current_setting('{GUC}', true))"
        )
