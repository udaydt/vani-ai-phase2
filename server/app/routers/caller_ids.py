from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.deps import get_current_account
from app.models import Account, CallerId, SipTrunk
from app.schemas import CallerIdCreateIn, CallerIdOut

router = APIRouter(prefix="/caller-ids", tags=["caller-ids"])

_BILLING = ("platform", "byo")


@router.get("", response_model=list[CallerIdOut])
def list_caller_ids(
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> list[CallerIdOut]:
    rows = db.scalars(
        select(CallerId)
        .where(CallerId.account_id == account.id)
        .order_by(CallerId.created_at.desc())
    ).all()
    return [CallerIdOut.model_validate(r) for r in rows]


@router.post("", response_model=CallerIdOut, status_code=status.HTTP_201_CREATED)
def create_caller_id(
    body: CallerIdCreateIn,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> CallerIdOut:
    e164 = body.e164.strip()
    if not e164.startswith("+") or not e164[1:].isdigit():
        raise HTTPException(status_code=400, detail="Number must be E.164, e.g. +918041234567")
    if body.billing not in _BILLING:
        raise HTTPException(status_code=400, detail=f"Unknown billing mode: {body.billing}")

    if body.trunk_id:
        trunk = db.get(SipTrunk, body.trunk_id)
        if trunk is None or trunk.account_id != account.id:
            raise HTTPException(status_code=404, detail="Trunk not found")

    caller = CallerId(
        account_id=account.id,
        e164=e164,
        label=body.label,
        trunk_id=body.trunk_id,
        billing=body.billing,
        status="active",
    )
    db.add(caller)
    db.commit()
    db.refresh(caller)
    return CallerIdOut.model_validate(caller)


@router.delete("/{caller_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_caller_id(
    caller_id: str,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> None:
    caller = db.get(CallerId, caller_id)
    if caller is None or caller.account_id != account.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Caller ID not found")
    db.delete(caller)
    db.commit()
