
from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    LargeBinary,
    String,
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
    DocumentUpdateSource,
    COLLABORATION_UPDATE_FORMAT,
    COLLABORATION_MAX_UPDATE_SIZE_BYTES,
)


# ==========================================
# Collaborative Code Update Model
# ==========================================

class CodeUpdate(Base):

    __tablename__ = "code_updates"

    __table_args__ = (

        # Each update has a unique sequence
        # within its document.

        UniqueConstraint(
            "document_id",
            "sequence",
            name="uq_code_updates_document_sequence",
        ),

        # Prevent duplicate client updates
        # during retries and reconnections.

        UniqueConstraint(
            "document_id",
            "client_update_id",
            name="uq_code_updates_client_update",
        ),

        # Validate update sequence.

        CheckConstraint(
            "sequence >= 1",
            name="ck_code_updates_sequence",
        ),

        # Validate update source.

        CheckConstraint(
            "source IN ('client', 'server', 'recovery')",
            name="ck_code_updates_source",
        ),

        # Validate CRDT update format.

        CheckConstraint(
            "update_format = 'yjs-v1'",
            name="ck_code_updates_format",
        ),

        # Validate binary update size.

        CheckConstraint(
            f"octet_length(update_data) > 0 "
            f"AND octet_length(update_data) <= "
            f"{COLLABORATION_MAX_UPDATE_SIZE_BYTES}",
            name="ck_code_updates_data_size",
        ),

        # Validate SHA-256 checksum format.

        CheckConstraint(
            "checksum ~ '^[0-9a-f]{64}$'",
            name="ck_code_updates_checksum",
        ),

        # Database indexes.

        Index(
            "ix_code_updates_document_created_at",
            "document_id",
            "created_at",
        ),

        Index(
            "ix_code_updates_actor_id",
            "actor_id",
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
    # Update Sequence
    # ======================================

    sequence: Mapped[int] = mapped_column(
        BigInteger,
        nullable=False,
    )

    # ======================================
    # Client Update Identifier
    # ======================================

    client_update_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        nullable=False,
    )

    # ======================================
    # Participant Information
    # ======================================

    actor_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey(
            "users.id",
            ondelete="SET NULL",
        ),
        nullable=True,
    )

    connection_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        nullable=True,
    )

    # ======================================
    # Update Source
    # ======================================

    source: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default=DocumentUpdateSource.CLIENT.value,
        server_default=text("'client'"),
    )

    # ======================================
    # Binary CRDT Update
    # ======================================

    update_data: Mapped[bytes] = mapped_column(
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
    # Update Integrity Checksum
    # ======================================

    checksum: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
    )

    # ======================================
    # Update Timestamp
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

    actor = relationship(
        "User",
        foreign_keys=[actor_id],
        lazy="raise",
    )

    # ======================================
    # Update Properties
    # ======================================

    @property
    def size_bytes(self) -> int:

        return len(
            self.update_data or b"",
        )

    @property
    def is_client_update(self) -> bool:

        return (
            self.source
            == DocumentUpdateSource.CLIENT.value
        )

    @property
    def is_server_update(self) -> bool:

        return (
            self.source
            == DocumentUpdateSource.SERVER.value
        )

    @property
    def is_recovery_update(self) -> bool:

        return (
            self.source
            == DocumentUpdateSource.RECOVERY.value
        )

    # ======================================
    # Model Representation
    # ======================================

    def __repr__(self) -> str:

        return (
            f"<CodeUpdate("
            f"id={self.id}, "
            f"document_id={self.document_id}, "
            f"sequence={self.sequence}, "
            f"source={self.source}"
            f")>"
        )