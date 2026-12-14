
import logging
import math

from datetime import datetime, timezone
from typing import Any, NoReturn
from uuid import UUID

from fastapi import HTTPException, status

from sqlalchemy import (
    exists,
    func,
    or_,
    select,
)

from sqlalchemy.exc import (
    IntegrityError,
    SQLAlchemyError,
)

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.user import User, UserRole

from app.models.mentor_availability import (
    MentorAvailability,
)

from app.models.session import (
    Session,
    SessionStatus,
)

from app.models.session_event import (
    SessionEvent,
    SessionEventType,
)

from app.schemas.session import (
    SessionCreate,
    SessionDetailResponse,
    SessionQueryParams,
    SessionListResponse,
    SessionEventQueryParams,
    SessionEventDetailResponse,
    SessionEventListResponse,
)

from app.schemas.mentor_availability import (
    validate_availability_time_range,
    validate_future_availability,
)


logger = logging.getLogger(__name__)


# ==========================================
# Session Status Configuration
# ==========================================

ACTIVE_SESSION_STATUSES = (
    SessionStatus.PENDING.value,
    SessionStatus.CONFIRMED.value,
    SessionStatus.IN_PROGRESS.value,
)

TERMINAL_SESSION_STATUSES = (
    SessionStatus.COMPLETED.value,
    SessionStatus.REJECTED.value,
    SessionStatus.CANCELLED.value,
    SessionStatus.EXPIRED.value,
)


# ==========================================
# Session Booking Service
# ==========================================

