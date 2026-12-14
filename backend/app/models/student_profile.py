
import uuid

from sqlalchemy import (
    ForeignKey,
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
# Student Profile Model
# ==========================================

class StudentProfile(Base, TimestampMixin):

    __tablename__ = "student_profiles"

    # ======================================
    # Database Indexes
    # ======================================

    __table_args__ = (

        Index(
            "ix_student_profiles_skills_gin",
            "skills",
            postgresql_using="gin",
        ),

        Index(
            "ix_student_profiles_interests_gin",
            "interests",
            postgresql_using="gin",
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
    # Educational Information
    # ======================================

    education_level: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
    )

    institution: Mapped[str | None] = mapped_column(
        String(150),
        nullable=True,
    )

    field_of_study: Mapped[str | None] = mapped_column(
        String(150),
        nullable=True,
    )

    # ======================================
    # Technical Skills
    # ======================================

    skills: Mapped[list[str]] = mapped_column(
        ARRAY(String(80)),
        nullable=False,
        default=list,
        server_default=text("'{}'"),
    )

    # ======================================
    # Learning Goals
    # ======================================

    learning_goals: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    # ======================================
    # Student Interests
    # ======================================

    interests: Mapped[list[str]] = mapped_column(
        ARRAY(String(80)),
        nullable=False,
        default=list,
        server_default=text("'{}'"),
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
            f"<StudentProfile("
            f"id={self.id}, "
            f"user_id={self.user_id}"
            f")>"
        )