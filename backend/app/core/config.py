from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import (
    Field,
    SecretStr,
    field_validator,
    model_validator,
)
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):

    # ==========================================
    # Application settings
    # ==========================================

    APP_NAME: str = "Mentor Student Platform API"
    APP_VERSION: str = "1.0.0"

    APP_ENV: Literal[
        "development",
        "testing",
        "production",
    ] = "development"

    DEBUG: bool = False

    API_V1_PREFIX: str = "/api/v1"

    HOST: str = "127.0.0.1"
    PORT: int = 8000

    # ==========================================
    # Database settings
    # ==========================================

    DATABASE_URL: str = Field(repr=False)

    DATABASE_SSL: bool = True
    DATABASE_SSL_CA: str | None = None

    DATABASE_POOL_SIZE: int = Field(
        default=5,
        ge=1,
    )

    DATABASE_MAX_OVERFLOW: int = Field(
        default=5,
        ge=0,
    )

    # ==========================================
    # Supabase settings
    # ==========================================

    SUPABASE_URL: str = ""

    SUPABASE_PUBLISHABLE_KEY: str = Field(
        default="",
        repr=False,
    )

    DEV_AUTO_CONFIRM_SIGNUP: bool = False

    # ==========================================
    # Supabase Storage settings
    # ==========================================

    SUPABASE_SECRET_KEY: SecretStr = Field(
        default=SecretStr(""),
        repr=False,
    )

    SUPABASE_STORAGE_BUCKET: str = Field(
        default="avatars",
        min_length=1,
        max_length=100,
    )

    # ==========================================
    # Avatar settings
    # ==========================================

    AVATAR_MAX_SIZE_MB: int = Field(
        default=5,
        ge=1,
        le=5,
    )

    AVATAR_IMAGE_WIDTH: int = Field(
        default=512,
        ge=128,
        le=2048,
    )

    AVATAR_IMAGE_HEIGHT: int = Field(
        default=512,
        ge=128,
        le=2048,
    )

    AVATAR_ALLOWED_MIME_TYPES: list[str] = Field(
        default_factory=lambda: [
            "image/jpeg",
            "image/png",
            "image/webp",
        ],
    )

    AVATAR_OUTPUT_FORMAT: Literal["WEBP"] = "WEBP"

    AVATAR_IMAGE_QUALITY: int = Field(
        default=85,
        ge=1,
        le=100,
    )

    AVATAR_MAX_IMAGE_PIXELS: int = Field(
        default=20_000_000,
        ge=1,
        le=40_000_000,
    )

    # ==========================================
    # JWT Authentication settings
    # ==========================================

    SUPABASE_JWT_ALGORITHM: Literal["ES256"] = "ES256"

    SUPABASE_JWT_AUDIENCE: str = "authenticated"

    SUPABASE_JWT_ISSUER: str = ""

    SUPABASE_JWKS_URL: str = ""

    # ==========================================
    # CORS settings
    # ==========================================

    CORS_ORIGINS: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]

    # ==========================================
    # Logging settings
    # ==========================================

    LOG_LEVEL: Literal[
        "DEBUG",
        "INFO",
        "WARNING",
        "ERROR",
        "CRITICAL",
    ] = "INFO"

    # ==========================================
    # Environment configuration
    # ==========================================

    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
        hide_input_in_errors=True,
    )

    # ==========================================
    # Database URL validation
    # ==========================================

    @field_validator("DATABASE_URL")
    @classmethod
    def validate_database_url(cls, value: str) -> str:

        if value.startswith("postgres://"):

            value = value.replace(
                "postgres://",
                "postgresql+asyncpg://",
                1,
            )

        elif value.startswith("postgresql://"):

            value = value.replace(
                "postgresql://",
                "postgresql+asyncpg://",
                1,
            )

        if not value.startswith("postgresql+asyncpg://"):

            raise ValueError(
                "DATABASE_URL must use PostgreSQL with asyncpg."
            )

        return value

    # ==========================================
    # Supabase secret key validation
    # ==========================================

    @field_validator("SUPABASE_SECRET_KEY")
    @classmethod
    def validate_supabase_secret_key(
        cls,
        value: SecretStr,
    ) -> SecretStr:

        secret_key = value.get_secret_value().strip()

        if not secret_key:

            return SecretStr("")

        if not secret_key.startswith("sb_secret_"):

            raise ValueError(
                "SUPABASE_SECRET_KEY must be a valid "
                "Supabase secret key starting with sb_secret_."
            )

        return SecretStr(secret_key)

    @model_validator(mode="after")
    def validate_dev_auto_confirm_signup(self) -> "Settings":

        if not self.DEV_AUTO_CONFIRM_SIGNUP:
            return self

        if self.APP_ENV != "development":
            raise ValueError(
                "DEV_AUTO_CONFIRM_SIGNUP can only be enabled "
                "when APP_ENV is development."
            )

        if not self.SUPABASE_URL.strip():
            raise ValueError(
                "SUPABASE_URL is required when "
                "DEV_AUTO_CONFIRM_SIGNUP is enabled."
            )

        if not self.SUPABASE_SECRET_KEY.get_secret_value():
            raise ValueError(
                "SUPABASE_SECRET_KEY is required when "
                "DEV_AUTO_CONFIRM_SIGNUP is enabled."
            )

        return self

    # ==========================================
    # Storage bucket validation
    # ==========================================

    @field_validator("SUPABASE_STORAGE_BUCKET")
    @classmethod
    def validate_storage_bucket(
        cls,
        value: str,
    ) -> str:

        value = value.strip()

        if not value:

            raise ValueError(
                "SUPABASE_STORAGE_BUCKET cannot be empty."
            )

        if any(
            character not in
            "abcdefghijklmnopqrstuvwxyz0123456789-_"
            for character in value
        ):

            raise ValueError(
                "Storage bucket name must contain only "
                "lowercase letters, numbers, hyphens "
                "and underscores."
            )

        return value

    # ==========================================
    # Avatar MIME type validation
    # ==========================================

    @field_validator("AVATAR_ALLOWED_MIME_TYPES")
    @classmethod
    def validate_avatar_mime_types(
        cls,
        values: list[str],
    ) -> list[str]:

        supported_types = {
            "image/jpeg",
            "image/png",
            "image/webp",
        }

        normalized_types = list(
            dict.fromkeys(
                value.strip().lower()
                for value in values
            )
        )

        if not normalized_types:

            raise ValueError(
                "At least one avatar MIME type is required."
            )

        if not set(normalized_types).issubset(
            supported_types
        ):

            raise ValueError(
                "Only JPEG, PNG and WebP avatar "
                "MIME types are supported."
            )

        return normalized_types

    # ==========================================
    # SSL certificate path
    # ==========================================

    @property
    def database_ssl_ca_path(self) -> Path | None:

        if not self.DATABASE_SSL_CA:

            return None

        certificate_path = Path(
            self.DATABASE_SSL_CA
        )

        if not certificate_path.is_absolute():

            certificate_path = (
                BASE_DIR / certificate_path
            )

        if not certificate_path.is_file():

            raise FileNotFoundError(
                f"Database SSL certificate not found: "
                f"{certificate_path}"
            )

        return certificate_path.resolve()

    # ==========================================
    # Avatar maximum size in bytes
    # ==========================================

    @property
    def avatar_max_size_bytes(self) -> int:

        return (
            self.AVATAR_MAX_SIZE_MB
            * 1024
            * 1024
        )

    # ==========================================
    # Avatar image dimensions
    # ==========================================

    @property
    def avatar_image_size(self) -> tuple[int, int]:

        return (
            self.AVATAR_IMAGE_WIDTH,
            self.AVATAR_IMAGE_HEIGHT,
        )

    # ==========================================
    # Supabase Storage API URL
    # ==========================================

    @property
    def supabase_storage_url(self) -> str:

        return (
            f"{self.SUPABASE_URL.rstrip('/')}"
            "/storage/v1"
        )

    # ==========================================
    # Supabase Storage configuration check
    # ==========================================

    @property
    def is_storage_configured(self) -> bool:

        return bool(
            self.SUPABASE_URL.strip()
            and self.SUPABASE_SECRET_KEY.get_secret_value()
            and self.SUPABASE_STORAGE_BUCKET
        )

    # ==========================================
    # Production environment check
    # ==========================================

    @property
    def is_production(self) -> bool:

        return self.APP_ENV == "production"


# ==========================================
# Cached application settings
# ==========================================

@lru_cache
def get_settings() -> Settings:

    return Settings()


# ==========================================
# Global settings instance
# ==========================================

settings = get_settings()