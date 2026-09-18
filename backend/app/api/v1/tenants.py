from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import List, Optional
from app.db.session import get_db
from app.core.security import get_password_hash
from app.models.user import User
from app.models.tenant import Tenant, TenantUser, TenantType, TenantStatus, TenantRole
from app.schemas.tenant import TenantCreate, TenantUpdate, TenantOut, TenantStatusEnum
from app.api.deps import get_current_context, require_superadmin, CurrentContext

router = APIRouter()


@router.post("", response_model=TenantOut)
def create_tenant(
    data: TenantCreate,
    ctx: CurrentContext = Depends(require_superadmin),
    db: Session = Depends(get_db),
):
    # Create or get owner user
    owner = db.query(User).filter(User.email == data.owner_email).first()
    if not owner:
        owner = User(
            email=data.owner_email,
            password_hash=get_password_hash(data.owner_password),
            full_name=data.owner_full_name,
            phone=data.owner_phone,
        )
        db.add(owner)
        db.flush()

    tenant = Tenant(
        name=data.name,
        type=TenantType(data.type.value),
        status=TenantStatus.active,  # Admin creates as active
        contact_email=data.contact_email,
        contact_phone=data.contact_phone,
        registration_number=data.registration_number,
        address_line1=data.address_line1,
        city=data.city,
        province=data.province,
        postal_code=data.postal_code,
        notes=data.notes,
        approved_by=ctx.user.id,
        approved_at=datetime.utcnow(),
    )
    db.add(tenant)
    db.flush()

    membership = TenantUser(
        tenant_id=tenant.id,
        user_id=owner.id,
        role=TenantRole.owner,
        is_primary=True,
    )
    db.add(membership)
    db.commit()
    db.refresh(tenant)
    return TenantOut.model_validate(tenant)


@router.get("", response_model=List[TenantOut])
def list_tenants(
    type: Optional[str] = None,
    status: Optional[str] = None,
    ctx: CurrentContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    if not ctx.is_superadmin:
        if not ctx.tenant or ctx.tenant.type != TenantType.business or type != TenantType.factory:
            raise HTTPException(403, "Only businesses can browse factories")
        status = TenantStatus.active.value

    q = db.query(Tenant)
    if type:
        q = q.filter(Tenant.type == type)
    if status:
        q = q.filter(Tenant.status == status)
    return [TenantOut.model_validate(t) for t in q.order_by(Tenant.created_at.desc()).all()]


@router.get("/{tenant_id}", response_model=TenantOut)
def get_tenant(
    tenant_id: str,
    ctx: CurrentContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    tenant = db.query(Tenant).filter(Tenant.id == tenant_id).first()
    if not tenant:
        raise HTTPException(404, "Tenant not found")
    if not ctx.is_superadmin and ctx.tenant_id != tenant_id:
        raise HTTPException(403, "Access denied")
    return TenantOut.model_validate(tenant)


@router.patch("/{tenant_id}", response_model=TenantOut)
def update_tenant(
    tenant_id: str,
    data: TenantUpdate,
    ctx: CurrentContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    tenant = db.query(Tenant).filter(Tenant.id == tenant_id).first()
    if not tenant:
        raise HTTPException(404, "Tenant not found")

    is_owner = (
        ctx.tenant_id == tenant_id
        and ctx.role in ("owner", "admin")
    )
    if not ctx.is_superadmin and not is_owner:
        raise HTTPException(403, "Only superadmins or tenant owners can update this organisation")

    payload = data.model_dump(exclude_unset=True)
    # Non-superadmins cannot change status
    if not ctx.is_superadmin:
        payload.pop("status", None)

    for k, v in payload.items():
        if k == "status" and v:
            setattr(tenant, k, TenantStatus(v))
        else:
            setattr(tenant, k, v)
    if data.status == TenantStatusEnum.active and not tenant.approved_at and ctx.is_superadmin:
        tenant.approved_at = datetime.utcnow()
        tenant.approved_by = ctx.user.id
    db.commit()
    db.refresh(tenant)
    return TenantOut.model_validate(tenant)


@router.delete("/{tenant_id}")
def delete_tenant(
    tenant_id: str,
    ctx: CurrentContext = Depends(require_superadmin),
    db: Session = Depends(get_db),
):
    tenant = db.query(Tenant).filter(Tenant.id == tenant_id).first()
    if not tenant:
        raise HTTPException(404, "Tenant not found")
    name = tenant.name
    db.delete(tenant)
    db.commit()
    return {"ok": True, "message": f"Organisation '{name}' deleted"}
