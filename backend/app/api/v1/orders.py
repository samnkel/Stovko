from decimal import Decimal
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete
from sqlalchemy.orm import Session
from typing import List, Optional
from app.db.session import get_db
from app.models.order import Delivery, DeliveryStatus, Order, OrderItem, OrderStatus
from app.models.catalog import Product, FactoryStock
from app.models.inventory import InventoryItem, StockMovement
from app.models.tenant import Tenant, TenantStatus, TenantType
from app.schemas.order import DeliveryRequest, DeliveryStatusUpdate, OrderCreate, OrderOut, OrderItemOut, OrderStatusUpdate
from app.api.deps import require_tenant, get_current_context, CurrentContext
import uuid

router = APIRouter()


def delivery_fields(order: Order):
    return (
        order.delivery.status.value if order.delivery else None,
        order.delivery.notes if order.delivery else None,
    )


def _generate_order_number(db: Session) -> str:
    count = db.query(Order).count() + 1
    return f"STK-{datetime.utcnow().strftime('%Y%m')}-{count:05d}"


@router.post("", response_model=OrderOut)
def create_order(
    data: OrderCreate,
    ctx: CurrentContext = Depends(require_tenant),
    db: Session = Depends(get_db),
):
    if ctx.tenant.type != TenantType.business:
        raise HTTPException(403, "Only businesses can place orders")

    factory = db.query(Tenant).filter(Tenant.id == data.seller_tenant_id, Tenant.type == TenantType.factory).first()
    if not factory:
        raise HTTPException(404, "Factory not found")

    order = Order(
        order_number=_generate_order_number(db),
        buyer_tenant_id=ctx.tenant_id,
        seller_tenant_id=data.seller_tenant_id,
        status=OrderStatus.pending,
        notes=data.notes,
        expected_delivery_date=data.expected_delivery_date,
        created_by=ctx.user.id,
    )
    db.add(order)
    db.flush()

    total = Decimal(0)
    items_out = []
    for it in data.items:
        product = db.query(Product).filter(Product.id == it.product_id, Product.tenant_id == data.seller_tenant_id).first()
        if not product:
            raise HTTPException(400, f"Product {it.product_id} not found for this factory")
        line_total = product.base_price * it.quantity
        total += line_total
        oi = OrderItem(
            order_id=order.id,
            product_id=product.id,
            quantity=it.quantity,
            unit_price=product.base_price,
            total_price=line_total,
            notes=it.notes,
        )
        db.add(oi)
        items_out.append(OrderItemOut(
            id=oi.id or str(uuid.uuid4()),
            product_id=product.id,
            product_name=product.name,
            quantity=it.quantity,
            unit_price=product.base_price,
            total_price=line_total,
            notes=it.notes,
        ))

    order.total_amount = total
    db.commit()
    db.refresh(order)

    return OrderOut(
        id=order.id,
        order_number=order.order_number,
        buyer_tenant_id=order.buyer_tenant_id,
        seller_tenant_id=order.seller_tenant_id,
        buyer_name=ctx.tenant.name,
        seller_name=factory.name,
        status=order.status.value,
        total_amount=order.total_amount,
        notes=order.notes,
        expected_delivery_date=order.expected_delivery_date,
        items=items_out,
        created_at=order.created_at,
        updated_at=order.updated_at,
        delivery_status=None,
        delivery_notes=None,
    )


@router.post("/{order_id}/delivery-request")
def request_delivery(
    order_id: str,
    data: DeliveryRequest,
    ctx: CurrentContext = Depends(require_tenant),
    db: Session = Depends(get_db),
):
    if ctx.tenant.type != TenantType.factory:
        raise HTTPException(403, "Only factories can request delivery")
    order = db.query(Order).filter(Order.id == order_id, Order.seller_tenant_id == ctx.tenant_id).first()
    if not order:
        raise HTTPException(404, "Order not found")
    if order.status != OrderStatus.ready:
        raise HTTPException(400, "Only packed orders can request delivery")
    if order.delivery and order.delivery.status != DeliveryStatus.cancelled:
        raise HTTPException(400, "A delivery request already exists")

    delivery_tenant = db.query(Tenant).filter(
        Tenant.type == TenantType.delivery,
        Tenant.status == TenantStatus.active,
    ).first()
    if not delivery_tenant:
        raise HTTPException(400, "No active delivery provider is available")

    delivery = Delivery(
        order_id=order.id,
        delivery_tenant_id=delivery_tenant.id,
        status=DeliveryStatus.pending,
        pickup_address=ctx.tenant.address_line1,
        delivery_address=order.buyer.address_line1 if order.buyer else None,
        notes=data.notes,
    )
    db.add(delivery)
    db.commit()
    return {"message": "Delivery request sent", "status": delivery.status.value, "delivery_id": delivery.id}


