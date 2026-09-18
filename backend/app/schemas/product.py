from pydantic import BaseModel, Field
from typing import Optional, Any
from decimal import Decimal
from datetime import datetime


class ProductCreate(BaseModel):
    name: str
    sku: Optional[str] = None
    barcode: Optional[str] = None
    description: Optional[str] = None
    category_id: Optional[str] = None
    unit: str = "piece"
    base_price: Decimal = Field(default=0, ge=0)
    cost_price: Optional[Decimal] = None
    attributes: Optional[dict] = None
    initial_stock: Optional[Decimal] = Field(default=0, ge=0)


class ProductUpdate(BaseModel):
    name: Optional[str] = None
    sku: Optional[str] = None
    description: Optional[str] = None
    category_id: Optional[str] = None
    unit: Optional[str] = None
    base_price: Optional[Decimal] = None
    cost_price: Optional[Decimal] = None
    is_active: Optional[bool] = None
    attributes: Optional[dict] = None


class ProductOut(BaseModel):
    id: str
    tenant_id: str
    tenant_name: Optional[str] = None
    name: str
    sku: Optional[str] = None
    barcode: Optional[str] = None
    description: Optional[str] = None
    category_id: Optional[str] = None
    unit: str
    base_price: Decimal
    cost_price: Optional[Decimal] = None
    is_active: bool
    attributes: Optional[Any] = None
    image_url: Optional[str] = None
    created_at: datetime
    available_quantity: Optional[Decimal] = None

    class Config:
        from_attributes = True


class InventoryItemOut(BaseModel):
    id: str
    tenant_id: str
    product_id: str
    product_name: Optional[str] = None
    product_sku: Optional[str] = None
    current_quantity: Decimal
    min_quantity: Decimal
    max_quantity: Optional[Decimal] = None
    location: Optional[str] = None
    is_low_stock: bool = False
    updated_at: datetime

    class Config:
        from_attributes = True


class InventoryAdjust(BaseModel):
    quantity: Decimal
    movement_type: str = "adjustment"  # in, out, adjustment
    notes: Optional[str] = None
