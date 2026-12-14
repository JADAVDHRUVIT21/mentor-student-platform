
"""create mentor availability sessions and session events tables

Revision ID: 51b83b149a32
Revises: b5920af7537e
Create Date: 2026-12-14 09:28:06.695043

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# ==========================================
# Revision identifiers
# ==========================================

revision: str = "51b83b149a32"

down_revision: Union[str, Sequence[str], None] = (
    "b5920af7537e"
)

branch_labels: Union[str, Sequence[str], None] = None

depends_on: Union[str, Sequence[str], None] = None


# ==========================================
# Upgrade Database Schema
# ==========================================

def upgrade() -> None:

    """Upgrade schema."""

    # ======================================
    # Enable PostgreSQL btree_gist Extension
    # ======================================

    op.execute(
        "CREATE EXTENSION IF NOT EXISTS btree_gist;"
    )

    # ======================================
    # Create Mentor Availability Table
    # ======================================

    op.create_table(

        "mentor_availability",

        sa.Column(
            "id",
            sa.UUID(),
            nullable=False,
        ),

        sa.Column(
            "mentor_id",
            sa.UUID(),
            nullable=False,
        ),

        sa.Column(
            "start_time",
            sa.DateTime(timezone=True),
            nullable=False,
        ),

        sa.Column(
            "end_time",
            sa.DateTime(timezone=True),
            nullable=False,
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

        # ==================================
        # Availability Check Constraints
        # ==================================

        sa.CheckConstraint(
            "end_time - start_time "
            "<= INTERVAL '120 minutes'",
            name=op.f(
                "ck_mentor_availability_valid_availability_max_duration"
            ),
        ),

        sa.CheckConstraint(
            "end_time - start_time "
            ">= INTERVAL '15 minutes'",
            name=op.f(
                "ck_mentor_availability_valid_availability_min_duration"
            ),
        ),

        sa.CheckConstraint(
            "end_time > start_time",
            name=op.f(
                "ck_mentor_availability_valid_availability_time_range"
            ),
        ),

        # ==================================
        # Availability Foreign Key
        # ==================================

        sa.ForeignKeyConstraint(
            ["mentor_id"],
            ["users.id"],
            name=op.f(
                "fk_mentor_availability_mentor_id_users"
            ),
            ondelete="CASCADE",
        ),

        # ==================================
        # Availability Primary Key
        # ==================================

        sa.PrimaryKeyConstraint(
            "id",
            name=op.f("pk_mentor_availability"),
        ),

    )

    # ======================================
    # Mentor Availability Indexes
    # ======================================

    op.create_index(
        "ix_mentor_availability_mentor_active_start",
        "mentor_availability",
        [
            "mentor_id",
            "is_active",
            "start_time",
        ],
        unique=False,
    )

    op.create_index(
        "ix_mentor_availability_start_end",
        "mentor_availability",
        [
            "start_time",
            "end_time",
        ],
        unique=False,
    )

    op.create_index(
        "uq_mentor_availability_active_slot",
        "mentor_availability",
        [
            "mentor_id",
            "start_time",
            "end_time",
        ],
        unique=True,
        postgresql_where=sa.text(
            "is_active = true"
        ),
    )

    # ======================================
    # Prevent Overlapping Mentor Availability
    # ======================================

    op.execute(
        """
        ALTER TABLE public.mentor_availability
        ADD CONSTRAINT ex_mentor_availability_overlap
        EXCLUDE USING gist (
            mentor_id WITH =,
            tstzrange(
                start_time,
                end_time,
                '[)'
            ) WITH &&
        )
        WHERE (is_active = true);
        """
    )

    # ======================================
    # Create Sessions Table
    # ======================================

    op.create_table(

        "sessions",

        sa.Column(
            "id",
            sa.UUID(),
            nullable=False,
        ),

        sa.Column(
            "mentor_id",
            sa.UUID(),
            nullable=False,
        ),

        sa.Column(
            "student_id",
            sa.UUID(),
            nullable=False,
        ),

        sa.Column(
            "availability_id",
            sa.UUID(),
            nullable=False,
        ),

        sa.Column(
            "title",
            sa.String(length=150),
            nullable=False,
        ),

        sa.Column(
            "description",
            sa.Text(),
            nullable=True,
        ),

        sa.Column(
            "programming_language",
            sa.String(length=30),
            server_default=sa.text("'python'"),
            nullable=False,
        ),

        sa.Column(
            "scheduled_start",
            sa.DateTime(timezone=True),
            nullable=False,
        ),

        sa.Column(
            "scheduled_end",
            sa.DateTime(timezone=True),
            nullable=False,
        ),

        sa.Column(
            "status",
            sa.String(length=20),
            server_default=sa.text("'pending'"),
            nullable=False,
        ),

        sa.Column(
            "actual_start",
            sa.DateTime(timezone=True),
            nullable=True,
        ),

        sa.Column(
            "actual_end",
            sa.DateTime(timezone=True),
            nullable=True,
        ),

        sa.Column(
            "cancelled_by",
            sa.UUID(),
            nullable=True,
        ),

        sa.Column(
            "cancellation_reason",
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
        # Session Check Constraints
        # ==================================

        sa.CheckConstraint(
            "programming_language IN "
            "('python', 'javascript')",
            name=op.f(
                "ck_sessions_valid_session_programming_language"
            ),
        ),

        sa.CheckConstraint(
            "scheduled_end - scheduled_start "
            "<= INTERVAL '120 minutes'",
            name=op.f(
                "ck_sessions_valid_session_max_duration"
            ),
        ),

        sa.CheckConstraint(
            "scheduled_end - scheduled_start "
            ">= INTERVAL '15 minutes'",
            name=op.f(
                "ck_sessions_valid_session_min_duration"
            ),
        ),

        sa.CheckConstraint(
            "status <> 'cancelled' "
            "OR cancelled_by IS NOT NULL",
            name=op.f(
                "ck_sessions_valid_session_cancellation_actor"
            ),
        ),

        sa.CheckConstraint(
            "status <> 'completed' "
            "OR actual_end IS NOT NULL",
            name=op.f(
                "ck_sessions_valid_session_actual_end"
            ),
        ),

        sa.CheckConstraint(
            "status IN ("
            "'pending', "
            "'confirmed', "
            "'in_progress', "
            "'completed', "
            "'rejected', "
            "'cancelled', "
            "'expired'"
            ")",
            name=op.f(
                "ck_sessions_valid_session_status"
            ),
        ),

        sa.CheckConstraint(
            "status NOT IN "
            "('in_progress', 'completed') "
            "OR actual_start IS NOT NULL",
            name=op.f(
                "ck_sessions_valid_session_actual_start"
            ),
        ),

        sa.CheckConstraint(
            "actual_end IS NULL OR "
            "(actual_start IS NOT NULL "
            "AND actual_end >= actual_start)",
            name=op.f(
                "ck_sessions_valid_session_actual_time_range"
            ),
        ),

        sa.CheckConstraint(
            "cancelled_by IS NULL "
            "OR cancelled_by = mentor_id "
            "OR cancelled_by = student_id",
            name=op.f(
                "ck_sessions_valid_session_cancelled_by"
            ),
        ),

        sa.CheckConstraint(
            "mentor_id <> student_id",
            name=op.f(
                "ck_sessions_valid_session_participants"
            ),
        ),

        sa.CheckConstraint(
            "scheduled_end > scheduled_start",
            name=op.f(
                "ck_sessions_valid_session_time_range"
            ),
        ),

        # ==================================
        # Session Foreign Keys
        # ==================================

        sa.ForeignKeyConstraint(
            ["availability_id"],
            ["mentor_availability.id"],
            name=op.f(
                "fk_sessions_availability_id_mentor_availability"
            ),
            ondelete="RESTRICT",
        ),

        sa.ForeignKeyConstraint(
            ["cancelled_by"],
            ["users.id"],
            name=op.f(
                "fk_sessions_cancelled_by_users"
            ),
            ondelete="RESTRICT",
        ),

        sa.ForeignKeyConstraint(
            ["mentor_id"],
            ["users.id"],
            name=op.f(
                "fk_sessions_mentor_id_users"
            ),
            ondelete="RESTRICT",
        ),

        sa.ForeignKeyConstraint(
            ["student_id"],
            ["users.id"],
            name=op.f(
                "fk_sessions_student_id_users"
            ),
            ondelete="RESTRICT",
        ),

        # ==================================
        # Session Primary Key
        # ==================================

        sa.PrimaryKeyConstraint(
            "id",
            name=op.f("pk_sessions"),
        ),

    )

    # ======================================
    # Session Indexes
    # ======================================

    op.create_index(
        "ix_sessions_availability_id",
        "sessions",
        ["availability_id"],
        unique=False,
    )

    op.create_index(
        "ix_sessions_mentor_status_start",
        "sessions",
        [
            "mentor_id",
            "status",
            "scheduled_start",
        ],
        unique=False,
    )

    op.create_index(
        "ix_sessions_status_scheduled_end",
        "sessions",
        [
            "status",
            "scheduled_end",
        ],
        unique=False,
    )

    op.create_index(
        "ix_sessions_status_scheduled_start",
        "sessions",
        [
            "status",
            "scheduled_start",
        ],
        unique=False,
    )

    op.create_index(
        "ix_sessions_student_status_start",
        "sessions",
        [
            "student_id",
            "status",
            "scheduled_start",
        ],
        unique=False,
    )

    op.create_index(
        "uq_sessions_active_availability",
        "sessions",
        ["availability_id"],
        unique=True,
        postgresql_where=sa.text(
            "status IN "
            "('pending', 'confirmed', 'in_progress')"
        ),
    )

    # ======================================
    # Prevent Mentor Double Booking
    # ======================================

    op.execute(
        """
        ALTER TABLE public.sessions
        ADD CONSTRAINT ex_sessions_mentor_overlap
        EXCLUDE USING gist (
            mentor_id WITH =,
            tstzrange(
                scheduled_start,
                scheduled_end,
                '[)'
            ) WITH &&
        )
        WHERE (
            status IN (
                'pending',
                'confirmed',
                'in_progress'
            )
        );
        """
    )

    # ======================================
    # Prevent Student Double Booking
    # ======================================

    op.execute(
        """
        ALTER TABLE public.sessions
        ADD CONSTRAINT ex_sessions_student_overlap
        EXCLUDE USING gist (
            student_id WITH =,
            tstzrange(
                scheduled_start,
                scheduled_end,
                '[)'
            ) WITH &&
        )
        WHERE (
            status IN (
                'pending',
                'confirmed',
                'in_progress'
            )
        );
        """
    )

    # ======================================
    # Create Session Events Table
    # ======================================

    op.create_table(

        "session_events",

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
            "actor_id",
            sa.UUID(),
            nullable=True,
        ),

        sa.Column(
            "event_type",
            sa.String(length=50),
            nullable=False,
        ),

        sa.Column(
            "previous_status",
            sa.String(length=20),
            nullable=True,
        ),

        sa.Column(
            "new_status",
            sa.String(length=20),
            nullable=True,
        ),

        sa.Column(
            "event_data",
            postgresql.JSONB(
                astext_type=sa.Text()
            ),
            server_default=sa.text("'{}'::jsonb"),
            nullable=False,
        ),

        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),

        # ==================================
        # Session Event Check Constraints
        # ==================================

        sa.CheckConstraint(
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
            name=op.f(
                "ck_session_events_valid_session_event_type"
            ),
        ),

        sa.CheckConstraint(
            "jsonb_typeof(event_data) = 'object'",
            name=op.f(
                "ck_session_events_valid_session_event_data"
            ),
        ),

        sa.CheckConstraint(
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
            name=op.f(
                "ck_session_events_valid_event_new_status"
            ),
        ),

        sa.CheckConstraint(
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
            name=op.f(
                "ck_session_events_valid_event_previous_status"
            ),
        ),

        # ==================================
        # Session Event Foreign Keys
        # ==================================

        sa.ForeignKeyConstraint(
            ["actor_id"],
            ["users.id"],
            name=op.f(
                "fk_session_events_actor_id_users"
            ),
            ondelete="SET NULL",
        ),

        sa.ForeignKeyConstraint(
            ["session_id"],
            ["sessions.id"],
            name=op.f(
                "fk_session_events_session_id_sessions"
            ),
            ondelete="RESTRICT",
        ),

        # ==================================
        # Session Event Primary Key
        # ==================================

        sa.PrimaryKeyConstraint(
            "id",
            name=op.f("pk_session_events"),
        ),

    )

    # ======================================
    # Session Event Indexes
    # ======================================

    op.create_index(
        "ix_session_events_actor_created",
        "session_events",
        [
            "actor_id",
            "created_at",
        ],
        unique=False,
    )

    op.create_index(
        "ix_session_events_session_created",
        "session_events",
        [
            "session_id",
            "created_at",
            "id",
        ],
        unique=False,
    )

    op.create_index(
        "ix_session_events_type_created",
        "session_events",
        [
            "event_type",
            "created_at",
        ],
        unique=False,
    )

    # ======================================
    # Protect Session Event History
    # ======================================

    op.execute(
        """
        CREATE FUNCTION public.protect_session_event_history()
        RETURNS trigger
        LANGUAGE plpgsql
        SET search_path = ''
        AS $$
        BEGIN

            IF TG_OP = 'UPDATE' THEN

                -- Allow actor anonymization required
                -- by the ON DELETE SET NULL foreign key.

                IF OLD.actor_id IS NOT NULL
                   AND NEW.actor_id IS NULL
                   AND pg_catalog.to_jsonb(NEW) - 'actor_id'
                       = pg_catalog.to_jsonb(OLD) - 'actor_id'
                THEN
                    RETURN NEW;
                END IF;

            END IF;

            RAISE EXCEPTION
                'Session event history cannot be modified or deleted.'
                USING ERRCODE = '55000';

        END;
        $$;
        """
    )

    op.execute(
        """
        CREATE TRIGGER trg_protect_session_event_history
        BEFORE UPDATE OR DELETE
        ON public.session_events
        FOR EACH ROW
        EXECUTE FUNCTION
            public.protect_session_event_history();
        """
    )

    op.execute(
        """
        CREATE TRIGGER trg_protect_session_event_truncate
        BEFORE TRUNCATE
        ON public.session_events
        FOR EACH STATEMENT
        EXECUTE FUNCTION
            public.protect_session_event_history();
        """
    )

    op.execute(
        """
        REVOKE ALL PRIVILEGES
        ON FUNCTION public.protect_session_event_history()
        FROM anon, authenticated, PUBLIC;
        """
    )

    # ======================================
    # Enable Row Level Security
    # ======================================

    op.execute(
        """
        ALTER TABLE public.mentor_availability
        ENABLE ROW LEVEL SECURITY;
        """
    )

    op.execute(
        """
        ALTER TABLE public.sessions
        ENABLE ROW LEVEL SECURITY;
        """
    )

    op.execute(
        """
        ALTER TABLE public.session_events
        ENABLE ROW LEVEL SECURITY;
        """
    )

    # ======================================
    # Revoke Direct Client Database Access
    # ======================================

    op.execute(
        """
        REVOKE ALL PRIVILEGES
        ON TABLE public.mentor_availability
        FROM anon, authenticated, PUBLIC;
        """
    )

    op.execute(
        """
        REVOKE ALL PRIVILEGES
        ON TABLE public.sessions
        FROM anon, authenticated, PUBLIC;
        """
    )

    op.execute(
        """
        REVOKE ALL PRIVILEGES
        ON TABLE public.session_events
        FROM anon, authenticated, PUBLIC;
        """
    )


# ==========================================
# Downgrade Database Schema
# ==========================================

def downgrade() -> None:

    """Downgrade schema."""

    # ======================================
    # Remove Session Event Protection
    # ======================================

    op.execute(
        """
        DROP TRIGGER IF EXISTS
            trg_protect_session_event_truncate
        ON public.session_events;
        """
    )

    op.execute(
        """
        DROP TRIGGER IF EXISTS
            trg_protect_session_event_history
        ON public.session_events;
        """
    )

    op.execute(
        """
        DROP FUNCTION IF EXISTS
            public.protect_session_event_history();
        """
    )

    # ======================================
    # Drop Session Event Indexes
    # ======================================

    op.drop_index(
        "ix_session_events_type_created",
        table_name="session_events",
    )

    op.drop_index(
        "ix_session_events_session_created",
        table_name="session_events",
    )

    op.drop_index(
        "ix_session_events_actor_created",
        table_name="session_events",
    )

    # ======================================
    # Drop Session Events Table
    # ======================================

    op.drop_table("session_events")

    # ======================================
    # Remove Session Exclusion Constraints
    # ======================================

    op.execute(
        """
        ALTER TABLE public.sessions
        DROP CONSTRAINT IF EXISTS
            ex_sessions_student_overlap;
        """
    )

    op.execute(
        """
        ALTER TABLE public.sessions
        DROP CONSTRAINT IF EXISTS
            ex_sessions_mentor_overlap;
        """
    )

    # ======================================
    # Drop Session Indexes
    # ======================================

    op.drop_index(
        "uq_sessions_active_availability",
        table_name="sessions",
    )

    op.drop_index(
        "ix_sessions_student_status_start",
        table_name="sessions",
    )

    op.drop_index(
        "ix_sessions_status_scheduled_start",
        table_name="sessions",
    )

    op.drop_index(
        "ix_sessions_status_scheduled_end",
        table_name="sessions",
    )

    op.drop_index(
        "ix_sessions_mentor_status_start",
        table_name="sessions",
    )

    op.drop_index(
        "ix_sessions_availability_id",
        table_name="sessions",
    )

    # ======================================
    # Drop Sessions Table
    # ======================================

    op.drop_table("sessions")

    # ======================================
    # Remove Availability Exclusion Constraint
    # ======================================

    op.execute(
        """
        ALTER TABLE public.mentor_availability
        DROP CONSTRAINT IF EXISTS
            ex_mentor_availability_overlap;
        """
    )

    # ======================================
    # Drop Mentor Availability Indexes
    # ======================================

    op.drop_index(
        "uq_mentor_availability_active_slot",
        table_name="mentor_availability",
    )

    op.drop_index(
        "ix_mentor_availability_start_end",
        table_name="mentor_availability",
    )

    op.drop_index(
        "ix_mentor_availability_mentor_active_start",
        table_name="mentor_availability",
    )

    # ======================================
    # Drop Mentor Availability Table
    # ======================================

    op.drop_table("mentor_availability")

    # Keep btree_gist installed because other
    # database objects may depend on it.