@router.patch("/{order_id}/delivery-status")
def update_delivery_status(
    order_id: str,
    data: DeliveryStatusUpdate,
    ctx: CurrentContext = Depends(require_tenant),
    db: Session = Depends(get_db),
):
    delivery = db.query(Delivery).join(Order).filter(
        Delivery.order_id == order_id,
        Delivery.delivery_tenant_id == ctx.tenant_id,
    ).first()
    if not delivery or ctx.tenant.type != TenantType.delivery:
        raise HTTPException(404, "Delivery request not found")
    allowed = {DeliveryStatus.assigned, DeliveryStatus.picked_up, DeliveryStatus.in_transit, DeliveryStatus.delivered, DeliveryStatus.cancelled}
    try:
        new_status = DeliveryStatus(data.status)
    except ValueError:
        raise HTTPException(400, "Invalid delivery status")
    if new_status not in allowed:
        raise HTTPException(400, "Invalid delivery status")
    delivery.status = new_status
    if data.notes is not None:
        delivery.notes = data.notes
    db.commit()
    return {"message": "Delivery status updated", "status": delivery.status.value, "notes": delivery.notes}


@router.get("", response_model=List[OrderOut])
def list_orders(
    status: Optional[str] = None,
    ctx: CurrentContext = Depends(require_tenant),
    db: Session = Depends(get_db),
):
    q = db.query(Order)
    if ctx.tenant.type == TenantType.business:
        q = q.filter(Order.buyer_tenant_id == ctx.tenant_id)
    elif ctx.tenant.type == TenantType.factory:
        q = q.filter(Order.seller_tenant_id == ctx.tenant_id)
    elif ctx.tenant.type == TenantType.delivery:
        q = q.join(Delivery, Delivery.order_id == Order.id).filter(Delivery.delivery_tenant_id == ctx.tenant_id)
    else:
        q = q.filter(False)  # delivery sees via deliveries later
    if status:
        q = q.filter(Order.status == status)
    orders = q.order_by(Order.created_at.desc()).all()
    result = []
    for o in orders:
        buyer = db.query(Tenant).filter(Tenant.id == o.buyer_tenant_id).first()
        seller = db.query(Tenant).filter(Tenant.id == o.seller_tenant_id).first()
        items = []
        for oi in o.items:
            product = db.query(Product).filter(Product.id == oi.product_id).first()
            items.append(OrderItemOut(
                id=oi.id,
                product_id=oi.product_id,
                product_name=product.name if product else None,
                quantity=oi.quantity,
                unit_price=oi.unit_price,
                total_price=oi.total_price,
                notes=oi.notes,
            ))
        result.append(OrderOut(
            id=o.id,
            order_number=o.order_number,
            buyer_tenant_id=o.buyer_tenant_id,
            seller_tenant_id=o.seller_tenant_id,
            buyer_name=buyer.name if buyer else None,
            seller_name=seller.name if seller else None,
            status=o.status.value,
            total_amount=o.total_amount,
            notes=o.notes,
            expected_delivery_date=o.expected_delivery_date,
            rejection_reason=o.rejection_reason,
            items=items,
            created_at=o.created_at,
            updated_at=o.updated_at,
            delivery_status=delivery_fields(o)[0],
            delivery_notes=delivery_fields(o)[1],
        ))
    return result


@router.delete("/{order_id}", status_code=204)
def clear_order(
    order_id: str,
    ctx: CurrentContext = Depends(require_tenant),
    db: Session = Depends(get_db),
):
    """Permanently remove an order from history (business buyer only).
    Allowed for delivered, completed, or cancelled orders."""
    if ctx.tenant.type != TenantType.business:
        raise HTTPException(403, "Only businesses can delete order history")
    order = db.query(Order).filter(
        Order.id == order_id,
        Order.buyer_tenant_id == ctx.tenant_id,
    ).first()
    if not order:
        raise HTTPException(404, "Order not found")
    status_val = (order.status.value if hasattr(order.status, "value") else str(order.status)).lower().strip()
    # Strip enum class prefix if present e.g. "OrderStatus.cancelled"
    if "." in status_val:
        status_val = status_val.split(".")[-1]
    allowed_statuses = {"delivered", "completed", "cancelled"}
    if status_val not in allowed_statuses:
        raise HTTPException(
            400,
            f"Only delivered, completed, or cancelled orders can be deleted (current: {status_val})",
        )
    # Delete related rows first (safe even with CASCADE)
    db.query(Delivery).filter(Delivery.order_id == order.id).delete(synchronize_session=False)
    db.query(OrderItem).filter(OrderItem.order_id == order.id).delete(synchronize_session=False)
    db.query(Order).filter(Order.id == order.id).delete(synchronize_session=False)
    db.commit()


