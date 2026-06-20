"""Platform-team audit trail helper (Phase 8). Caller commits the session."""
from __future__ import annotations

from sqlalchemy.orm import Session

from app.models import AdminUser, AuditLog


def log_action(
    db: Session,
    admin: AdminUser | None,
    action: str,
    *,
    target_type: str = "",
    target_id: str = "",
    account_id: str | None = None,
    detail: str = "",
    data: dict | None = None,
) -> AuditLog:
    entry = AuditLog(
        admin_id=admin.id if admin else None,
        admin_email=admin.email if admin else "",
        action=action,
        target_type=target_type,
        target_id=target_id or "",
        account_id=account_id,
        detail=detail,
        data=data or {},
    )
    db.add(entry)
    return entry
