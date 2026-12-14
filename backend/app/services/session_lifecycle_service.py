
import logging

from datetime import datetime, timezone
from typing import Any
from uuid import UUID

from fastapi import HTTPException, status

from sqlalchemy import and_, or_, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User, UserRole

from app.models.session import (
    Session,
    SessionStatus,
)

from app.models.session_event import SessionEventType

from app.schemas.session import (
    SessionRejectRequest,
    SessionCancelRequest,
    SessionDetailResponse,
    SessionActionResponse,
)

from app.services.session_service import (
    session_service,
)


logger = logging.getLogger(__name__)


# ==========================================
# Session Lifecycle Configuration
# ==========================================

ALLOWED_STATUS_TRANSITIONS = {

    SessionStatus.PENDING: {
        SessionStatus.CONFIRMED,
        SessionStatus.REJECTED,
        SessionStatus.CANCELLED,
        SessionStatus.EXPIRED,
    },

    SessionStatus.CONFIRMED: {
        SessionStatus.IN_PROGRESS,
        SessionStatus.CANCELLED,
        SessionStatus.EXPIRED,
    },

    SessionStatus.IN_PROGRESS: {
        SessionStatus.COMPLETED,
    },

    SessionStatus.COMPLETED: set(),

    SessionStatus.REJECTED: set(),

    SessionStatus.CANCELLED: set(),

    SessionStatus.EXPIRED: set(),

}


# ==========================================
# Session Lifecycle Service
# ==========================================

