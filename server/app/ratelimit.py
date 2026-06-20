"""In-process rate limiting + login lockout (Phase 9).

A fixed-window counter keyed by an arbitrary string (client IP, account id). This
is the single-process implementation used in local/dev and small deployments; at
multi-worker scale it is replaced by a Redis-backed counter (Phase 10) behind the
same ``hit()`` call, so call sites don't change.

Exposed as FastAPI dependency factories:
  * ``limit_by_ip(name, limit, window)``      — per-client-IP (auth endpoints)
  * ``limit_by_account(name, limit, window)`` — per-workspace (dial/topup/start)
and a ``login_guard`` for consecutive-failure account lockout.
"""
from __future__ import annotations

import threading
import time
from dataclasses import dataclass

from fastapi import Depends, HTTPException, Request, status

from app.models import Account


@dataclass
class _Window:
    count: int = 0
    reset_at: float = 0.0


class RateLimiter:
    """Fixed-window request counter. Thread-safe (FastAPI runs sync deps in a pool)."""

    def __init__(self) -> None:
        self._buckets: dict[str, _Window] = {}
        self._lock = threading.Lock()

    def hit(self, key: str, limit: int, window_seconds: int) -> tuple[bool, int]:
        """Record a hit. Returns (allowed, retry_after_seconds)."""
        now = time.monotonic()
        with self._lock:
            w = self._buckets.get(key)
            if w is None or now >= w.reset_at:
                w = _Window(count=0, reset_at=now + window_seconds)
                self._buckets[key] = w
            w.count += 1
            if w.count > limit:
                return False, max(1, int(w.reset_at - now))
            return True, 0

    def reset(self, key: str) -> None:
        with self._lock:
            self._buckets.pop(key, None)


limiter = RateLimiter()


@dataclass
class _Failures:
    count: int = 0
    locked_until: float = 0.0


class LoginGuard:
    """Locks an identity out after N consecutive failed logins (anti brute-force)."""

    def __init__(self, max_failures: int, lockout_seconds: int) -> None:
        self.max_failures = max_failures
        self.lockout_seconds = lockout_seconds
        self._state: dict[str, _Failures] = {}
        self._lock = threading.Lock()

    def assert_not_locked(self, key: str) -> None:
        now = time.monotonic()
        with self._lock:
            f = self._state.get(key)
            if f and f.locked_until > now:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many failed attempts. Please try again later.",
                    headers={"Retry-After": str(max(1, int(f.locked_until - now)))},
                )

    def record_failure(self, key: str) -> None:
        now = time.monotonic()
        with self._lock:
            f = self._state.setdefault(key, _Failures())
            f.count += 1
            if f.count >= self.max_failures:
                f.locked_until = now + self.lockout_seconds
                f.count = 0

    def record_success(self, key: str) -> None:
        with self._lock:
            self._state.pop(key, None)


def _build_login_guard() -> LoginGuard:
    from app.core.config import settings
    return LoginGuard(settings.login_max_failures, settings.login_lockout_seconds)


login_guard = _build_login_guard()


# --- request-IP helper + dependency factories ----------------------------- #

def client_ip(request: Request) -> str:
    """Best-effort client IP, honoring a single proxy hop if present."""
    fwd = request.headers.get("x-forwarded-for")
    if fwd:
        return fwd.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _too_many(retry: int) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
        detail="Too many requests. Please slow down.",
        headers={"Retry-After": str(retry)},
    )


def limit_by_ip(name: str, limit: int, window_seconds: int):
    def dep(request: Request) -> None:
        ok, retry = limiter.hit(f"{name}:ip:{client_ip(request)}", limit, window_seconds)
        if not ok:
            raise _too_many(retry)
    return dep


def limit_by_account(name: str, limit: int, window_seconds: int):
    # Imported here (not at module load) to avoid an import cycle with app.deps.
    from app.deps import get_current_account

    def dep(account: Account = Depends(get_current_account)) -> Account:
        ok, retry = limiter.hit(f"{name}:acct:{account.id}", limit, window_seconds)
        if not ok:
            raise _too_many(retry)
        return account
    return dep
