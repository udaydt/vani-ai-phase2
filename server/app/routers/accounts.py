from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.audit import log_action
from app.core.database import get_privileged_db as get_db  # admin: cross-tenant
from app.deps import get_current_admin
from app.models import Account, AdminUser, Plan
from app.schemas import (
    AccountDetail,
    AccountListItem,
    CreditsOut,
    CreditTransactionOut,
    GrantCreditIn,
    Page,
    PlanChangeIn,
    StatusUpdateIn,
)
from app import services

router = APIRouter(prefix="/accounts", tags=["accounts"])


def _get_account_or_404(db: Session, account_id: str) -> Account:
    account = db.get(Account, account_id)
    if account is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")
    return account


@router.get("", response_model=Page[AccountListItem])
def list_accounts(
    status_filter: str | None = Query(default=None, alias="status"),
    q: str | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100, alias="pageSize"),
    db: Session = Depends(get_db),
    _: AdminUser = Depends(get_current_admin),
) -> Page[AccountListItem]:
    items, total = services.list_accounts(
        db, status=status_filter, q=q, page=page, page_size=page_size
    )
    return Page(items=items, total=total, page=page, page_size=page_size)


@router.get("/{account_id}", response_model=AccountDetail)
def get_account(
    account_id: str,
    db: Session = Depends(get_db),
    _: AdminUser = Depends(get_current_admin),
) -> AccountDetail:
    account = _get_account_or_404(db, account_id)
    return services.account_to_detail(db, account)


@router.patch("/{account_id}/status", response_model=AccountListItem)
def update_status(
    account_id: str,
    body: StatusUpdateIn,
    db: Session = Depends(get_db),
    admin: AdminUser = Depends(get_current_admin),
) -> AccountListItem:
    account = _get_account_or_404(db, account_id)
    try:
        services.set_account_status(db, account, body.status)
    except services.LedgerError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    log_action(
        db, admin, "set_status", target_type="account", target_id=account_id,
        account_id=account_id, detail=f"Status → {body.status}", data={"status": body.status},
    )
    db.commit()
    db.refresh(account)
    return services.account_to_list_item(account)


@router.post("/{account_id}/plan", response_model=AccountListItem)
def change_plan(
    account_id: str,
    body: PlanChangeIn,
    db: Session = Depends(get_db),
    admin: AdminUser = Depends(get_current_admin),
) -> AccountListItem:
    account = _get_account_or_404(db, account_id)
    plan = db.get(Plan, body.plan_code)
    if plan is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plan not found")
    services.change_account_plan(db, account, plan)
    log_action(
        db, admin, "change_plan", target_type="account", target_id=account_id,
        account_id=account_id, detail=f"Plan → {plan.name}", data={"planCode": plan.id},
    )
    db.commit()
    db.refresh(account)
    return services.account_to_list_item(account)


@router.get("/{account_id}/credits", response_model=CreditsOut)
def get_credits(
    account_id: str,
    db: Session = Depends(get_db),
    _: AdminUser = Depends(get_current_admin),
) -> CreditsOut:
    _get_account_or_404(db, account_id)
    result = services.get_credits(db, account_id)
    assert result is not None  # account existence already checked
    return result


@router.post(
    "/{account_id}/credits",
    response_model=CreditTransactionOut,
    status_code=status.HTTP_201_CREATED,
)
def post_credits(
    account_id: str,
    body: GrantCreditIn,
    db: Session = Depends(get_db),
    admin: AdminUser = Depends(get_current_admin),
) -> CreditTransactionOut:
    account = _get_account_or_404(db, account_id)
    try:
        txn = services.post_credit_transaction(
            db,
            account,
            kind=body.kind,
            amount=body.amount,
            reason=body.reason,
            admin_id=admin.id,
            idempotency_key=body.idempotency_key,
        )
    except services.LedgerError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    log_action(
        db, admin, "grant_credits", target_type="account", target_id=account_id,
        account_id=account_id, detail=f"{body.kind} {body.amount:+d} — {body.reason}".strip(),
        data={"kind": body.kind, "amount": body.amount},
    )
    db.commit()
    db.refresh(txn)
    return CreditTransactionOut.model_validate(txn)
