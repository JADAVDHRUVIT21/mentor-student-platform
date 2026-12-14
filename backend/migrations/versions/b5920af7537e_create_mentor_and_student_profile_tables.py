
"""create mentor and student profile tables

Revision ID: b5920af7537e
Revises: c7e87749fe9a
Create Date: 2026-12-13 12:53:17.449527

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# ==========================================
# Alembic Revision Identifiers
# ==========================================

revision: str = "b5920af7537e"

down_revision: Union[str, Sequence[str], None] = "c7e87749fe9a"

branch_labels: Union[str, Sequence[str], None] = None

depends_on: Union[str, Sequence[str], None] = None


# ==========================================
# Upgrade Database Schema
# ==========================================

def upgrade() -> None:
    """Create and secure mentor and student profile tables."""

    # ======================================
    # Create Mentor Profiles Table
    # ======================================

    op.create_table(
        "mentor_profiles",

        sa.Column(
            "id",
            sa.UUID(),
            nullable=False,
        ),

        sa.Column(
            "user_id",
            sa.UUID(),
            nullable=False,
        ),

        sa.Column(
            "headline",
            sa.String(length=150),
            nullable=True,
        ),

        sa.Column(
            "specialization",
            sa.String(length=120),
            nullable=True,
        ),

        sa.Column(
            "skills",
            postgresql.ARRAY(sa.String(length=80)),
            server_default=sa.text("'{}'"),
            nullable=False,
        ),

        sa.Column(
            "experience_years",
            sa.Integer(),
            server_default=sa.text("0"),
            nullable=False,
        ),

        sa.Column(
            "company",
            sa.String(length=150),
            nullable=True,
        ),

        sa.Column(
            "job_title",
            sa.String(length=150),
            nullable=True,
        ),

        sa.Column(
            "github_url",
            sa.Text(),
            nullable=True,
        ),

        sa.Column(
            "linkedin_url",
            sa.Text(),
            nullable=True,
        ),

        sa.Column(
            "portfolio_url",
            sa.Text(),
            nullable=True,
        ),

        sa.Column(
            "is_available",
            sa.Boolean(),
            server_default=sa.text("false"),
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

        # ==================================
        # Mentor Profile Constraints
        # ==================================

        sa.CheckConstraint(
            "experience_years >= 0 AND experience_years <= 70",
            name=op.f(
                "ck_mentor_profiles_valid_experience_years"
            ),
        ),

        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f(
                "fk_mentor_profiles_user_id_users"
            ),
            ondelete="CASCADE",
        ),

        sa.PrimaryKeyConstraint(
            "id",
            name=op.f("pk_mentor_profiles"),
        ),

        sa.UniqueConstraint(
            "user_id",
            name=op.f("uq_mentor_profiles_user_id"),
        ),
    )

    # ======================================
    # Mentor Profile Indexes
    # ======================================

    op.create_index(
        "ix_mentor_profiles_skills_gin",
        "mentor_profiles",
        ["skills"],
        unique=False,
        postgresql_using="gin",
    )

    op.create_index(
        "ix_mentor_profiles_specialization_available",
        "mentor_profiles",
        ["specialization", "is_available"],
        unique=False,
    )

    # ======================================
    # Mentor Profile Database Security
    # ======================================

    op.execute(
        """
        ALTER TABLE public.mentor_profiles
        ENABLE ROW LEVEL SECURITY;
        """
    )

    op.execute(
        """
        REVOKE ALL PRIVILEGES
        ON TABLE public.mentor_profiles
        FROM anon, authenticated, PUBLIC;
        """
    )

    # ======================================
    # Create Student Profiles Table
    # ======================================

    op.create_table(
        "student_profiles",

        sa.Column(
            "id",
            sa.UUID(),
            nullable=False,
        ),

        sa.Column(
            "user_id",
            sa.UUID(),
            nullable=False,
        ),

        sa.Column(
            "education_level",
            sa.String(length=100),
            nullable=True,
        ),

        sa.Column(
            "institution",
            sa.String(length=150),
            nullable=True,
        ),

        sa.Column(
            "field_of_study",
            sa.String(length=150),
            nullable=True,
        ),

        sa.Column(
            "skills",
            postgresql.ARRAY(sa.String(length=80)),
            server_default=sa.text("'{}'"),
            nullable=False,
        ),

        sa.Column(
            "learning_goals",
            sa.Text(),
            nullable=True,
        ),

        sa.Column(
            "interests",
            postgresql.ARRAY(sa.String(length=80)),
            server_default=sa.text("'{}'"),
            nullable=False,
        ),

        sa.Column(
            "github_url",
            sa.Text(),
            nullable=True,
        ),

        sa.Column(
            "linkedin_url",
            sa.Text(),
            nullable=True,
        ),

        sa.Column(
            "portfolio_url",
            sa.Text(),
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

        # ==================================
        # Student Profile Constraints
        # ==================================

        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f(
                "fk_student_profiles_user_id_users"
            ),
            ondelete="CASCADE",
        ),

        sa.PrimaryKeyConstraint(
            "id",
            name=op.f("pk_student_profiles"),
        ),

        sa.UniqueConstraint(
            "user_id",
            name=op.f("uq_student_profiles_user_id"),
        ),
    )

    # ======================================
    # Student Profile Indexes
    # ======================================

    op.create_index(
        "ix_student_profiles_interests_gin",
        "student_profiles",
        ["interests"],
        unique=False,
        postgresql_using="gin",
    )

    op.create_index(
        "ix_student_profiles_skills_gin",
        "student_profiles",
        ["skills"],
        unique=False,
        postgresql_using="gin",
    )

    # ======================================
    # Student Profile Database Security
    # ======================================

    op.execute(
        """
        ALTER TABLE public.student_profiles
        ENABLE ROW LEVEL SECURITY;
        """
    )

    op.execute(
        """
        REVOKE ALL PRIVILEGES
        ON TABLE public.student_profiles
        FROM anon, authenticated, PUBLIC;
        """
    )


# ==========================================
# Downgrade Database Schema
# ==========================================

def downgrade() -> None:
    """Remove mentor and student profile tables."""

    # ======================================
    # Remove Student Profile Indexes
    # ======================================

    op.drop_index(
        "ix_student_profiles_skills_gin",
        table_name="student_profiles",
        postgresql_using="gin",
    )

    op.drop_index(
        "ix_student_profiles_interests_gin",
        table_name="student_profiles",
        postgresql_using="gin",
    )

    # ======================================
    # Remove Student Profiles Table
    # ======================================

    op.drop_table("student_profiles")

    # ======================================
    # Remove Mentor Profile Indexes
    # ======================================

    op.drop_index(
        "ix_mentor_profiles_specialization_available",
        table_name="mentor_profiles",
    )

    op.drop_index(
        "ix_mentor_profiles_skills_gin",
        table_name="mentor_profiles",
        postgresql_using="gin",
    )

    # ======================================
    # Remove Mentor Profiles Table
    # ======================================

    op.drop_table("mentor_profiles")