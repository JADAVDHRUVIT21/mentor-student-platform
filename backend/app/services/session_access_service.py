
import logging

from datetime import datetime, timedelta, timezone
from typing import Literal
from uuid import UUID

from fastapi import HTTPException, status

from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User, UserRole

from app.models.session import (
    Session,
    SessionStatus,
    ProgrammingLanguage,
)

from app.models.session_event import SessionEventType

from app.schemas.session import (
    SESSION_EARLY_JOIN_MINUTES,
    SessionAccessPermissions,
    SessionAccessResponse,
    SessionJoinResponse,
)

from app.services.session_service import (
    session_service,
)

from app.services.session_lifecycle_service import (
    session_lifecycle_service,
)


logger = logging.getLogger(__name__)


# ==========================================
# Session Access Configuration
# ==========================================

SessionRole = Literal["mentor", "student"]

SessionCapability = Literal[
    "join",
    "chat",
    "edit_code",
    "video",
]


# ==========================================
# Session Access Service
# ==========================================

class SessionAccessService:

    # ======================================
    # Get Current UTC Time
    # ======================================

    @staticmethod
    def get_current_time() -> datetime:

        return datetime.now(timezone.utc)

    # ======================================
    # Get Waiting Room Opening Time
    # ======================================

    @staticmethod
    def get_join_available_at(
        session: Session,
    ) -> datetime:

        return (
            session.scheduled_start
            - timedelta(
                minutes=SESSION_EARLY_JOIN_MINUTES
            )
        )

    # ======================================
    # Get Participant Role
    # ======================================

    @staticmethod
    def get_participant_role(
        session: Session,
        current_user: User,
    ) -> SessionRole:

        role = session_service.validate_participant(
            session=session,
            current_user=current_user,
        )

        if role == UserRole.MENTOR.value:

            return "mentor"

        return "student"

    # ======================================
    # Check Active Participants
    # ======================================

    @staticmethod
    def has_active_participants(
        session: Session,
    ) -> bool:

        return (

            session.mentor.is_active

            and session.student.is_active

            and session.mentor.role
            == UserRole.MENTOR.value

            and session.student.role
            == UserRole.STUDENT.value

        )

    # ======================================
    # Calculate Session Permissions
    # ======================================

    def calculate_permissions(
        self,
        session: Session,
        current_user: User,
        *,
        now: datetime | None = None,
    ) -> SessionAccessPermissions:

        now = now or self.get_current_time()

        role = self.get_participant_role(
            session,
            current_user,
        )

        current_status = SessionStatus(
            session.status
        )

        is_mentor = (
            role == "mentor"
        )

        participants_active = (
            self.has_active_participants(
                session
            )
        )

        join_available_at = (
            self.get_join_available_at(
                session
            )
        )

        before_start = (
            now < session.scheduled_start
        )

        before_end = (
            now < session.scheduled_end
        )

        within_session_time = (

            session.scheduled_start <= now

            and before_end

        )

        within_join_window = (

            join_available_at <= now

            and before_end

        )

        is_pending = (
            current_status
            == SessionStatus.PENDING
        )

        is_confirmed = (
            current_status
            == SessionStatus.CONFIRMED
        )

        is_in_progress = (
            current_status
            == SessionStatus.IN_PROGRESS
        )

        availability_matches = (

            session.availability.is_active

            and session.availability.mentor_id
            == session.mentor_id

            and session.availability.start_time
            == session.scheduled_start

            and session.availability.end_time
            == session.scheduled_end

        )

        can_accept = (

            is_mentor

            and is_pending

            and before_start

            and participants_active

            and availability_matches

        )

        can_reject = (

            is_mentor

            and is_pending

            and before_start

        )

        can_cancel = (

            (is_pending or is_confirmed)

            and before_start

        )

        can_join = (

            (is_confirmed or is_in_progress)

            and within_join_window

            and participants_active

        )

        can_start = (

            is_mentor

            and is_confirmed

            and within_session_time

            and participants_active

        )

        can_end = (

            is_mentor

            and is_in_progress

            and before_end

            and session.actual_start is not None

        )

        can_use_collaboration = (

            can_join

            and is_in_progress

            and within_session_time

            and session.actual_start is not None

        )

        return SessionAccessPermissions(

            can_join=can_join,

            can_start=can_start,

            can_end=can_end,

            can_cancel=can_cancel,

            can_accept=can_accept,

            can_reject=can_reject,

            can_chat=can_use_collaboration,

            can_edit_code=can_use_collaboration,

            can_use_video=can_use_collaboration,

        )

    # ======================================
    # Get Session Access Message
    # ======================================

    def get_access_message(
        self,
        session: Session,
        permissions: SessionAccessPermissions,
        *,
        now: datetime,
    ) -> str:

        current_status = SessionStatus(
            session.status
        )

        terminal_messages = {

            SessionStatus.COMPLETED:
                "This session has been completed.",

            SessionStatus.REJECTED:
                "This session request was rejected.",

            SessionStatus.CANCELLED:
                "This session has been cancelled.",

            SessionStatus.EXPIRED:
                "This session has expired.",

        }

        if current_status in terminal_messages:

            return terminal_messages[
                current_status
            ]

        if now >= session.scheduled_end:

            return (
                "The scheduled session time has ended."
            )

        if not self.has_active_participants(
            session
        ):

            return (
                "One or more session participants "
                "are no longer eligible."
            )

        if current_status == SessionStatus.PENDING:

            if now >= session.scheduled_start:

                return (
                    "The mentor approval deadline "
                    "has passed."
                )

            return (
                "Waiting for mentor approval."
            )

        join_available_at = (
            self.get_join_available_at(
                session
            )
        )

        if now < join_available_at:

            return (
                "The waiting room opens "
                f"{SESSION_EARLY_JOIN_MINUTES} minutes "
                "before the scheduled session."
            )

        if permissions.can_join:

            if current_status == SessionStatus.CONFIRMED:

                if now < session.scheduled_start:

                    return (
                        "The waiting room is open."
                    )

                return (
                    "Waiting for the mentor "
                    "to start the session."
                )

            if current_status == SessionStatus.IN_PROGRESS:

                return (
                    "The session is in progress."
                )

        return (
            "Session access is currently unavailable."
        )

    # ======================================
    # Get Session Access Details
    # ======================================

    async def get_session_access(
        self,
        db: AsyncSession,
        current_user: User,
        session_id: UUID,
    ) -> SessionAccessResponse:

        try:

            session = (
                await session_service.get_authorized_session(

                    db=db,

                    session_id=session_id,

                    current_user=current_user,

                    lock=True,

                    load_relationships=True,

                )
            )

            # Reconcile overdue status while
            # holding the session row lock.

            await session_lifecycle_service.reconcile_session(

                db=db,

                session=session,

                now=self.get_current_time(),

            )

            now = self.get_current_time()

            role = self.get_participant_role(
                session,
                current_user,
            )

            permissions = self.calculate_permissions(

                session=session,

                current_user=current_user,

                now=now,

            )

            response = SessionAccessResponse(

                session_id=session.id,

                status=SessionStatus(
                    session.status
                ),

                role=role,

                scheduled_start=(
                    session.scheduled_start
                ),

                scheduled_end=(
                    session.scheduled_end
                ),

                join_available_at=(
                    self.get_join_available_at(
                        session
                    )
                ),

                server_time=now,

                permissions=permissions,

                message=self.get_access_message(

                    session=session,

                    permissions=permissions,

                    now=now,

                ),

            )

            await db.commit()

            return response

        except HTTPException:

            await db.rollback()

            raise

        except SQLAlchemyError as exc:

            await session_service.handle_database_error(
                db,
                exc,
            )

        except Exception:

            await db.rollback()

            raise

    # ======================================
    # Join Session
    # ======================================

    async def join_session(
        self,
        db: AsyncSession,
        current_user: User,
        session_id: UUID,
    ) -> SessionJoinResponse:

        session_service.validate_user(
            current_user
        )

        user_id = current_user.id

        try:

            session = (
                await session_service.get_authorized_session(

                    db=db,

                    session_id=session_id,

                    current_user=current_user,

                    lock=True,

                    load_relationships=True,

                )
            )

            await session_lifecycle_service.reconcile_session(

                db=db,

                session=session,

                now=self.get_current_time(),

            )

            now = self.get_current_time()

            role = self.get_participant_role(
                session,
                current_user,
            )

            permissions = self.calculate_permissions(

                session=session,

                current_user=current_user,

                now=now,

            )

            if not permissions.can_join:

                message = self.get_access_message(

                    session=session,

                    permissions=permissions,

                    now=now,

                )

                # Preserve any automatic status
                # reconciliation before denying access.

                await db.commit()

                raise HTTPException(

                    status_code=(
                        status.HTTP_409_CONFLICT
                    ),

                    detail=message,

                )

            is_waiting_room = (

                session.status
                == SessionStatus.CONFIRMED.value

            )

            # Record successful HTTP join authorization.
            # Actual socket presence is tracked separately.

            await session_service.record_event(

                db=db,

                session_id=session.id,

                actor_id=user_id,

                event_type=SessionEventType.JOINED,

                event_data={

                    "role": role,

                    "joined_at": now.isoformat(),

                    "is_waiting_room": (
                        is_waiting_room
                    ),

                    "source": "http_join_authorization",

                },

            )

            response = SessionJoinResponse(

                message=(

                    "Waiting room joined successfully."

                    if is_waiting_room

                    else "Session joined successfully."

                ),

                session_id=session.id,

                room_id=str(session.id),

                user_id=user_id,

                role=role,

                status=SessionStatus(
                    session.status
                ),

                programming_language=ProgrammingLanguage(
                    session.programming_language
                ),

                scheduled_start=(
                    session.scheduled_start
                ),

                scheduled_end=(
                    session.scheduled_end
                ),

                server_time=now,

                is_waiting_room=is_waiting_room,

                permissions=permissions,

            )

            await db.commit()

            return response

        except HTTPException:

            await db.rollback()

            raise

        except SQLAlchemyError as exc:

            await session_service.handle_database_error(
                db,
                exc,
            )

        except Exception:

            await db.rollback()

            raise

    # ======================================
    # Validate Real-Time Capability
    # ======================================

    async def authorize_capability(
        self,
        db: AsyncSession,
        current_user: User,
        session_id: UUID,
        capability: SessionCapability,
    ) -> SessionAccessResponse:

        capability_fields = {

            "join": "can_join",

            "chat": "can_chat",

            "edit_code": "can_edit_code",

            "video": "can_use_video",

        }

        permission_field = (
            capability_fields.get(
                capability
            )
        )

        if permission_field is None:

            raise ValueError(
                "Unsupported session capability."
            )

        access = await self.get_session_access(

            db=db,

            current_user=current_user,

            session_id=session_id,

        )

        allowed = getattr(

            access.permissions,

            permission_field,

            False,

        )

        if not allowed:

            raise HTTPException(

                status_code=(
                    status.HTTP_403_FORBIDDEN
                ),

                detail=(
                    "This session capability "
                    "is currently unavailable."
                ),

            )

        return access


# ==========================================
# Global Session Access Service
# ==========================================

session_access_service = (
    SessionAccessService()
)