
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
    AuthenticatedUser,
    MentorUser,
    StudentUser,
)

from app.core.rate_limiter import limiter

from app.schemas.session import (
    SessionCreate,
    SessionRejectRequest,
    SessionCancelRequest,
    SessionDetailResponse,
    SessionQueryParams,
    SessionListResponse,
    SessionActionResponse,
    SessionAccessResponse,
    SessionJoinResponse,
    SessionEventQueryParams,
    SessionEventListResponse,
)

from app.services.session_service import (
    session_service,
)

from app.services.session_lifecycle_service import (
    session_lifecycle_service,
)

from app.services.session_access_service import (
    session_access_service,
)


# ==========================================
# Session Router
# ==========================================

router = APIRouter(
    prefix="/sessions",
    tags=["Sessions"],
)


# ==========================================
# Create Session Booking
# ==========================================

@router.post(
    "",
    response_model=SessionDetailResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Request a mentor session",
    description=(
        "Book an available mentor time slot. "
        "Only students can request sessions. "
        "The session initially has pending status."
    ),
)
@limiter.limit("10/minute")
async def create_session(
    request: Request,
    payload: SessionCreate,
    db: DatabaseSession,
    current_user: StudentUser,
) -> SessionDetailResponse:

    return await session_service.create_session(
        db=db,
        current_user=current_user,
        payload=payload,
    )


# ==========================================
# Get My Sessions
# ==========================================

@router.get(
    "/me",
    response_model=SessionListResponse,
    status_code=status.HTTP_200_OK,
    summary="Get my sessions",
    description=(
        "Retrieve sessions belonging to the "
        "authenticated mentor or student, with "
        "pagination and scheduling filters."
    ),
)
@limiter.limit("60/minute")
async def get_my_sessions(
    request: Request,
    db: DatabaseSession,
    current_user: AuthenticatedUser,
    query: Annotated[
        SessionQueryParams,
        Query(),
    ],
) -> SessionListResponse:

    return await session_service.get_my_sessions(
        db=db,
        current_user=current_user,
        query=query,
    )


# ==========================================
# Get Session Details
# ==========================================

@router.get(
    "/{session_id}",
    response_model=SessionDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Get session details",
    description=(
        "Retrieve detailed session information. "
        "Only the assigned mentor and student "
        "can access this session."
    ),
)
@limiter.limit("60/minute")
async def get_session_details(
    request: Request,
    session_id: UUID,
    db: DatabaseSession,
    current_user: AuthenticatedUser,
) -> SessionDetailResponse:

    return await session_service.get_session_details(
        db=db,
        current_user=current_user,
        session_id=session_id,
    )


# ==========================================
# Accept Session
# ==========================================

@router.post(
    "/{session_id}/accept",
    response_model=SessionActionResponse,
    status_code=status.HTTP_200_OK,
    summary="Accept session request",
    description=(
        "Allow the assigned mentor to accept "
        "a pending session before its scheduled "
        "starting time."
    ),
)
@limiter.limit("20/minute")
async def accept_session(
    request: Request,
    session_id: UUID,
    db: DatabaseSession,
    current_user: MentorUser,
) -> SessionActionResponse:

    return await session_lifecycle_service.accept_session(
        db=db,
        current_user=current_user,
        session_id=session_id,
    )


# ==========================================
# Reject Session
# ==========================================

@router.post(
    "/{session_id}/reject",
    response_model=SessionActionResponse,
    status_code=status.HTTP_200_OK,
    summary="Reject session request",
    description=(
        "Allow the assigned mentor to reject "
        "a pending session request with an "
        "optional rejection reason."
    ),
)
@limiter.limit("20/minute")
async def reject_session(
    request: Request,
    session_id: UUID,
    db: DatabaseSession,
    current_user: MentorUser,
    payload: SessionRejectRequest | None = None,
) -> SessionActionResponse:

    if payload is None:

        payload = SessionRejectRequest()

    return await session_lifecycle_service.reject_session(
        db=db,
        current_user=current_user,
        session_id=session_id,
        payload=payload,
    )


# ==========================================
# Cancel Session
# ==========================================

