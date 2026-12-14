
from datetime import datetime
from enum import Enum
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    field_validator,
)


# ==========================================
# User Roles
# ==========================================

class UserRole(str, Enum):

    MENTOR = "mentor"
    STUDENT = "student"


# ==========================================
# Registration Request
# ==========================================

class RegisterRequest(BaseModel):

    full_name: str = Field(
        min_length=2,
        max_length=120,
    )

    email: EmailStr

    password: str = Field(
        min_length=12,
        max_length=72,
        repr=False,
    )

    role: UserRole = UserRole.STUDENT

    model_config = ConfigDict(
        extra="forbid",
    )


# ==========================================
# Login Request
# ==========================================

class LoginRequest(BaseModel):

    email: EmailStr

    password: str = Field(
        min_length=1,
        max_length=72,
        repr=False,
    )

    model_config = ConfigDict(
        extra="forbid",
    )


# ==========================================
# Refresh Token Request
# ==========================================

class RefreshTokenRequest(BaseModel):

    refresh_token: str = Field(
        min_length=1,
        repr=False,
    )

    model_config = ConfigDict(
        extra="forbid",
    )


# ==========================================
# Forgot Password Request
# ==========================================

class ForgotPasswordRequest(BaseModel):

    email: EmailStr

    model_config = ConfigDict(
        extra="forbid",
    )


# ==========================================
# Secure OTP Password Reset Request
# ==========================================

class ResetPasswordRequest(BaseModel):

    email: EmailStr

    otp: str = Field(
        min_length=8,
        max_length=8,
        pattern=r"^[0-9]{8}$",
        repr=False,
        description="Email recovery verification code",
    )

    new_password: str = Field(
        min_length=12,
        max_length=72,
        repr=False,
    )

    model_config = ConfigDict(
        extra="forbid",
    )

    @field_validator("new_password")
    @classmethod
    def validate_password_bytes(cls, value: str) -> str:

        if len(value.encode("utf-8")) > 72:

            raise ValueError(
                "Password must not exceed 72 bytes."
            )

        return value


# ==========================================
# Change Password Request
# ==========================================

class ChangePasswordRequest(BaseModel):

    current_password: str = Field(
        min_length=1,
        max_length=72,
        repr=False,
    )

    new_password: str = Field(
        min_length=12,
        max_length=72,
        repr=False,
    )

    model_config = ConfigDict(
        extra="forbid",
    )

    @field_validator(
        "current_password",
        "new_password",
    )
    @classmethod
    def validate_password_bytes(cls, value: str) -> str:

        if len(value.encode("utf-8")) > 72:

            raise ValueError(
                "Password must not exceed 72 bytes."
            )

        return value


# ==========================================
# User Response
# ==========================================

class UserResponse(BaseModel):

    id: UUID

    full_name: str

    email: EmailStr

    role: UserRole

    avatar_url: str | None = None

    bio: str | None = None

    is_active: bool = True

    created_at: datetime

    updated_at: datetime

    model_config = ConfigDict(
        from_attributes=True,
    )


# ==========================================
# Token Response
# ==========================================

class TokenResponse(BaseModel):

    access_token: str = Field(
        repr=False,
    )

    refresh_token: str = Field(
        repr=False,
    )

    token_type: str = "bearer"

    expires_in: int


# ==========================================
# Authentication Response
# ==========================================

class AuthResponse(TokenResponse):

    user: UserResponse


# ==========================================
# Registration Response
# ==========================================

class RegisterResponse(BaseModel):

    message: str

    email: EmailStr

    email_confirmation_required: bool = True


# ==========================================
# Generic Message Response
# ==========================================

class MessageResponse(BaseModel):

    message: str