"""Symmetric encryption for tenant secrets (provider API keys, SIP passwords).

Uses Fernet (AES-128-CBC + HMAC) via ``MultiFernet`` so keys can be rotated with
no downtime: the active key (first in ``ENCRYPTION_KEYS``) encrypts, while every
configured key is tried on decrypt. In dev, if no key is set, a stable key is
derived from ``JWT_SECRET`` so stored secrets survive restarts without setup.
**Production refuses to boot without an explicit key** (see Settings.validate_production).
Re-encrypt existing ciphertext to a new primary key with ``app.rotate_secrets``.
"""
from __future__ import annotations

import base64
import hashlib
from functools import lru_cache

from cryptography.fernet import Fernet, MultiFernet

from app.core.config import settings


@lru_cache
def _fernet() -> MultiFernet:
    keys = settings.encryption_key_list
    if not keys:
        if settings.is_production:
            # Should be unreachable — validate_production() blocks the boot first.
            raise RuntimeError("No encryption key configured (set ENCRYPTION_KEYS)")
        # Dev fallback: deterministic 32-byte key derived from the JWT secret.
        digest = hashlib.sha256(settings.jwt_secret.encode()).digest()
        keys = [base64.urlsafe_b64encode(digest).decode()]
    return MultiFernet([Fernet(k.encode()) for k in keys])


def encrypt_secret(plaintext: str) -> str:
    return _fernet().encrypt(plaintext.encode()).decode()


def decrypt_secret(token: str) -> str:
    return _fernet().decrypt(token.encode()).decode()


def last4(plaintext: str) -> str:
    """Non-reversible hint shown in the UI (never the secret itself)."""
    return plaintext[-4:] if len(plaintext) >= 4 else "••••"
