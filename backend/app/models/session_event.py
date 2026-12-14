
import uuid

from datetime import datetime
from enum import Enum
from typing import Any

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    func,
    text,
)

from sqlalchemy.dialects.postgresql import (
    UUID,
    JSONB,
)

from sqlalchemy.orm import (
    Mapped,
    mapped_column,
    relationship,
)

from app.db.base import Base

from app.models.user import User
from app.models.session import Session


# ==========================================
# Session Event Type Enum
# ==========================================

class SessionEventType(str, Enum):

    CREATED = "created"

    ACCEPTED = "accepted"

    REJECTED = "rejected"

    CANCELLED = "cancelled"

    JOINED = "joined"

    LEFT = "left"

    STARTED = "started"

    COMPLETED = "completed"

    EXPIRED = "expired"


# ==========================================
# Session Event Database Model
# ==========================================

class SessionEvent(Base):

    __tablename__ = "session_events"

    # ======================================
    # Database Constraints and Indexes
    # ======================================

    __table_args__ = (

        # Validate supported event types

        CheckConstraint(
            "event_type IN ("
            "'created', "
            "'accepted', "
            "'rejected', "
            "'cancelled', "
            "'joined', "
            "'left', "
            "'started', "
            "'completed', "
            "'expired'"
            ")",
            name="valid_session_event_type",
        ),

        # Validate previous session status

        CheckConstraint(
            "previous_status IS NULL OR "
            "previous_status IN ("
            "'pending', "
            "'confirmed', "
            "'in_progress', "
            "'completed', "
            "'rejected', "
            "'cancelled', "
            "'expired'"
            ")",
            name="valid_event_previous_status",
        ),

        # Validate new session status

        CheckConstraint(
            "new_status IS NULL OR "
            "new_status IN ("
            "'pending', "
            "'confirmed', "
            "'in_progress', "
            "'completed', "
            "'rejected', "
            "'cancelled', "
            "'expired'"
            ")",
            name="valid_event_new_status",
        ),

        # Event metadata must be a JSON object

        CheckConstraint(
            "jsonb_typeof(event_data) = 'object'",
            name="valid_session_event_data",
        ),

        # Optimize chronological session history

        Index(
            "ix_session_events_session_created",
            "session_id",
            "created_at",
            "id",
        ),

        # Optimize actor activity queries

        Index(
            "ix_session_events_actor_created",
            "actor_id",
            "created_at",
        ),

        # Optimize event type queries

        Index(
            "ix_session_events_type_created",
            "event_type",
            "created_at",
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
    # Session Foreign Key
    # ======================================

    session_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey(
            "sessions.id",
            ondelete="RESTRICT",
        ),
        nullable=False,
    )

    # ======================================
    # Event Actor Foreign Key
    # ======================================

    actor_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey(
            "users.id",
            ondelete="SET NULL",
        ),
        nullable=True,
    )

    # ======================================
    # Event Type
    # ======================================

    event_type: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
    )

    # ======================================
    # Previous Session Status
    # ======================================

    previous_status: Mapped[str | None] = mapped_column(
        String(20),
        nullable=True,
    )

    # ======================================
    # New Session Status
    # ======================================

    new_status: Mapped[str | None] = mapped_column(
        String(20),
        nullable=True,
    )

    # ======================================
    # Additional Event Metadata
    # ======================================

    event_data: Mapped[dict[str, Any]] = mapped_column(
        JSONB,
        nullable=False,
        default=dict,
        server_default=text("'{}'::jsonb"),
    )

    # ======================================
    # Event Creation Timestamp
    # ======================================

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    # ======================================
    # Session Relationship
    # ======================================

    session: Mapped[Session] = relationship(
        "Session",
        foreign_keys=[session_id],
        lazy="raise",
    )

    # ======================================
    # Event Actor Relationship
    # ======================================

    actor: Mapped[User | None] = relationship(
        "User",
        foreign_keys=[actor_id],
        lazy="raise",
    )

    # ======================================
    # Status Change Detection
    # ======================================

    @property
    def is_status_change(self) -> bool:

        return (
            self.new_status is not None
            and self.previous_status != self.new_status
        )

    # ======================================
    # Actor Availability Detection
    # ======================================

    @property
    def has_actor(self) -> bool:

        return self.actor_id is not None

    # ======================================
    # Model Representation
    # ======================================

    def __repr__(self) -> str:

        return (
            f"<SessionEvent("
            f"id={self.id}, "
            f"session_id={self.session_id}, "
            f"actor_id={self.actor_id}, "
            f"event_type={self.event_type}, "
            f"created_at={self.created_at}"
            f")>"
        )
