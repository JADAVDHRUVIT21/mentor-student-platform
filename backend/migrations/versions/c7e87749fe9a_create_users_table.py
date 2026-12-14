
"""create users table

Revision ID: c7e87749fe9a
Revises:
Create Date: 2026-12-13 11:26:27.967961

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# Revision identifiers, used by Alembic.
revision: str = "c7e87749fe9a"

down_revision: Union[str, Sequence[str], None] = None

branch_labels: Union[str, Sequence[str], None] = None

depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""

    # Create users table
    op.create_table(
        "users",

        sa.Column(
            "id",
            sa.UUID(),
            nullable=False,
        ),

        sa.Column(
            "full_name",
            sa.String(length=120),
            nullable=False,
        ),

        sa.Column(
            "email",
            sa.String(length=255),
            nullable=False,
        ),

        sa.Column(
            "role",
            sa.String(length=20),
            server_default=sa.text("'student'"),
            nullable=False,
        ),

        sa.Column(
            "avatar_url",
            sa.Text(),
            nullable=True,
        ),

        sa.Column(
            "bio",
            sa.Text(),
            nullable=True,
        ),

        sa.Column(
            "is_active",
            sa.Boolean(),
            server_default=sa.text("true"),
            nullable=False,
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

        # Allow only mentor and student roles
        sa.CheckConstraint(
            "role IN ('mentor', 'student')",
            name=op.f("ck_users_valid_role"),
        ),

        # Primary key
        sa.PrimaryKeyConstraint(
            "id",
            name=op.f("pk_users"),
        ),

        # Unique email address
        sa.UniqueConstraint(
            "email",
            name=op.f("uq_users_email"),
        ),

        schema="public",
    )

    # Create role index
    op.create_index(
        op.f("ix_users_role"),
        "users",
        ["role"],
        unique=False,
        schema="public",
    )

    # Enable Row Level Security (RLS)
    op.execute(
        "ALTER TABLE public.users "
        "ENABLE ROW LEVEL SECURITY"
    )

    # Restrict direct access through Supabase API roles
    op.execute(
        "REVOKE ALL ON TABLE public.users "
        "FROM anon, authenticated"
    )


def downgrade() -> None:
    """Downgrade schema."""

    # Remove role index
    op.drop_index(
        op.f("ix_users_role"),
        table_name="users",
        schema="public",
    )

    # Remove users table
    op.drop_table(
        "users",
        schema="public",
    )