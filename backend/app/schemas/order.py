from pydantic import BaseModel, Field
from typing import Optional, List
from decimal import Decimal
from datetime import datetime, date
from enum import Enum


class OrderItemCreate(BaseModel):
    product_id: str
    quantity: Decimal = Field(gt=0)
    notes: Optional[str] = None


class OrderCreate(BaseModel):
    seller_tenant_id: str  # Factory
    items: List[OrderItemCreate]
    notes: Optional[str] = None
    expected_delivery_date: Optional[date] = None


class OrderStatusUpdate(BaseModel):
    status: str
    rejection_reason: Optional[str] = None


class DeliveryRequest(BaseModel):
    notes: Optional[str] = None


class DeliveryStatusUpdate(BaseModel):
    status: str
    notes: Optional[str] = None


class OrderItemOut(BaseModel):
    id: str
    product_id: str
    product_name: Optional[str] = None
    quantity: Decimal
    unit_price: Decimal
    total_price: Decimal
    notes: Optional[str] = None

    class Config:
        from_attributes = True


class OrderOut(BaseModel):
    id: str
    order_number: str
    buyer_tenant_id: str
    seller_tenant_id: str
    buyer_name: Optional[str] = None
    seller_name: Optional[str] = None
    status: str
    total_amount: Decimal
    notes: Optional[str] = None
    expected_delivery_date: Optional[date] = None
    rejection_reason: Optional[str] = None
    delivery_status: Optional[str] = None
    delivery_notes: Optional[str] = None
    items: List[OrderItemOut] = []
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True
