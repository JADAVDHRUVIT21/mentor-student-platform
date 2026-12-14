
import uuid

from datetime import datetime
from enum import Enum

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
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
from app.models.mentor_availability import MentorAvailability


# ==========================================
# Session Status Enum
# ==========================================

class SessionStatus(str, Enum):

    PENDING = "pending"

    CONFIRMED = "confirmed"

    IN_PROGRESS = "in_progress"

    COMPLETED = "completed"

    REJECTED = "rejected"

    CANCELLED = "cancelled"

    EXPIRED = "expired"


# ==========================================
# Programming Language Enum
# ==========================================

class ProgrammingLanguage(str, Enum):

    PYTHON = "python"

    JAVASCRIPT = "javascript"


# ==========================================
# Mentor Student Session Model
# ==========================================

class Session(Base, TimestampMixin):

    __tablename__ = "sessions"

    # ======================================
    # Database Constraints and Indexes
    # ======================================

    __table_args__ = (

        # Mentor and student must be different users

        CheckConstraint(
            "mentor_id <> student_id",
            name="valid_session_participants",
        ),

        # Validate session status

        CheckConstraint(
            "status IN ("
            "'pending', "
            "'confirmed', "
            "'in_progress', "
            "'completed', "
            "'rejected', "
            "'cancelled', "
            "'expired'"
            ")",
            name="valid_session_status",
        ),

        # Validate supported programming languages

        CheckConstraint(
            "programming_language IN "
            "('python', 'javascript')",
            name="valid_session_programming_language",
        ),

        # Validate scheduled time range

        CheckConstraint(
            "scheduled_end > scheduled_start",
            name="valid_session_time_range",
        ),

        # Minimum session duration

        CheckConstraint(
            "scheduled_end - scheduled_start "
            ">= INTERVAL '15 minutes'",
            name="valid_session_min_duration",
        ),

        # Maximum session duration

        CheckConstraint(
            "scheduled_end - scheduled_start "
            "<= INTERVAL '120 minutes'",
            name="valid_session_max_duration",
        ),

        # Validate actual session timestamps

        CheckConstraint(
            "actual_end IS NULL OR "
            "(actual_start IS NOT NULL "
            "AND actual_end >= actual_start)",
            name="valid_session_actual_time_range",
        ),

        # Started sessions require an actual start time

        CheckConstraint(
            "status NOT IN ('in_progress', 'completed') "
            "OR actual_start IS NOT NULL",
            name="valid_session_actual_start",
        ),

        # Completed sessions require an actual end time

        CheckConstraint(
            "status <> 'completed' "
            "OR actual_end IS NOT NULL",
            name="valid_session_actual_end",
        ),

        # Cancelled sessions require a cancellation actor

        CheckConstraint(
            "status <> 'cancelled' "
            "OR cancelled_by IS NOT NULL",
            name="valid_session_cancellation_actor",
        ),

        # Only participants can be cancellation actors

        CheckConstraint(
            "cancelled_by IS NULL "
            "OR cancelled_by = mentor_id "
            "OR cancelled_by = student_id",
            name="valid_session_cancelled_by",
        ),

        # Prevent multiple active bookings
        # for the same availability slot

        Index(
            "uq_sessions_active_availability",
            "availability_id",
            unique=True,
            postgresql_where=text(
                "status IN "
                "('pending', 'confirmed', 'in_progress')"
            ),
        ),

        # Optimize mentor session queries

        Index(
            "ix_sessions_mentor_status_start",
            "mentor_id",
            "status",
            "scheduled_start",
        ),

        # Optimize student session queries

        Index(
            "ix_sessions_student_status_start",
            "student_id",
            "status",
            "scheduled_start",
        ),

        # Optimize availability history queries

        Index(
            "ix_sessions_availability_id",
            "availability_id",
        ),

        # Optimize upcoming session queries

        Index(
            "ix_sessions_status_scheduled_start",
            "status",
            "scheduled_start",
        ),

        # Optimize session expiration queries

        Index(
            "ix_sessions_status_scheduled_end",
            "status",
            "scheduled_end",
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
            ondelete="RESTRICT",
        ),
        nullable=False,
    )

    # ======================================
    # Student Foreign Key
    # ======================================

    student_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey(
            "users.id",
            ondelete="RESTRICT",
        ),
        nullable=False,
    )

    # ======================================
    # Availability Foreign Key
    # ======================================

    availability_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey(
            "mentor_availability.id",
            ondelete="RESTRICT",
        ),
        nullable=False,
    )

    # ======================================
    # Session Title
    # ======================================

    title: Mapped[str] = mapped_column(
        String(150),
        nullable=False,
    )

    # ======================================
    # Session Description
    # ======================================

    description: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    # ======================================
    # Programming Language
    # ======================================

    programming_language: Mapped[str] = mapped_column(
        String(30),
        nullable=False,
        default=ProgrammingLanguage.PYTHON.value,
        server_default=text("'python'"),
    )

    # ======================================
    # Scheduled Start Time
    # ======================================

    scheduled_start: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )

    # ======================================
    # Scheduled End Time
    # ======================================

    scheduled_end: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )

    # ======================================
    # Session Status
    # ======================================

    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default=SessionStatus.PENDING.value,
        server_default=text("'pending'"),
    )

    # ======================================
    # Actual Session Start Time
    # ======================================

    actual_start: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    # ======================================
    # Actual Session End Time
    # ======================================

    actual_end: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    # ======================================
    # Cancelled By
    # ======================================

    cancelled_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey(
            "users.id",
            ondelete="RESTRICT",
        ),
        nullable=True,
    )

    # ======================================
    # Cancellation Reason
    # ======================================

    cancellation_reason: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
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
    # Student Relationship
    # ======================================

    student: Mapped[User] = relationship(
        "User",
        foreign_keys=[student_id],
        lazy="raise",
    )

    # ======================================
    # Availability Relationship
    # ======================================

    availability: Mapped[MentorAvailability] = relationship(
        "MentorAvailability",
        foreign_keys=[availability_id],
        lazy="raise",
    )

    # ======================================
    # Cancellation Actor Relationship
    # ======================================

    cancellation_actor: Mapped[User | None] = relationship(
        "User",
        foreign_keys=[cancelled_by],
        lazy="raise",
    )

    # ======================================
    # Scheduled Session Duration
    # ======================================

    @property
    def duration_minutes(self) -> int:

        duration = (
            self.scheduled_end
            - self.scheduled_start
        )

        return int(
            duration.total_seconds() / 60
        )

    # ======================================
    # Actual Session Duration
    # ======================================

    @property
    def actual_duration_minutes(self) -> int | None:

        if (
            self.actual_start is None
            or self.actual_end is None
        ):

            return None

        duration = (
            self.actual_end
            - self.actual_start
        )

        return int(
            duration.total_seconds() / 60
        )

    # ======================================
    # Active Session Status
    # ======================================

    @property
    def is_active(self) -> bool:

        return self.status in {
            SessionStatus.PENDING.value,
            SessionStatus.CONFIRMED.value,
            SessionStatus.IN_PROGRESS.value,
        }

    # ======================================
    # Terminal Session Status
    # ======================================

    @property
    def is_terminal(self) -> bool:

        return self.status in {
            SessionStatus.COMPLETED.value,
            SessionStatus.REJECTED.value,
            SessionStatus.CANCELLED.value,
            SessionStatus.EXPIRED.value,
        }

    # ======================================
    # Session Room Identifier
    # ======================================

    @property
    def room_id(self) -> str:

        return str(self.id)

    # ======================================
    # Model Representation
    # ======================================

    def __repr__(self) -> str:

        return (
            f"<Session("
            f"id={self.id}, "
            f"mentor_id={self.mentor_id}, "
            f"student_id={self.student_id}, "
            f"status={self.status}, "
            f"scheduled_start={self.scheduled_start}"
            f")>"
        )
