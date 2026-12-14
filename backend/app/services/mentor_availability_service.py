
import logging
import math

from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException, status

from sqlalchemy import exists, func, select

from sqlalchemy.exc import (
    IntegrityError,
    SQLAlchemyError,
)

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User, UserRole

from app.models.mentor_availability import (
    MentorAvailability,
)

from app.models.session import (
    Session,
    SessionStatus,
)

from app.schemas.mentor_availability import (
    MentorAvailabilityCreate,
    MentorAvailabilityUpdate,
    MentorAvailabilityResponse,
    MentorAvailabilityQueryParams,
    MentorAvailabilityListResponse,
    MentorAvailabilityDeleteResponse,
    MentorPublicAvailabilityResponse,
    MentorPublicAvailabilityQueryParams,
    MentorPublicAvailabilityListResponse,
    validate_availability_time_range,
    validate_future_availability,
)


logger = logging.getLogger(__name__)


# ==========================================
# Active Session Statuses
# ==========================================

ACTIVE_SESSION_STATUSES = (
    SessionStatus.PENDING.value,
    SessionStatus.CONFIRMED.value,
    SessionStatus.IN_PROGRESS.value,
)


# ==========================================
# Mentor Availability Service
# ==========================================

class MentorAvailabilityService:

    # ======================================
    # Validate Mentor Access
    # ======================================

    @staticmethod
    def validate_mentor(
        current_user: User,
    ) -> None:

        if not current_user.is_active:

            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your account is inactive.",
            )

        if current_user.role != UserRole.MENTOR.value:

            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=(
                    "Only mentors can manage availability."
                ),
            )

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
    # Validate Availability Times
    # ======================================

    @staticmethod
    def validate_time_range(
        start_time: datetime,
        end_time: datetime,
    ) -> None:

        try:

            validate_availability_time_range(
                start_time,
                end_time,
            )

            validate_future_availability(
                start_time,
                end_time,
            )

        except ValueError as exc:

            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=str(exc),
            ) from exc

    # ======================================
    # Database Error Handling
    # ======================================

    @staticmethod
    async def handle_database_error(
        db: AsyncSession,
        exc: SQLAlchemyError,
    ) -> None:

        await db.rollback()

        if isinstance(exc, IntegrityError):

            original_error = exc.orig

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

            if sqlstate in ("23P01", "23505"):

                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        "This availability conflicts with "
                        "an existing time slot."
                    ),
                ) from exc

            if sqlstate == "23514":

                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Invalid availability data.",
                ) from exc

            if sqlstate == "23503":

                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        "A related database record "
                        "is no longer available."
                    ),
                ) from exc

        logger.error(
            "Mentor availability database operation failed."
        )

        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Unable to process availability right now. "
                "Please try again later."
            ),
        ) from exc

    # ======================================
    # Get Mentor's Own Availability
    # ======================================

    async def get_owned_availability(
        self,
        db: AsyncSession,
        mentor_id: UUID,
        availability_id: UUID,
        *,
        lock: bool = False,
    ) -> MentorAvailability:

        statement = select(
            MentorAvailability
        ).where(
            MentorAvailability.id == availability_id,
            MentorAvailability.mentor_id == mentor_id,
        ).execution_options(
            populate_existing=True,
        )

        if lock:

            statement = statement.with_for_update()

        result = await db.execute(statement)

        availability = result.scalar_one_or_none()

        if availability is None:

            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Availability slot not found.",
            )

        return availability

    # ======================================
    # Check Overlapping Availability
    # ======================================

    async def has_overlapping_availability(
        self,
        db: AsyncSession,
        mentor_id: UUID,
        start_time: datetime,
        end_time: datetime,
        exclude_id: UUID | None = None,
    ) -> bool:

        conditions = [

            MentorAvailability.mentor_id == mentor_id,

            MentorAvailability.is_active.is_(True),

            MentorAvailability.start_time < end_time,

            MentorAvailability.end_time > start_time,

        ]

        if exclude_id is not None:

            conditions.append(
                MentorAvailability.id != exclude_id
            )

        statement = select(
            exists().where(*conditions)
        )

        result = await db.execute(statement)

        return bool(result.scalar())

    # ======================================
    # Check Active Sessions for Availability
    # ======================================

    async def has_active_session(
        self,
        db: AsyncSession,
        availability_id: UUID,
    ) -> bool:

        statement = select(
            exists().where(

                Session.availability_id == availability_id,

                Session.status.in_(
                    ACTIVE_SESSION_STATUSES
                ),

            )
        )

        result = await db.execute(statement)

        return bool(result.scalar())

    # ======================================
    # Check Availability Booking History
    # ======================================

    async def has_session_history(
        self,
        db: AsyncSession,
        availability_id: UUID,
    ) -> bool:

        statement = select(
            exists().where(
                Session.availability_id == availability_id
            )
        )

        result = await db.execute(statement)

        return bool(result.scalar())

    # ======================================
    # Check Mentor Session Conflicts
    # ======================================

    async def has_overlapping_session(
        self,
        db: AsyncSession,
        mentor_id: UUID,
        start_time: datetime,
        end_time: datetime,
    ) -> bool:

        statement = select(
            exists().where(

                Session.mentor_id == mentor_id,

                Session.status.in_(
                    ACTIVE_SESSION_STATUSES
                ),

                Session.scheduled_start < end_time,

                Session.scheduled_end > start_time,

            )
        )

        result = await db.execute(statement)

        return bool(result.scalar())

    # ======================================
    # Create Availability
    # ======================================

    async def create_availability(
        self,
        db: AsyncSession,
        current_user: User,
        payload: MentorAvailabilityCreate,
    ) -> MentorAvailabilityResponse:

        self.validate_mentor(current_user)

        mentor_id = current_user.id

        start_time = payload.start_time

        end_time = payload.end_time

        if end_time is None:

            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Availability end time is required.",
            )

        self.validate_time_range(
            start_time,
            end_time,
        )

        try:

            if await self.has_overlapping_availability(
                db=db,
                mentor_id=mentor_id,
                start_time=start_time,
                end_time=end_time,
            ):

                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        "This time slot overlaps with "
                        "your existing availability."
                    ),
                )

            if await self.has_overlapping_session(
                db=db,
                mentor_id=mentor_id,
                start_time=start_time,
                end_time=end_time,
            ):

                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        "You already have a session "
                        "scheduled during this time."
                    ),
                )

            availability = MentorAvailability(

                mentor_id=mentor_id,

                start_time=start_time,

                end_time=end_time,

                is_active=True,

            )

            db.add(availability)

            await db.flush()

            await db.refresh(availability)

            response = (
                MentorAvailabilityResponse.model_validate(
                    availability
                )
            )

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

            raise

    # ======================================
    # Get My Availability List
    # ======================================

    async def get_my_availability(
        self,
        db: AsyncSession,
        current_user: User,
        query: MentorAvailabilityQueryParams,
    ) -> MentorAvailabilityListResponse:

        self.validate_mentor(current_user)

        conditions = [

            MentorAvailability.mentor_id
            == current_user.id,

        ]

        if query.is_active is not None:

            conditions.append(
                MentorAvailability.is_active.is_(
                    query.is_active
                )
            )

        if query.start_date is not None:

            conditions.append(
                MentorAvailability.end_time
                > query.start_date
            )

        if query.end_date is not None:

            conditions.append(
                MentorAvailability.start_time
                < query.end_date
            )

        offset = (
            (query.page - 1)
            * query.page_size
        )

        try:

            count_statement = select(
                func.count(MentorAvailability.id)
            ).where(
                *conditions
            )

            count_result = await db.execute(
                count_statement
            )

            total = count_result.scalar_one()

            statement = select(
                MentorAvailability
            ).where(
                *conditions
            ).order_by(

                MentorAvailability.start_time.asc(),

                MentorAvailability.id.asc(),

            ).offset(
                offset
            ).limit(
                query.page_size
            )

            result = await db.execute(statement)

            availability_items = result.scalars().all()

            total_pages = math.ceil(
                total / query.page_size
            )

            return MentorAvailabilityListResponse(

                items=[
                    MentorAvailabilityResponse.model_validate(
                        item
                    )
                    for item in availability_items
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

            raise

    # ======================================
    # Update Availability
    # ======================================

    async def update_availability(
        self,
        db: AsyncSession,
        current_user: User,
        availability_id: UUID,
        payload: MentorAvailabilityUpdate,
    ) -> MentorAvailabilityResponse:

        self.validate_mentor(current_user)

        mentor_id = current_user.id

        try:

            availability = (
                await self.get_owned_availability(

                    db=db,

                    mentor_id=mentor_id,

                    availability_id=availability_id,

                    lock=True,

                )
            )

            update_data = payload.model_dump(
                exclude_unset=True
            )

            new_start_time = update_data.get(
                "start_time",
                availability.start_time,
            )

            new_end_time = update_data.get(
                "end_time",
                availability.end_time,
            )

            new_is_active = update_data.get(
                "is_active",
                availability.is_active,
            )

            time_changed = (

                new_start_time
                != availability.start_time

                or new_end_time
                != availability.end_time

            )

            active_changed = (
                new_is_active
                != availability.is_active
            )

            if not time_changed and not active_changed:

                response = (
                    MentorAvailabilityResponse.model_validate(
                        availability
                    )
                )

                await db.commit()

                return response

            # Do not change booked availability.

            if await self.has_active_session(
                db=db,
                availability_id=availability.id,
            ):

                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        "Availability cannot be modified "
                        "while it has an active session."
                    ),
                )

            # Preserve historical booking timestamps.

            if time_changed:

                if await self.has_session_history(
                    db=db,
                    availability_id=availability.id,
                ):

                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail=(
                            "Availability with session history "
                            "cannot be rescheduled. "
                            "Create a new availability slot."
                        ),
                    )

            now = datetime.now(timezone.utc)

            if time_changed or new_is_active:

                if availability.start_time <= now:

                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail=(
                            "Past or already started "
                            "availability cannot be rescheduled "
                            "or reactivated."
                        ),
                    )

                self.validate_time_range(
                    new_start_time,
                    new_end_time,
                )

            if new_is_active:

                if await self.has_overlapping_availability(

                    db=db,

                    mentor_id=mentor_id,

                    start_time=new_start_time,

                    end_time=new_end_time,

                    exclude_id=availability.id,

                ):

                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail=(
                            "The updated time slot overlaps "
                            "with existing availability."
                        ),
                    )

                if await self.has_overlapping_session(

                    db=db,

                    mentor_id=mentor_id,

                    start_time=new_start_time,

                    end_time=new_end_time,

                ):

                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail=(
                            "You already have a session "
                            "scheduled during this time."
                        ),
                    )

            availability.start_time = new_start_time

            availability.end_time = new_end_time

            availability.is_active = new_is_active

            await db.flush()

            await db.refresh(availability)

            response = (
                MentorAvailabilityResponse.model_validate(
                    availability
                )
            )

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

            raise

    # ======================================
    # Deactivate Availability
    # ======================================

    async def delete_availability(
        self,
        db: AsyncSession,
        current_user: User,
        availability_id: UUID,
    ) -> MentorAvailabilityDeleteResponse:

        self.validate_mentor(current_user)

        mentor_id = current_user.id

        try:

            availability = (
                await self.get_owned_availability(

                    db=db,

                    mentor_id=mentor_id,

                    availability_id=availability_id,

                    lock=True,

                )
            )

            if not availability.is_active:

                response = MentorAvailabilityDeleteResponse(

                    message=(
                        "Availability is already deactivated."
                    ),

                    id=availability.id,

                    is_active=False,

                )

                await db.commit()

                return response

            if await self.has_active_session(

                db=db,

                availability_id=availability.id,

            ):

                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        "Availability cannot be deactivated "
                        "while it has an active session."
                    ),
                )

            availability.is_active = False

            await db.flush()

            response = MentorAvailabilityDeleteResponse(

                id=availability.id,

                is_active=False,

            )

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

            raise

    # ======================================
    # Get Public Mentor Availability
    # ======================================

    async def get_mentor_availability(
        self,
        db: AsyncSession,
        current_user: User,
        mentor_id: UUID,
        query: MentorPublicAvailabilityQueryParams,
    ) -> MentorPublicAvailabilityListResponse:

        self.validate_user(current_user)

        now = datetime.now(timezone.utc)

        try:

            # Verify the requested mentor exists.

            mentor_statement = select(
                User.id
            ).where(

                User.id == mentor_id,

                User.role == UserRole.MENTOR.value,

                User.is_active.is_(True),

            )

            mentor_result = await db.execute(
                mentor_statement
            )

            if mentor_result.scalar_one_or_none() is None:

                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Mentor not found.",
                )

            # Exclude booked or overlapping slots.

            booked_session_exists = exists(
                select(Session.id).where(

                    Session.mentor_id
                    == MentorAvailability.mentor_id,

                    Session.status.in_(
                        ACTIVE_SESSION_STATUSES
                    ),

                    Session.scheduled_start
                    < MentorAvailability.end_time,

                    Session.scheduled_end
                    > MentorAvailability.start_time,

                )
            ).correlate(
                MentorAvailability
            )

            conditions = [

                MentorAvailability.mentor_id == mentor_id,

                MentorAvailability.is_active.is_(True),

                MentorAvailability.start_time > now,

                ~booked_session_exists,

            ]

            if query.start_date is not None:

                conditions.append(
                    MentorAvailability.end_time
                    > query.start_date
                )

            if query.end_date is not None:

                conditions.append(
                    MentorAvailability.start_time
                    < query.end_date
                )

            offset = (
                (query.page - 1)
                * query.page_size
            )

            count_statement = select(
                func.count(MentorAvailability.id)
            ).where(
                *conditions
            )

            count_result = await db.execute(
                count_statement
            )

            total = count_result.scalar_one()

            statement = select(
                MentorAvailability
            ).where(
                *conditions
            ).order_by(

                MentorAvailability.start_time.asc(),

                MentorAvailability.id.asc(),

            ).offset(
                offset
            ).limit(
                query.page_size
            )

            result = await db.execute(statement)

            availability_items = result.scalars().all()

            total_pages = math.ceil(
                total / query.page_size
            )

            return MentorPublicAvailabilityListResponse(

                items=[
                    MentorPublicAvailabilityResponse.model_validate(
                        item
                    )
                    for item in availability_items
                ],

                total=total,

                page=query.page,

                page_size=query.page_size,

                total_pages=total_pages,

                has_next=query.page < total_pages,

                has_previous=query.page > 1,

            )

        except HTTPException:

            await db.rollback()

            raise

        except SQLAlchemyError as exc:

            await self.handle_database_error(
                db,
                exc,
            )

            raise


# ==========================================
# Global Mentor Availability Service
# ==========================================

mentor_availability_service = (
    MentorAvailabilityService()
)
