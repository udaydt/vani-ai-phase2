"""Redis-backed distributed lock (Phase 10 scale).

The in-process dialer must run on exactly one instance at a time or replicas would
double-dial. This provides a short-TTL, single-holder lock via Redis SET NX PX,
refreshed each tick. When Redis is unreachable or the ``redis`` package isn't
installed (single-instance dev), it degrades to an always-acquired no-op lock —
correct for one process, and it never blocks the dialer from running.
"""
from __future__ import annotations

import logging
import socket
import uuid

from app.core.config import settings

logger = logging.getLogger("phino.locks")

# Unique per process — used as the lock value so only the holder can release it.
_OWNER = f"{socket.gethostname()}:{uuid.uuid4().hex[:8]}"

_RELEASE_LUA = """
if redis.call('get', KEYS[1]) == ARGV[1] then
    return redis.call('del', KEYS[1])
else
    return 0
end
"""


class _Redis:
    """Lazily-created shared Redis client; None when unavailable."""

    _client = None
    _tried = False

    @classmethod
    def get(cls):
        if cls._tried:
            return cls._client
        cls._tried = True
        try:
            import redis  # type: ignore

            cls._client = redis.Redis.from_url(
                settings.redis_url, socket_connect_timeout=2, socket_timeout=2
            )
            cls._client.ping()
            logger.info("Redis lock backend connected (%s)", settings.redis_url)
        except Exception as exc:  # noqa: BLE001 — any failure => no-op fallback
            logger.info("Redis unavailable (%s); locks degrade to no-op single-instance", exc)
            cls._client = None
        return cls._client


def acquire(name: str, ttl_seconds: int | None = None) -> bool:
    """Try to acquire (or refresh) the named lock for this process.

    Returns True when this process holds the lock. With no Redis, always True.
    """
    client = _Redis.get()
    if client is None:
        return True  # single-instance: this process owns everything
    ttl = (ttl_seconds or settings.dialer_lock_ttl) * 1000
    try:
        # Take it if free...
        if client.set(name, _OWNER, nx=True, px=ttl):
            return True
        # ...or refresh it if we already hold it (keeps a long-running holder alive).
        if client.get(name) == _OWNER.encode():
            client.pexpire(name, ttl)
            return True
        return False
    except Exception as exc:  # noqa: BLE001 — never let lock I/O crash the caller
        logger.warning("lock acquire failed for %s (%s); proceeding", name, exc)
        return True


def release(name: str) -> None:
    """Release the named lock if this process holds it (best-effort)."""
    client = _Redis.get()
    if client is None:
        return
    try:
        client.eval(_RELEASE_LUA, 1, name, _OWNER)
    except Exception as exc:  # noqa: BLE001
        logger.warning("lock release failed for %s (%s)", name, exc)
