"""Thin async helpers around the LiveKit server API (SIP, agent dispatch, rooms).

Every call opens a short-lived ``LiveKitAPI`` (its aiohttp session binds to the
running loop) and closes it afterwards. Used from async FastAPI endpoints and the
trunk-provisioning script.
"""
from __future__ import annotations

import contextlib
from typing import AsyncIterator

from livekit import api as lk

from app.core.config import settings


def livekit_configured() -> bool:
    return bool(
        settings.livekit_url and settings.livekit_api_key and settings.livekit_api_secret
    )


@contextlib.asynccontextmanager
async def livekit_api() -> AsyncIterator[lk.LiveKitAPI]:
    client = lk.LiveKitAPI(
        url=settings.livekit_url,
        api_key=settings.livekit_api_key,
        api_secret=settings.livekit_api_secret,
    )
    try:
        yield client
    finally:
        await client.aclose()


async def find_outbound_trunk(client: lk.LiveKitAPI, *, address: str, auth_username: str) -> str:
    """Return the id of an existing outbound trunk matching address+user, or ""."""
    res = await client.sip.list_outbound_trunk(lk.ListSIPOutboundTrunkRequest())
    for t in res.items:
        if t.address == address and t.auth_username == auth_username:
            return t.sip_trunk_id
    return ""


async def create_outbound_trunk(
    client: lk.LiveKitAPI,
    *,
    name: str,
    address: str,
    auth_username: str,
    auth_password: str,
    numbers: list[str] | None = None,
) -> str:
    """Register a LiveKit SIP outbound trunk and return its id (lk_ST_...)."""
    info = await client.sip.create_outbound_trunk(
        lk.CreateSIPOutboundTrunkRequest(
            trunk=lk.SIPOutboundTrunkInfo(
                name=name,
                address=address,
                auth_username=auth_username,
                auth_password=auth_password,
                numbers=numbers or [],
            )
        )
    )
    return info.sip_trunk_id


# --- recording (Egress -> S3) ------------------------------------------- #

def recording_configured() -> bool:
    return livekit_configured() and settings.recording_configured


def _s3_upload() -> lk.S3Upload:
    return lk.S3Upload(
        access_key=settings.s3_access_key,
        secret=settings.s3_secret_key,
        region=settings.s3_region or "auto",
        endpoint=settings.s3_endpoint_url or None,
        bucket=settings.s3_bucket,
        force_path_style=bool(settings.s3_endpoint_url),  # needed for MinIO/R2-style hosts
    )


def recording_filepath(call_id: str) -> str:
    return f"recordings/{call_id}.ogg"


def playback_url(filepath: str) -> str:
    """Best-effort public URL for a recording (authoritative URL comes via the
    egress webhook). Uses S3_PUBLIC_BASE_URL when set, else endpoint + bucket."""
    if settings.s3_public_base_url:
        return f"{settings.s3_public_base_url.rstrip('/')}/{filepath}"
    if settings.s3_endpoint_url:
        return f"{settings.s3_endpoint_url.rstrip('/')}/{settings.s3_bucket}/{filepath}"
    return filepath


async def start_call_recording(client: lk.LiveKitAPI, *, room_name: str, call_id: str) -> str:
    """Start an audio-only room-composite egress to S3; return the egress id."""
    info = await client.egress.start_room_composite_egress(
        lk.RoomCompositeEgressRequest(
            room_name=room_name,
            audio_only=True,
            file_outputs=[
                lk.EncodedFileOutput(
                    file_type=lk.EncodedFileType.OGG,
                    filepath=recording_filepath(call_id),
                    s3=_s3_upload(),
                )
            ],
        )
    )
    return info.egress_id


async def stop_recording(client: lk.LiveKitAPI, egress_id: str) -> None:
    await client.egress.stop_egress(lk.StopEgressRequest(egress_id=egress_id))


async def get_egress_info(client: lk.LiveKitAPI, egress_id: str):
    """Return the EgressInfo for an egress id, or None."""
    res = await client.egress.list_egress(lk.ListEgressRequest(egress_id=egress_id))
    return res.items[0] if res.items else None
