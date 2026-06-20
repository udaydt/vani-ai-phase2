"""Re-encrypt all stored tenant secrets to the current primary encryption key.

Run this AFTER rotating ``ENCRYPTION_KEYS`` so the new key becomes primary while
old keys are still listed (so existing ciphertext can be decrypted):

    ENCRYPTION_KEYS="<new-primary>,<old-key>"  ->  python -m app.rotate_secrets

It decrypts every ProviderConnection / SipTrunk secret with whichever configured
key matches and re-encrypts it with the primary. Once this completes successfully,
the old key(s) can be dropped from ENCRYPTION_KEYS. Plaintext is never logged.

Usage:
    uv run --directory server python -m app.rotate_secrets

Cross-tenant maintenance task: uses the privileged DB session (no RLS scoping).
"""
from __future__ import annotations

from app.core.crypto import decrypt_secret, encrypt_secret
from app.core.database import SessionLocal
from app.models import ProviderConnection, SipTrunk


def rotate() -> int:
    db = SessionLocal()
    rotated = 0
    failed = 0
    try:
        for conn in db.query(ProviderConnection).all():
            if not conn.secret_encrypted:
                continue
            try:
                conn.secret_encrypted = encrypt_secret(decrypt_secret(conn.secret_encrypted))
                rotated += 1
            except Exception:  # noqa: BLE001 - report-and-continue; never print the secret
                failed += 1
                print(f"  ! could not re-encrypt provider_connection {conn.id}")

        for trunk in db.query(SipTrunk).all():
            if not trunk.auth_password_encrypted:
                continue
            try:
                trunk.auth_password_encrypted = encrypt_secret(
                    decrypt_secret(trunk.auth_password_encrypted)
                )
                rotated += 1
            except Exception:  # noqa: BLE001
                failed += 1
                print(f"  ! could not re-encrypt sip_trunk {trunk.id}")

        if failed:
            db.rollback()
            print(f"Aborted: {failed} secret(s) failed to decrypt - is the old key still in ENCRYPTION_KEYS?")
            return failed
        db.commit()
        print(f"Re-encrypted {rotated} secret(s) to the current primary key.")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(rotate())