@router.post(
    "/{session_id}/cancel",
    response_model=SessionActionResponse,
    status_code=status.HTTP_200_OK,
    summary="Cancel session",
    description=(
        "Allow either assigned participant "
        "to cancel a pending or confirmed session "
        "before its scheduled starting time."
    ),
)
@limiter.limit("20/minute")
async def cancel_session(
    request: Request,
    session_id: UUID,
    db: DatabaseSession,
    current_user: AuthenticatedUser,
    payload: SessionCancelRequest | None = None,
) -> SessionActionResponse:

    if payload is None:

        payload = SessionCancelRequest()

    return await session_lifecycle_service.cancel_session(
        db=db,
        current_user=current_user,
        session_id=session_id,
        payload=payload,
    )


# ==========================================
# Get Session Access Permissions
# ==========================================

@router.get(
    "/{session_id}/access",
    response_model=SessionAccessResponse,
    status_code=status.HTTP_200_OK,
    summary="Get session access permissions",
    description=(
        "Retrieve current session permissions "
        "based on participant role, session status "
        "and server time. Includes waiting room "
        "opening time and collaboration permissions."
    ),
)
@limiter.limit("60/minute")
async def get_session_access(
    request: Request,
    session_id: UUID,
    db: DatabaseSession,
    current_user: AuthenticatedUser,
) -> SessionAccessResponse:

    return await session_access_service.get_session_access(
        db=db,
        current_user=current_user,
        session_id=session_id,
    )


# ==========================================
# Join Session
# ==========================================

@router.post(
    "/{session_id}/join",
    response_model=SessionJoinResponse,
    status_code=status.HTTP_200_OK,
    summary="Join session or waiting room",
    description=(
        "Authorize an assigned participant to "
        "join a confirmed or running session. "
        "The waiting room opens five minutes "
        "before the scheduled starting time."
    ),
)
@limiter.limit("15/minute")
async def join_session(
    request: Request,
    session_id: UUID,
    db: DatabaseSession,
    current_user: AuthenticatedUser,
) -> SessionJoinResponse:

    return await session_access_service.join_session(
        db=db,
        current_user=current_user,
        session_id=session_id,
    )


# ==========================================
# Start Session
# ==========================================

@router.post(
    "/{session_id}/start",
    response_model=SessionActionResponse,
    status_code=status.HTTP_200_OK,
    summary="Start confirmed session",
    description=(
        "Allow the assigned mentor to start "
        "a confirmed session during its scheduled "
        "time window."
    ),
)
@limiter.limit("10/minute")
async def start_session(
    request: Request,
    session_id: UUID,
    db: DatabaseSession,
    current_user: MentorUser,
) -> SessionActionResponse:

    return await session_lifecycle_service.start_session(
        db=db,
        current_user=current_user,
        session_id=session_id,
    )


# ==========================================
# End Session
# ==========================================

@router.post(
    "/{session_id}/end",
    response_model=SessionActionResponse,
    status_code=status.HTTP_200_OK,
    summary="Complete running session",
    description=(
        "Allow the assigned mentor to complete "
        "an in-progress session. Live collaboration "
        "authorization ends when the session completes."
    ),
)
@limiter.limit("10/minute")
async def end_session(
    request: Request,
    session_id: UUID,
    db: DatabaseSession,
    current_user: MentorUser,
) -> SessionActionResponse:

    return await session_lifecycle_service.end_session(
        db=db,
        current_user=current_user,
        session_id=session_id,
    )


# ==========================================
# Get Session Event History
# ==========================================

@router.get(
    "/{session_id}/events",
    response_model=SessionEventListResponse,
    status_code=status.HTTP_200_OK,
    summary="Get session event history",
    description=(
        "Retrieve the chronological audit history "
        "of a session. Only assigned participants "
        "can view session events."
    ),
)
@limiter.limit("60/minute")
async def get_session_events(
    request: Request,
    session_id: UUID,
    db: DatabaseSession,
    current_user: AuthenticatedUser,
    query: Annotated[
        SessionEventQueryParams,
        Query(),
    ],
) -> SessionEventListResponse:

    return await session_service.get_session_events(
        db=db,
        current_user=current_user,
        session_id=session_id,
        query=query,
    )