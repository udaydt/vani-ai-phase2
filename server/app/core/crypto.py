"""Symmetric encryption for tenant secrets (provider API keys, SIP passwords).

Two backends, selected by config:

- **Fernet** (default): AES-128-CBC + HMAC via ``MultiFernet`` so keys rotate with
  no downtime — the active key (first in ``ENCRYPTION_KEYS``) encrypts, every
  configured key is tried on decrypt. In dev, if no key is set, a stable key is
  derived from ``JWT_SECRET`` so stored secrets survive restarts without setup.
  **Production refuses to boot without an explicit key** (Settings.validate_production).
- **AWS KMS envelope** (Phase 10): set ``KMS_KEY_ID`` to encrypt new secrets with a
  managed KMS key. New ciphertext is tagged with a ``kms:`` scheme prefix; existing
  Fernet ciphertext (no prefix) still decrypts, so the switch is backwards-compatible.

Re-encrypt existing ciphertext to the active backend/key with ``app.rotate_secrets``.
"""
from __future__ import annotations

import base64
import hashlib
from functools import lru_cache

from cryptography.fernet import Fernet, MultiFernet

from app.core.config import settings

_KMS_PREFIX = "kms:"


@lru_cache
def _fernet() -> MultiFernet:
    keys = settings.encryption_key_list
    if not keys:
        if settings.is_production and not settings.kms_configured:
            # Should be unreachable — validate_production() blocks the boot first.
            raise RuntimeError("No encryption key configured (set ENCRYPTION_KEYS or KMS_KEY_ID)")
        # Dev fallback: deterministic 32-byte key derived from the JWT secret.
        digest = hashlib.sha256(settings.jwt_secret.encode()).digest()
        keys = [base64.urlsafe_b64encode(digest).decode()]
    return MultiFernet([Fernet(k.encode()) for k in keys])


@lru_cache
def _kms():
    import boto3

    region = settings.kms_region or settings.s3_region or None
    if region == "auto":
        region = None
    return boto3.client("kms", region_name=region)


def encrypt_secret(plaintext: str) -> str:
    if settings.kms_configured:
        blob = _kms().encrypt(KeyId=settings.kms_key_id, Plaintext=plaintext.encode())[
            "CiphertextBlob"
        ]
        return _KMS_PREFIX + base64.b64encode(blob).decode()
    return _fernet().encrypt(plaintext.encode()).decode()


def decrypt_secret(token: str) -> str:
    if token.startswith(_KMS_PREFIX):
        blob = base64.b64decode(token[len(_KMS_PREFIX):])
        return _kms().decrypt(CiphertextBlob=blob)["Plaintext"].decode()
    return _fernet().decrypt(token.encode()).decode()


def last4(plaintext: str) -> str:
    """Non-reversible hint shown in the UI (never the secret itself)."""
    return plaintext[-4:] if len(plaintext) >= 4 else "••••"
