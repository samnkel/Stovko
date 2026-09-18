from pydantic import BaseModel, EmailStr, Field, field_validator
from typing import Optional, List
from app.core.security import validate_password_strength


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class RefreshTokenRequest(BaseModel):
    refresh_token: str


class VerifyEmailRequest(BaseModel):
    token: str = Field(min_length=16, max_length=128)


class ResendVerificationRequest(BaseModel):
    email: EmailStr


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class UserBrief(BaseModel):
    id: str
    email: str
    full_name: str
    is_superadmin: bool
    email_verified: bool = False
    avatar_url: Optional[str] = None

    class Config:
        from_attributes = True


class TenantBrief(BaseModel):
    id: str
    name: str
    type: str
    status: str
    role: Optional[str] = None

    class Config:
        from_attributes = True


class LoginResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserBrief
    tenants: List[TenantBrief]
    current_tenant: Optional[TenantBrief] = None


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)
    full_name: str
    phone: Optional[str] = None

    @field_validator("password")
    @classmethod
    def password_strength(cls, v: str) -> str:
        validate_password_strength(v)
        return v


class RegisterResponse(BaseModel):
    message: str
    email: str


class AdminSetupRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)
    full_name: str

    @field_validator("password")
    @classmethod
    def password_strength(cls, v: str) -> str:
        validate_password_strength(v)
        return v


class SwitchTenantRequest(BaseModel):
    tenant_id: str


class UserProfileUpdate(BaseModel):
    full_name: Optional[str] = None
    phone: Optional[str] = None
