
from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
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

from app.collaboration.constants import (
    DocumentSnapshotType,
    COLLABORATION_DOCUMENT_VERSION,
    COLLABORATION_UPDATE_FORMAT,
    COLLABORATION_MAX_SNAPSHOT_SIZE_BYTES,
    COLLABORATION_MAX_STATE_VECTOR_SIZE_BYTES,
    COLLABORATION_MAX_DOCUMENT_SIZE_BYTES,
    COLLABORATION_MAX_DOCUMENT_CHARACTERS,
)


# ==========================================
# Collaborative Code Snapshot Model
# ==========================================

class CodeSnapshot(Base):

    __tablename__ = "code_snapshots"

    __table_args__ = (

        # Prevent duplicate snapshots of the
        # same type at the same update sequence.

        UniqueConstraint(
            "document_id",
            "sequence",
            "snapshot_type",
            name="uq_code_snapshots_document_sequence_type",
        ),

        # Validate snapshot sequence.

        CheckConstraint(
            "sequence >= 0",
            name="ck_code_snapshots_sequence",
        ),

        # Validate document revision.

        CheckConstraint(
            "revision >= 0",
            name="ck_code_snapshots_revision",
        ),

        # Validate document format version.

        CheckConstraint(
            "version >= 1",
            name="ck_code_snapshots_version",
        ),

        # Validate snapshot type.

        CheckConstraint(
            "snapshot_type IN ("
            "'initial', "
            "'automatic', "
            "'manual', "
            "'recovery', "
            "'final'"
            ")",
            name="ck_code_snapshots_type",
        ),

        # Validate CRDT update format.

        CheckConstraint(
            "update_format = 'yjs-v1'",
            name="ck_code_snapshots_format",
        ),

        # Validate binary CRDT snapshot size.

        CheckConstraint(
            f"octet_length(crdt_state) > 0 "
            f"AND octet_length(crdt_state) <= "
            f"{COLLABORATION_MAX_SNAPSHOT_SIZE_BYTES}",
            name="ck_code_snapshots_state_size",
        ),

        # Validate state vector size.

        CheckConstraint(
            f"octet_length(state_vector) > 0 "
            f"AND octet_length(state_vector) <= "
            f"{COLLABORATION_MAX_STATE_VECTOR_SIZE_BYTES}",
            name="ck_code_snapshots_vector_size",
        ),

        # Validate plain-text content size.

        CheckConstraint(
            f"octet_length(content) <= "
            f"{COLLABORATION_MAX_DOCUMENT_SIZE_BYTES}",
            name="ck_code_snapshots_content_size",
        ),

        CheckConstraint(
            f"char_length(content) <= "
            f"{COLLABORATION_MAX_DOCUMENT_CHARACTERS}",
            name="ck_code_snapshots_content_length",
        ),

        # Validate SHA-256 checksum format.

        CheckConstraint(
            "checksum ~ '^[0-9a-f]{64}$'",
            name="ck_code_snapshots_checksum",
        ),

        # Database indexes.

        Index(
            "ix_code_snapshots_document_created_at",
            "document_id",
            "created_at",
        ),

        Index(
            "ix_code_snapshots_created_by",
            "created_by",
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
    # Document Relationship
    # ======================================

    document_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey(
            "code_documents.id",
            ondelete="CASCADE",
        ),
        nullable=False,
    )

    # ======================================
    # Snapshot Type
    # ======================================

    snapshot_type: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default=DocumentSnapshotType.AUTOMATIC.value,
        server_default=text("'automatic'"),
    )

    # ======================================
    # Document Version Information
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
    )

    sequence: Mapped[int] = mapped_column(
        BigInteger,
        nullable=False,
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
    # Complete CRDT Document State
    # ======================================

    crdt_state: Mapped[bytes] = mapped_column(
        LargeBinary,
        nullable=False,
    )

    # ======================================
    # CRDT State Vector
    # ======================================

    state_vector: Mapped[bytes] = mapped_column(
        LargeBinary,
        nullable=False,
    )

    update_format: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default=COLLABORATION_UPDATE_FORMAT,
        server_default=text("'yjs-v1'"),
    )

    # ======================================
    # Snapshot Integrity Checksum
    # ======================================

    checksum: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
    )

    # ======================================
    # Snapshot Creator
    # ======================================

    created_by: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey(
            "users.id",
            ondelete="SET NULL",
        ),
        nullable=True,
    )

    # ======================================
    # Snapshot Timestamp
    # ======================================

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    # ======================================
    # ORM Relationships
    # ======================================

    document = relationship(
        "CodeDocument",
        foreign_keys=[document_id],
        lazy="raise",
    )

    creator = relationship(
        "User",
        foreign_keys=[created_by],
        lazy="raise",
    )

    # ======================================
    # Snapshot Status Properties
    # ======================================

    @property
    def is_initial(self) -> bool:

        return (
            self.snapshot_type
            == DocumentSnapshotType.INITIAL.value
        )

    @property
    def is_automatic(self) -> bool:

        return (
            self.snapshot_type
            == DocumentSnapshotType.AUTOMATIC.value
        )

    @property
    def is_manual(self) -> bool:

        return (
            self.snapshot_type
            == DocumentSnapshotType.MANUAL.value
        )

    @property
    def is_recovery(self) -> bool:

        return (
            self.snapshot_type
            == DocumentSnapshotType.RECOVERY.value
        )

    @property
    def is_final(self) -> bool:

        return (
            self.snapshot_type
            == DocumentSnapshotType.FINAL.value
        )

    # ======================================
    # Snapshot Statistics
    # ======================================

    @property
    def character_count(self) -> int:

        return len(
            self.content or "",
        )

    @property
    def line_count(self) -> int:

        return (
            (self.content or "").count("\n") + 1
        )

    @property
    def content_size_bytes(self) -> int:

        return len(
            (self.content or "").encode("utf-8"),
        )

    @property
    def crdt_state_size_bytes(self) -> int:

        return len(
            self.crdt_state or b"",
        )

    @property
    def state_vector_size_bytes(self) -> int:

        return len(
            self.state_vector or b"",
        )

    @property
    def total_size_bytes(self) -> int:

        return (
            self.content_size_bytes
            + self.crdt_state_size_bytes
            + self.state_vector_size_bytes
        )

    # ======================================
    # Model Representation
    # ======================================

    def __repr__(self) -> str:

        return (
            f"<CodeSnapshot("
            f"id={self.id}, "
            f"document_id={self.document_id}, "
            f"type={self.snapshot_type}, "
            f"sequence={self.sequence}, "
            f"revision={self.revision}"
            f")>"
        )