class SessionLifecycleService:

    # ======================================
    # Get Current UTC Time
    # ======================================

    @staticmethod
    def get_current_time() -> datetime:

        return datetime.now(timezone.utc)

    # ======================================
    # Validate Status Transition
    # ======================================

    @staticmethod
    def validate_transition(
        session: Session,
        new_status: SessionStatus,
    ) -> None:

        current_status = SessionStatus(
            session.status
        )

        allowed_statuses = (
            ALLOWED_STATUS_TRANSITIONS.get(
                current_status,
                set(),
            )
        )

        if new_status not in allowed_statuses:

            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"Session cannot transition from "
                    f"'{current_status.value}' to "
                    f"'{new_status.value}'."
                ),
            )

    # ======================================
    # Validate Session Mentor
    # ======================================

    @staticmethod
    def validate_session_mentor(
        session: Session,
        current_user: User,
    ) -> None:

        session_service.validate_mentor(
            current_user
        )

        if session.mentor_id != current_user.id:

            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Session not found.",
            )

    # ======================================
    # Validate Active Participants
    # ======================================

    @staticmethod
    def validate_active_participants(
        session: Session,
    ) -> None:

        if (
            not session.mentor.is_active
            or not session.student.is_active
        ):

            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    "One or more session participants "
                    "are no longer active."
                ),
            )

        if (
            session.mentor.role
            != UserRole.MENTOR.value

            or session.student.role
            != UserRole.STUDENT.value
        ):

            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    "Session participant roles "
                    "are no longer valid."
                ),
            )

    # ======================================
    # Apply Status Transition
    # ======================================

    async def transition_session(
        self,
        db: AsyncSession,
        session: Session,
        new_status: SessionStatus,
        event_type: SessionEventType,
        *,
        actor_id: UUID | None = None,
        event_data: dict[str, Any] | None = None,
    ) -> Session:

        self.validate_transition(
            session,
            new_status,
        )

        previous_status = SessionStatus(
            session.status
        )

        session.status = new_status.value

        await db.flush()

        await session_service.record_event(

            db=db,

            session_id=session.id,

            event_type=event_type,

            actor_id=actor_id,

            previous_status=previous_status,

            new_status=new_status,

            event_data=event_data,

        )

        return session

    # ======================================
    # Build Action Response
    # ======================================

    async def build_action_response(
        self,
        db: AsyncSession,
        session_id: UUID,
        message: str,
    ) -> SessionActionResponse:

        session = (
            await session_service.get_session_by_id(

                db=db,

                session_id=session_id,

                load_relationships=True,

            )
        )

        return SessionActionResponse(

            message=message,

            session=(
                SessionDetailResponse.model_validate(
                    session
                )
            ),

        )

    # ======================================
    # Reconcile Expired Session
    # ======================================

    async def reconcile_session(
        self,
        db: AsyncSession,
        session: Session,
        *,
        now: datetime | None = None,
    ) -> bool:

        now = now or self.get_current_time()

        current_status = SessionStatus(
            session.status
        )

        # Pending requests expire when their
        # scheduled starting time is reached.

        if (
            current_status == SessionStatus.PENDING

            and now >= session.scheduled_start
        ):

            await self.transition_session(

                db=db,

                session=session,

                new_status=SessionStatus.EXPIRED,

                event_type=SessionEventType.EXPIRED,

                actor_id=None,

                event_data={

                    "reason": (
                        "mentor_approval_deadline_passed"
                    ),

                    "expired_at": (
                        now.isoformat()
                    ),

                },

            )

            return True

        # Confirmed sessions that were never started
        # expire at the scheduled ending time.

        if (
            current_status == SessionStatus.CONFIRMED

            and now >= session.scheduled_end
        ):

            await self.transition_session(

                db=db,

                session=session,

                new_status=SessionStatus.EXPIRED,

                event_type=SessionEventType.EXPIRED,

                actor_id=None,

                event_data={

                    "reason": (
                        "session_not_started_before_deadline"
                    ),

                    "expired_at": (
                        now.isoformat()
                    ),

                },

            )

            return True

        # Running sessions automatically complete
        # when their scheduled time ends.

        if (
            current_status == SessionStatus.IN_PROGRESS

            and now >= session.scheduled_end
        ):

            session.actual_end = (
                session.scheduled_end
            )

            await self.transition_session(

                db=db,

                session=session,

                new_status=SessionStatus.COMPLETED,

                event_type=SessionEventType.COMPLETED,

                actor_id=None,

                event_data={

                    "reason": (
                        "scheduled_session_time_ended"
                    ),

                    "automatic": True,

                    "actual_end": (
                        session.actual_end.isoformat()
                    ),

                },

            )

            return True

        return False

    # ======================================
    # Reconcile Before Lifecycle Action
    # ======================================

    async def reconcile_before_action(
        self,
        db: AsyncSession,
        session: Session,
    ) -> None:

        changed = await self.reconcile_session(
            db=db,
            session=session,
        )

        if changed:

            new_status = session.status

            # Persist automatic expiration or
            # completion before rejecting the action.

            await db.commit()

            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"This session is now '{new_status}'."
                ),
            )

    # ======================================
    # Accept Session
    # ======================================

    async def accept_session(
        self,
        db: AsyncSession,
        current_user: User,
        session_id: UUID,
    ) -> SessionActionResponse:

        session_service.validate_mentor(
            current_user
        )

        actor_id = current_user.id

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

            self.validate_session_mentor(
                session,
                current_user,
            )

            await self.reconcile_before_action(
                db,
                session,
            )

            self.validate_transition(
                session,
                SessionStatus.CONFIRMED,
            )

            self.validate_active_participants(
                session
            )

            if not session.availability.is_active:

                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        "The availability slot "
                        "is no longer active."
                    ),
                )

            if (
                session.availability.mentor_id
                != session.mentor_id

                or session.availability.start_time
                != session.scheduled_start

                or session.availability.end_time
                != session.scheduled_end
            ):

                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        "The availability slot "
                        "no longer matches this session."
                    ),
                )

            if (
                self.get_current_time()
                >= session.scheduled_start
            ):

                await self.reconcile_before_action(
                    db,
                    session,
                )

                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="The approval deadline has passed.",
                )

            await self.transition_session(

                db=db,

                session=session,

                new_status=SessionStatus.CONFIRMED,

                event_type=SessionEventType.ACCEPTED,

                actor_id=actor_id,

                event_data={

                    "accepted_at": (
                        self.get_current_time().isoformat()
                    ),

                },

            )

            response = await self.build_action_response(

                db=db,

                session_id=session.id,

                message="Session accepted successfully.",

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
    # Reject Session
    # ======================================

    async def reject_session(
        self,
        db: AsyncSession,
        current_user: User,
        session_id: UUID,
        payload: SessionRejectRequest,
    ) -> SessionActionResponse:

        session_service.validate_mentor(
            current_user
        )

        actor_id = current_user.id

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

            self.validate_session_mentor(
                session,
                current_user,
            )

            await self.reconcile_before_action(
                db,
                session,
            )

            self.validate_transition(
                session,
                SessionStatus.REJECTED,
            )

            event_data = {

                "rejected_at": (
                    self.get_current_time().isoformat()
                ),

            }

            if payload.reason is not None:

                event_data["reason"] = payload.reason

            await self.transition_session(

                db=db,

                session=session,

                new_status=SessionStatus.REJECTED,

                event_type=SessionEventType.REJECTED,

                actor_id=actor_id,

                event_data=event_data,

            )

            response = await self.build_action_response(

                db=db,

                session_id=session.id,

                message="Session rejected successfully.",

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
    # Cancel Session
    # ======================================

    async def cancel_session(
        self,
        db: AsyncSession,
        current_user: User,
        session_id: UUID,
        payload: SessionCancelRequest,
    ) -> SessionActionResponse:

        session_service.validate_user(
            current_user
        )

        actor_id = current_user.id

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

            await self.reconcile_before_action(
                db,
                session,
            )

            self.validate_transition(
                session,
                SessionStatus.CANCELLED,
            )

            now = self.get_current_time()

            if now >= session.scheduled_start:

                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        "Sessions can only be cancelled "
                        "before their scheduled start."
                    ),
                )

            session.cancelled_by = actor_id

            session.cancellation_reason = (
                payload.reason
            )

            event_data = {

                "cancelled_at": now.isoformat(),

                "cancelled_by_role": (
                    current_user.role
                ),

            }

            if payload.reason is not None:

                event_data["reason"] = payload.reason

            await self.transition_session(

                db=db,

                session=session,

                new_status=SessionStatus.CANCELLED,

                event_type=SessionEventType.CANCELLED,

                actor_id=actor_id,

                event_data=event_data,

            )

            response = await self.build_action_response(

                db=db,

                session_id=session.id,

                message="Session cancelled successfully.",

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
    # Start Session
    # ======================================

    async def start_session(
        self,
        db: AsyncSession,
        current_user: User,
        session_id: UUID,
    ) -> SessionActionResponse:

        session_service.validate_mentor(
            current_user
        )

        actor_id = current_user.id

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

            self.validate_session_mentor(
                session,
                current_user,
            )

            await self.reconcile_before_action(
                db,
                session,
            )

            self.validate_transition(
                session,
                SessionStatus.IN_PROGRESS,
            )

            self.validate_active_participants(
                session
            )

            now = self.get_current_time()

            if now < session.scheduled_start:

                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        "The session cannot start "
                        "before its scheduled time."
                    ),
                )

            if now >= session.scheduled_end:

                await self.reconcile_before_action(
                    db,
                    session,
                )

                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="The session time has ended.",
                )

            session.actual_start = now

            session.actual_end = None

            await self.transition_session(

                db=db,

                session=session,

                new_status=SessionStatus.IN_PROGRESS,

                event_type=SessionEventType.STARTED,

                actor_id=actor_id,

                event_data={

                    "actual_start": now.isoformat(),

                },

            )

            response = await self.build_action_response(

                db=db,

                session_id=session.id,

                message="Session started successfully.",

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
    # End Session
    # ======================================

    async def end_session(
        self,
        db: AsyncSession,
        current_user: User,
        session_id: UUID,
    ) -> SessionActionResponse:

        session_service.validate_mentor(
            current_user
        )

        actor_id = current_user.id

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

            self.validate_session_mentor(
                session,
                current_user,
            )

            await self.reconcile_before_action(
                db,
                session,
            )

            self.validate_transition(
                session,
                SessionStatus.COMPLETED,
            )

            if session.actual_start is None:

                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="The session has not started.",
                )

            now = self.get_current_time()

            session.actual_end = max(

                session.actual_start,

                min(
                    now,
                    session.scheduled_end,
                ),

            )

            await self.transition_session(

                db=db,

                session=session,

                new_status=SessionStatus.COMPLETED,

                event_type=SessionEventType.COMPLETED,

                actor_id=actor_id,

                event_data={

                    "actual_end": (
                        session.actual_end.isoformat()
                    ),

                    "automatic": False,

                    "actual_duration_minutes": (
                        session.actual_duration_minutes
                    ),

                },

            )

            response = await self.build_action_response(

                db=db,

                session_id=session.id,

                message="Session completed successfully.",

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
    # Reconcile Due Sessions in Batches
    # ======================================

    async def reconcile_due_sessions(
        self,
        db: AsyncSession,
        *,
        batch_size: int = 100,
    ) -> int:

        if not 1 <= batch_size <= 1000:

            raise ValueError(
                "Batch size must be between 1 and 1000."
            )

        now = self.get_current_time()

        try:

            statement = select(
                Session
            ).where(

                or_(

                    and_(

                        Session.status
                        == SessionStatus.PENDING.value,

                        Session.scheduled_start <= now,

                    ),

                    and_(

                        Session.status.in_([

                            SessionStatus.CONFIRMED.value,

                            SessionStatus.IN_PROGRESS.value,

                        ]),

                        Session.scheduled_end <= now,

                    ),

                )

            ).order_by(

                Session.scheduled_end.asc(),

                Session.id.asc(),

            ).limit(

                batch_size

            ).with_for_update(

                skip_locked=True

            ).execution_options(

                populate_existing=True,

            )

            result = await db.execute(statement)

            sessions = result.scalars().all()

            updated_count = 0

            for session in sessions:

                changed = await self.reconcile_session(

                    db=db,

                    session=session,

                    now=now,

                )

                if changed:

                    updated_count += 1

            await db.commit()

            if updated_count:

                logger.info(
                    "Reconciled %s due sessions.",
                    updated_count,
                )

            return updated_count

        except SQLAlchemyError as exc:

            await session_service.handle_database_error(
                db,
                exc,
            )

        except Exception:

            await db.rollback()

            raise


# ==========================================
# Global Session Lifecycle Service
# ==========================================

session_lifecycle_service = (
    SessionLifecycleService()
)