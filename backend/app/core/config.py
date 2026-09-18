from pydantic_settings import BaseSettings
from functools import lru_cache
from typing import List


class Settings(BaseSettings):
    APP_NAME: str = "stock'O"
    APP_ENV: str = "development"
    DATABASE_URL: str = "mysql+pymysql://root:password@localhost:3306/stovko"
    # IMPORTANT: Generate a strong random key for production:
    # python -c "import secrets; print(secrets.token_urlsafe(64))"
    SECRET_KEY: str = "CHANGE-ME-TO-A-LONG-RANDOM-VALUE-IN-PRODUCTION"
    ALGORITHM: str = "HS256"
    # Short-lived access tokens (recommended 15–60 min)
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"
    FRONTEND_URL: str = "http://localhost:5173"  # used in verification emails
    SMTP_HOST: str = "smtp.gmail.com"
    SMTP_PORT: int = 587
    SMTP_USERNAME: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_EMAIL: str = ""
    SMTP_USE_TLS: bool = True
    # Simple rate-limit defaults
    RATE_LIMIT_LOGIN_ATTEMPTS: int = 8
    RATE_LIMIT_LOGIN_WINDOW_SECONDS: int = 300  # 5 minutes
    RATE_LIMIT_FORGOT_ATTEMPTS: int = 3
    RATE_LIMIT_FORGOT_WINDOW_SECONDS: int = 600  # 10 minutes

    @property
    def cors_origins_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def is_production(self) -> bool:
        return self.APP_ENV.lower() in ("production", "prod")

    class Config:
        env_file = ".env"
        case_sensitive = True


@lru_cache()
def get_settings() -> Settings:
    settings = Settings()
    if settings.is_production and (
        settings.SECRET_KEY.startswith("CHANGE-ME")
        or "stovko-dev-secret" in settings.SECRET_KEY
        or len(settings.SECRET_KEY) < 32
    ):
        raise RuntimeError(
            "Insecure SECRET_KEY detected. Set a strong random SECRET_KEY in production."
        )
    return settings
