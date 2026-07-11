from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
# signup/login run before a tenant context exists (create the workspace root /
# look up a user by email across all tenants), so they use the privileged session;
# /me stays tenant-scoped through get_current_user/get_current_account.
from app.core.database import get_privileged_db as get_db
from app.core.security import create_access_token, hash_password, verify_password
from app.deps import get_current_account, get_current_user
from app.models import Account, AccountStatus, CreditKind, Plan, User, UserRole
from app.ratelimit import limit_by_ip, login_guard
from app.schemas import LoginIn, MeOut, SignupIn, UserOut, UserTokenOut, WorkspaceOut
from app import services

router = APIRouter(prefix="/auth", tags=["customer-auth"])

# Per-IP throttles (anti brute-force / signup abuse).
_signup_limit = limit_by_ip("signup", settings.signup_rate_per_hour, 3600)
_login_limit = limit_by_ip("login", settings.auth_rate_per_minute, 60)

WELCOME_CREDITS = 50


def _workspace_out(a: Account) -> WorkspaceOut:
    return WorkspaceOut.model_validate(
        {
            "id": a.id,
            "company": a.company,
            "plan": a.plan.name if a.plan else a.plan_id,
            "plan_code": a.plan_id,
            "status": a.status,
            "credits": a.credit_balance,
            "minutes_used": a.minutes_used,
            "minutes_included": a.minutes_included,
        }
    )


def _token_out(user: User, account: Account) -> UserTokenOut:
    token = create_access_token(
        subject=user.id, role=user.role, scope="user", account_id=account.id
    )
    return UserTokenOut(
        access_token=token,
        user=UserOut.model_validate(user),
        workspace=_workspace_out(account),
    )


@router.post(
    "/signup",
    response_model=UserTokenOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(_signup_limit)],
)
def signup(body: SignupIn, db: Session = Depends(get_db)) -> UserTokenOut:
    # Beta gating: require the invite code when one is configured.
    if settings.signup_invite_code and body.invite_code.strip() != settings.signup_invite_code:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="A valid invite code is required to sign up during the beta.",
        )
    email = body.email.lower().strip()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        )
    plan = db.get(Plan, "launch")
    if plan is None:
        raise HTTPException(status_code=500, detail="Launch plan not configured")

    now = datetime.now(timezone.utc)
    account = Account(
        company=body.company.strip(),
        owner_name=body.name.strip(),
        email=email,
        status=AccountStatus.TRIAL,
        plan_id=plan.id,
        minutes_included=plan.minutes_included,
        joined_at=now,
        trial_ends_at=now + timedelta(days=14),
        renews_at=now + timedelta(days=14),
    )
    db.add(account)
    db.flush()

    user = User(
        account_id=account.id,
        name=body.name.strip(),
        email=email,
        password_hash=hash_password(body.password),
        role=UserRole.OWNER,
    )
    db.add(user)

    services.post_credit_transaction(
        db, account, kind=CreditKind.GRANT, amount=WELCOME_CREDITS,
        reason="Welcome credits", reference="signup",
    )

    db.commit()
    db.refresh(user)
    db.refresh(account)
    return _token_out(user, account)


@router.post("/login", response_model=UserTokenOut, dependencies=[Depends(_login_limit)])
def login(body: LoginIn, db: Session = Depends(get_db)) -> UserTokenOut:
    email = body.email.lower().strip()
    login_guard.assert_not_locked(email)  # lock out after repeated failures
    user = db.scalar(select(User).where(User.email == email))
    if user is None or not verify_password(body.password, user.password_hash):
        login_guard.record_failure(email)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password"
        )
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account disabled")
    login_guard.record_success(email)
    account = db.get(Account, user.account_id)
    return _token_out(user, account)


@router.get("/me", response_model=MeOut)
def me(
    user: User = Depends(get_current_user),
    account: Account = Depends(get_current_account),
) -> MeOut:
    return MeOut(user=UserOut.model_validate(user), workspace=_workspace_out(account))
