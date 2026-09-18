from decimal import Decimal
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
from app.db.session import get_db
from app.models.inventory import InventoryItem, StockMovement
from app.models.catalog import Product
from app.models.tenant import TenantType
from app.schemas.product import InventoryItemOut, InventoryAdjust
from app.api.deps import require_tenant, CurrentContext

router = APIRouter()


@router.get("", response_model=List[InventoryItemOut])
def list_inventory(ctx: CurrentContext = Depends(require_tenant), db: Session = Depends(get_db)):
    if ctx.tenant.type != TenantType.business and not ctx.is_superadmin:
        raise HTTPException(403, "Only businesses have inventory")
    items = (
        db.query(InventoryItem)
        .filter(InventoryItem.tenant_id == ctx.tenant_id)
        .all()
    )
    result = []
    for item in items:
        product = db.query(Product).filter(Product.id == item.product_id).first()
        out = InventoryItemOut(
            id=item.id,
            tenant_id=item.tenant_id,
            product_id=item.product_id,
            product_name=product.name if product else None,
            product_sku=product.sku if product else None,
            current_quantity=item.current_quantity,
            min_quantity=item.min_quantity,
            max_quantity=item.max_quantity,
            location=item.location,
            is_low_stock=item.current_quantity <= item.min_quantity,
            updated_at=item.updated_at,
        )
        result.append(out)
    return result


@router.post("/{product_id}/adjust", response_model=InventoryItemOut)
def adjust_stock(
    product_id: str,
    data: InventoryAdjust,
    ctx: CurrentContext = Depends(require_tenant),
    db: Session = Depends(get_db),
):
    if ctx.tenant.type != TenantType.business:
        raise HTTPException(403, "Only businesses can adjust inventory")

    item = (
        db.query(InventoryItem)
        .filter(InventoryItem.tenant_id == ctx.tenant_id, InventoryItem.product_id == product_id)
        .first()
    )
    if not item:
        # Auto-create if product exists
        product = db.query(Product).filter(Product.id == product_id).first()
        if not product:
            raise HTTPException(404, "Product not found")
        item = InventoryItem(
            tenant_id=ctx.tenant_id,
            product_id=product_id,
            current_quantity=Decimal(0),
            min_quantity=Decimal(5),
        )
        db.add(item)
        db.flush()

    prev = item.current_quantity
    if data.movement_type == "in":
        item.current_quantity += data.quantity
    elif data.movement_type == "out":
        if item.current_quantity < data.quantity:
            raise HTTPException(400, "Insufficient stock")
        item.current_quantity -= data.quantity
    else:  # adjustment sets absolute
        item.current_quantity = data.quantity

    movement = StockMovement(
        tenant_id=ctx.tenant_id,
        inventory_item_id=item.id,
        movement_type=data.movement_type,
        quantity=data.quantity,
        previous_quantity=prev,
        new_quantity=item.current_quantity,
        notes=data.notes,
        created_by=ctx.user.id,
    )
    db.add(movement)
    db.commit()
    db.refresh(item)

    product = db.query(Product).filter(Product.id == product_id).first()
    return InventoryItemOut(
        id=item.id,
        tenant_id=item.tenant_id,
        product_id=item.product_id,
        product_name=product.name if product else None,
        product_sku=product.sku if product else None,
        current_quantity=item.current_quantity,
        min_quantity=item.min_quantity,
        max_quantity=item.max_quantity,
        location=item.location,
        is_low_stock=item.current_quantity <= item.min_quantity,
        updated_at=item.updated_at,
    )
