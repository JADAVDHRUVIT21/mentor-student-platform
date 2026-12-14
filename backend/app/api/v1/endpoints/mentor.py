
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

from app.schemas.mentor_profile import (
    MentorProfileCreate,
    MentorProfileUpdate,
    MentorPublicProfileResponse,
    MentorSearchParams,
    MentorListResponse,
)

from app.services.mentor_profile_service import (
    mentor_profile_service,
)


# ==========================================
# Mentor Router
# ==========================================

router = APIRouter(
    prefix="/mentors",
    tags=["Mentors"],
)


# ==========================================
# Mentor API Rate Limits
# ==========================================

class MentorRateLimits:

    CREATE_PROFILE = "5/minute"

    UPDATE_PROFILE = "20/minute"

    GET_PROFILE = "60/minute"

    LIST_MENTORS = "60/minute"


# ==========================================
# Get Own Mentor Profile
# ==========================================

@router.get(
    "/me",
    response_model=MentorPublicProfileResponse,
    status_code=status.HTTP_200_OK,
    summary="Get own mentor profile",
    description=(
        "Retrieve the authenticated mentor's "
        "professional profile."
    ),
)
@limiter.limit(MentorRateLimits.GET_PROFILE)
async def get_my_mentor_profile(
    request: Request,
    db: DatabaseSession,
    current_user: MentorUser,
):

    profile = await mentor_profile_service.get_my_profile(
        db=db,
        current_user=current_user,
    )

    return profile


# ==========================================
# Create Mentor Profile
# ==========================================

@router.post(
    "/me",
    response_model=MentorPublicProfileResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create mentor profile",
    description=(
        "Create a professional mentor profile "
        "for the authenticated mentor."
    ),
)
@limiter.limit(MentorRateLimits.CREATE_PROFILE)
async def create_mentor_profile(
    request: Request,
    payload: MentorProfileCreate,
    db: DatabaseSession,
    current_user: MentorUser,
):

    profile = await mentor_profile_service.create_profile(
        db=db,
        current_user=current_user,
        payload=payload,
    )

    return profile


# ==========================================
# Update Own Mentor Profile
# ==========================================

@router.patch(
    "/me",
    response_model=MentorPublicProfileResponse,
    status_code=status.HTTP_200_OK,
    summary="Update mentor profile",
    description=(
        "Partially update the authenticated "
        "mentor's professional profile."
    ),
)
@limiter.limit(MentorRateLimits.UPDATE_PROFILE)
async def update_mentor_profile(
    request: Request,
    payload: MentorProfileUpdate,
    db: DatabaseSession,
    current_user: MentorUser,
):

    profile = await mentor_profile_service.update_profile(
        db=db,
        current_user=current_user,
        payload=payload,
    )

    return profile


# ==========================================
# List and Search Mentors
# ==========================================

@router.get(
    "",
    response_model=MentorListResponse,
    status_code=status.HTTP_200_OK,
    summary="Discover mentors",
    description=(
        "Search and filter active mentors by name, "
        "specialization, technical skills, experience "
        "and availability with pagination."
    ),
)
@limiter.limit(MentorRateLimits.LIST_MENTORS)
async def list_mentors(
    request: Request,
    db: DatabaseSession,
    current_user: AuthenticatedUser,
    params: Annotated[
        MentorSearchParams,
        Query(),
    ],
):

    mentors = await mentor_profile_service.list_mentors(
        db=db,
        params=params,
    )

    return mentors


# ==========================================
# Get Mentor Profile by ID
# ==========================================

@router.get(
    "/{mentor_id}",
    response_model=MentorPublicProfileResponse,
    status_code=status.HTTP_200_OK,
    summary="Get mentor profile by ID",
    description=(
        "Retrieve the professional profile of an "
        "active mentor using the mentor profile UUID."
    ),
)
@limiter.limit(MentorRateLimits.GET_PROFILE)
async def get_mentor_profile(
    request: Request,
    mentor_id: UUID,
    db: DatabaseSession,
    current_user: AuthenticatedUser,
):

    profile = await mentor_profile_service.get_public_profile(
        db=db,
        mentor_id=mentor_id,
    )

    return profile
