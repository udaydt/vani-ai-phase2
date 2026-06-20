"""phase9 compliance: consent + redaction fields on calls

Adds:
- calls.consent_disclosed (bool) — a recording disclosure was configured for this
  recorded call (consent evidence).
- calls.redacted_at (datetime, null) — when the call's PII (recording/transcript/
  numbers) was erased by the retention sweep or an on-demand deletion request.

server_default lets the NOT NULL bool be added to existing rows (SQLite). RLS
already covers `calls`, so no policy change is needed.

Revision ID: a3c8e1f0b9d2
Revises: d9f4a1c7e2b8
Create Date: 2026-06-20
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "a3c8e1f0b9d2"
down_revision: Union[str, None] = "d9f4a1c7e2b8"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("calls", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column("consent_disclosed", sa.Boolean(), nullable=False, server_default=sa.false())
        )
        batch_op.add_column(
            sa.Column("redacted_at", sa.DateTime(timezone=True), nullable=True)
        )


def downgrade() -> None:
    with op.batch_alter_table("calls", schema=None) as batch_op:
        batch_op.drop_column("redacted_at")
        batch_op.drop_column("consent_disclosed")
