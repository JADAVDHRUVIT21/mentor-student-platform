
from typing import Annotated, Awaitable, TypeVar
from uuid import UUID

from fastapi import (
    APIRouter,
    HTTPException,
    Query,
    Request,
    Response,
)

from pydantic import BaseModel

from app.api.dependencies import AuthenticatedUser

from app.core.rate_limiter import limiter

from app.collaboration.constants import (
    CollaborationErrorCode,
)

from app.collaboration.document import (
    CollaborationDocumentError,
)

from app.collaboration.schemas import (
    CodeDocumentDetailResponse,
    CodeDocumentSaveRequest,
    CodeDocumentSaveResponse,
    CodeDocumentStatusResponse,
    CodeSnapshotQueryParams,
    CodeSnapshotListResponse,
    CodeSnapshotDetailResponse,
    CodeDownloadResponse,
)

from app.collaboration.service import (
    collaboration_service,
)


# ==========================================
# Collaboration API Router
# ==========================================

router = APIRouter(
    prefix="/sessions",
    tags=["Collaborative Code Editor"],
)


ResponseModel = TypeVar(
    "ResponseModel",
    bound=BaseModel,
)


# ==========================================
# Collaboration HTTP Error Handling
# ==========================================

def collaboration_http_error(
    error: CollaborationDocumentError,
) -> HTTPException:

    code = error.code

    if code == CollaborationErrorCode.DOCUMENT_NOT_FOUND:

        status_code = 404

    elif code == CollaborationErrorCode.PERMISSION_DENIED:

        status_code = 403

    elif code in {
        CollaborationErrorCode.DOCUMENT_ALREADY_EXISTS,
        CollaborationErrorCode.DOCUMENT_LOCKED,
        CollaborationErrorCode.DOCUMENT_ARCHIVED,
        CollaborationErrorCode.SESSION_NOT_ACTIVE,
        CollaborationErrorCode.SESSION_ENDED,
    }:

        status_code = 409

    elif code in {
        CollaborationErrorCode.DOCUMENT_TOO_LARGE,
        CollaborationErrorCode.UPDATE_TOO_LARGE,
    }:

        status_code = 413

    elif code == CollaborationErrorCode.RATE_LIMIT_EXCEEDED:

        status_code = 429

    elif code in {
        CollaborationErrorCode.SERVICE_UNAVAILABLE,
        CollaborationErrorCode.CACHE_CAPACITY_EXCEEDED,
    }:

        status_code = 503

    elif code in {
        CollaborationErrorCode.SAVE_TIMEOUT,
        CollaborationErrorCode.SYNC_TIMEOUT,
    }:

        status_code = 504

    elif code in {
        CollaborationErrorCode.INVALID_DOCUMENT,
        CollaborationErrorCode.INVALID_UPDATE,
        CollaborationErrorCode.INVALID_STATE_VECTOR,
        CollaborationErrorCode.INVALID_CURSOR,
        CollaborationErrorCode.INVALID_AWARENESS,
        CollaborationErrorCode.UNSUPPORTED_LANGUAGE,
        CollaborationErrorCode.UNSUPPORTED_UPDATE_FORMAT,
    }:

        status_code = 422

    else:

        status_code = 500

    message = (
        error.message
        if status_code < 500
        else "Collaboration service could not complete the request."
    )

    return HTTPException(
        status_code=status_code,
        detail={
            "code": code.value,
            "message": message,
        },
        headers={
            "Cache-Control": "no-store",
        },
    )


# ==========================================
# Validated Collaboration Response
# ==========================================

async def document_response(
    operation: Awaitable[ResponseModel],
    response: Response,
) -> ResponseModel:

    try:

        result = await operation

    except CollaborationDocumentError as exc:

        raise collaboration_http_error(exc) from exc

    response.headers["Cache-Control"] = "no-store"

    return result


# ==========================================
# Initialize Collaborative Document
# ==========================================

