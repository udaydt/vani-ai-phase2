from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.crypto import decrypt_secret, encrypt_secret, last4
from app.core.database import get_db
from app.deps import get_current_account
from app.models import Account, ConnectionCategory, ProviderConnection
from app.schemas import ConnectionCreateIn, ConnectionOut

router = APIRouter(prefix="/connections", tags=["connections"])


def _get_owned(db: Session, account: Account, conn_id: str) -> ProviderConnection:
    conn = db.get(ProviderConnection, conn_id)
    if conn is None or conn.account_id != account.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Connection not found")
    return conn


@router.get("", response_model=list[ConnectionOut])
def list_connections(
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> list[ConnectionOut]:
    rows = db.scalars(
        select(ProviderConnection)
        .where(ProviderConnection.account_id == account.id)
        .order_by(ProviderConnection.created_at.desc())
    ).all()
    return [ConnectionOut.model_validate(r) for r in rows]


@router.post("", response_model=ConnectionOut, status_code=status.HTTP_201_CREATED)
def create_connection(
    body: ConnectionCreateIn,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> ConnectionOut:
    if body.category not in ConnectionCategory.ALL:
        raise HTTPException(status_code=400, detail=f"Unknown category: {body.category}")
    secret = body.secret.strip()
    if not secret:
        raise HTTPException(status_code=400, detail="An API key is required")

    conn = ProviderConnection(
        account_id=account.id,
        provider=body.provider,
        category=body.category,
        label=body.label,
        secret_encrypted=encrypt_secret(secret),
        secret_last4=last4(secret),
        status="connected",
    )
    db.add(conn)
    db.commit()
    db.refresh(conn)
    return ConnectionOut.model_validate(conn)


@router.delete("/{conn_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_connection(
    conn_id: str,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> None:
    conn = _get_owned(db, account, conn_id)
    db.delete(conn)
    db.commit()


@router.post("/{conn_id}/test")
def test_connection(
    conn_id: str,
    account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
) -> dict:
    conn = _get_owned(db, account, conn_id)
    # Phase 1: verify the stored secret decrypts. A live provider ping is added
    # with the agent worker (Phase 2).
    try:
        decrypt_secret(conn.secret_encrypted)
    except Exception:
        raise HTTPException(status_code=400, detail="Stored key could not be decrypted")
    return {"ok": True, "message": "Key stored securely. Live provider check arrives in Phase 2."}
