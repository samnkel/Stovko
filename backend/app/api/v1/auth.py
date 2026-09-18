from datetime import datetime, timedelta
from email.message import EmailMessage
import secrets
import smtplib
from fastapi import APIRouter, Depends, HTTPException, status, Request
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.core.config import get_settings
from app.core.security import (
    verify_password,
    get_password_hash,
    create_access_token,
    create_refresh_token,
    decode_token,
    validate_password_strength,
)
from app.models.user import User
from app.models.tenant import TenantUser, Tenant, TenantStatus
from app.schemas.auth import (
    UserProfileUpdate,
    AdminSetupRequest,
    ForgotPasswordRequest,
    LoginRequest,
    LoginResponse,
    RegisterRequest,
    RegisterResponse,
    RefreshTokenRequest,
    VerifyEmailRequest,
    ResendVerificationRequest,
    UserBrief,
    TenantBrief,
    TokenResponse,
)
from app.api.deps import get_current_user
from app.utils.rate_limit import is_rate_limited, record_attempt, clear_attempts

router = APIRouter()

VERIFICATION_TOKEN_HOURS = 48


def _client_key(request: Request, suffix: str) -> str:
    forwarded = request.headers.get("X-Forwarded-For")
    ip = forwarded.split(",")[0].strip() if forwarded else (request.client.host if request.client else "unknown")
    return f"{suffix}:{ip}"


def _send_email(to_email: str, subject: str, body: str) -> None:
    settings = get_settings()
    if not settings.SMTP_USERNAME or not settings.SMTP_PASSWORD or not settings.SMTP_FROM_EMAIL:
        raise RuntimeError("SMTP email settings are not configured")

    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = settings.SMTP_FROM_EMAIL
    message["To"] = to_email
    message.set_content(body)

    with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=20) as server:
        if settings.SMTP_USE_TLS:
            server.starttls()
        server.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
        server.send_message(message)


def _send_verification_email(user: User) -> None:
    settings = get_settings()
    token = secrets.token_urlsafe(32)
    user.email_verification_token = token
    user.email_verification_sent_at = datetime.utcnow()

    link = f"{settings.FRONTEND_URL.rstrip('/')}/verify-email?token={token}"
    body = (
        f"Hello {user.full_name},\n\n"
        "Please verify your email address for stock'O by clicking the link below:\n\n"
        f"{link}\n\n"
        f"This link expires in {VERIFICATION_TOKEN_HOURS} hours.\n\n"
        "If you did not create an account, you can ignore this email.\n"
    )
    _send_email(user.email, "Verify your stock'O email address", body)


def _send_temporary_password(email: str, full_name: str, temporary_password: str) -> None:
    body = (
        f"Hello {full_name},\n\n"
        "A password reset was requested for your stock'O account.\n\n"
        f"Temporary password: {temporary_password}\n\n"
        "Please sign in and change this password as soon as possible.\n\n"
        "If you did not request this, contact your administrator."
    )
    _send_email(email, "Your stock'O temporary password", body)


def _build_login_response(user: User, db: Session) -> LoginResponse:
    memberships = (
        db.query(TenantUser, Tenant)
        .join(Tenant, TenantUser.tenant_id == Tenant.id)
        .filter(TenantUser.user_id == user.id)
        .all()
    )
    # Only expose active organisations in the session
    active_memberships = [(m, t) for m, t in memberships if t.status == TenantStatus.active]
    tenants = [
        TenantBrief(
            id=t.id,
            name=t.name,
            type=t.type.value,
            status=t.status.value,
            role=m.role.value,
        )
        for m, t in active_memberships
    ]
    current = tenants[0] if tenants else None
    token_data = {"sub": user.id, "email": user.email}
    return LoginResponse(
        access_token=create_access_token(token_data),
        refresh_token=create_refresh_token(token_data),
        user=UserBrief.model_validate(user),
        tenants=tenants,
        current_tenant=current,
    )


@router.post("/login", response_model=LoginResponse)
def login(data: LoginRequest, request: Request, db: Session = Depends(get_db)):
    settings = get_settings()
    key = _client_key(request, "login")
    limited, retry_after = is_rate_limited(
        key, settings.RATE_LIMIT_LOGIN_ATTEMPTS, settings.RATE_LIMIT_LOGIN_WINDOW_SECONDS
    )
    if limited:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many login attempts. Try again in {retry_after} seconds.",
            headers={"Retry-After": str(retry_after)},
        )

    user = db.query(User).filter(User.email == data.email).first()
    if not user or not verify_password(data.password, user.password_hash):
        record_attempt(key)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
        )
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is inactive")
    if not user.email_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Email not verified. Please check your inbox or request a new verification email.",
        )

    # Block non-superadmin users whose organisation(s) are all suspended / inactive
    if not user.is_superadmin:
        memberships = (
            db.query(TenantUser, Tenant)
            .join(Tenant, TenantUser.tenant_id == Tenant.id)
            .filter(TenantUser.user_id == user.id)
            .all()
        )
        if memberships:
            active = [t for _, t in memberships if t.status == TenantStatus.active]
            if not active:
                # All linked orgs are suspended / pending / rejected
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Your account has been suspended. Contact stock'O administrator for more info.",
                )

    clear_attempts(key)
    user.last_login_at = datetime.utcnow()
    db.commit()
    return _build_login_response(user, db)


