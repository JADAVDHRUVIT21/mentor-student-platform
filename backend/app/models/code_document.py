
from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    LargeBinary,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)

from sqlalchemy.dialects.postgresql import UUID as PG_UUID

from sqlalchemy.orm import (
    Mapped,
    mapped_column,
    relationship,
)

from app.db.base import Base

from app.models.session import ProgrammingLanguage

from app.collaboration.constants import (
    DocumentStatus,
    COLLABORATION_DOCUMENT_VERSION,
    COLLABORATION_UPDATE_FORMAT,
    COLLABORATION_MAX_DOCUMENT_SIZE_BYTES,
    COLLABORATION_MAX_DOCUMENT_STATE_SIZE_BYTES,
    COLLABORATION_MAX_DOCUMENT_CHARACTERS,
    COLLABORATION_MAX_FILE_NAME_LENGTH,
)


# ==========================================
# Collaborative Code Document Model
# ==========================================

class CodeDocument(Base):

    __tablename__ = "code_documents"

    __table_args__ = (

        # One collaborative document per session.

        UniqueConstraint(
            "session_id",
            name="uq_code_documents_session_id",
        ),

        # Supported programming languages.

        CheckConstraint(
            "programming_language IN ('python', 'javascript')",
            name="ck_code_documents_language",
        ),

        # Supported document statuses.

        CheckConstraint(
            "status IN ('active', 'locked', 'archived')",
            name="ck_code_documents_status",
        ),

        # Document version validation.

        CheckConstraint(
            "version >= 1",
            name="ck_code_documents_version",
        ),

        CheckConstraint(
            "revision >= 0",
            name="ck_code_documents_revision",
        ),

        CheckConstraint(
            "last_update_sequence >= 0",
            name="ck_code_documents_update_sequence",
        ),

        CheckConstraint(
            "snapshot_sequence >= 0 "
            "AND snapshot_sequence <= last_update_sequence",
            name="ck_code_documents_snapshot_sequence",
        ),

        # Source code size validation.

        CheckConstraint(
            f"octet_length(content) <= "
            f"{COLLABORATION_MAX_DOCUMENT_SIZE_BYTES}",
            name="ck_code_documents_content_size",
        ),

        CheckConstraint(
            f"char_length(content) <= "
            f"{COLLABORATION_MAX_DOCUMENT_CHARACTERS}",
            name="ck_code_documents_content_length",
        ),

        # CRDT document state size validation.

        CheckConstraint(
            f"crdt_state IS NULL OR "
            f"octet_length(crdt_state) <= "
            f"{COLLABORATION_MAX_DOCUMENT_STATE_SIZE_BYTES}",
            name="ck_code_documents_crdt_state_size",
        ),

        # Supported CRDT update format.

        CheckConstraint(
            "update_format = 'yjs-v1'",
            name="ck_code_documents_update_format",
        ),

        # File name validation.

        CheckConstraint(
            "char_length(trim(file_name)) > 0",
            name="ck_code_documents_file_name",
        ),

        # Archived documents must have an archive timestamp.

        CheckConstraint(
            "(status = 'archived' AND archived_at IS NOT NULL) "
            "OR "
            "(status != 'archived' AND archived_at IS NULL)",
            name="ck_code_documents_archive_status",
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
    # Document Information
    # ======================================

    file_name: Mapped[str] = mapped_column(
        String(COLLABORATION_MAX_FILE_NAME_LENGTH),
        nullable=False,
    )

    programming_language: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
    )

    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default=DocumentStatus.ACTIVE.value,
        server_default=text("'active'"),
    )

    # ======================================
    # Plain Text Source Code
    # ======================================

    content: Mapped[str] = mapped_column(
        Text,
        nullable=False,
        default="",
        server_default=text("''"),
    )

    # ======================================
    # CRDT Document State
    # ======================================

    crdt_state: Mapped[bytes | None] = mapped_column(
        LargeBinary,
        nullable=True,
    )

    state_vector: Mapped[bytes | None] = mapped_column(
        LargeBinary,
        nullable=True,
    )

    update_format: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default=COLLABORATION_UPDATE_FORMAT,
        server_default=text("'yjs-v1'"),
    )

    # ======================================
    # Document Version Management
    # ======================================

    version: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=COLLABORATION_DOCUMENT_VERSION,
        server_default=text("1"),
    )

    revision: Mapped[int] = mapped_column(
        BigInteger,
        nullable=False,
        default=0,
        server_default=text("0"),
    )

    last_update_sequence: Mapped[int] = mapped_column(
        BigInteger,
        nullable=False,
        default=0,
        server_default=text("0"),
    )

    snapshot_sequence: Mapped[int] = mapped_column(
        BigInteger,
        nullable=False,
        default=0,
        server_default=text("0"),
    )

    # ======================================
    # Document Ownership and Activity
    # ======================================

    created_by: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey(
            "users.id",
            ondelete="SET NULL",
        ),
        nullable=True,
    )

    last_edited_by: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey(
            "users.id",
            ondelete="SET NULL",
        ),
        nullable=True,
    )

    # ======================================
    # Document Timestamps
    # ======================================

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    last_saved_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    last_snapshot_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    locked_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    archived_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    # ======================================
    # ORM Relationships
    # ======================================

    session = relationship(
        "Session",
        foreign_keys=[session_id],
        lazy="raise",
    )

    creator = relationship(
        "User",
        foreign_keys=[created_by],
        lazy="raise",
    )

    last_editor = relationship(
        "User",
        foreign_keys=[last_edited_by],
        lazy="raise",
    )

    # ======================================
    # Document Status Properties
    # ======================================

    @property
    def is_active(self) -> bool:

        return self.status == DocumentStatus.ACTIVE.value

    @property
    def is_locked(self) -> bool:

        return self.status == DocumentStatus.LOCKED.value

    @property
    def is_archived(self) -> bool:

        return self.status == DocumentStatus.ARCHIVED.value

    @property
    def is_editable(self) -> bool:

        return self.is_active

    # ======================================
    # Programming Language Properties
    # ======================================

    @property
    def is_python(self) -> bool:

        return (
            self.programming_language
            == ProgrammingLanguage.PYTHON.value
        )

    @property
    def is_javascript(self) -> bool:

        return (
            self.programming_language
            == ProgrammingLanguage.JAVASCRIPT.value
        )

    # ======================================
    # Document Statistics
    # ======================================

    @property
    def character_count(self) -> int:

        return len(self.content or "")

    @property
    def line_count(self) -> int:

        return (self.content or "").count("\n") + 1

    @property
    def content_size_bytes(self) -> int:

        return len(
            (self.content or "").encode("utf-8")
        )

    @property
    def crdt_state_size_bytes(self) -> int:

        return len(self.crdt_state or b"")

    @property
    def has_crdt_state(self) -> bool:

        return self.crdt_state is not None

    @property
    def updates_since_snapshot(self) -> int:

        return max(
            0,
            self.last_update_sequence
            - self.snapshot_sequence,
        )

    @property
    def needs_snapshot(self) -> bool:

        from app.collaboration.constants import (
            COLLABORATION_SNAPSHOT_UPDATE_THRESHOLD,
        )

        return (
            self.updates_since_snapshot
            >= COLLABORATION_SNAPSHOT_UPDATE_THRESHOLD
        )

    # ======================================
    # Model Representation
    # ======================================

    def __repr__(self) -> str:

        return (
            f"<CodeDocument("
            f"id={self.id}, "
            f"session_id={self.session_id}, "
            f"language={self.programming_language}, "
            f"status={self.status}, "
            f"revision={self.revision}"
            f")>"
        )