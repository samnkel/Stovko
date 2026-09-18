from typing import Optional, Generator
from fastapi import Depends, HTTPException, status, Header
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.core.security import decode_token
from app.models.user import User
from app.models.tenant import Tenant, TenantUser, TenantStatus

security = HTTPBearer()


class CurrentContext:
    def __init__(
        self,
        user: User,
        tenant: Optional[Tenant] = None,
        role: Optional[str] = None,
        is_superadmin: bool = False,
    ):
        self.user = user
        self.tenant = tenant
        self.role = role
        self.is_superadmin = is_superadmin
        self.tenant_id = tenant.id if tenant else None


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db),
) -> User:
    payload = decode_token(credentials.credentials)
    if not payload or payload.get("type") != "access":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token payload")
    user = db.query(User).filter(User.id == user_id, User.is_active == True).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found or inactive")
    return user


def get_current_context(
    user: User = Depends(get_current_user),
    x_tenant_id: Optional[str] = Header(None, alias="X-Tenant-ID"),
    db: Session = Depends(get_db),
) -> CurrentContext:
    if user.is_superadmin and not x_tenant_id:
        return CurrentContext(user=user, is_superadmin=True)

    if not x_tenant_id:
        # Try to pick primary tenant
        membership = (
            db.query(TenantUser)
            .filter(TenantUser.user_id == user.id)
            .order_by(TenantUser.is_primary.desc())
            .first()
        )
        if not membership:
            if user.is_superadmin:
                return CurrentContext(user=user, is_superadmin=True)
            raise HTTPException(status_code=400, detail="No tenant associated. Provide X-Tenant-ID header.")
        x_tenant_id = membership.tenant_id

    membership = (
        db.query(TenantUser)
        .filter(TenantUser.user_id == user.id, TenantUser.tenant_id == x_tenant_id)
        .first()
    )
    if not membership and not user.is_superadmin:
        raise HTTPException(status_code=403, detail="You do not belong to this tenant")

    tenant = db.query(Tenant).filter(Tenant.id == x_tenant_id).first()
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found")

    # Suspended (or non-active) orgs cannot use the platform until re-activated
    if tenant.status != TenantStatus.active and not user.is_superadmin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account has been suspended. Contact stock'O administrator for more info.",
        )

    role = membership.role.value if membership else "admin"
    return CurrentContext(
        user=user,
        tenant=tenant,
        role=role,
        is_superadmin=user.is_superadmin,
    )


def require_superadmin(ctx: CurrentContext = Depends(get_current_context)) -> CurrentContext:
    if not ctx.is_superadmin:
        raise HTTPException(status_code=403, detail="Superadmin access required")
    return ctx


def require_tenant(ctx: CurrentContext = Depends(get_current_context)) -> CurrentContext:
    if not ctx.tenant:
        raise HTTPException(status_code=400, detail="Tenant context required")
    return ctx