@router.post("/refresh", response_model=TokenResponse)
def refresh_token(data: RefreshTokenRequest, db: Session = Depends(get_db)):
    payload = decode_token(data.refresh_token)
    if not payload or payload.get("type") != "refresh":
        raise HTTPException(status_code=401, detail="Invalid or expired refresh token")

    user_id = payload.get("sub")
    user = db.query(User).filter(User.id == user_id, User.is_active == True).first()
    if not user:
        raise HTTPException(status_code=401, detail="User not found or inactive")
    if not user.email_verified:
        raise HTTPException(status_code=403, detail="Email not verified")

    token_data = {"sub": user.id, "email": user.email}
    return TokenResponse(
        access_token=create_access_token(token_data),
        refresh_token=create_refresh_token(token_data),
    )


@router.post("/register", response_model=RegisterResponse)
def register(data: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    settings = get_settings()
    key = _client_key(request, "register")
    limited, retry_after = is_rate_limited(key, 5, 600)
    if limited:
        raise HTTPException(
            status_code=429,
            detail=f"Too many registration attempts. Try again in {retry_after} seconds.",
            headers={"Retry-After": str(retry_after)},
        )
    record_attempt(key)

    existing = db.query(User).filter(User.email == data.email).first()
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    user = User(
        email=data.email,
        password_hash=get_password_hash(data.password),
        full_name=data.full_name,
        phone=data.phone,
        is_active=True,
        email_verified=False,
    )
    db.add(user)
    db.flush()

    email_sent = False
    try:
        _send_verification_email(user)
        email_sent = True
    except Exception:
        # Still create the account; user can request resend later
        user.email_verification_token = secrets.token_urlsafe(32)
        user.email_verification_sent_at = datetime.utcnow()

    db.commit()

    msg = (
        "Account created. Please check your email to verify your address before signing in."
        if email_sent
        else "Account created. Verification email could not be sent — use Resend verification after configuring SMTP."
    )
    return RegisterResponse(message=msg, email=user.email)


@router.post("/verify-email")
def verify_email(data: VerifyEmailRequest, db: Session = Depends(get_db)):
    user = (
        db.query(User)
        .filter(User.email_verification_token == data.token)
        .first()
    )
    if not user:
        raise HTTPException(status_code=400, detail="Invalid or expired verification link")

    if user.email_verified:
        return {"message": "Email already verified. You can sign in."}

    if user.email_verification_sent_at:
        expires = user.email_verification_sent_at + timedelta(hours=VERIFICATION_TOKEN_HOURS)
        if datetime.utcnow() > expires:
            raise HTTPException(
                status_code=400,
                detail="Verification link has expired. Please request a new one.",
            )

    user.email_verified = True
    user.email_verification_token = None
    user.email_verification_sent_at = None
    db.commit()
    return {"message": "Email verified successfully. You can now sign in."}


@router.post("/resend-verification")
def resend_verification(data: ResendVerificationRequest, request: Request, db: Session = Depends(get_db)):
    settings = get_settings()
    key = _client_key(request, "resend-verify")
    limited, retry_after = is_rate_limited(key, 3, 600)
    if limited:
        raise HTTPException(
            status_code=429,
            detail=f"Too many requests. Try again in {retry_after} seconds.",
            headers={"Retry-After": str(retry_after)},
        )
    record_attempt(key)

    # Always return the same message (avoid email enumeration)
    generic = {"message": "If an unverified account exists for that email, a new verification link has been sent."}

    user = db.query(User).filter(User.email == data.email).first()
    if not user or user.email_verified or not user.is_active:
        return generic

    try:
        _send_verification_email(user)
        db.commit()
    except Exception:
        db.rollback()
        # Still generic response
        pass
    return generic


@router.post("/forgot-password")
def forgot_password(data: ForgotPasswordRequest, request: Request, db: Session = Depends(get_db)):
    settings = get_settings()
    key = _client_key(request, "forgot")
    limited, retry_after = is_rate_limited(
        key, settings.RATE_LIMIT_FORGOT_ATTEMPTS, settings.RATE_LIMIT_FORGOT_WINDOW_SECONDS
    )
    if limited:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many password reset requests. Try again in {retry_after} seconds.",
            headers={"Retry-After": str(retry_after)},
        )

    record_attempt(key)
    user = db.query(User).filter(User.email == data.email).first()
    if user and user.is_active:
        temporary_password = secrets.token_urlsafe(10) + "Aa1!"
        try:
            validate_password_strength(temporary_password)
        except ValueError:
            temporary_password = "Tmp@" + secrets.token_urlsafe(8) + "1"
        try:
            _send_temporary_password(user.email, user.full_name, temporary_password)
            user.password_hash = get_password_hash(temporary_password)
            db.commit()
        except Exception:
            db.rollback()

    return {"message": "If an account exists for that email, a temporary password has been sent."}


@router.post("/setup-admin", response_model=UserBrief, status_code=status.HTTP_201_CREATED)
def setup_admin(data: AdminSetupRequest, db: Session = Depends(get_db)):
    if db.query(User).filter(User.is_superadmin.is_(True)).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An admin account already exists. Setup is disabled.",
        )
    if db.query(User).filter(User.email == data.email).first():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email already registered")

    # Bootstrap admin is auto-verified so the platform can be used immediately
    admin = User(
        email=data.email,
        password_hash=get_password_hash(data.password),
        full_name=data.full_name,
        is_superadmin=True,
        is_active=True,
        email_verified=True,
    )
    db.add(admin)
    db.commit()
    db.refresh(admin)
    return UserBrief.model_validate(admin)


@router.get("/me", response_model=LoginResponse)
def me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _build_login_response(user, db)



@router.patch("/me", response_model=UserBrief)
def update_me(
    data: UserProfileUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if data.full_name is not None:
        name = data.full_name.strip()
        if not name:
            raise HTTPException(status_code=400, detail="Name cannot be empty")
        user.full_name = name
    if data.phone is not None:
        user.phone = data.phone.strip() or None
    db.commit()
    db.refresh(user)
    return UserBrief.model_validate(user)
