
import uuid

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    ForeignKey,
    Integer,
    String,
    Text,
    Index,
    text,
)

from sqlalchemy.dialects.postgresql import (
    UUID,
    ARRAY,
)

from sqlalchemy.orm import (
    Mapped,
    mapped_column,
    relationship,
)

from app.db.base import Base, TimestampMixin
from app.models.user import User


# ==========================================
# Mentor Profile Model
# ==========================================

class MentorProfile(Base, TimestampMixin):

    __tablename__ = "mentor_profiles"

    # ======================================
    # Database Constraints and Indexes
    # ======================================

    __table_args__ = (

        CheckConstraint(
            "experience_years >= 0 AND experience_years <= 70",
            name="valid_experience_years",
        ),

        Index(
            "ix_mentor_profiles_skills_gin",
            "skills",
            postgresql_using="gin",
        ),

        Index(
            "ix_mentor_profiles_specialization_available",
            "specialization",
            "is_available",
        ),

    )

    # ======================================
    # Primary Key
    # ======================================

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    # ======================================
    # User Relationship
    # ======================================

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey(
            "users.id",
            ondelete="CASCADE",
        ),
        unique=True,
        nullable=False,
    )

    # ======================================
    # Professional Information
    # ======================================

    headline: Mapped[str | None] = mapped_column(
        String(150),
        nullable=True,
    )

    specialization: Mapped[str | None] = mapped_column(
        String(120),
        nullable=True,
    )

    skills: Mapped[list[str]] = mapped_column(
        ARRAY(String(80)),
        nullable=False,
        default=list,
        server_default=text("'{}'"),
    )

    experience_years: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=0,
        server_default=text("0"),
    )

    company: Mapped[str | None] = mapped_column(
        String(150),
        nullable=True,
    )

    job_title: Mapped[str | None] = mapped_column(
        String(150),
        nullable=True,
    )

    # ======================================
    # Professional Social Links
    # ======================================

    github_url: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    linkedin_url: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    portfolio_url: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    # ======================================
    # Mentor Availability
    # ======================================

    is_available: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default=text("false"),
    )

    # ======================================
    # SQLAlchemy Relationship
    # ======================================

    user: Mapped[User] = relationship(
        "User",
        lazy="raise",
    )

    # ======================================
    # String Representation
    # ======================================

    def __repr__(self) -> str:

        return (
            f"<MentorProfile("
            f"id={self.id}, "
            f"user_id={self.user_id}, "
            f"specialization={self.specialization}"
            f")>"
        )