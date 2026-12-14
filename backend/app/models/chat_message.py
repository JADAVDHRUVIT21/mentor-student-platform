
from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    UniqueConstraint,
    func,
)

from sqlalchemy.dialects.postgresql import UUID as PG_UUID

from sqlalchemy.orm import (
    Mapped,
    mapped_column,
    relationship,
)

from app.db.base import Base

from app.chat.constants import (
    ChatMessageType,
    ChatMessageSource,
    ChatProgrammingLanguage,
    ChatSystemEventType,
    CHAT_MAX_MESSAGE_LENGTH,
    CHAT_MAX_MESSAGE_SIZE_BYTES,
    CHAT_MAX_CODE_LENGTH,
    CHAT_MAX_CODE_SIZE_BYTES,
    CHAT_MAX_CODE_LINES,
    CHAT_MAX_SYSTEM_MESSAGE_LENGTH,
)


# ==========================================
# Chat Message Database Model
# ==========================================

class ChatMessage(Base):

    __tablename__ = "chat_messages"

    __table_args__ = (

        # ======================================
        # Message Sequence Uniqueness
        # ======================================

        UniqueConstraint(
            "session_id",
            "sequence",
            name="uq_chat_messages_session_sequence",
        ),

        # ======================================
        # Client Message Duplicate Prevention
        # ======================================

        UniqueConstraint(
            "session_id",
            "sender_id",
            "client_message_id",
            name="uq_chat_messages_client_message",
        ),

        # ======================================
        # System Message Duplicate Prevention
        # ======================================

        UniqueConstraint(
            "session_id",
            "system_event_key",
            name="uq_chat_messages_system_event",
        ),

        # ======================================
        # Message Type Validation
        # ======================================

        CheckConstraint(
            "message_type IN ('text', 'code', 'system')",
            name="ck_chat_messages_type",
        ),

        # ======================================
        # Message Source Validation
        # ======================================

        CheckConstraint(
            "source IN ('client', 'server')",
            name="ck_chat_messages_source",
        ),

        # ======================================
        # Message Sequence Validation
        # ======================================

        CheckConstraint(
            "sequence >= 1",
            name="ck_chat_messages_sequence",
        ),

        # ======================================
        # Non-Empty Message Validation
        # ======================================

        CheckConstraint(
            "content ~ '[^[:space:]]'",
            name="ck_chat_messages_content_not_empty",
        ),

        # ======================================
        # Text Message Length Validation
        # ======================================

        CheckConstraint(
            f"message_type != 'text' OR "
            f"char_length(content) <= "
            f"{CHAT_MAX_MESSAGE_LENGTH}",
            name="ck_chat_messages_text_length",
        ),

        # ======================================
        # Text Message Byte Size Validation
        # ======================================

        CheckConstraint(
            f"message_type != 'text' OR "
            f"octet_length(content) <= "
            f"{CHAT_MAX_MESSAGE_SIZE_BYTES}",
            name="ck_chat_messages_text_size",
        ),

        # ======================================
        # Code Snippet Length Validation
        # ======================================

        CheckConstraint(
            f"message_type != 'code' OR "
            f"char_length(content) <= "
            f"{CHAT_MAX_CODE_LENGTH}",
            name="ck_chat_messages_code_length",
        ),

        # ======================================
        # Code Snippet Byte Size Validation
        # ======================================

        CheckConstraint(
            f"message_type != 'code' OR "
            f"octet_length(content) <= "
            f"{CHAT_MAX_CODE_SIZE_BYTES}",
            name="ck_chat_messages_code_size",
        ),

        # ======================================
        # Code Snippet Line Count Validation
        # ======================================

        CheckConstraint(
            "message_type != 'code' OR "
            "("
            "char_length(content) - "
            "char_length(replace(content, chr(10), '')) + 1"
            f") <= {CHAT_MAX_CODE_LINES}",
            name="ck_chat_messages_code_lines",
        ),

        # ======================================
        # System Message Length Validation
        # ======================================

        CheckConstraint(
            f"message_type != 'system' OR "
            f"char_length(content) <= "
            f"{CHAT_MAX_SYSTEM_MESSAGE_LENGTH}",
            name="ck_chat_messages_system_length",
        ),

        # ======================================
        # Programming Language Validation
        # ======================================

        CheckConstraint(
            "("
            "message_type = 'code' "
            "AND programming_language IS NOT NULL "
            "AND programming_language IN "
            "('python', 'javascript')"
            ") OR ("
            "message_type != 'code' "
            "AND programming_language IS NULL"
            ")",
            name="ck_chat_messages_language",
        ),

        # ======================================
        # Client and Server Message Validation
        # ======================================

        CheckConstraint(
            "("
            "source = 'client' "
            "AND message_type IN ('text', 'code') "
            "AND sender_id IS NOT NULL "
            "AND client_message_id IS NOT NULL "
            "AND sender_name IS NOT NULL "
            "AND sender_role IS NOT NULL "
            "AND system_event_type IS NULL "
            "AND system_event_key IS NULL"
            ") OR ("
            "source = 'server' "
            "AND message_type = 'system' "
            "AND sender_id IS NULL "
            "AND client_message_id IS NULL "
            "AND sender_name IS NULL "
            "AND sender_role IS NULL "
            "AND system_event_type IS NOT NULL "
            "AND system_event_key IS NOT NULL"
            ")",
            name="ck_chat_messages_source_fields",
        ),

        # ======================================
        # Sender Role Validation
        # ======================================

        CheckConstraint(
            "sender_role IS NULL OR "
            "sender_role IN ('mentor', 'student')",
            name="ck_chat_messages_sender_role",
        ),

        # ======================================
        # Sender Name Validation
        # ======================================

        CheckConstraint(
            "sender_name IS NULL OR "
            "char_length(trim(sender_name)) > 0",
            name="ck_chat_messages_sender_name",
        ),

        # ======================================
        # System Event Type Validation
        # ======================================

        CheckConstraint(
            "system_event_type IS NULL OR "
            "system_event_type IN ("
            "'session_started', "
            "'session_completed', "
            "'session_cancelled', "
            "'session_expired', "
            "'participant_joined', "
            "'participant_left', "
            "'session_time_warning'"
            ")",
            name="ck_chat_messages_system_event_type",
        ),

        # ======================================
        # System Event Key Validation
        # ======================================

        CheckConstraint(
            "system_event_key IS NULL OR "
            "char_length(trim(system_event_key)) > 0",
            name="ck_chat_messages_system_event_key",
        ),

        # ======================================
        # Message History Indexes
        # ======================================

        Index(
            "ix_chat_messages_session_created_at",
            "session_id",
            "created_at",
        ),

        Index(
            "ix_chat_messages_session_type_sequence",
            "session_id",
            "message_type",
            "sequence",
        ),

        Index(
            "ix_chat_messages_sender_id",
            "sender_id",
        ),
    )

    # ======================================
    # Primary Key
    # ======================================

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        default=uuid4,
    )

    # ======================================
    # Session Relationship
    # ======================================

    session_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey(
            "sessions.id",
            ondelete="CASCADE",
        ),
        nullable=False,
    )

    # ======================================
    # Sender Relationship
    # ======================================

    sender_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey(
            "users.id",
            ondelete="RESTRICT",
        ),
        nullable=True,
    )

    # ======================================
    # Sender Information
    # ======================================

    sender_name: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True,
    )

    sender_role: Mapped[str | None] = mapped_column(
        String(20),
        nullable=True,
    )

    # ======================================
    # Client Message Identification
    # ======================================

    client_message_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        nullable=True,
    )

    # ======================================
    # Message Sequence
    # ======================================

    sequence: Mapped[int] = mapped_column(
        BigInteger,
        nullable=False,
    )

    # ======================================
    # Message Information
    # ======================================

    message_type: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
    )

    source: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
    )

    # ======================================
    # Message Content
    # ======================================

    content: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )

    # ======================================
    # Code Snippet Information
    # ======================================

    programming_language: Mapped[str | None] = mapped_column(
        String(20),
        nullable=True,
    )

    # ======================================
    # System Message Information
    # ======================================

    system_event_type: Mapped[str | None] = mapped_column(
        String(50),
        nullable=True,
    )

    system_event_key: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True,
    )

    # ======================================
    # Message Timestamp
    # ======================================

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    # ======================================
    # ORM Relationships
    # ======================================

    session = relationship(
        "Session",
        foreign_keys=[session_id],
        lazy="raise",
    )

    sender = relationship(
        "User",
        foreign_keys=[sender_id],
        lazy="raise",
    )

    # ======================================
    # Message Type Properties
    # ======================================

    @property
    def is_text(self) -> bool:

        return (
            self.message_type
            == ChatMessageType.TEXT.value
        )

    @property
    def is_code(self) -> bool:

        return (
            self.message_type
            == ChatMessageType.CODE.value
        )

    @property
    def is_system(self) -> bool:

        return (
            self.message_type
            == ChatMessageType.SYSTEM.value
        )

    # ======================================
    # Message Source Properties
    # ======================================

    @property
    def is_client_message(self) -> bool:

        return (
            self.source
            == ChatMessageSource.CLIENT.value
        )

    @property
    def is_server_message(self) -> bool:

        return (
            self.source
            == ChatMessageSource.SERVER.value
        )

    # ======================================
    # Programming Language Properties
    # ======================================

    @property
    def is_python(self) -> bool:

        return (
            self.is_code
            and self.programming_language
            == ChatProgrammingLanguage.PYTHON.value
        )

    @property
    def is_javascript(self) -> bool:

        return (
            self.is_code
            and self.programming_language
            == ChatProgrammingLanguage.JAVASCRIPT.value
        )

    # ======================================
    # Sender Properties
    # ======================================

    @property
    def is_mentor_message(self) -> bool:

        return self.sender_role == "mentor"

    @property
    def is_student_message(self) -> bool:

        return self.sender_role == "student"

    @property
    def has_sender(self) -> bool:

        return self.sender_id is not None

    # ======================================
    # System Event Properties
    # ======================================

    @property
    def system_event(self) -> ChatSystemEventType | None:

        if not self.system_event_type:

            return None

        return ChatSystemEventType(
            self.system_event_type
        )

    # ======================================
    # Message Statistics
    # ======================================

    @property
    def character_count(self) -> int:

        return len(self.content or "")

    @property
    def content_size_bytes(self) -> int:

        return len(
            (self.content or "").encode("utf-8")
        )

    @property
    def line_count(self) -> int:

        return (
            (self.content or "").count("\n") + 1
        )

    # ======================================
    # Model Representation
    # ======================================

    def __repr__(self) -> str:

        return (
            f"<ChatMessage("
            f"id={self.id}, "
            f"session_id={self.session_id}, "
            f"sender_id={self.sender_id}, "
            f"sequence={self.sequence}, "
            f"message_type={self.message_type}, "
            f"source={self.source}"
            f")>"
        )