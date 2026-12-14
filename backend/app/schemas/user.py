
from datetime import datetime
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    field_validator,
    model_validator,
)

from app.models.user import UserRole


# ==========================================
# Common User Profile Update Request
# ==========================================

class UserProfileUpdate(BaseModel):

    full_name: str | None = Field(
        default=None,
        min_length=2,
        max_length=120,
    )

    bio: str | None = Field(
        default=None,
        max_length=1000,
    )

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )

    # ======================================
    # Normalize Full Name
    # ======================================

    @field_validator(
        "full_name",
        mode="before",
    )
    @classmethod
    def normalize_full_name(cls, value):

        if isinstance(value, str):

            return " ".join(value.split())

        return value

    # ======================================
    # Normalize Biography
    # ======================================

    @field_validator(
        "bio",
        mode="before",
    )
    @classmethod
    def normalize_bio(cls, value):

        if isinstance(value, str):

            value = value.strip()

            return value or None

        return value

    # ======================================
    # Validate Partial Update
    # ======================================

    @model_validator(mode="after")
    def validate_update(self):

        if not self.model_fields_set:

            raise ValueError(
                "At least one field must be provided."
            )

        if (
            "full_name" in self.model_fields_set
            and self.full_name is None
        ):

            raise ValueError(
                "Full name cannot be null."
            )

        return self


# ==========================================
# Private User Profile Response
# ==========================================

class UserProfileResponse(BaseModel):

    id: UUID

    full_name: str

    email: EmailStr

    role: UserRole

    avatar_url: str | None = None

    bio: str | None = None

    is_active: bool

    created_at: datetime

    updated_at: datetime

    model_config = ConfigDict(
        from_attributes=True,
    )


# ==========================================
# Public User Profile Response
# ==========================================

class UserPublicProfileResponse(BaseModel):

    id: UUID

    full_name: str

    role: UserRole

    avatar_url: str | None = None

    bio: str | None = None

    model_config = ConfigDict(
        from_attributes=True,
    )


# ==========================================
# Avatar Upload Response
# ==========================================

class AvatarUploadResponse(BaseModel):

    message: str = (
        "Profile picture uploaded successfully."
    )

    avatar_url: str


# ==========================================
# Avatar Delete Response
# ==========================================

class AvatarDeleteResponse(BaseModel):

    message: str = (
        "Profile picture removed successfully."
    )

    avatar_url: None = None
