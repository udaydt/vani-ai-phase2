"""Payments (Razorpay) — real credit top-ups (Phase 10).

Two pieces:
- ``create_order`` starts a Razorpay order the frontend Checkout opens. Uses the
  Razorpay REST API over HTTPS with the secret key (no SDK dependency).
- ``verify_webhook_signature`` validates the ``X-Razorpay-Signature`` header on the
  ``payment.captured`` webhook with an HMAC-SHA256 over the raw body — this is the
  trusted signal that money actually moved, so credits are only granted here.

Both are inert until ``RAZORPAY_KEY_ID``/``RAZORPAY_KEY_SECRET`` are configured; the
webhook additionally requires ``RAZORPAY_WEBHOOK_SECRET``. Credits granted =
``amount_paid_in_currency_units * CREDITS_PER_CURRENCY_UNIT`` (Razorpay amounts are
in the minor unit, e.g. paise, so we divide by 100).
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import urllib.request

from app.core.config import settings

logger = logging.getLogger("phino.payments")

_API = "https://api.razorpay.com/v1"


def create_order(amount_minor: int, currency: str = "INR", *, receipt: str = "") -> dict:
    """Create a Razorpay order and return the raw order dict (id, amount, ...)."""
    if not settings.payments_configured:
        raise RuntimeError("Payments are not configured")
    payload = json.dumps(
        {"amount": amount_minor, "currency": currency, "receipt": receipt or "topup",
         "payment_capture": 1}
    ).encode()
    auth = base64.b64encode(
        f"{settings.razorpay_key_id}:{settings.razorpay_key_secret}".encode()
    ).decode()
    url = f"{_API}/orders"
    if not url.startswith("https://"):  # defense-in-depth: only ever call Razorpay over HTTPS
        raise RuntimeError("Refusing non-HTTPS payment endpoint")
    req = urllib.request.Request(
        url,
        data=payload,
        headers={"Authorization": f"Basic {auth}", "Content-Type": "application/json"},
        method="POST",
    )
    # url is a hardcoded https://api.razorpay.com constant, guarded above.
    with urllib.request.urlopen(req, timeout=15) as resp:  # noqa: S310  # nosec B310
        return json.loads(resp.read().decode())


def verify_webhook_signature(raw_body: bytes, signature: str) -> bool:
    """Constant-time check of the Razorpay webhook HMAC-SHA256 signature."""
    secret = settings.razorpay_webhook_secret
    if not secret or not signature:
        return False
    expected = hmac.new(secret.encode(), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


def credits_for_amount(amount_minor: int) -> int:
    """Credits to grant for a captured payment (minor units → currency → credits)."""
    return int((amount_minor / 100) * settings.credits_per_currency_unit)