@router.post(
    "/{session_id}/code/initialize",
    response_model=CodeDocumentDetailResponse,
    summary="Initialize collaborative document",
    description=(
        "Initialize or retrieve the collaborative "
        "document for an authorized active session."
    ),
)
@limiter.limit("10/minute")
async def initialize_document(
    request: Request,
    response: Response,
    session_id: UUID,
    current_user: AuthenticatedUser,
) -> CodeDocumentDetailResponse:

    return await document_response(
        collaboration_service.initialize_document(
            session_id=session_id,
            user_id=current_user.id,
        ),
        response,
    )


# ==========================================
# Get Collaborative Document
# ==========================================

@router.get(
    "/{session_id}/code",
    response_model=CodeDocumentDetailResponse,
    summary="Get collaborative document",
)
@limiter.limit("60/minute")
async def get_document(
    request: Request,
    response: Response,
    session_id: UUID,
    current_user: AuthenticatedUser,
) -> CodeDocumentDetailResponse:

    return await document_response(
        collaboration_service.get_document(
            session_id=session_id,
            user_id=current_user.id,
        ),
        response,
    )


# ==========================================
# Manually Save Collaborative Document
# ==========================================

@router.post(
    "/{session_id}/code/save",
    response_model=CodeDocumentSaveResponse,
    summary="Save collaborative document",
)
@limiter.limit("20/minute")
async def save_document(
    request: Request,
    response: Response,
    session_id: UUID,
    current_user: AuthenticatedUser,
    payload: CodeDocumentSaveRequest,
) -> CodeDocumentSaveResponse:

    return await document_response(
        collaboration_service.save_document(
            session_id=session_id,
            user_id=current_user.id,
            request=payload,
        ),
        response,
    )


# ==========================================
# Get Collaborative Document Status
# ==========================================

@router.get(
    "/{session_id}/code/status",
    response_model=CodeDocumentStatusResponse,
    summary="Get document status",
)
@limiter.limit("60/minute")
async def get_document_status(
    request: Request,
    response: Response,
    session_id: UUID,
    current_user: AuthenticatedUser,
) -> CodeDocumentStatusResponse:

    return await document_response(
        collaboration_service.get_document_status(
            session_id=session_id,
            user_id=current_user.id,
        ),
        response,
    )


# ==========================================
# List Document Snapshots
# ==========================================

@router.get(
    "/{session_id}/code/snapshots",
    response_model=CodeSnapshotListResponse,
    summary="List document snapshots",
)
@limiter.limit("30/minute")
async def list_snapshots(
    request: Request,
    response: Response,
    session_id: UUID,
    current_user: AuthenticatedUser,
    query: Annotated[
        CodeSnapshotQueryParams,
        Query(),
    ],
) -> CodeSnapshotListResponse:

    return await document_response(
        collaboration_service.list_snapshots(
            session_id=session_id,
            user_id=current_user.id,
            query=query,
        ),
        response,
    )


# ==========================================
# Get Individual Document Snapshot
# ==========================================

@router.get(
    "/{session_id}/code/snapshots/{snapshot_id}",
    response_model=CodeSnapshotDetailResponse,
    summary="Get document snapshot",
)
@limiter.limit("30/minute")
async def get_snapshot(
    request: Request,
    response: Response,
    session_id: UUID,
    snapshot_id: UUID,
    current_user: AuthenticatedUser,
) -> CodeSnapshotDetailResponse:

    return await document_response(
        collaboration_service.get_snapshot(
            session_id=session_id,
            user_id=current_user.id,
            snapshot_id=snapshot_id,
        ),
        response,
    )


# ==========================================
# Download Collaborative Source Code
# ==========================================

@router.get(
    "/{session_id}/code/download",
    response_model=CodeDownloadResponse,
    summary="Get source code for download",
)
@limiter.limit("20/minute")
async def download_document(
    request: Request,
    response: Response,
    session_id: UUID,
    current_user: AuthenticatedUser,
) -> CodeDownloadResponse:

    return await document_response(
        collaboration_service.download_document(
            session_id=session_id,
            user_id=current_user.id,
        ),
        response,
    )