from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import text
from sqlalchemy.orm import Session

import jwt

from app.core.database import get_db, get_privileged_db
from app.core.security import decode_access_token
from app.models import Account, AdminUser, User

bearer = HTTPBearer(auto_error=True)

_CREDENTIALS_ERROR = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="Could not validate credentials",
    headers={"WWW-Authenticate": "Bearer"},
)


def _decode(creds: HTTPAuthorizationCredentials) -> dict:
    try:
        return decode_access_token(creds.credentials)
    except jwt.PyJWTError:
        raise _CREDENTIALS_ERROR


# --- platform admin ---

def get_current_admin(
    creds: HTTPAuthorizationCredentials = Depends(bearer),
    db: Session = Depends(get_privileged_db),  # admin_users is platform-only (no tenant grant)
) -> AdminUser:
    payload = _decode(creds)
    if payload.get("scope") != "admin":
        raise _CREDENTIALS_ERROR
    admin = db.get(AdminUser, payload.get("sub"))
    if admin is None or not admin.is_active:
        raise _CREDENTIALS_ERROR
    return admin


# --- customer user + workspace (tenant) ---

def get_current_user(
    creds: HTTPAuthorizationCredentials = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    payload = _decode(creds)
    if payload.get("scope") != "user":
        raise _CREDENTIALS_ERROR

    # Scope this tenant session to the token's workspace for Postgres RLS. We stash
    # the account id on the session so the ``after_begin`` listener re-applies the
    # GUC on every transaction (surviving mid-request commits), and stamp the
    # currently-open transaction immediately. No-op on SQLite (RLS inert there).
    account_id = payload.get("account_id")
    if account_id:
        db.info["phino_account_id"] = account_id
        if db.get_bind().dialect.name == "postgresql":
            db.execute(text("SELECT set_config('app.phino_account_id', :v, true)"), {"v": account_id})

    user = db.get(User, payload.get("sub"))
    if user is None or not user.is_active:
        raise _CREDENTIALS_ERROR
    return user


def get_current_account(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Account:
    account = db.get(Account, user.account_id)
    if account is None:
        raise _CREDENTIALS_ERROR
    return account
