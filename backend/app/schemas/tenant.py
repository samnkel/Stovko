from pydantic import BaseModel, EmailStr, Field
from typing import Optional
from datetime import datetime
from enum import Enum


class TenantTypeEnum(str, Enum):
    business = "business"
    factory = "factory"
    delivery = "delivery"


class TenantStatusEnum(str, Enum):
    pending = "pending"
    active = "active"
    suspended = "suspended"
    rejected = "rejected"


class TenantCreate(BaseModel):
    name: str
    type: TenantTypeEnum
    contact_email: EmailStr
    contact_phone: Optional[str] = None
    registration_number: Optional[str] = None
    address_line1: Optional[str] = None
    city: Optional[str] = None
    province: Optional[str] = None
    postal_code: Optional[str] = None
    notes: Optional[str] = None
    # Owner user (created together)
    owner_email: EmailStr
    owner_password: str = Field(min_length=6)
    owner_full_name: str
    owner_phone: Optional[str] = None


class TenantUpdate(BaseModel):
    name: Optional[str] = None
    contact_email: Optional[EmailStr] = None
    contact_phone: Optional[str] = None
    status: Optional[TenantStatusEnum] = None
    address_line1: Optional[str] = None
    city: Optional[str] = None
    province: Optional[str] = None
    postal_code: Optional[str] = None
    notes: Optional[str] = None


class TenantOut(BaseModel):
    id: str
    name: str
    type: str
    status: str
    contact_email: str
    contact_phone: Optional[str] = None
    registration_number: Optional[str] = None
    address_line1: Optional[str] = None
    city: Optional[str] = None
    province: Optional[str] = None
    postal_code: Optional[str] = None
    country: Optional[str] = None
    notes: Optional[str] = None
    created_at: datetime
    approved_at: Optional[datetime] = None

    class Config:
        from_attributes = True
