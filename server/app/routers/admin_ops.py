"""Admin platform-ops endpoints (Phase 8): cross-tenant call oversight, support
impersonation (login-as), audit log, and platform health. All admin-scoped.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.audit import log_action
from app.core.config import settings
from app.core.database import get_privileged_db as get_db  # admin: cross-tenant
from app.core.security import create_access_token
from app.deps import get_current_admin
from app.models import (
    Account,
    AdminUser,
    Agent,
    AuditLog,
    Call,
    CallStatus,
    Campaign,
    Invoice,
    User,
    UserRole,
)
from app.schemas import (
    AdminAgentItem,
    AdminCallItem,
    AdminCampaignItem,
    AdminInvoiceItem,
    AuditOut,
    ImpersonateOut,
    Page,
    PlatformHealthOut,
)

router = APIRouter(tags=["admin-ops"])

_ACTIVE = (CallStatus.QUEUED, CallStatus.DIALING, CallStatus.RINGING, CallStatus.IN_PROGRESS)


@router.get("/calls", response_model=Page[AdminCallItem])
def list_all_calls(
    status_filter: str | None = Query(default=None, alias="status"),
    q: str | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100, alias="pageSize"),
    db: Session = Depends(get_db),
    _: AdminUser = Depends(get_current_admin),
) -> Page[AdminCallItem]:
    """Cross-tenant call oversight."""
    filters = []
    if status_filter and status_filter.lower() != "all":
        filters.append(Call.status == status_filter.lower())
    if q:
        like = f"%{q.lower()}%"
        filters.append(func.lower(Call.to_number).like(like) | func.lower(Account.company).like(like))

    base = select(Call, Account.company).join(Account, Account.id == Call.account_id).where(*filters)
    total = db.scalar(
        select(func.count()).select_from(Call).join(Account, Account.id == Call.account_id).where(*filters)
    ) or 0
    rows = db.execute(
        base.order_by(Call.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    ).all()

    # Resolve agent names in one pass.
    agent_ids = {c.agent_id for c, _ in rows if c.agent_id}
    names: dict[str, str] = {}
    if agent_ids:
        names = {
            r[0]: r[1]
            for r in db.execute(select(Agent.id, Agent.name).where(Agent.id.in_(agent_ids))).all()
        }

    items = [
        AdminCallItem.model_validate(
            {
                "id": c.id,
                "account_id": c.account_id,
                "company": company,
                "agent_name": names.get(c.agent_id or "", ""),
                "direction": c.direction,
                "mode": c.mode,
                "status": c.status,
                "to_number": c.to_number,
                "from_number": c.from_number,
                "duration_seconds": c.duration_seconds,
                "cost": c.cost_cents / 100,
                "sentiment": c.sentiment,
                "disposition": c.disposition,
                "created_at": c.created_at,
            }
        )
        for c, company in rows
    ]
    return Page(items=items, total=int(total), page=page, page_size=page_size)


@router.post("/accounts/{account_id}/impersonate", response_model=ImpersonateOut)
def impersonate(
    account_id: str,
    db: Session = Depends(get_db),
    admin: AdminUser = Depends(get_current_admin),
) -> ImpersonateOut:
    """Mint a customer (scope=user) token for support login-as. Audited."""
    account = db.get(Account, account_id)
    if account is None:
        raise HTTPException(status_code=404, detail="Account not found")
    owner = db.scalar(
        select(User).where(User.account_id == account_id)
        .order_by((User.role != UserRole.OWNER), User.created_at.asc())
        .limit(1)
    )
    if owner is None:
        raise HTTPException(status_code=400, detail="Account has no users to impersonate")

    token = create_access_token(owner.id, role=owner.role, scope="user", account_id=account_id)
    log_action(
        db, admin, "impersonate", target_type="account", target_id=account_id,
        account_id=account_id, detail=f"Logged in as {owner.email}", data={"userId": owner.id},
    )
    db.commit()
    return ImpersonateOut(
        access_token=token, account_id=account_id, company=account.company, email=owner.email
    )


@router.get("/audit", response_model=Page[AuditOut])
def list_audit(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200, alias="pageSize"),
    db: Session = Depends(get_db),
    _: AdminUser = Depends(get_current_admin),
) -> Page[AuditOut]:
    total = db.scalar(select(func.count()).select_from(AuditLog)) or 0
    rows = db.scalars(
        select(AuditLog).order_by(AuditLog.created_at.desc())
        .offset((page - 1) * page_size).limit(page_size)
    ).all()
    companies = {
        r[0]: r[1]
        for r in db.execute(
            select(Account.id, Account.company).where(
                Account.id.in_({e.account_id for e in rows if e.account_id})
            )
        ).all()
    } if rows else {}
    items = [
        AuditOut.model_validate(
            {
                "id": e.id,
                "admin_email": e.admin_email,
                "action": e.action,
                "target_type": e.target_type,
                "target_id": e.target_id,
                "account_id": e.account_id,
                "company": companies.get(e.account_id or "", ""),
                "detail": e.detail,
                "created_at": e.created_at,
            }
        )
        for e in rows
    ]
    return Page(items=items, total=int(total), page=page, page_size=page_size)


@router.get("/agents", response_model=Page[AdminAgentItem])
def list_all_agents(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200, alias="pageSize"),
    db: Session = Depends(get_db),
    _: AdminUser = Depends(get_current_admin),
) -> Page[AdminAgentItem]:
    """Cross-tenant agent oversight."""
    total = db.scalar(select(func.count()).select_from(Agent)) or 0
    rows = db.execute(
        select(Agent, Account.company).join(Account, Account.id == Agent.account_id)
        .order_by(Agent.created_at.desc())
        .offset((page - 1) * page_size).limit(page_size)
    ).all()
    items = []
    for agent, company in rows:
        cfg = agent.draft_config or {}
        items.append(AdminAgentItem.model_validate(
            {
                "id": agent.id,
                "account_id": agent.account_id,
                "company": company,
                "name": agent.name,
                "status": agent.status,
                "stt_provider": cfg.get("stt_provider", ""),
                "llm_model": cfg.get("llm_model", ""),
                "tts_provider": cfg.get("tts_provider", ""),
                "calls": agent.calls,
                "success_rate": agent.success_rate,
                "created_at": agent.created_at,
            }
        ))
    return Page(items=items, total=int(total), page=page, page_size=page_size)


@router.get("/campaigns", response_model=Page[AdminCampaignItem])
def list_all_campaigns(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200, alias="pageSize"),
    db: Session = Depends(get_db),
    _: AdminUser = Depends(get_current_admin),
) -> Page[AdminCampaignItem]:
    """Cross-tenant outreach/campaign oversight."""
    total = db.scalar(select(func.count()).select_from(Campaign)) or 0
    rows = db.execute(
        select(Campaign, Account.company, Agent.name)
        .join(Account, Account.id == Campaign.account_id)
        .join(Agent, Agent.id == Campaign.agent_id, isouter=True)
        .order_by(Campaign.created_at.desc())
        .offset((page - 1) * page_size).limit(page_size)
    ).all()
    items = [
        AdminCampaignItem.model_validate(
            {
                "id": c.id,
                "account_id": c.account_id,
                "company": company,
                "name": c.name,
                "agent_name": agent_name or "",
                "status": c.status,
                "total_contacts": c.total_contacts,
                "dialed": c.dialed,
                "connected": c.connected,
                "created_at": c.created_at,
            }
        )
        for c, company, agent_name in rows
    ]
    return Page(items=items, total=int(total), page=page, page_size=page_size)


@router.get("/invoices", response_model=Page[AdminInvoiceItem])
def list_all_invoices(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100, alias="pageSize"),
    db: Session = Depends(get_db),
    _: AdminUser = Depends(get_current_admin),
) -> Page[AdminInvoiceItem]:
    """Cross-tenant invoice list, newest first."""
    total = db.scalar(select(func.count()).select_from(Invoice)) or 0
    rows = db.execute(
        select(Invoice, Account.company).join(Account, Account.id == Invoice.account_id)
        .order_by(Invoice.issued_at.desc())
        .offset((page - 1) * page_size).limit(page_size)
    ).all()
    items = [
        AdminInvoiceItem.model_validate(
            {
                "id": inv.id,
                "number": inv.number,
                "company": company,
                "amount": inv.amount_cents / 100,
                "status": inv.status,
                "period_label": inv.period_label,
                "issued_at": inv.issued_at,
            }
        )
        for inv, company in rows
    ]
    return Page(items=items, total=int(total), page=page, page_size=page_size)


@router.get("/platform-health", response_model=PlatformHealthOut)
def platform_health(
    db: Session = Depends(get_db),
    _: AdminUser = Depends(get_current_admin),
) -> PlatformHealthOut:
    day_ago = datetime.now(timezone.utc) - timedelta(days=1)
    return PlatformHealthOut(
        services={
            "livekit": bool(settings.livekit_url and settings.livekit_api_key),
            "vobiz": bool(settings.vobiz_sip_host and settings.livekit_outbound_trunk_id),
            "s3": settings.recording_configured,
            "openai": bool(settings.openai_api_key),
        },
        accounts=db.scalar(select(func.count()).select_from(Account)) or 0,
        active_calls=db.scalar(select(func.count()).select_from(Call).where(Call.status.in_(_ACTIVE))) or 0,
        calls_today=db.scalar(select(func.count()).select_from(Call).where(Call.created_at >= day_ago)) or 0,
        total_minutes=db.scalar(select(func.sum(Account.minutes_used))) or 0,
        credits_outstanding=db.scalar(select(func.sum(Account.credit_balance))) or 0,
    )
