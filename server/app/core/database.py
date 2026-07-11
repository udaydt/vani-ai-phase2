from collections.abc import Generator

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import settings

# SQLite needs check_same_thread=False across FastAPI's threadpool; Postgres gets a
# connect timeout so a bad network path (e.g. a security-group/IP change) fails fast
# instead of hanging the app indefinitely. Readiness (/api/health/ready) then reports
# the outage rather than blocking.
connect_args = (
    {"check_same_thread": False} if settings.is_sqlite else {"connect_timeout": 10}
)

# Recycle pooled connections periodically — managed Postgres (RDS) drops idle
# connections, which would otherwise surface as stale-connection errors.
_pool_recycle = 1800

# Privileged ("owner") engine — owns the schema, used by migrations/seed, admin +
# internal endpoints, and the background dialer/post-call loops. It bypasses RLS,
# so it is reserved for code that legitimately spans tenants.
engine = create_engine(
    settings.sqlalchemy_url,
    connect_args=connect_args,
    pool_pre_ping=True,
    pool_recycle=_pool_recycle,
    future=True,
)

SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)

# Tenant engine — connects as the non-owner ``phino_app`` role so Postgres RLS is
# enforced on every customer request (scoped by the per-request app.phino_account_id
# GUC set in deps.get_current_user). When no separate tenant URL is configured
# (local dev / SQLite, where RLS is inert) it transparently reuses the main engine.
if settings.has_tenant_engine:
    tenant_engine = create_engine(
        settings.tenant_sqlalchemy_url,
        connect_args={"connect_timeout": 10},
        pool_pre_ping=True,
        pool_recycle=_pool_recycle,
        future=True,
    )
    TenantSessionLocal = sessionmaker(
        bind=tenant_engine, autoflush=False, autocommit=False, future=True
    )
else:
    tenant_engine = engine
    TenantSessionLocal = SessionLocal


# Re-stamp the RLS tenant GUC at the start of EVERY transaction a tenant session
# opens, reading the account id stashed on the session (deps.get_current_user sets
# ``session.info["phino_account_id"]``). This survives mid-request commits (which can
# hand the session a fresh pooled connection) and, being transaction-local, never
# leaks across requests. Only wired when a distinct Postgres tenant engine exists.
if settings.has_tenant_engine:

    @event.listens_for(TenantSessionLocal, "after_begin")
    def _apply_tenant_guc(session, transaction, connection):  # noqa: ANN001
        account_id = session.info.get("phino_account_id")
        if account_id:
            connection.exec_driver_sql(
                "SELECT set_config('app.phino_account_id', %s, true)", (account_id,)
            )


class Base(DeclarativeBase):
    pass


def get_db() -> Generator[Session, None, None]:
    """Tenant-scoped session (RLS-enforced on Postgres). Default for customer routes."""
    db = TenantSessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_privileged_db() -> Generator[Session, None, None]:
    """Cross-tenant ("owner") session for admin / internal / webhook routes.

    Bypasses RLS, so only use it for endpoints that are intentionally not scoped to
    a single workspace (platform admin, the worker's internal reporting, webhooks,
    and the pre-tenant auth endpoints signup/login).
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