@router.patch("/{order_id}/status", response_model=OrderOut)
def update_order_status(
    order_id: str,
    data: OrderStatusUpdate,
    ctx: CurrentContext = Depends(require_tenant),
    db: Session = Depends(get_db),
):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(404, "Order not found")

    # Factories can accept/reject/process, businesses can cancel
    if ctx.tenant.type == TenantType.factory and order.seller_tenant_id != ctx.tenant_id:
        raise HTTPException(403, "Not your order")
    if ctx.tenant.type == TenantType.business and order.buyer_tenant_id != ctx.tenant_id:
        raise HTTPException(403, "Not your order")
    try:
        new_status = OrderStatus(data.status)
    except ValueError:
        raise HTTPException(400, "Invalid status")

    if new_status == OrderStatus.delivered and ctx.tenant.type != TenantType.business:
        raise HTTPException(403, "Only the business owner can confirm delivery")
    if new_status == OrderStatus.cancelled:
        # Business can cancel their pending orders; factory can reject (cancel) pending orders they sell
        if order.status != OrderStatus.pending:
            raise HTTPException(400, "Only pending orders can be cancelled")
        if ctx.tenant.type == TenantType.business and order.buyer_tenant_id != ctx.tenant_id:
            raise HTTPException(403, "Not your order")
        if ctx.tenant.type == TenantType.factory and order.seller_tenant_id != ctx.tenant_id:
            raise HTTPException(403, "Not your order")
        if ctx.tenant.type not in (TenantType.business, TenantType.factory):
            raise HTTPException(403, "Not allowed to cancel this order")
    if new_status == OrderStatus.delivered:
        if order.status == OrderStatus.delivered:
            raise HTTPException(400, "Order delivery has already been confirmed")
        if order.status != OrderStatus.dispatched:
            raise HTTPException(400, "Only dispatched orders can be confirmed as delivered")

        for order_item in order.items:
            inventory_item = db.query(InventoryItem).filter(
                InventoryItem.tenant_id == order.buyer_tenant_id,
                InventoryItem.product_id == order_item.product_id,
            ).first()
            if inventory_item and db.query(StockMovement).filter(
                StockMovement.inventory_item_id == inventory_item.id,
                StockMovement.reference_type == "order",
                StockMovement.reference_id == order.id,
            ).first():
                continue
            if not inventory_item:
                inventory_item = InventoryItem(
                    tenant_id=order.buyer_tenant_id,
                    product_id=order_item.product_id,
                    current_quantity=Decimal(0),
                    min_quantity=Decimal(5),
                )
                db.add(inventory_item)
                db.flush()
            elif inventory_item.min_quantity < Decimal(5):
                inventory_item.min_quantity = Decimal(5)

            previous_quantity = inventory_item.current_quantity
            inventory_item.current_quantity += order_item.quantity
            db.add(StockMovement(
                tenant_id=order.buyer_tenant_id,
                inventory_item_id=inventory_item.id,
                movement_type="in",
                quantity=order_item.quantity,
                previous_quantity=previous_quantity,
                new_quantity=inventory_item.current_quantity,
                reference_type="order",
                reference_id=order.id,
                notes=f"Received from order {order.order_number}",
                created_by=ctx.user.id,
            ))
    if new_status == OrderStatus.dispatched and ctx.tenant.type == TenantType.factory:
        if not order.delivery or order.delivery.status != DeliveryStatus.assigned:
            raise HTTPException(400, "A delivery provider must accept the request before dispatch")

    order.status = new_status
    if data.rejection_reason:
        order.rejection_reason = data.rejection_reason
    db.commit()
    db.refresh(order)

    # Reuse list logic simplified
    buyer = db.query(Tenant).filter(Tenant.id == order.buyer_tenant_id).first()
    seller = db.query(Tenant).filter(Tenant.id == order.seller_tenant_id).first()
    items = [
        OrderItemOut(
            id=oi.id, product_id=oi.product_id,
            product_name=db.query(Product).get(oi.product_id).name if db.query(Product).get(oi.product_id) else None,
            quantity=oi.quantity, unit_price=oi.unit_price, total_price=oi.total_price, notes=oi.notes
        ) for oi in order.items
    ]
    return OrderOut(
        id=order.id, order_number=order.order_number,
        buyer_tenant_id=order.buyer_tenant_id, seller_tenant_id=order.seller_tenant_id,
        buyer_name=buyer.name if buyer else None, seller_name=seller.name if seller else None,
        status=order.status.value, total_amount=order.total_amount, notes=order.notes,
        expected_delivery_date=order.expected_delivery_date, rejection_reason=order.rejection_reason,
        items=items, created_at=order.created_at, updated_at=order.updated_at,
    )
