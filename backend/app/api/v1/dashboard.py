from decimal import Decimal
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.db.session import get_db
from app.models.order import Order, OrderStatus
from app.models.inventory import InventoryItem
from app.models.catalog import Product, FactoryStock
from app.models.tenant import Tenant, TenantType
from app.api.deps import require_tenant, get_current_context, CurrentContext
from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime

router = APIRouter()


class StatCard(BaseModel):
    label: str
    value: str
    change: Optional[str] = None
    change_type: Optional[str] = None  # up / down


class DashboardResponse(BaseModel):
    stats: List[StatCard]
    recent_orders: list
    recent_organizations: list = []
    low_stock_count: int = 0
    tenant_name: str
    tenant_type: str


@router.get("/stats", response_model=DashboardResponse)
def get_dashboard(
    ctx: CurrentContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    if not ctx.tenant:
        # Superadmin overview — org-type breakdown (no orders/products stats)
        total_tenants = db.query(Tenant).count()
        businesses = db.query(Tenant).filter(Tenant.type == TenantType.business).count()
        factories = db.query(Tenant).filter(Tenant.type == TenantType.factory).count()
        deliveries = db.query(Tenant).filter(Tenant.type == TenantType.delivery).count()
        recent_orgs = (
            db.query(Tenant)
            .order_by(Tenant.created_at.desc())
            .limit(10)
            .all()
        )
        recent_organizations = [
            {
                "id": t.id,
                "name": t.name,
                "type": t.type.value if hasattr(t.type, "value") else str(t.type),
                "status": t.status.value if hasattr(t.status, "value") else str(t.status),
                "city": getattr(t, "city", None) or "",
                "province": getattr(t, "province", None) or "",
                "contact_email": getattr(t, "contact_email", None) or "",
                "created_at": t.created_at.isoformat() if t.created_at else None,
            }
            for t in recent_orgs
        ]
        return DashboardResponse(
            stats=[
                StatCard(label="Total Organizations", value=str(total_tenants)),
                StatCard(label="Businesses", value=str(businesses)),
                StatCard(label="Factories", value=str(factories)),
                StatCard(label="Deliveries", value=str(deliveries)),
            ],
            recent_orders=[],
            recent_organizations=recent_organizations,
            tenant_name="Platform Admin",
            tenant_type="admin",
        )

    tenant = ctx.tenant
    stats = []
    recent = []
    low_stock = 0

    if tenant.type == TenantType.business:
        inv_count = db.query(InventoryItem).filter(InventoryItem.tenant_id == tenant.id).count()
        low_stock = db.query(InventoryItem).filter(
            InventoryItem.tenant_id == tenant.id,
            InventoryItem.current_quantity <= InventoryItem.min_quantity,
        ).count()
        order_count = db.query(Order).filter(Order.buyer_tenant_id == tenant.id).count()
        pending = db.query(Order).filter(
            Order.buyer_tenant_id == tenant.id,
            Order.status.in_([OrderStatus.pending, OrderStatus.accepted, OrderStatus.processing]),
        ).count()
        total_spent = db.query(func.coalesce(func.sum(Order.total_amount), 0)).filter(
            Order.buyer_tenant_id == tenant.id,
            Order.status.in_([OrderStatus.delivered, OrderStatus.completed]),
        ).scalar() or 0

        stats = [
            StatCard(label="Inventory Items", value=str(inv_count)),
            StatCard(label="Low Stock Alerts", value=str(low_stock), change_type="down" if low_stock else "up"),
            StatCard(label="Total Orders", value=str(order_count)),
            StatCard(label="Pending Orders", value=str(pending)),
            StatCard(label="Total Spent", value=f"R{float(total_spent):,.2f}"),
        ]
        recent_q = db.query(Order).filter(Order.buyer_tenant_id == tenant.id).order_by(Order.created_at.desc()).limit(5).all()

    elif tenant.type == TenantType.factory:
        prod_count = db.query(Product).filter(Product.tenant_id == tenant.id).count()
        order_count = db.query(Order).filter(Order.seller_tenant_id == tenant.id).count()
        pending = db.query(Order).filter(
            Order.seller_tenant_id == tenant.id,
            Order.status == OrderStatus.pending,
        ).count()
        revenue = db.query(func.coalesce(func.sum(Order.total_amount), 0)).filter(
            Order.seller_tenant_id == tenant.id,
            Order.status.in_([OrderStatus.delivered, OrderStatus.completed, OrderStatus.accepted]),
        ).scalar() or 0

        stats = [
            StatCard(label="Products", value=str(prod_count)),
            StatCard(label="Total Orders", value=str(order_count)),
            StatCard(label="Pending Orders", value=str(pending)),
            StatCard(label="Revenue", value=f"R{float(revenue):,.2f}"),
        ]
        recent_q = db.query(Order).filter(Order.seller_tenant_id == tenant.id).order_by(Order.created_at.desc()).limit(5).all()
    else:
        stats = [StatCard(label="Status", value="Active")]
        recent_q = []

    for o in recent_q:
        recent.append({
            "id": o.id,
            "order_number": o.order_number,
            "status": o.status.value,
            "total_amount": float(o.total_amount),
            "created_at": o.created_at.isoformat() if o.created_at else None,
        })

    return DashboardResponse(
        stats=stats,
        recent_orders=recent,
        low_stock_count=low_stock,
        tenant_name=tenant.name,
        tenant_type=tenant.type.value,
    )
