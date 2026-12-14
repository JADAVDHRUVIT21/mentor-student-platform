
"""add collaborative code editor tables

Revision ID: c3a89675fa78
Revises: 51b83b149a32
Create Date: 2026-12-14 10:09:19.850928

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# ==========================================
# Migration Revision Configuration
# ==========================================

revision: str = "c3a89675fa78"

down_revision: Union[str, Sequence[str], None] = (
    "51b83b149a32"
)

branch_labels: Union[str, Sequence[str], None] = None

depends_on: Union[str, Sequence[str], None] = None


# ==========================================
# Upgrade Database Schema
# ==========================================

def upgrade() -> None:

    # ======================================
    # Create Code Documents Table
    # ======================================

    op.create_table(
        "code_documents",

        sa.Column(
            "id",
            sa.UUID(),
            nullable=False,
        ),

        sa.Column(
            "session_id",
            sa.UUID(),
            nullable=False,
        ),

        sa.Column(
            "file_name",
            sa.String(length=100),
            nullable=False,
        ),

        sa.Column(
            "programming_language",
            sa.String(length=20),
            nullable=False,
        ),

        sa.Column(
            "status",
            sa.String(length=20),
            server_default=sa.text("'active'"),
            nullable=False,
        ),

        sa.Column(
            "content",
            sa.Text(),
            server_default=sa.text("''"),
            nullable=False,
        ),

        sa.Column(
            "crdt_state",
            sa.LargeBinary(),
            nullable=True,
        ),

        sa.Column(
            "state_vector",
            sa.LargeBinary(),
            nullable=True,
        ),

        sa.Column(
            "update_format",
            sa.String(length=20),
            server_default=sa.text("'yjs-v1'"),
            nullable=False,
        ),

        sa.Column(
            "version",
            sa.Integer(),
            server_default=sa.text("1"),
            nullable=False,
        ),

        sa.Column(
            "revision",
            sa.BigInteger(),
            server_default=sa.text("0"),
            nullable=False,
        ),

        sa.Column(
            "last_update_sequence",
            sa.BigInteger(),
            server_default=sa.text("0"),
            nullable=False,
        ),

        sa.Column(
            "snapshot_sequence",
            sa.BigInteger(),
            server_default=sa.text("0"),
            nullable=False,
        ),

        sa.Column(
            "created_by",
            sa.UUID(),
            nullable=True,
        ),

        sa.Column(
            "last_edited_by",
            sa.UUID(),
            nullable=True,
        ),

        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),

        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),

        sa.Column(
            "last_saved_at",
            sa.DateTime(timezone=True),
            nullable=True,
        ),

        sa.Column(
            "last_snapshot_at",
            sa.DateTime(timezone=True),
            nullable=True,
        ),

        sa.Column(
            "locked_at",
            sa.DateTime(timezone=True),
            nullable=True,
        ),

        sa.Column(
            "archived_at",
            sa.DateTime(timezone=True),
            nullable=True,
        ),

        # ==================================
        # Document Check Constraints
        # ==================================

        sa.CheckConstraint(
            "(status = 'archived' AND archived_at IS NOT NULL) "
            "OR "
            "(status != 'archived' AND archived_at IS NULL)",
            name=op.f(
                "ck_code_documents_ck_code_documents_archive_status"
            ),
        ),

        sa.CheckConstraint(
            "programming_language IN ('python', 'javascript')",
            name=op.f(
                "ck_code_documents_ck_code_documents_language"
            ),
        ),

        sa.CheckConstraint(
            "status IN ('active', 'locked', 'archived')",
            name=op.f(
                "ck_code_documents_ck_code_documents_status"
            ),
        ),

        sa.CheckConstraint(
            "update_format = 'yjs-v1'",
            name=op.f(
                "ck_code_documents_ck_code_documents_update_format"
            ),
        ),

        sa.CheckConstraint(
            "char_length(content) <= 100000",
            name=op.f(
                "ck_code_documents_ck_code_documents_content_length"
            ),
        ),

        sa.CheckConstraint(
            "char_length(trim(file_name)) > 0",
            name=op.f(
                "ck_code_documents_ck_code_documents_file_name"
            ),
        ),

        sa.CheckConstraint(
            "crdt_state IS NULL OR "
            "octet_length(crdt_state) <= 2097152",
            name=op.f(
                "ck_code_documents_ck_code_documents_crdt_state_size"
            ),
        ),

        sa.CheckConstraint(
            "last_update_sequence >= 0",
            name=op.f(
                "ck_code_documents_ck_code_documents_update_sequence"
            ),
        ),

        sa.CheckConstraint(
            "octet_length(content) <= 131072",
            name=op.f(
                "ck_code_documents_ck_code_documents_content_size"
            ),
        ),

        sa.CheckConstraint(
            "revision >= 0",
            name=op.f(
                "ck_code_documents_ck_code_documents_revision"
            ),
        ),

        sa.CheckConstraint(
            "snapshot_sequence >= 0 AND "
            "snapshot_sequence <= last_update_sequence",
            name=op.f(
                "ck_code_documents_ck_code_documents_snapshot_sequence"
            ),
        ),

        sa.CheckConstraint(
            "version >= 1",
            name=op.f(
                "ck_code_documents_ck_code_documents_version"
            ),
        ),

        # ==================================
        # Document Foreign Keys
        # ==================================

        sa.ForeignKeyConstraint(
            ["created_by"],
            ["users.id"],
            name=op.f(
                "fk_code_documents_created_by_users"
            ),
            ondelete="SET NULL",
        ),

        sa.ForeignKeyConstraint(
            ["last_edited_by"],
            ["users.id"],
            name=op.f(
                "fk_code_documents_last_edited_by_users"
            ),
            ondelete="SET NULL",
        ),

        sa.ForeignKeyConstraint(
            ["session_id"],
            ["sessions.id"],
            name=op.f(
                "fk_code_documents_session_id_sessions"
            ),
            ondelete="CASCADE",
        ),

        sa.PrimaryKeyConstraint(
            "id",
            name=op.f("pk_code_documents"),
        ),

        sa.UniqueConstraint(
            "session_id",
            name="uq_code_documents_session_id",
        ),
    )

    # ======================================
    # Create Code Snapshots Table
    # ======================================

    op.create_table(
        "code_snapshots",

        sa.Column(
            "id",
            sa.UUID(),
            nullable=False,
        ),

        sa.Column(
            "document_id",
            sa.UUID(),
            nullable=False,
        ),

        sa.Column(
            "snapshot_type",
            sa.String(length=20),
            server_default=sa.text("'automatic'"),
            nullable=False,
        ),

        sa.Column(
            "version",
            sa.Integer(),
            server_default=sa.text("1"),
            nullable=False,
        ),

        sa.Column(
            "revision",
            sa.BigInteger(),
            nullable=False,
        ),

        sa.Column(
            "sequence",
            sa.BigInteger(),
            nullable=False,
        ),

        sa.Column(
            "content",
            sa.Text(),
            server_default=sa.text("''"),
            nullable=False,
        ),

        sa.Column(
            "crdt_state",
            sa.LargeBinary(),
            nullable=False,
        ),

        sa.Column(
            "state_vector",
            sa.LargeBinary(),
            nullable=False,
        ),

        sa.Column(
            "update_format",
            sa.String(length=20),
            server_default=sa.text("'yjs-v1'"),
            nullable=False,
        ),

        sa.Column(
            "checksum",
            sa.String(length=64),
            nullable=False,
        ),

        sa.Column(
            "created_by",
            sa.UUID(),
            nullable=True,
        ),

        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),

        # ==================================
        # Snapshot Check Constraints
        # ==================================

        sa.CheckConstraint(
            "checksum ~ '^[0-9a-f]{64}$'",
            name=op.f(
                "ck_code_snapshots_ck_code_snapshots_checksum"
            ),
        ),

        sa.CheckConstraint(
            "snapshot_type IN ("
            "'initial', 'automatic', 'manual', "
            "'recovery', 'final'"
            ")",
            name=op.f(
                "ck_code_snapshots_ck_code_snapshots_type"
            ),
        ),

        sa.CheckConstraint(
            "update_format = 'yjs-v1'",
            name=op.f(
                "ck_code_snapshots_ck_code_snapshots_format"
            ),
        ),

        sa.CheckConstraint(
            "char_length(content) <= 100000",
            name=op.f(
                "ck_code_snapshots_ck_code_snapshots_content_length"
            ),
        ),

        sa.CheckConstraint(
            "octet_length(content) <= 131072",
            name=op.f(
                "ck_code_snapshots_ck_code_snapshots_content_size"
            ),
        ),

        sa.CheckConstraint(
            "octet_length(crdt_state) > 0 AND "
            "octet_length(crdt_state) <= 2097152",
            name=op.f(
                "ck_code_snapshots_ck_code_snapshots_state_size"
            ),
        ),

        sa.CheckConstraint(
            "octet_length(state_vector) > 0 AND "
            "octet_length(state_vector) <= 16384",
            name=op.f(
                "ck_code_snapshots_ck_code_snapshots_vector_size"
            ),
        ),

        sa.CheckConstraint(
            "revision >= 0",
            name=op.f(
                "ck_code_snapshots_ck_code_snapshots_revision"
            ),
        ),

        sa.CheckConstraint(
            "sequence >= 0",
            name=op.f(
                "ck_code_snapshots_ck_code_snapshots_sequence"
            ),
        ),

        sa.CheckConstraint(
            "version >= 1",
            name=op.f(
                "ck_code_snapshots_ck_code_snapshots_version"
            ),
        ),

        # ==================================
        # Snapshot Foreign Keys
        # ==================================

        sa.ForeignKeyConstraint(
            ["created_by"],
            ["users.id"],
            name=op.f(
                "fk_code_snapshots_created_by_users"
            ),
            ondelete="SET NULL",
        ),

        sa.ForeignKeyConstraint(
            ["document_id"],
            ["code_documents.id"],
            name=op.f(
                "fk_code_snapshots_document_id_code_documents"
            ),
            ondelete="CASCADE",
        ),

        sa.PrimaryKeyConstraint(
            "id",
            name=op.f("pk_code_snapshots"),
        ),

        sa.UniqueConstraint(
            "document_id",
            "sequence",
            "snapshot_type",
            name="uq_code_snapshots_document_sequence_type",
        ),
    )

    # ======================================
    # Create Snapshot Indexes
    # ======================================

    op.create_index(
        "ix_code_snapshots_created_by",
        "code_snapshots",
        ["created_by"],
        unique=False,
    )

    op.create_index(
        "ix_code_snapshots_document_created_at",
        "code_snapshots",
        ["document_id", "created_at"],
        unique=False,
    )

    # ======================================
    # Create Code Updates Table
    # ======================================

    op.create_table(
        "code_updates",

        sa.Column(
            "id",
            sa.UUID(),
            nullable=False,
        ),

        sa.Column(
            "document_id",
            sa.UUID(),
            nullable=False,
        ),

        sa.Column(
            "sequence",
            sa.BigInteger(),
            nullable=False,
        ),

        sa.Column(
            "client_update_id",
            sa.UUID(),
            nullable=False,
        ),

        sa.Column(
            "actor_id",
            sa.UUID(),
            nullable=True,
        ),

        sa.Column(
            "connection_id",
            sa.UUID(),
            nullable=True,
        ),

        sa.Column(
            "source",
            sa.String(length=20),
            server_default=sa.text("'client'"),
            nullable=False,
        ),

        sa.Column(
            "update_data",
            sa.LargeBinary(),
            nullable=False,
        ),

        sa.Column(
            "update_format",
            sa.String(length=20),
            server_default=sa.text("'yjs-v1'"),
            nullable=False,
        ),

        sa.Column(
            "checksum",
            sa.String(length=64),
            nullable=False,
        ),

        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),

        # ==================================
        # Update Check Constraints
        # ==================================

        sa.CheckConstraint(
            "checksum ~ '^[0-9a-f]{64}$'",
            name=op.f(
                "ck_code_updates_ck_code_updates_checksum"
            ),
        ),

        sa.CheckConstraint(
            "source IN ('client', 'server', 'recovery')",
            name=op.f(
                "ck_code_updates_ck_code_updates_source"
            ),
        ),

        sa.CheckConstraint(
            "update_format = 'yjs-v1'",
            name=op.f(
                "ck_code_updates_ck_code_updates_format"
            ),
        ),

        sa.CheckConstraint(
            "octet_length(update_data) > 0 AND "
            "octet_length(update_data) <= 131072",
            name=op.f(
                "ck_code_updates_ck_code_updates_data_size"
            ),
        ),

        sa.CheckConstraint(
            "sequence >= 1",
            name=op.f(
                "ck_code_updates_ck_code_updates_sequence"
            ),
        ),

        # ==================================
        # Update Foreign Keys
        # ==================================

        sa.ForeignKeyConstraint(
            ["actor_id"],
            ["users.id"],
            name=op.f(
                "fk_code_updates_actor_id_users"
            ),
            ondelete="SET NULL",
        ),

        sa.ForeignKeyConstraint(
            ["document_id"],
            ["code_documents.id"],
            name=op.f(
                "fk_code_updates_document_id_code_documents"
            ),
            ondelete="CASCADE",
        ),

        sa.PrimaryKeyConstraint(
            "id",
            name=op.f("pk_code_updates"),
        ),

        sa.UniqueConstraint(
            "document_id",
            "client_update_id",
            name="uq_code_updates_client_update",
        ),

        sa.UniqueConstraint(
            "document_id",
            "sequence",
            name="uq_code_updates_document_sequence",
        ),
    )

    # ======================================
    # Create Update Indexes
    # ======================================

    op.create_index(
        "ix_code_updates_actor_id",
        "code_updates",
        ["actor_id"],
        unique=False,
    )

    op.create_index(
        "ix_code_updates_document_created_at",
        "code_updates",
        ["document_id", "created_at"],
        unique=False,
    )

    # ======================================
    # Enable Row Level Security
    # ======================================

    op.execute(
        """
        ALTER TABLE public.code_documents
        ENABLE ROW LEVEL SECURITY;
        """
    )

    op.execute(
        """
        ALTER TABLE public.code_snapshots
        ENABLE ROW LEVEL SECURITY;
        """
    )

    op.execute(
        """
        ALTER TABLE public.code_updates
        ENABLE ROW LEVEL SECURITY;
        """
    )

    # ======================================
    # Revoke Direct Client Access
    # ======================================

    op.execute(
        """
        REVOKE ALL PRIVILEGES
        ON TABLE public.code_documents
        FROM anon, authenticated, PUBLIC;
        """
    )

    op.execute(
        """
        REVOKE ALL PRIVILEGES
        ON TABLE public.code_snapshots
        FROM anon, authenticated, PUBLIC;
        """
    )

    op.execute(
        """
        REVOKE ALL PRIVILEGES
        ON TABLE public.code_updates
        FROM anon, authenticated, PUBLIC;
        """
    )


# ==========================================
# Downgrade Database Schema
# ==========================================

def downgrade() -> None:

    # ======================================
    # Remove Code Update Indexes and Table
    # ======================================

    op.drop_index(
        "ix_code_updates_document_created_at",
        table_name="code_updates",
    )

    op.drop_index(
        "ix_code_updates_actor_id",
        table_name="code_updates",
    )

    op.drop_table("code_updates")

    # ======================================
    # Remove Snapshot Indexes and Table
    # ======================================

    op.drop_index(
        "ix_code_snapshots_document_created_at",
        table_name="code_snapshots",
    )

    op.drop_index(
        "ix_code_snapshots_created_by",
        table_name="code_snapshots",
    )

    op.drop_table("code_snapshots")

    # ======================================
    # Remove Code Documents Table
    # ======================================

    op.drop_table("code_documents")