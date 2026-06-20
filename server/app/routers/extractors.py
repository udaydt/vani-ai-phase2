"""Customer-facing extractors API (Phase 5 — structured outputs).

An extractor defines a typed schema the post-call runner fills from each call's
transcript. Captures (ExtractorResult rows) are produced by app/post_call.py.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.deps import get_current_account
from app.models import (
    Account,
    Agent,
    Extractor,
    ExtractorFieldType,
    ExtractorResult,
    ExtractorStatus,
)
from app.schemas import ExtractorCreateIn, ExtractorOut, ExtractorUpdateIn

router = APIRouter(prefix="/extractors", tags=["extractors"])


def _agent_names(db: Session, account_id: str, agent_ids: list[str]) -> list[str]:
    if not agent_ids:
        return []
    rows = db.execute(
        select(Agent.id, Agent.name).where(
            Agent.account_id == account_id, Agent.id.in_(agent_ids)
        )
    ).all()
    by_id = {r[0]: r[1] for r in rows}
    return [by_id[a] for a in agent_ids if a in by_id]


def _to_out(db: Session, ex: Extractor) -> ExtractorOut:
    captures = db.scalar(
        select(func.count()).select_from(ExtractorResult).where(
            ExtractorResult.extractor_id == ex.id
        )
    ) or 0
    latest = db.scalar(
        select(ExtractorResult.data)
        .where(ExtractorResult.extractor_id == ex.id)
        .order_by(ExtractorResult.created_at.desc())
        .limit(1)
    )
    return ExtractorOut.model_validate(
        {
            "id": ex.id,
            "name": ex.name,
            "description": ex.description,
            "status": ex.status,
            "fields": ex.fields or [],
            "agent_ids": ex.agent_ids or [],
            "agent_names": _agent_names(db, ex.account_id, ex.agent_ids or []),
            "captures": int(captures),
            "latest_capture": latest or None,
            "created_at": ex.created_at,
            "updated_at": ex.updated_at,
        }
    )


def _owned(db: Session, account: Account, extractor_id: str) -> Extractor:
    ex = db.get(Extractor, extractor_id)
    if ex is None or ex.account_id != account.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Extractor not found")
    return ex


def _validate_fields(fields) -> list[dict]:
    out = []
    for f in fields:
        if f.type not in ExtractorFieldType.ALL:
            raise HTTPException(status_code=400, detail=f"Unknown field type: {f.type}")
        key = f.key.strip()
        if not key:
            raise HTTPException(status_code=400, detail="Field key is required")
        out.append({"key": key, "type": f.type, "description": f.description, "options": f.options})
    return out


@router.get("", response_model=list[ExtractorOut])
def list_extractors(
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> list[ExtractorOut]:
    rows = db.scalars(
        select(Extractor).where(Extractor.account_id == account.id).order_by(Extractor.created_at.desc())
    ).all()
    return [_to_out(db, ex) for ex in rows]


@router.post("", response_model=ExtractorOut, status_code=status.HTTP_201_CREATED)
def create_extractor(
    body: ExtractorCreateIn,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> ExtractorOut:
    name = body.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Name is required")
    if body.status not in ExtractorStatus.ALL:
        raise HTTPException(status_code=400, detail=f"Unknown status: {body.status}")
    ex = Extractor(
        account_id=account.id,
        name=name,
        description=body.description.strip(),
        status=body.status,
        fields=_validate_fields(body.fields),
        agent_ids=body.agent_ids,
    )
    db.add(ex)
    db.commit()
    db.refresh(ex)
    return _to_out(db, ex)


@router.get("/{extractor_id}", response_model=ExtractorOut)
def get_extractor(
    extractor_id: str,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> ExtractorOut:
    return _to_out(db, _owned(db, account, extractor_id))


@router.patch("/{extractor_id}", response_model=ExtractorOut)
def update_extractor(
    extractor_id: str,
    body: ExtractorUpdateIn,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> ExtractorOut:
    ex = _owned(db, account, extractor_id)
    if body.name is not None:
        ex.name = body.name.strip() or ex.name
    if body.description is not None:
        ex.description = body.description.strip()
    if body.status is not None:
        if body.status not in ExtractorStatus.ALL:
            raise HTTPException(status_code=400, detail=f"Unknown status: {body.status}")
        ex.status = body.status
    if body.fields is not None:
        ex.fields = _validate_fields(body.fields)
    if body.agent_ids is not None:
        ex.agent_ids = body.agent_ids
    db.commit()
    db.refresh(ex)
    return _to_out(db, ex)


@router.delete("/{extractor_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_extractor(
    extractor_id: str,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> None:
    ex = _owned(db, account, extractor_id)
    db.delete(ex)
    db.commit()