class SessionService:

    # ======================================
    # Validate Authenticated User
    # ======================================

    @staticmethod
    def validate_user(
        current_user: User,
    ) -> None:

        if not current_user.is_active:

            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your account is inactive.",
            )

        if current_user.role not in (
            UserRole.MENTOR.value,
            UserRole.STUDENT.value,
        ):

            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied.",
            )

    # ======================================
    # Validate Student Access
    # ======================================

    @classmethod
    def validate_student(
        cls,
        current_user: User,
    ) -> None:

        cls.validate_user(current_user)

        if current_user.role != UserRole.STUDENT.value:

            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=(
                    "Only students can request sessions."
                ),
            )

    # ======================================
    # Validate Mentor Access
    # ======================================

    @classmethod
    def validate_mentor(
        cls,
        current_user: User,
    ) -> None:

        cls.validate_user(current_user)

        if current_user.role != UserRole.MENTOR.value:

            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=(
                    "Only mentors can perform this action."
                ),
            )

    # ======================================
    # Database Error Handling
    # ======================================

    @staticmethod
    async def handle_database_error(
        db: AsyncSession,
        exc: SQLAlchemyError,
    ) -> NoReturn:

        await db.rollback()

        original_error = getattr(
            exc,
            "orig",
            None,
        )

        sqlstate = (
            getattr(
                original_error,
                "sqlstate",
                None,
            )
            or getattr(
                original_error,
                "pgcode",
                None,
            )
        )

        if isinstance(exc, IntegrityError):

            if sqlstate in (
                "23P01",
                "23505",
            ):

                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        "This booking conflicts with "
                        "an existing session."
                    ),
                ) from exc

            if sqlstate == "23503":

                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        "A related booking record "
                        "is no longer available."
                    ),
                ) from exc

            if sqlstate == "23514":

                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Invalid session data.",
                ) from exc

        if sqlstate in (
            "40001",
            "40P01",
        ):

            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    "A concurrent booking operation occurred. "
                    "Please try again."
                ),
            ) from exc

        logger.error(
            "Session database operation failed. SQLSTATE: %s",
            sqlstate,
        )

        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Unable to process the session right now. "
                "Please try again later."
            ),
        ) from exc

    # ======================================
    # Session Relationship Loading
    # ======================================

    @staticmethod
    def session_load_options():

        return (

            selectinload(Session.mentor),

            selectinload(Session.student),

            selectinload(Session.availability),

            selectinload(
                Session.cancellation_actor
            ),

        )

    # ======================================
    # Validate Session Participant
    # ======================================

    def validate_participant(
        self,
        session: Session,
        current_user: User,
    ) -> str:

        self.validate_user(current_user)

        if (
            session.mentor_id == current_user.id
            and current_user.role == UserRole.MENTOR.value
        ):

            return UserRole.MENTOR.value

        if (
            session.student_id == current_user.id
            and current_user.role == UserRole.STUDENT.value
        ):

            return UserRole.STUDENT.value

        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Session not found.",
        )

    # ======================================
    # Get Session by ID
    # ======================================

    async def get_session_by_id(
        self,
        db: AsyncSession,
        session_id: UUID,
        *,
        lock: bool = False,
        load_relationships: bool = True,
    ) -> Session:

        statement = select(
            Session
        ).where(
            Session.id == session_id
        ).execution_options(
            populate_existing=True,
        )

        if load_relationships:

            statement = statement.options(
                *self.session_load_options()
            )

        if lock:

            statement = statement.with_for_update()

        result = await db.execute(statement)

        session = result.scalar_one_or_none()

        if session is None:

            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Session not found.",
            )

        return session

    # ======================================
    # Get Authorized Session
    # ======================================

    async def get_authorized_session(
        self,
        db: AsyncSession,
        session_id: UUID,
        current_user: User,
        *,
        lock: bool = False,
        load_relationships: bool = True,
    ) -> Session:

        self.validate_user(current_user)

        if current_user.role == UserRole.MENTOR.value:

            participant_condition = (
                Session.mentor_id == current_user.id
            )

        else:

            participant_condition = (
                Session.student_id == current_user.id
            )

        statement = select(
            Session
        ).where(

            Session.id == session_id,

            participant_condition,

        ).execution_options(
            populate_existing=True,
        )

        if load_relationships:

            statement = statement.options(
                *self.session_load_options()
            )

        if lock:

            statement = statement.with_for_update()

        result = await db.execute(statement)

        session = result.scalar_one_or_none()

        if session is None:

            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Session not found.",
            )

        self.validate_participant(
            session,
            current_user,
        )

        return session

    # ======================================
    # Get Availability with Row Lock
    # ======================================

    async def get_bookable_availability(
        self,
        db: AsyncSession,
        availability_id: UUID,
    ) -> MentorAvailability:

        statement = select(
            MentorAvailability
        ).where(

            MentorAvailability.id == availability_id,

        ).with_for_update().execution_options(
            populate_existing=True,
        )

        result = await db.execute(statement)

        availability = result.scalar_one_or_none()

        if availability is None:

            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Availability slot not found.",
            )

        if not availability.is_active:

            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    "This availability slot is no longer active."
                ),
            )

        try:

            validate_availability_time_range(
                availability.start_time,
                availability.end_time,
            )

            validate_future_availability(
                availability.start_time,
                availability.end_time,
            )

        except ValueError as exc:

            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    "This availability slot is "
                    "no longer bookable."
                ),
            ) from exc

        return availability

    # ======================================
    # Validate Booking Mentor
    # ======================================

    async def get_booking_mentor(
        self,
        db: AsyncSession,
        mentor_id: UUID,
    ) -> User:

        statement = select(
            User
        ).where(

            User.id == mentor_id,

            User.role == UserRole.MENTOR.value,

            User.is_active.is_(True),

        ).execution_options(
            populate_existing=True,
        )

        result = await db.execute(statement)

        mentor = result.scalar_one_or_none()

        if mentor is None:

            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    "The selected mentor is no longer available."
                ),
            )

        return mentor

    # ======================================
    # Check Availability Reservation
    # ======================================

    async def is_availability_reserved(
        self,
        db: AsyncSession,
        availability_id: UUID,
    ) -> bool:

        statement = select(
            exists().where(

                Session.availability_id
                == availability_id,

                Session.status.in_(
                    ACTIVE_SESSION_STATUSES
                ),

            )
        )

        result = await db.execute(statement)

        return bool(result.scalar())

    # ======================================
    # Check Mentor Booking Conflicts
    # ======================================

    async def has_mentor_conflict(
        self,
        db: AsyncSession,
        mentor_id: UUID,
        start_time: datetime,
        end_time: datetime,
        *,
        exclude_session_id: UUID | None = None,
    ) -> bool:

        conditions = [

            Session.mentor_id == mentor_id,

            Session.status.in_(
                ACTIVE_SESSION_STATUSES
            ),

            Session.scheduled_start < end_time,

            Session.scheduled_end > start_time,

        ]

        if exclude_session_id is not None:

            conditions.append(
                Session.id != exclude_session_id
            )

        statement = select(
            exists().where(*conditions)
        )

        result = await db.execute(statement)

        return bool(result.scalar())

    # ======================================
    # Check Student Booking Conflicts
    # ======================================

    async def has_student_conflict(
        self,
        db: AsyncSession,
        student_id: UUID,
        start_time: datetime,
        end_time: datetime,
        *,
        exclude_session_id: UUID | None = None,
    ) -> bool:

        conditions = [

            Session.student_id == student_id,

            Session.status.in_(
                ACTIVE_SESSION_STATUSES
            ),

            Session.scheduled_start < end_time,

            Session.scheduled_end > start_time,

        ]

        if exclude_session_id is not None:

            conditions.append(
                Session.id != exclude_session_id
            )

        statement = select(
            exists().where(*conditions)
        )

        result = await db.execute(statement)

        return bool(result.scalar())

    # ======================================
    # Record Session Event
    # ======================================

    @staticmethod
    async def record_event(
        db: AsyncSession,
        session_id: UUID,
        event_type: SessionEventType,
        *,
        actor_id: UUID | None = None,
        previous_status: SessionStatus | None = None,
        new_status: SessionStatus | None = None,
        event_data: dict[str, Any] | None = None,
    ) -> SessionEvent:

        event = SessionEvent(

            session_id=session_id,

            actor_id=actor_id,

            event_type=event_type.value,

            previous_status=(
                previous_status.value
                if previous_status is not None
                else None
            ),

            new_status=(
                new_status.value
                if new_status is not None
                else None
            ),

            event_data=(
                event_data.copy()
                if event_data is not None
                else {}
            ),

        )

        db.add(event)

        await db.flush()

        return event

    # ======================================
    # Create Session Booking
    # ======================================

    async def create_session(
        self,
        db: AsyncSession,
        current_user: User,
        payload: SessionCreate,
    ) -> SessionDetailResponse:

        self.validate_student(current_user)

        student_id = current_user.id

        try:

            # Lock availability before checking bookings.

            availability = (
                await self.get_bookable_availability(

                    db=db,

                    availability_id=payload.availability_id,

                )
            )

            mentor_id = availability.mentor_id

            if mentor_id == student_id:

                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        "You cannot book a session with yourself."
                    ),
                )

            await self.get_booking_mentor(
                db=db,
                mentor_id=mentor_id,
            )

            # Check if the slot is already reserved.

            if await self.is_availability_reserved(

                db=db,

                availability_id=availability.id,

            ):

                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        "This availability slot "
                        "has already been reserved."
                    ),
                )

            # Prevent mentor double booking.

            if await self.has_mentor_conflict(

                db=db,

                mentor_id=mentor_id,

                start_time=availability.start_time,

                end_time=availability.end_time,

            ):

                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        "The mentor already has a session "
                        "scheduled during this time."
                    ),
                )

            # Prevent student double booking.

            if await self.has_student_conflict(

                db=db,

                student_id=student_id,

                start_time=availability.start_time,

                end_time=availability.end_time,

            ):

                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        "You already have a session "
                        "scheduled during this time."
                    ),
                )

            # Recheck the start time after database queries.

            if availability.start_time <= datetime.now(
                timezone.utc
            ):

                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        "This availability slot "
                        "has already started."
                    ),
                )

            # Create session using trusted database values.

            session = Session(

                mentor_id=mentor_id,

                student_id=student_id,

                availability_id=availability.id,

                title=payload.title,

                description=payload.description,

                programming_language=(
                    payload.programming_language.value
                ),

                scheduled_start=availability.start_time,

                scheduled_end=availability.end_time,

                status=SessionStatus.PENDING.value,

            )

            db.add(session)

            await db.flush()

            session_id = session.id

            # Record the booking event in the same transaction.

            await self.record_event(

                db=db,

                session_id=session_id,

                actor_id=student_id,

                event_type=SessionEventType.CREATED,

                previous_status=None,

                new_status=SessionStatus.PENDING,

                event_data={

                    "availability_id": str(
                        availability.id
                    ),

                    "scheduled_start": (
                        availability.start_time.isoformat()
                    ),

                    "scheduled_end": (
                        availability.end_time.isoformat()
                    ),

                    "programming_language": (
                        payload.programming_language.value
                    ),

                },

            )

            # Load relationships for response serialization.

            session = await self.get_session_by_id(

                db=db,

                session_id=session_id,

                load_relationships=True,

            )

            response = SessionDetailResponse.model_validate(
                session
            )

            # Commit session and event together.

            await db.commit()

            return response

        except HTTPException:

            await db.rollback()

            raise

        except SQLAlchemyError as exc:

            await self.handle_database_error(
                db,
                exc,
            )

        except Exception:

            await db.rollback()

            raise

    # ======================================
    # Get My Sessions
    # ======================================

    async def get_my_sessions(
        self,
        db: AsyncSession,
        current_user: User,
        query: SessionQueryParams,
    ) -> SessionListResponse:

        self.validate_user(current_user)

        if current_user.role == UserRole.MENTOR.value:

            participant_condition = (
                Session.mentor_id == current_user.id
            )

        else:

            participant_condition = (
                Session.student_id == current_user.id
            )

        conditions = [
            participant_condition,
        ]

        if query.status is not None:

            conditions.append(
                Session.status == query.status.value
            )

        if query.programming_language is not None:

            conditions.append(

                Session.programming_language
                == query.programming_language.value

            )

        if query.start_date is not None:

            conditions.append(
                Session.scheduled_end > query.start_date
            )

        if query.end_date is not None:

            conditions.append(
                Session.scheduled_start < query.end_date
            )

        if query.upcoming_only:

            conditions.extend([

                Session.status.in_(
                    ACTIVE_SESSION_STATUSES
                ),

                Session.scheduled_end > datetime.now(
                    timezone.utc
                ),

            ])

        offset = (
            (query.page - 1)
            * query.page_size
        )

        try:

            count_statement = select(
                func.count(Session.id)
            ).where(
                *conditions
            )

            count_result = await db.execute(
                count_statement
            )

            total = count_result.scalar_one()

            statement = select(
                Session
            ).options(
                *self.session_load_options()
            ).where(
                *conditions
            )

            if query.upcoming_only:

                statement = statement.order_by(

                    Session.scheduled_start.asc(),

                    Session.id.asc(),

                )

            else:

                statement = statement.order_by(

                    Session.scheduled_start.desc(),

                    Session.id.desc(),

                )

            statement = statement.offset(
                offset
            ).limit(
                query.page_size
            )

            result = await db.execute(statement)

            sessions = result.scalars().all()

            total_pages = math.ceil(
                total / query.page_size
            )

            return SessionListResponse(

                items=[

                    SessionDetailResponse.model_validate(
                        session
                    )

                    for session in sessions

                ],

                total=total,

                page=query.page,

                page_size=query.page_size,

                total_pages=total_pages,

                has_next=query.page < total_pages,

                has_previous=query.page > 1,

            )

        except SQLAlchemyError as exc:

            await self.handle_database_error(
                db,
                exc,
            )

    # ======================================
    # Get Session Details
    # ======================================

    async def get_session_details(
        self,
        db: AsyncSession,
        current_user: User,
        session_id: UUID,
    ) -> SessionDetailResponse:

        try:

            session = (
                await self.get_authorized_session(

                    db=db,

                    session_id=session_id,

                    current_user=current_user,

                    load_relationships=True,

                )
            )

            return SessionDetailResponse.model_validate(
                session
            )

        except SQLAlchemyError as exc:

            await self.handle_database_error(
                db,
                exc,
            )

    # ======================================
    # Get Session Event History
    # ======================================

    async def get_session_events(
        self,
        db: AsyncSession,
        current_user: User,
        session_id: UUID,
        query: SessionEventQueryParams,
    ) -> SessionEventListResponse:

        try:

            # Verify session ownership first.

            await self.get_authorized_session(

                db=db,

                session_id=session_id,

                current_user=current_user,

                load_relationships=False,

            )

            conditions = [

                SessionEvent.session_id == session_id,

            ]

            if query.event_type is not None:

                conditions.append(

                    SessionEvent.event_type
                    == query.event_type.value

                )

            if query.status_changes_only:

                conditions.extend([

                    SessionEvent.new_status.is_not(None),

                    or_(

                        SessionEvent.previous_status.is_(None),

                        SessionEvent.previous_status
                        != SessionEvent.new_status,

                    ),

                ])

            offset = (
                (query.page - 1)
                * query.page_size
            )

            count_statement = select(
                func.count(SessionEvent.id)
            ).where(
                *conditions
            )

            count_result = await db.execute(
                count_statement
            )

            total = count_result.scalar_one()

            statement = select(
                SessionEvent
            ).options(

                selectinload(SessionEvent.actor),

            ).where(
                *conditions
            ).order_by(

                SessionEvent.created_at.asc(),

                SessionEvent.id.asc(),

            ).offset(
                offset
            ).limit(
                query.page_size
            )

            result = await db.execute(statement)

            events = result.scalars().all()

            total_pages = math.ceil(
                total / query.page_size
            )

            return SessionEventListResponse(

                session_id=session_id,

                items=[

                    SessionEventDetailResponse.model_validate(
                        event
                    )

                    for event in events

                ],

                total=total,

                page=query.page,

                page_size=query.page_size,

                total_pages=total_pages,

                has_next=query.page < total_pages,

                has_previous=query.page > 1,

            )

        except SQLAlchemyError as exc:

            await self.handle_database_error(
                db,
                exc,
            )


# ==========================================
# Global Session Service
# ==========================================

session_service = SessionService()
