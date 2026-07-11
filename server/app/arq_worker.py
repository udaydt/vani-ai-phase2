"""Dedicated dialer worker (Phase 10 scale) — Arq + Redis.

The default deployment runs the dialer as an in-process asyncio loop inside the API
(app/dialer.py). For horizontal scale, set ``DIALER_BACKEND=arq`` (which disables
that in-process loop) and run one or more dedicated workers instead:

    uv run --directory server arq app.arq_worker.WorkerSettings

Each worker fires the same ``dialer._tick()`` on a 5-second cron. The Redis dialer
lock (app/core/locks.py) guarantees only one worker actually dials per tick, so you
can run several for availability without double-dialing. Requires Redis (``REDIS_URL``).
"""
from __future__ import annotations

import logging

from arq import cron
from arq.connections import RedisSettings

from app.core.config import settings
from app.core.observability import configure_logging, init_sentry
from app.dialer import _tick

logger = logging.getLogger("phino.arq")


async def dial_tick(ctx) -> None:
    """One dialer tick — advances every running campaign (lock-guarded)."""
    await _tick()


async def startup(ctx) -> None:
    configure_logging()
    init_sentry()
    logger.info("arq dialer worker started")


class WorkerSettings:
    """Arq entrypoint: `arq app.arq_worker.WorkerSettings`."""

    redis_settings = RedisSettings.from_dsn(settings.redis_url)
    on_startup = startup
    # Fire every 5 seconds (matches the in-process tick cadence).
    cron_jobs = [
        cron(dial_tick, second=set(range(0, 60, 5)), run_at_startup=True, unique=False)
    ]
