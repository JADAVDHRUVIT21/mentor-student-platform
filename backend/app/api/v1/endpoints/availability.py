
from typing import Annotated
from uuid import UUID

from fastapi import (
    APIRouter,
    Query,
    Request,
    status,
)

from app.api.dependencies import (
    DatabaseSession,
    MentorUser,
    AuthenticatedUser,
)

from app.core.rate_limiter import limiter

from app.schemas.mentor_availability import (
    MentorAvailabilityCreate,
    MentorAvailabilityUpdate,
    MentorAvailabilityResponse,
    MentorAvailabilityQueryParams,
    MentorAvailabilityListResponse,
    MentorAvailabilityDeleteResponse,
    MentorPublicAvailabilityQueryParams,
    MentorPublicAvailabilityListResponse,
)

from app.services.mentor_availability_service import (
    mentor_availability_service,
)


# ==========================================
# Availability Router
# ==========================================

router = APIRouter(
    prefix="/availability",
    tags=["Mentor Availability"],
)


# ==========================================
# Create Mentor Availability
# ==========================================

@router.post(
    "/me",
    response_model=MentorAvailabilityResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create mentor availability",
    description=(
        "Create a new availability slot for the "
        "authenticated mentor. Overlapping slots "
        "and invalid scheduling times are rejected."
    ),
)
@limiter.limit("20/minute")
async def create_availability(
    request: Request,
    payload: MentorAvailabilityCreate,
    db: DatabaseSession,
    current_user: MentorUser,
) -> MentorAvailabilityResponse:

    return await (
        mentor_availability_service.create_availability(

            db=db,

            current_user=current_user,

            payload=payload,

        )
    )


# ==========================================
# Get My Availability
# ==========================================

@router.get(
    "/me",
    response_model=MentorAvailabilityListResponse,
    status_code=status.HTTP_200_OK,
    summary="Get my availability",
    description=(
        "Retrieve the authenticated mentor's "
        "availability slots with pagination, "
        "date filtering and active status filtering."
    ),
)
@limiter.limit("60/minute")
async def get_my_availability(
    request: Request,
    db: DatabaseSession,
    current_user: MentorUser,
    query: Annotated[
        MentorAvailabilityQueryParams,
        Query(),
    ],
) -> MentorAvailabilityListResponse:

    return await (
        mentor_availability_service.get_my_availability(

            db=db,

            current_user=current_user,

            query=query,

        )
    )


# ==========================================
# Update Mentor Availability
# ==========================================

@router.patch(
    "/me/{availability_id}",
    response_model=MentorAvailabilityResponse,
    status_code=status.HTTP_200_OK,
    summary="Update mentor availability",
    description=(
        "Update an availability slot owned by the "
        "authenticated mentor. Slots with active "
        "bookings cannot be modified."
    ),
)
@limiter.limit("20/minute")
async def update_availability(
    request: Request,
    availability_id: UUID,
    payload: MentorAvailabilityUpdate,
    db: DatabaseSession,
    current_user: MentorUser,
) -> MentorAvailabilityResponse:

    return await (
        mentor_availability_service.update_availability(

            db=db,

            current_user=current_user,

            availability_id=availability_id,

            payload=payload,

        )
    )


# ==========================================
# Deactivate Mentor Availability
# ==========================================

@router.delete(
    "/me/{availability_id}",
    response_model=MentorAvailabilityDeleteResponse,
    status_code=status.HTTP_200_OK,
    summary="Deactivate mentor availability",
    description=(
        "Deactivate an availability slot without "
        "permanently deleting its database record. "
        "Slots with active sessions cannot be deactivated."
    ),
)
@limiter.limit("20/minute")
async def delete_availability(
    request: Request,
    availability_id: UUID,
    db: DatabaseSession,
    current_user: MentorUser,
) -> MentorAvailabilityDeleteResponse:

    return await (
        mentor_availability_service.delete_availability(

            db=db,

            current_user=current_user,

            availability_id=availability_id,

        )
    )


# ==========================================
# Get Public Mentor Availability
# ==========================================

@router.get(
    "/mentor/{mentor_id}",
    response_model=MentorPublicAvailabilityListResponse,
    status_code=status.HTTP_200_OK,
    summary="Get mentor bookable availability",
    description=(
        "Retrieve future, active and unreserved "
        "availability slots for a selected mentor. "
        "The mentor ID refers to the user's UUID, "
        "not the mentor profile UUID."
    ),
)
@limiter.limit("60/minute")
async def get_mentor_availability(
    request: Request,
    mentor_id: UUID,
    db: DatabaseSession,
    current_user: AuthenticatedUser,
    query: Annotated[
        MentorPublicAvailabilityQueryParams,
        Query(),
    ],
) -> MentorPublicAvailabilityListResponse:

    return await (
        mentor_availability_service.get_mentor_availability(

            db=db,

            current_user=current_user,

            mentor_id=mentor_id,

            query=query,

        )
    )