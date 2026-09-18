from datetime import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.system import Notification
from app.models.tenant import Tenant, TenantUser
from app.models.user import User
from app.api.deps import get_current_context, require_superadmin, CurrentContext

router = APIRouter()


class NotificationSend(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    message: str = Field(min_length=1)
    # null / omitted = broadcast to every organisation
    tenant_id: Optional[str] = None
    # normal | emergency
    type: str = Field(default="admin")
    emergency: bool = False


class NotificationOut(BaseModel):
    id: str
    tenant_id: Optional[str] = None
    tenant_name: Optional[str] = None
    user_id: Optional[str] = None
    type: str
    title: str
    message: str
    is_read: bool
    created_at: datetime

    class Config:
        from_attributes = True


@router.post("/send")
def send_notification(
    data: NotificationSend,
    ctx: CurrentContext = Depends(require_superadmin),
    db: Session = Depends(get_db),
):
    """Admin: notify one organisation or all organisations (emergency broadcast)."""
    notif_type = "emergency" if data.emergency else (data.type or "admin")
    title = data.title.strip()
    message = data.message.strip()
    if data.emergency and not title.lower().startswith("emergency"):
        title = f"EMERGENCY: {title}"

    created = 0

    if data.tenant_id:
        tenant = db.query(Tenant).filter(Tenant.id == data.tenant_id).first()
        if not tenant:
            raise HTTPException(404, "Organisation not found")
        members = db.query(TenantUser).filter(TenantUser.tenant_id == tenant.id).all()
        user_ids = [m.user_id for m in members] or [None]
        for uid in user_ids:
            n = Notification(
                tenant_id=tenant.id,
                user_id=uid,
                type=notif_type,
                title=title,
                message=message,
            )
            db.add(n)
            created += 1
        # If org has no members, still leave a tenant-level notice
        if not members:
            db.add(Notification(
                tenant_id=tenant.id,
                user_id=None,
                type=notif_type,
                title=title,
                message=message,
            ))
            created += 1
    else:
        # Broadcast to every organisation (and their members)
        tenants = db.query(Tenant).all()
        if not tenants:
            raise HTTPException(400, "No organisations to notify")
        for tenant in tenants:
            members = db.query(TenantUser).filter(TenantUser.tenant_id == tenant.id).all()
            if members:
                for m in members:
                    db.add(Notification(
                        tenant_id=tenant.id,
                        user_id=m.user_id,
                        type=notif_type,
                        title=title,
                        message=message,
                    ))
                    created += 1
            else:
                db.add(Notification(
                    tenant_id=tenant.id,
                    user_id=None,
                    type=notif_type,
                    title=title,
                    message=message,
                ))
                created += 1

    db.commit()
    return {
        "ok": True,
        "created": created,
        "scope": "all" if not data.tenant_id else data.tenant_id,
        "type": notif_type,
    }


@router.get("", response_model=List[NotificationOut])
def list_notifications(
    limit: int = 50,
    ctx: CurrentContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    """Admin sees recent platform notifications; others see their tenant/user ones."""
    q = db.query(Notification).order_by(Notification.created_at.desc())
    if ctx.is_superadmin and not ctx.tenant:
        rows = q.limit(limit).all()
    else:
        filters = []
        if ctx.tenant_id:
            filters.append(Notification.tenant_id == ctx.tenant_id)
        if ctx.user:
            filters.append(Notification.user_id == ctx.user.id)
        if not filters:
            return []
        from sqlalchemy import or_
        rows = q.filter(or_(*filters)).limit(limit).all()

    tenant_ids = {r.tenant_id for r in rows if r.tenant_id}
    names = {}
    if tenant_ids:
        for t in db.query(Tenant).filter(Tenant.id.in_(tenant_ids)).all():
            names[t.id] = t.name

    out = []
    for r in rows:
        out.append(NotificationOut(
            id=r.id,
            tenant_id=r.tenant_id,
            tenant_name=names.get(r.tenant_id) if r.tenant_id else "All organisations",
            user_id=r.user_id,
            type=r.type,
            title=r.title,
            message=r.message,
            is_read=r.is_read,
            created_at=r.created_at,
        ))
    return out


@router.patch("/{notification_id}/read")
def mark_read(
    notification_id: str,
    ctx: CurrentContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    n = db.query(Notification).filter(Notification.id == notification_id).first()
    if not n:
        raise HTTPException(404, "Notification not found")
    n.is_read = True
    db.commit()
    return {"ok": True}
