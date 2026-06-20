from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.deps import get_current_account
from app.models import Account, Agent, AgentStatus, AgentVersion
from app.schemas import AgentCreateIn, AgentOut, AgentUpdateIn

router = APIRouter(prefix="/agents", tags=["agents"])


def _agent_out(agent: Agent, version_count: int) -> AgentOut:
    c = agent.draft_config or {}
    return AgentOut.model_validate(
        {
            "id": agent.id,
            "name": agent.name,
            "status": agent.status,
            "calls": agent.calls,
            "success_rate": agent.success_rate,
            "avg_duration": agent.avg_duration,
            "published_version": agent.published_version_no,
            "version_count": version_count,
            "created_at": agent.created_at,
            "updated_at": agent.updated_at,
            "description": c.get("description", ""),
            "language": c.get("language", ""),
            "voice": c.get("voice", ""),
            "tts_provider": c.get("tts_provider", ""),
            "stt_provider": c.get("stt_provider", ""),
            "llm_model": c.get("llm_model", ""),
            "first_message": c.get("first_message", ""),
            "system_prompt": c.get("system_prompt", ""),
            "temperature": c.get("temperature", 0.6),
            "recording_disclosure": c.get("recording_disclosure", ""),
        }
    )


def _get_owned(db: Session, account: Account, agent_id: str) -> Agent:
    agent = db.get(Agent, agent_id)
    if agent is None or agent.account_id != account.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Agent not found")
    return agent


def _version_count(db: Session, agent_id: str) -> int:
    return db.scalar(
        select(func.count()).select_from(AgentVersion).where(AgentVersion.agent_id == agent_id)
    ) or 0


@router.get("", response_model=list[AgentOut])
def list_agents(
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> list[AgentOut]:
    agents = db.scalars(
        select(Agent).where(Agent.account_id == account.id).order_by(Agent.created_at.desc())
    ).all()
    counts = dict(
        db.execute(
            select(AgentVersion.agent_id, func.count())
            .where(AgentVersion.account_id == account.id)
            .group_by(AgentVersion.agent_id)
        ).all()
    )
    return [_agent_out(a, int(counts.get(a.id, 0))) for a in agents]


@router.post("", response_model=AgentOut, status_code=status.HTTP_201_CREATED)
def create_agent(
    body: AgentCreateIn,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> AgentOut:
    agent = Agent(
        account_id=account.id,
        name=body.name.strip() or "Untitled Agent",
        status=AgentStatus.DRAFT,
        draft_config=body.config.model_dump(),
    )
    db.add(agent)
    db.commit()
    db.refresh(agent)
    return _agent_out(agent, 0)


@router.get("/{agent_id}", response_model=AgentOut)
def get_agent(
    agent_id: str,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> AgentOut:
    agent = _get_owned(db, account, agent_id)
    return _agent_out(agent, _version_count(db, agent.id))


@router.patch("/{agent_id}", response_model=AgentOut)
def update_agent(
    agent_id: str,
    body: AgentUpdateIn,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> AgentOut:
    agent = _get_owned(db, account, agent_id)
    if body.name is not None:
        agent.name = body.name.strip() or agent.name
    if body.status is not None:
        if body.status not in AgentStatus.ALL:
            raise HTTPException(status_code=400, detail=f"Unknown status: {body.status}")
        agent.status = body.status
    if body.config is not None:
        agent.draft_config = body.config.model_dump()
    db.commit()
    db.refresh(agent)
    return _agent_out(agent, _version_count(db, agent.id))


@router.post("/{agent_id}/publish", response_model=AgentOut)
def publish_agent(
    agent_id: str,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> AgentOut:
    agent = _get_owned(db, account, agent_id)
    next_no = (
        db.scalar(
            select(func.coalesce(func.max(AgentVersion.version), 0)).where(
                AgentVersion.agent_id == agent.id
            )
        )
        or 0
    ) + 1
    version = AgentVersion(
        agent_id=agent.id,
        account_id=account.id,
        version=next_no,
        config=dict(agent.draft_config or {}),
    )
    db.add(version)
    agent.published_version_no = next_no
    agent.status = AgentStatus.ACTIVE
    db.commit()
    db.refresh(agent)
    return _agent_out(agent, _version_count(db, agent.id))


@router.delete("/{agent_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_agent(
    agent_id: str,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> None:
    agent = _get_owned(db, account, agent_id)
    db.delete(agent)
    db.commit()
