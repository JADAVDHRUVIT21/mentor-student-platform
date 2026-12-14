
from fastapi import (
    APIRouter,
    Request,
    status,
)

from app.api.dependencies import (
    DatabaseSession,
    StudentUser,
)

from app.core.rate_limiter import limiter

from app.schemas.student_profile import (
    StudentProfileCreate,
    StudentProfileUpdate,
    StudentCompleteProfileResponse,
)

from app.services.student_profile_service import (
    student_profile_service,
)


# ==========================================
# Student Router
# ==========================================

router = APIRouter(
    prefix="/students",
    tags=["Students"],
)


# ==========================================
# Student API Rate Limits
# ==========================================

class StudentRateLimits:

    CREATE_PROFILE = "5/minute"

    UPDATE_PROFILE = "20/minute"

    GET_PROFILE = "60/minute"


# ==========================================
# Get Own Student Profile
# ==========================================

@router.get(
    "/me",
    response_model=StudentCompleteProfileResponse,
    status_code=status.HTTP_200_OK,
    summary="Get own student profile",
    description=(
        "Retrieve the authenticated student's "
        "educational and professional profile."
    ),
)
@limiter.limit(StudentRateLimits.GET_PROFILE)
async def get_my_student_profile(
    request: Request,
    db: DatabaseSession,
    current_user: StudentUser,
):

    profile = await student_profile_service.get_my_profile(
        db=db,
        current_user=current_user,
    )

    return profile


# ==========================================
# Create Student Profile
# ==========================================

@router.post(
    "/me",
    response_model=StudentCompleteProfileResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create student profile",
    description=(
        "Create an educational and professional "
        "profile for the authenticated student."
    ),
)
@limiter.limit(StudentRateLimits.CREATE_PROFILE)
async def create_student_profile(
    request: Request,
    payload: StudentProfileCreate,
    db: DatabaseSession,
    current_user: StudentUser,
):

    profile = await student_profile_service.create_profile(
        db=db,
        current_user=current_user,
        payload=payload,
    )

    return profile


# ==========================================
# Update Own Student Profile
# ==========================================

@router.patch(
    "/me",
    response_model=StudentCompleteProfileResponse,
    status_code=status.HTTP_200_OK,
    summary="Update student profile",
    description=(
        "Partially update the authenticated student's "
        "education, skills, interests, learning goals "
        "and professional links."
    ),
)
@limiter.limit(StudentRateLimits.UPDATE_PROFILE)
async def update_student_profile(
    request: Request,
    payload: StudentProfileUpdate,
    db: DatabaseSession,
    current_user: StudentUser,
):

    profile = await student_profile_service.update_profile(
        db=db,
        current_user=current_user,
        payload=payload,
    )

    return profile