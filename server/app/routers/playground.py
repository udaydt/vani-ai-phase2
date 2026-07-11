import json
import secrets

from fastapi import APIRouter, Depends, HTTPException, status
from livekit import api as lk
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.deps import get_current_account, get_current_user
from app.models import Account, Agent, User
from app.schemas import CamelModel

router = APIRouter(prefix="/playground", tags=["playground"])

# Worker agents register under this name; the token requests dispatch to it.
AGENT_NAME = "phino-agent"


class PlaygroundTokenIn(CamelModel):
    agent_id: str


class PlaygroundTokenOut(CamelModel):
    url: str
    token: str
    room: str
    agent_name: str


@router.post("/token", response_model=PlaygroundTokenOut)
def playground_token(
    body: PlaygroundTokenIn,
    user: User = Depends(get_current_user),
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> PlaygroundTokenOut:
    if not (settings.livekit_url and settings.livekit_api_key and settings.livekit_api_secret):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="LiveKit is not configured on the server",
        )

    agent = db.get(Agent, body.agent_id)
    if agent is None or agent.account_id != account.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Agent not found")

    room = f"pg-{account.id[:8]}-{secrets.token_hex(4)}"
    # Metadata the agent worker reads to resolve which agent config to run.
    job_metadata = json.dumps({"agentId": agent.id, "accountId": account.id, "mode": "playground"})

    grants = lk.VideoGrants(
        room_join=True,
        room=room,
        can_publish=True,
        can_subscribe=True,
        can_publish_data=True,
    )
    token = (
        lk.AccessToken(settings.livekit_api_key, settings.livekit_api_secret)
        .with_identity(f"user-{user.id}")
        .with_name(user.name)
        .with_grants(grants)
        # Ask LiveKit to dispatch our agent worker into this room with metadata.
        .with_room_config(
            lk.RoomConfiguration(
                agents=[lk.RoomAgentDispatch(agent_name=AGENT_NAME, metadata=job_metadata)]
            )
        )
        .to_jwt()
    )

    return PlaygroundTokenOut(url=settings.livekit_url, token=token, room=room, agent_name=AGENT_NAME)
