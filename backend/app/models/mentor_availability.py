
import uuid

from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    text,
)

from sqlalchemy.dialects.postgresql import UUID

from sqlalchemy.orm import (
    Mapped,
    mapped_column,
    relationship,
)

from app.db.base import (
    Base,
    TimestampMixin,
)

from app.models.user import User


# ==========================================
# Mentor Availability Model
# ==========================================

class MentorAvailability(Base, TimestampMixin):

    __tablename__ = "mentor_availability"

    # ======================================
    # Database Constraints and Indexes
    # ======================================

    __table_args__ = (

        # End time must be after start time

        CheckConstraint(
            "end_time > start_time",
            name="valid_availability_time_range",
        ),

        # Minimum availability duration: 15 minutes

        CheckConstraint(
            "end_time - start_time >= INTERVAL '15 minutes'",
            name="valid_availability_min_duration",
        ),

        # Maximum availability duration: 120 minutes

        CheckConstraint(
            "end_time - start_time <= INTERVAL '120 minutes'",
            name="valid_availability_max_duration",
        ),

        # Prevent duplicate active time slots

        Index(
            "uq_mentor_availability_active_slot",
            "mentor_id",
            "start_time",
            "end_time",
            unique=True,
            postgresql_where=text("is_active = true"),
        ),

        # Optimize mentor availability queries

        Index(
            "ix_mentor_availability_mentor_active_start",
            "mentor_id",
            "is_active",
            "start_time",
        ),

        # Optimize upcoming availability queries

        Index(
            "ix_mentor_availability_start_end",
            "start_time",
            "end_time",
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
    # Mentor Foreign Key
    # ======================================

    mentor_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey(
            "users.id",
            ondelete="CASCADE",
        ),
        nullable=False,
    )

    # ======================================
    # Availability Start Time
    # ======================================

    start_time: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )

    # ======================================
    # Availability End Time
    # ======================================

    end_time: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )

    # ======================================
    # Availability Status
    # ======================================

    is_active: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=True,
        server_default=text("true"),
    )

    # ======================================
    # Mentor Relationship
    # ======================================

    mentor: Mapped[User] = relationship(
        "User",
        foreign_keys=[mentor_id],
        lazy="raise",
    )

    # ======================================
    # Availability Duration
    # ======================================

    @property
    def duration_minutes(self) -> int:

        duration = self.end_time - self.start_time

        return int(
            duration.total_seconds() / 60
        )

    # ======================================
    # Model Representation
    # ======================================

    def __repr__(self) -> str:

        return (
            f"<MentorAvailability("
            f"id={self.id}, "
            f"mentor_id={self.mentor_id}, "
            f"start_time={self.start_time}, "
            f"end_time={self.end_time}, "
            f"is_active={self.is_active}"
            f")>"
        )
