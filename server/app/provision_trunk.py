"""One-time setup: register the platform Vobiz trunk as a LiveKit SIP outbound trunk.

Run:
    uv run --directory server python -m app.provision_trunk

It reuses an existing LiveKit trunk with the same address+username if one is
already registered (so it is safe to re-run), otherwise creates one. It prints
the LiveKit outbound trunk id (lk_ST_...). Put that id in ``server/.env`` as::

    LIVEKIT_OUTBOUND_TRUNK_ID=lk_ST_...

so the dialer can place outbound calls through it.
"""
import asyncio

from app.core.config import settings
from app.core.livekit import (
    create_outbound_trunk,
    find_outbound_trunk,
    livekit_api,
    livekit_configured,
)


async def _main() -> None:
    if not livekit_configured():
        raise SystemExit("LiveKit is not configured (set LIVEKIT_URL/API_KEY/API_SECRET).")
    if not settings.vobiz_sip_host:
        raise SystemExit("VOBIZ_SIP_HOST is not set in server/.env.")

    address = settings.vobiz_sip_host
    username = settings.vobiz_sip_username

    async with livekit_api() as client:
        existing = await find_outbound_trunk(client, address=address, auth_username=username)
        if existing:
            print(f"[ok] Reusing existing LiveKit outbound trunk: {existing}")
            _report(existing)
            return

        trunk_id = await create_outbound_trunk(
            client,
            name="Phino Vobiz Outbound",
            address=address,
            auth_username=username,
            auth_password=settings.vobiz_sip_password,
        )
        print(f"[ok] Created LiveKit outbound trunk: {trunk_id}")
        _report(trunk_id)


def _report(trunk_id: str) -> None:
    print("")
    print("Add this line to server/.env (then restart the API):")
    print(f"    LIVEKIT_OUTBOUND_TRUNK_ID={trunk_id}")


if __name__ == "__main__":
    asyncio.run(_main())
