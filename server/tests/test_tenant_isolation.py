"""Postgres RLS tenant-isolation test (Phase 9).

Proves that the non-owner tenant engine (``phino_app``) can only ever see/insert
rows for the workspace named by the ``app.phino_account_id`` GUC, while the
privileged (owner) engine still spans tenants for admin/internal work.

Skipped unless a real Postgres tenant engine is configured (it's a no-op concept
on SQLite). Run it with:

    TENANT_DATABASE_URL=postgresql://phino_app:<pw>@host/db \
    uv run --directory server python -m pytest tests/test_tenant_isolation.py -q
"""
from __future__ import annotations

import uuid

import pytest
from sqlalchemy import text

from app.core.config import settings
from app.core.database import SessionLocal, TenantSessionLocal, tenant_engine
from app.models import Account, AccountStatus, Call, CallStatus, Plan

pytestmark = pytest.mark.skipif(
    not settings.has_tenant_engine,
    reason="RLS isolation requires a Postgres tenant engine (set TENANT_DATABASE_URL).",
)


def _make_account(db, plan_id: str) -> tuple[str, str]:
    acct = Account(
        company=f"ISO-{uuid.uuid4().hex[:6]}",
        owner_name="Iso Test",
        email=f"{uuid.uuid4().hex}@iso.test",
        status=AccountStatus.ACTIVE,
        plan_id=plan_id,
    )
    db.add(acct)
    db.flush()
    call = Call(
        account_id=acct.id,
        mode="test",
        status=CallStatus.QUEUED,
        to_number="+910000000000",
    )
    db.add(call)
    db.flush()
    return acct.id, call.id


@pytest.fixture
def two_tenants():
    """Create accounts A and B (each with a call) via the privileged engine."""
    db = SessionLocal()
    plan = db.query(Plan).first()
    assert plan is not None, "seed plans before running the isolation test"
    a_id, a_call = _make_account(db, plan.id)
    b_id, b_call = _make_account(db, plan.id)
    db.commit()
    try:
        yield a_id, a_call, b_id, b_call
    finally:
        db.query(Call).filter(Call.id.in_([a_call, b_call])).delete(synchronize_session=False)
        db.query(Account).filter(Account.id.in_([a_id, b_id])).delete(synchronize_session=False)
        db.commit()
        db.close()


def _set_guc(conn, value: str) -> None:
    conn.execute(text("SELECT set_config('app.phino_account_id', :v, false)"), {"v": value})


def test_tenant_sees_only_own_rows(two_tenants):
    a_id, a_call, b_id, b_call = two_tenants
    with tenant_engine.connect() as conn:
        _set_guc(conn, a_id)
        call_ids = {r[0] for r in conn.execute(text("SELECT id FROM calls"))}
        assert a_call in call_ids
        assert b_call not in call_ids
        acct_ids = {r[0] for r in conn.execute(text("SELECT id FROM accounts"))}
        assert acct_ids == {a_id}


def test_empty_guc_sees_nothing(two_tenants):
    # No (or empty) tenant context must fail closed — never expose other tenants.
    with tenant_engine.connect() as conn:
        _set_guc(conn, "")
        assert conn.execute(text("SELECT count(*) FROM calls")).scalar() == 0
        assert conn.execute(text("SELECT count(*) FROM accounts")).scalar() == 0


def test_forged_account_insert_rejected(two_tenants):
    a_id, a_call, b_id, b_call = two_tenants
    db = TenantSessionLocal()
    try:
        db.execute(text("SELECT set_config('app.phino_account_id', :v, false)"), {"v": a_id})
        # Try to write a row belonging to tenant B while scoped to tenant A.
        db.add(Call(account_id=b_id, mode="test", status=CallStatus.QUEUED, to_number="+910000000002"))
        with pytest.raises(Exception):
            db.commit()  # WITH CHECK (account_id = GUC) must reject this
    finally:
        db.rollback()
        db.close()


def test_privileged_engine_spans_tenants(two_tenants):
    a_id, a_call, b_id, b_call = two_tenants
    db = SessionLocal()
    try:
        seen = {c.id for c in db.query(Call).filter(Call.id.in_([a_call, b_call]))}
        assert seen == {a_call, b_call}
    finally:
        db.close()
