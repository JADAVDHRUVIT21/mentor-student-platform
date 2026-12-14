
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

InterestName = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=1,
        max_length=80,
    ),
]


# ==========================================
# Reusable Validation Helpers
# ==========================================

def remove_duplicates(
    values: list[str],
) -> list[str]:

    unique_values = []
    seen = set()

    for value in values:

        normalized = value.casefold()

        if normalized not in seen:

            seen.add(normalized)
            unique_values.append(value)

    return unique_values


def normalize_optional_text(value):

    if isinstance(value, str):

        value = value.strip()

        return value or None

    return value


# ==========================================
# Student Profile Base Schema
# ==========================================

class StudentProfileBase(BaseModel):

    # ======================================
    # Educational Information
    # ======================================

    education_level: str | None = Field(
        default=None,
        max_length=100,
    )

    institution: str | None = Field(
        default=None,
        max_length=150,
    )

    field_of_study: str | None = Field(
        default=None,
        max_length=150,
    )

    # ======================================
    # Technical Skills
    # ======================================

    skills: list[SkillName] = Field(
        default_factory=list,
        max_length=30,
    )

    # ======================================
    # Learning Goals
    # ======================================

    learning_goals: str | None = Field(
        default=None,
        max_length=2000,
    )

    # ======================================
    # Student Interests
    # ======================================

    interests: list[InterestName] = Field(
        default_factory=list,
        max_length=30,
    )

    # ======================================
    # Professional Social Links
    # ======================================

    github_url: HttpUrl | None = None

    linkedin_url: HttpUrl | None = None

    portfolio_url: HttpUrl | None = None

    # ======================================
    # Schema Configuration
    # ======================================

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )

    # ======================================
    # Validate Skills and Interests
    # ======================================

    @field_validator(
        "skills",
        "interests",
    )
    @classmethod
    def validate_unique_values(
        cls,
        values: list[str],
    ) -> list[str]:

        return remove_duplicates(values)

    # ======================================
    # Normalize Optional Text Fields
    # ======================================

    @field_validator(
        "education_level",
        "institution",
        "field_of_study",
        "learning_goals",
        mode="before",
    )
    @classmethod
    def validate_optional_text(cls, value):

        return normalize_optional_text(value)


# ==========================================
# Create Student Profile Request
# ==========================================

class StudentProfileCreate(StudentProfileBase):

    pass


# ==========================================
# Update Student Profile Request
# ==========================================

class StudentProfileUpdate(BaseModel):

    # ======================================
    # Educational Information
    # ======================================

    education_level: str | None = Field(
        default=None,
        max_length=100,
    )

    institution: str | None = Field(
        default=None,
        max_length=150,
    )

    field_of_study: str | None = Field(
        default=None,
        max_length=150,
    )

    # ======================================
    # Technical Skills
    # ======================================

    skills: list[SkillName] | None = Field(
        default=None,
        max_length=30,
    )

    # ======================================
    # Learning Goals
    # ======================================

    learning_goals: str | None = Field(
        default=None,
        max_length=2000,
    )

    # ======================================
    # Student Interests
    # ======================================

    interests: list[InterestName] | None = Field(
        default=None,
        max_length=30,
    )

    # ======================================
    # Professional Social Links
    # ======================================

    github_url: HttpUrl | None = None

    linkedin_url: HttpUrl | None = None

    portfolio_url: HttpUrl | None = None

    # ======================================
    # Schema Configuration
    # ======================================

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )

    # ======================================
    # Validate Skills and Interests
    # ======================================

    @field_validator(
        "skills",
        "interests",
    )
    @classmethod
    def validate_unique_values(
        cls,
        values: list[str] | None,
    ) -> list[str] | None:

        if values is None:

            return None

        return remove_duplicates(values)

    # ======================================
    # Normalize Optional Text Fields
    # ======================================

    @field_validator(
        "education_level",
        "institution",
        "field_of_study",
        "learning_goals",
        mode="before",
    )
    @classmethod
    def validate_optional_text(cls, value):

        return normalize_optional_text(value)

    # ======================================
    # Validate Partial Profile Update
    # ======================================

    @model_validator(mode="after")
    def validate_update(self):

        if not self.model_fields_set:

            raise ValueError(
                "At least one field must be provided."
            )

        non_nullable_fields = (
            "skills",
            "interests",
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
# Student Profile Response
# ==========================================

class StudentProfileResponse(StudentProfileBase):

    id: UUID

    user_id: UUID

    created_at: datetime

    updated_at: datetime

    model_config = ConfigDict(
        from_attributes=True,
        extra="forbid",
    )


# ==========================================
# Student User Information Response
# ==========================================

class StudentUserResponse(BaseModel):

    id: UUID

    full_name: str

    avatar_url: str | None = None

    bio: str | None = None

    model_config = ConfigDict(
        from_attributes=True,
    )


# ==========================================
# Complete Student Profile Response
# ==========================================

class StudentCompleteProfileResponse(
    StudentProfileResponse
):

    user: StudentUserResponse