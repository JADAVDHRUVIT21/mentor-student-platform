
from datetime import datetime
from typing import Annotated
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    HttpUrl,
    StringConstraints,
    field_validator,
    model_validator,
)


# ==========================================
# Reusable Field Types
# ==========================================

SkillName = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=1,
        max_length=80,
    ),
]


# ==========================================
# Mentor Profile Base Schema
# ==========================================

class MentorProfileBase(BaseModel):

    headline: str | None = Field(
        default=None,
        max_length=150,
    )

    specialization: str | None = Field(
        default=None,
        max_length=120,
    )

    skills: list[SkillName] = Field(
        default_factory=list,
        max_length=30,
    )

    experience_years: int = Field(
        default=0,
        ge=0,
        le=70,
    )

    company: str | None = Field(
        default=None,
        max_length=150,
    )

    job_title: str | None = Field(
        default=None,
        max_length=150,
    )

    github_url: HttpUrl | None = None

    linkedin_url: HttpUrl | None = None

    portfolio_url: HttpUrl | None = None

    is_available: bool = False

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )

    # ======================================
    # Remove Duplicate Skills
    # ======================================

    @field_validator("skills")
    @classmethod
    def validate_skills(
        cls,
        skills: list[str],
    ) -> list[str]:

        unique_skills = []
        seen = set()

        for skill in skills:

            normalized = skill.casefold()

            if normalized not in seen:

                seen.add(normalized)
                unique_skills.append(skill)

        return unique_skills

    # ======================================
    # Validate Optional Text Fields
    # ======================================

    @field_validator(
        "headline",
        "specialization",
        "company",
        "job_title",
        mode="before",
    )
    @classmethod
    def normalize_optional_text(cls, value):

        if isinstance(value, str):

            value = value.strip()

            return value or None

        return value


# ==========================================
# Create Mentor Profile Request
# ==========================================

class MentorProfileCreate(MentorProfileBase):

    pass


# ==========================================
# Update Mentor Profile Request
# ==========================================

class MentorProfileUpdate(BaseModel):

    headline: str | None = Field(
        default=None,
        max_length=150,
    )

    specialization: str | None = Field(
        default=None,
        max_length=120,
    )

    skills: list[SkillName] | None = Field(
        default=None,
        max_length=30,
    )

    experience_years: int | None = Field(
        default=None,
        ge=0,
        le=70,
    )

    company: str | None = Field(
        default=None,
        max_length=150,
    )

    job_title: str | None = Field(
        default=None,
        max_length=150,
    )

    github_url: HttpUrl | None = None

    linkedin_url: HttpUrl | None = None

    portfolio_url: HttpUrl | None = None

    is_available: bool | None = None

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )

    # ======================================
    # Validate Skills
    # ======================================

    @field_validator("skills")
    @classmethod
    def validate_skills(
        cls,
        skills: list[str] | None,
    ) -> list[str] | None:

        if skills is None:

            return None

        return MentorProfileBase.validate_skills(
            skills
        )

    # ======================================
    # Normalize Optional Text Fields
    # ======================================

    @field_validator(
        "headline",
        "specialization",
        "company",
        "job_title",
        mode="before",
    )
    @classmethod
    def normalize_optional_text(cls, value):

        return MentorProfileBase.normalize_optional_text(
            value
        )

    # ======================================
    # Validate Partial Update
    # ======================================

    @model_validator(mode="after")
    def validate_update(self):

        if not self.model_fields_set:

            raise ValueError(
                "At least one field must be provided."
            )

        non_nullable_fields = (
            "skills",
            "experience_years",
            "is_available",
        )

        for field_name in non_nullable_fields:

            if (
                field_name in self.model_fields_set
                and getattr(self, field_name) is None
            ):

                raise ValueError(
                    f"{field_name} cannot be null."
                )

        return self


# ==========================================
# Mentor Profile Response
# ==========================================

class MentorProfileResponse(MentorProfileBase):

    id: UUID

    user_id: UUID

    created_at: datetime

    updated_at: datetime

    model_config = ConfigDict(
        from_attributes=True,
        extra="forbid",
    )


# ==========================================
# Public Mentor User Information
# ==========================================

class MentorPublicUserResponse(BaseModel):

    id: UUID

    full_name: str

    avatar_url: str | None = None

    bio: str | None = None

    model_config = ConfigDict(
        from_attributes=True,
    )


# ==========================================
# Public Mentor Profile Response
# ==========================================

class MentorPublicProfileResponse(
    MentorProfileResponse
):

    user: MentorPublicUserResponse


# ==========================================
# Mentor Search and Filter Parameters
# ==========================================

class MentorSearchParams(BaseModel):

    search: str | None = Field(
        default=None,
        max_length=150,
    )

    specialization: str | None = Field(
        default=None,
        max_length=120,
    )

    skill: SkillName | None = None

    min_experience: int | None = Field(
        default=None,
        ge=0,
        le=70,
    )

    is_available: bool | None = None

    page: int = Field(
        default=1,
        ge=1,
    )

    page_size: int = Field(
        default=20,
        ge=1,
        le=100,
    )

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )


# ==========================================
# Paginated Mentor List Response
# ==========================================

class MentorListResponse(BaseModel):

    items: list[MentorPublicProfileResponse]

    total: int = Field(ge=0)

    page: int = Field(ge=1)

    page_size: int = Field(
        ge=1,
        le=100,
    )

    total_pages: int = Field(ge=0)

    has_next: bool

    has_previous: bool