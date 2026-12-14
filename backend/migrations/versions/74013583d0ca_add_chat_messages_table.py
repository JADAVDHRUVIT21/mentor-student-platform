
"""add_chat_messages_table

Revision ID: 74013583d0ca
Revises: c3a89675fa78
Create Date: 2026-12-14 11:05:21.049422

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# ==========================================
# Alembic Revision Identifiers
# ==========================================

revision: str = "74013583d0ca"

down_revision: Union[str, Sequence[str], None] = "c3a89675fa78"

branch_labels: Union[str, Sequence[str], None] = None

depends_on: Union[str, Sequence[str], None] = None


# ==========================================
# Upgrade Database Schema
# ==========================================

def upgrade() -> None:
    """Create the persistent chat messages table."""

    # ======================================
    # Create Chat Messages Table
    # ======================================

    op.create_table(

        "chat_messages",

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
            "sender_id",
            sa.UUID(),
            nullable=True,
        ),

        sa.Column(
            "sender_name",
            sa.String(length=255),
            nullable=True,
        ),

        sa.Column(
            "sender_role",
            sa.String(length=20),
            nullable=True,
        ),

        sa.Column(
            "client_message_id",
            sa.UUID(),
            nullable=True,
        ),

        sa.Column(
            "sequence",
            sa.BigInteger(),
            nullable=False,
        ),

        sa.Column(
            "message_type",
            sa.String(length=20),
            nullable=False,
        ),

        sa.Column(
            "source",
            sa.String(length=20),
            nullable=False,
        ),

        sa.Column(
            "content",
            sa.Text(),
            nullable=False,
        ),

        sa.Column(
            "programming_language",
            sa.String(length=20),
            nullable=True,
        ),

        sa.Column(
            "system_event_type",
            sa.String(length=50),
            nullable=True,
        ),

        sa.Column(
            "system_event_key",
            sa.String(length=255),
            nullable=True,
        ),

        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),

        # ==================================
        # Programming Language Validation
        # ==================================

        sa.CheckConstraint(
            "("
            "message_type = 'code' "
            "AND programming_language IS NOT NULL "
            "AND programming_language IN "
            "('python', 'javascript')"
            ") OR ("
            "message_type != 'code' "
            "AND programming_language IS NULL"
            ")",
            name=op.f(
                "ck_chat_messages_ck_chat_messages_language"
            ),
        ),

        # ==================================
        # Client and Server Message Fields
        # ==================================

        sa.CheckConstraint(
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
            name=op.f(
                "ck_chat_messages_ck_chat_messages_source_fields"
            ),
        ),

        # ==================================
        # Non-Empty Message Validation
        # ==================================

        sa.CheckConstraint(
            "content ~ '[^[:space:]]'",
            name=op.f(
                "ck_chat_messages_ck_chat_messages_content_not_empty"
            ),
        ),

        # ==================================
        # Code Snippet Line Validation
        # ==================================

        sa.CheckConstraint(
            "message_type != 'code' OR "
            "("
            "char_length(content) - "
            "char_length(replace(content, chr(10), '')) + 1"
            ") <= 1000",
            name=op.f(
                "ck_chat_messages_ck_chat_messages_code_lines"
            ),
        ),

        # ==================================
        # Code Snippet Length Validation
        # ==================================

        sa.CheckConstraint(
            "message_type != 'code' OR "
            "char_length(content) <= 20000",
            name=op.f(
                "ck_chat_messages_ck_chat_messages_code_length"
            ),
        ),

        # ==================================
        # Code Snippet Byte Size Validation
        # ==================================

        sa.CheckConstraint(
            "message_type != 'code' OR "
            "octet_length(content) <= 81920",
            name=op.f(
                "ck_chat_messages_ck_chat_messages_code_size"
            ),
        ),

        # ==================================
        # System Message Length Validation
        # ==================================

        sa.CheckConstraint(
            "message_type != 'system' OR "
            "char_length(content) <= 1000",
            name=op.f(
                "ck_chat_messages_ck_chat_messages_system_length"
            ),
        ),

        # ==================================
        # Text Message Length Validation
        # ==================================

        sa.CheckConstraint(
            "message_type != 'text' OR "
            "char_length(content) <= 5000",
            name=op.f(
                "ck_chat_messages_ck_chat_messages_text_length"
            ),
        ),

        # ==================================
        # Text Message Byte Size Validation
        # ==================================

        sa.CheckConstraint(
            "message_type != 'text' OR "
            "octet_length(content) <= 20480",
            name=op.f(
                "ck_chat_messages_ck_chat_messages_text_size"
            ),
        ),

        # ==================================
        # Message Type Validation
        # ==================================

        sa.CheckConstraint(
            "message_type IN ('text', 'code', 'system')",
            name=op.f(
                "ck_chat_messages_ck_chat_messages_type"
            ),
        ),

        # ==================================
        # Sender Role Validation
        # ==================================

        sa.CheckConstraint(
            "sender_role IS NULL OR "
            "sender_role IN ('mentor', 'student')",
            name=op.f(
                "ck_chat_messages_ck_chat_messages_sender_role"
            ),
        ),

        # ==================================
        # Message Source Validation
        # ==================================

        sa.CheckConstraint(
            "source IN ('client', 'server')",
            name=op.f(
                "ck_chat_messages_ck_chat_messages_source"
            ),
        ),

        # ==================================
        # System Event Type Validation
        # ==================================

        sa.CheckConstraint(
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
            name=op.f(
                "ck_chat_messages_ck_chat_messages_system_event_type"
            ),
        ),

        # ==================================
        # Sender Name Validation
        # ==================================

        sa.CheckConstraint(
            "sender_name IS NULL OR "
            "char_length(trim(sender_name)) > 0",
            name=op.f(
                "ck_chat_messages_ck_chat_messages_sender_name"
            ),
        ),

        # ==================================
        # Message Sequence Validation
        # ==================================

        sa.CheckConstraint(
            "sequence >= 1",
            name=op.f(
                "ck_chat_messages_ck_chat_messages_sequence"
            ),
        ),

        # ==================================
        # System Event Key Validation
        # ==================================

        sa.CheckConstraint(
            "system_event_key IS NULL OR "
            "char_length(trim(system_event_key)) > 0",
            name=op.f(
                "ck_chat_messages_ck_chat_messages_system_event_key"
            ),
        ),

        # ==================================
        # Sender Foreign Key
        # ==================================

        sa.ForeignKeyConstraint(
            ["sender_id"],
            ["users.id"],
            name=op.f(
                "fk_chat_messages_sender_id_users"
            ),
            ondelete="RESTRICT",
        ),

        # ==================================
        # Session Foreign Key
        # ==================================

        sa.ForeignKeyConstraint(
            ["session_id"],
            ["sessions.id"],
            name=op.f(
                "fk_chat_messages_session_id_sessions"
            ),
            ondelete="CASCADE",
        ),

        # ==================================
        # Primary Key
        # ==================================

        sa.PrimaryKeyConstraint(
            "id",
            name=op.f("pk_chat_messages"),
        ),

        # ==================================
        # Client Message Duplicate Prevention
        # ==================================

        sa.UniqueConstraint(
            "session_id",
            "sender_id",
            "client_message_id",
            name="uq_chat_messages_client_message",
        ),

        # ==================================
        # Message Sequence Uniqueness
        # ==================================

        sa.UniqueConstraint(
            "session_id",
            "sequence",
            name="uq_chat_messages_session_sequence",
        ),

        # ==================================
        # System Event Duplicate Prevention
        # ==================================

        sa.UniqueConstraint(
            "session_id",
            "system_event_key",
            name="uq_chat_messages_system_event",
        ),
    )

    # ======================================
    # Create Database Indexes
    # ======================================

    op.create_index(
        "ix_chat_messages_sender_id",
        "chat_messages",
        ["sender_id"],
        unique=False,
    )

    op.create_index(
        "ix_chat_messages_session_created_at",
        "chat_messages",
        ["session_id", "created_at"],
        unique=False,
    )

    op.create_index(
        "ix_chat_messages_session_type_sequence",
        "chat_messages",
        ["session_id", "message_type", "sequence"],
        unique=False,
    )

    # ======================================
    # Enable Row Level Security
    # ======================================

    op.execute(
        """
        ALTER TABLE public.chat_messages
        ENABLE ROW LEVEL SECURITY;
        """
    )

    # ======================================
    # Restrict Direct Supabase Client Access
    # ======================================

    op.execute(
        """
        REVOKE ALL ON TABLE public.chat_messages
        FROM anon, authenticated, PUBLIC;
        """
    )


# ==========================================
# Downgrade Database Schema
# ==========================================

def downgrade() -> None:
    """Remove the persistent chat messages table."""

    # ======================================
    # Remove Database Indexes
    # ======================================

    op.drop_index(
        "ix_chat_messages_session_type_sequence",
        table_name="chat_messages",
    )

    op.drop_index(
        "ix_chat_messages_session_created_at",
        table_name="chat_messages",
    )

    op.drop_index(
        "ix_chat_messages_sender_id",
        table_name="chat_messages",
    )

    # ======================================
    # Remove Chat Messages Table
    # ======================================

    op.drop_table("chat_messages")