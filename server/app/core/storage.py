"""S3 object storage helpers — presign recording playback so the bucket stays private.

Recordings (LiveKit Egress output) are private objects; the UI plays them via a
short-lived presigned GET URL generated here. Works with AWS S3 and S3-compatible
stores (Cloudflare R2, MinIO) via S3_ENDPOINT_URL.
"""
from __future__ import annotations

from functools import lru_cache

import boto3
from botocore.config import Config

from app.core.config import settings


@lru_cache
def _client():
    custom = settings.s3_endpoint_url.strip()
    region = settings.s3_region if settings.s3_region and settings.s3_region != "auto" else "us-east-1"
    if custom:
        # S3-compatible (R2/MinIO): use the given endpoint with path-style addressing.
        endpoint, addressing = custom, "path"
    else:
        # AWS S3: pin the regional endpoint so presigned URLs are region-correct.
        endpoint, addressing = f"https://s3.{region}.amazonaws.com", "virtual"
    return boto3.client(
        "s3",
        region_name=region,
        endpoint_url=endpoint,
        aws_access_key_id=settings.s3_access_key,
        aws_secret_access_key=settings.s3_secret_key,
        config=Config(signature_version="s3v4", s3={"addressing_style": addressing}),
    )


def presign_get(key: str, expires: int = 3600) -> str:
    """Return a presigned GET URL for a private object (default 1h)."""
    return _client().generate_presigned_url(
        "get_object",
        Params={"Bucket": settings.s3_bucket, "Key": key},
        ExpiresIn=expires,
    )


def delete_object(key: str) -> None:
    """Permanently delete a private object (recording retention / right-to-deletion)."""
    _client().delete_object(Bucket=settings.s3_bucket, Key=key)
