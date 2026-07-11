from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.core.config import settings
from app.core.database import engine
from app.core.observability import (
    configure_logging,
    init_sentry,
    init_tracing,
)
from app.dialer import start_dialer, stop_dialer
from app.post_call import start_post_call, stop_post_call
from app.retention import start_retention, stop_retention
from app.routers import accounts, admin_ops, auth, overview, plans
from app.routers import (
    agents,
    billing,
    caller_ids,
    calls,
    campaigns,
    connections,
    customer_auth,
    customer_overview,
    extractors,
    internal,
    playground,
    sip_trunks,
    webhooks,
)
from app.seed import init_db


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Structured logging + error/trace exporters (all no-ops until configured).
    configure_logging()
    init_sentry()
    # Fail closed: refuse to boot in production with insecure default secrets/CORS.
    problems = settings.validate_production()
    if problems:
        raise RuntimeError(
            "Refusing to start in production - insecure configuration:\n  - "
            + "\n  - ".join(problems)
        )
    # Create tables (and seed demo data when AUTO_SEED is on) at startup.
    init_db()
    # Background workers: the power dialer + the post-call intelligence runner +
    # the PII retention sweeper (the last only runs if a retention window is set).
    # In "arq" mode the dialer runs as dedicated workers (app.arq_worker) instead.
    if settings.dialer_inprocess:
        start_dialer()
    start_post_call()
    start_retention()
    yield
    if settings.dialer_inprocess:
        await stop_dialer()
    await stop_post_call()
    await stop_retention()


app = FastAPI(
    title="Phino AI API",
    version="0.1.0",
    description="Backend for the Phino AI outbound voice-agent platform.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# OpenTelemetry FastAPI instrumentation (no-op unless an OTLP endpoint is set).
init_tracing(app)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    """Baseline transport-security response headers (defense-in-depth)."""
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    if settings.is_production:
        # Only assert HSTS in prod (it's served over HTTPS there; harmful on http://localhost).
        response.headers.setdefault(
            "Strict-Transport-Security", "max-age=63072000; includeSubDomains"
        )
    return response


@app.get("/api/health", tags=["health"])
def health() -> dict:
    return {"status": "ok", "service": "phino-api"}


@app.get("/api/health/live", tags=["health"])
def liveness() -> dict:
    """Liveness probe — the process is up. Never touches dependencies."""
    return {"status": "alive"}


@app.get("/api/health/ready", tags=["health"])
def readiness(response: Response) -> dict:
    """Readiness probe — the app can serve traffic (DB reachable).

    Returns 503 when a dependency is down so orchestrators (k8s/ECS) stop routing
    to this instance until it recovers.
    """
    checks: dict[str, str] = {}
    ok = True
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        checks["database"] = "ok"
    except Exception as exc:  # noqa: BLE001
        checks["database"] = f"error: {exc}"[:200]
        ok = False
    if not ok:
        response.status_code = 503
    return {"status": "ready" if ok else "degraded", "checks": checks}


# All admin endpoints live under /api/admin
admin_router = APIRouter(prefix="/api/admin")
admin_router.include_router(auth.router)
admin_router.include_router(accounts.router)
admin_router.include_router(plans.router)
admin_router.include_router(overview.router)
admin_router.include_router(admin_ops.router)

app.include_router(admin_router)

# Customer (user-facing) endpoints live under /api
user_router = APIRouter(prefix="/api")
user_router.include_router(customer_auth.router)
user_router.include_router(customer_overview.router)
user_router.include_router(agents.router)
user_router.include_router(connections.router)
user_router.include_router(sip_trunks.router)
user_router.include_router(caller_ids.router)
user_router.include_router(calls.router)
user_router.include_router(campaigns.router)
user_router.include_router(campaigns.dnc_router)
user_router.include_router(extractors.router)
user_router.include_router(billing.router)
user_router.include_router(playground.router)
user_router.include_router(internal.router)
user_router.include_router(webhooks.router)

app.include_router(user_router)
