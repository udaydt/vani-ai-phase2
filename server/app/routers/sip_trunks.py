from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.crypto import encrypt_secret
from app.core.database import get_db
from app.deps import get_current_account
from app.models import Account, SipTrunk, SipTrunkDirection
from app.schemas import SipTrunkCreateIn, SipTrunkOut

router = APIRouter(prefix="/sip-trunks", tags=["sip-trunks"])

_DIRECTIONS = (SipTrunkDirection.OUTBOUND, SipTrunkDirection.INBOUND, SipTrunkDirection.BOTH)


@router.get("", response_model=list[SipTrunkOut])
def list_trunks(
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> list[SipTrunkOut]:
    rows = db.scalars(
        select(SipTrunk)
        .where(SipTrunk.account_id == account.id)
        .order_by(SipTrunk.created_at.desc())
    ).all()
    return [SipTrunkOut.model_validate(r) for r in rows]


@router.post("", response_model=SipTrunkOut, status_code=status.HTTP_201_CREATED)
def create_trunk(
    body: SipTrunkCreateIn,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> SipTrunkOut:
    if body.direction not in _DIRECTIONS:
        raise HTTPException(status_code=400, detail=f"Unknown direction: {body.direction}")
    if not body.sip_host.strip() and not body.sip_termination_uri.strip():
        raise HTTPException(status_code=400, detail="A SIP host or termination URI is required")

    trunk = SipTrunk(
        account_id=account.id,
        name=body.name.strip(),
        provider=body.provider,
        direction=body.direction,
        sip_host=body.sip_host.strip(),
        sip_termination_uri=body.sip_termination_uri.strip(),
        auth_username=body.auth_username.strip(),
        auth_password_encrypted=encrypt_secret(body.auth_password) if body.auth_password else "",
        is_platform=False,  # customer BYO trunk
        status="active",
    )
    db.add(trunk)
    db.commit()
    db.refresh(trunk)
    return SipTrunkOut.model_validate(trunk)


@router.delete("/{trunk_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_trunk(
    trunk_id: str,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> None:
    trunk = db.get(SipTrunk, trunk_id)
    if trunk is None or trunk.account_id != account.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trunk not found")
    if trunk.is_platform:
        raise HTTPException(status_code=400, detail="The platform trunk can't be deleted")
    db.delete(trunk)
    db.commit()
