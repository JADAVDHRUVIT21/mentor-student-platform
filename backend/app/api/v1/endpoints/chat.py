
import asyncio

from typing import Annotated
from uuid import UUID

from fastapi import (
    APIRouter,
    HTTPException,
    Path,
    Query,
    Request,
    Response,
)

from pydantic import ValidationError

from app.api.dependencies import AuthenticatedUser

from app.core.rate_limiter import limiter

from app.chat.constants import (
    ChatErrorCode,
    ChatMessageType,
    CHAT_DEFAULT_PAGE_SIZE,
    CHAT_MAX_PAGE_SIZE,
)

from app.chat.schemas import (
    ChatHistoryQueryParams,
    ChatHistoryResponse,
    ChatMessageResponse,
    ChatSyncRequest,
    ChatSyncResponse,
    ChatStatusResponse,
    ChatStatisticsResponse,
)

from app.chat.service import ChatServiceError

from app.chat.history import chat_history_service

from app.chat.snippets import code_snippet_service


# ==========================================
# Chat API Router
# ==========================================

router = APIRouter(
    prefix="/sessions",
    tags=["Real-Time Chat"],
)


# ==========================================
# Database Sequence Limits
# ==========================================

MAX_DATABASE_SEQUENCE = (2 ** 63) - 1


# ==========================================
# Convert Chat Errors to HTTP Errors
# ==========================================

def chat_http_error(
    error: ChatServiceError,
) -> HTTPException:

    code = error.code

    if code in {
        ChatErrorCode.SESSION_NOT_FOUND,
        ChatErrorCode.MESSAGE_NOT_FOUND,
    }:

        status_code = 404

    elif code == ChatErrorCode.PERMISSION_DENIED:

        status_code = 403

    elif code in {
        ChatErrorCode.SESSION_NOT_ACTIVE,
        ChatErrorCode.SESSION_ENDED,
        ChatErrorCode.DUPLICATE_MESSAGE_CONFLICT,
    }:

        status_code = 409

    elif code in {
        ChatErrorCode.MESSAGE_TOO_LARGE,
        ChatErrorCode.CODE_SNIPPET_TOO_LARGE,
    }:

        status_code = 413

    elif code == ChatErrorCode.RATE_LIMIT_EXCEEDED:

        status_code = 429

    elif code in {
        ChatErrorCode.CHAT_DISABLED,
        ChatErrorCode.SERVICE_UNAVAILABLE,
    }:

        status_code = 503

    elif code in {
        ChatErrorCode.HISTORY_TIMEOUT,
        ChatErrorCode.PERSISTENCE_TIMEOUT,
        ChatErrorCode.DELIVERY_TIMEOUT,
    }:

        status_code = 504

    elif code in {
        ChatErrorCode.INVALID_MESSAGE,
        ChatErrorCode.INVALID_MESSAGE_TYPE,
        ChatErrorCode.EMPTY_MESSAGE,
        ChatErrorCode.INVALID_CODE_SNIPPET,
        ChatErrorCode.UNSUPPORTED_LANGUAGE,
        ChatErrorCode.INVALID_TYPING_EVENT,
        ChatErrorCode.INVALID_PAGINATION,
        ChatErrorCode.INVALID_SYSTEM_EVENT,
    }:

        status_code = 422

    else:

        status_code = 500

    headers = {
        "Cache-Control": "no-store",
    }

    if error.retry_after_seconds is not None:

        headers["Retry-After"] = str(
            error.retry_after_seconds
        )

    message = (
        error.message
        if status_code < 500
        else "Chat service could not complete the request."
    )

    return HTTPException(
        status_code=status_code,
        detail={
            "code": code.value,
            "message": message,
            "recoverable": error.recoverable,
            "retry_after_seconds": (
                error.retry_after_seconds
            ),
        },
        headers=headers,
    )


# ==========================================
# Execute Chat Service Operation
# ==========================================

async def chat_response(
    operation,
    response: Response,
):

    response.headers["Cache-Control"] = (
        "no-store"
    )

    try:

        return await operation

    except asyncio.CancelledError:

        raise

    except ChatServiceError as exc:

        raise chat_http_error(exc) from exc


# ==========================================
# 1. Retrieve Chat Message History
# ==========================================

@router.get(
    "/{session_id}/chat/messages",
    response_model=ChatHistoryResponse,
    summary="Retrieve session chat history",
)
@limiter.limit("60/minute")
async def get_chat_history(
    request: Request,
    response: Response,
    session_id: UUID,
    current_user: AuthenticatedUser,
    limit: Annotated[
        int,
        Query(
            ge=1,
            le=CHAT_MAX_PAGE_SIZE,
        ),
    ] = CHAT_DEFAULT_PAGE_SIZE,
    before_sequence: Annotated[
        int | None,
        Query(
            ge=1,
            le=MAX_DATABASE_SEQUENCE,
        ),
    ] = None,
    after_sequence: Annotated[
        int | None,
        Query(
            ge=0,
            le=MAX_DATABASE_SEQUENCE,
        ),
    ] = None,
    message_type: ChatMessageType | None = None,
):

    try:

        query = ChatHistoryQueryParams(
            limit=limit,
            before_sequence=before_sequence,
            after_sequence=after_sequence,
            message_type=message_type,
        )

    except ValidationError as exc:

        error = ChatServiceError(
            code=ChatErrorCode.INVALID_PAGINATION,
            message="Invalid chat history pagination.",
        )

        raise chat_http_error(error) from exc

    return await chat_response(
        chat_history_service.get_history(
            session_id=session_id,
            user_id=current_user.id,
            query=query,
        ),
        response,
    )


# ==========================================
# 2. Retrieve Message by Sequence
# ==========================================

@router.get(
    "/{session_id}/chat/messages/sequence/{sequence}",
    response_model=ChatMessageResponse,
    summary="Retrieve chat message by sequence",
)
@limiter.limit("60/minute")
async def get_chat_message_by_sequence(
    request: Request,
    response: Response,
    session_id: UUID,
    sequence: Annotated[
        int,
        Path(
            ge=1,
            le=MAX_DATABASE_SEQUENCE,
        ),
    ],
    current_user: AuthenticatedUser,
):

    return await chat_response(
        chat_history_service.get_message_by_sequence(
            session_id=session_id,
            user_id=current_user.id,
            sequence=sequence,
        ),
        response,
    )


# ==========================================
# 3. Retrieve Individual Chat Message
# ==========================================

@router.get(
    "/{session_id}/chat/messages/{message_id}",
    response_model=ChatMessageResponse,
    summary="Retrieve individual chat message",
)
@limiter.limit("60/minute")
async def get_chat_message(
    request: Request,
    response: Response,
    session_id: UUID,
    message_id: UUID,
    current_user: AuthenticatedUser,
):

    return await chat_response(
        chat_history_service.get_message(
            session_id=session_id,
            user_id=current_user.id,
            message_id=message_id,
        ),
        response,
    )


# ==========================================
# 4. Synchronize Missed Chat Messages
# ==========================================

@router.post(
    "/{session_id}/chat/sync",
    response_model=ChatSyncResponse,
    summary="Synchronize missed chat messages",
)
@limiter.limit("30/minute")
async def synchronize_chat_messages(
    request: Request,
    response: Response,
    session_id: UUID,
    payload: ChatSyncRequest,
    current_user: AuthenticatedUser,
):

    return await chat_response(
        chat_history_service.synchronize_messages(
            session_id=session_id,
            user_id=current_user.id,
            payload=payload,
        ),
        response,
    )


# ==========================================
# 5. Retrieve Chat Status and Permissions
# ==========================================

@router.get(
    "/{session_id}/chat/status",
    response_model=ChatStatusResponse,
    summary="Retrieve chat status and permissions",
)
@limiter.limit("60/minute")
async def get_chat_status(
    request: Request,
    response: Response,
    session_id: UUID,
    current_user: AuthenticatedUser,
):

    return await chat_response(
        chat_history_service.get_status(
            session_id=session_id,
            user_id=current_user.id,
        ),
        response,
    )


# ==========================================
# 6. Retrieve Chat Statistics
# ==========================================

@router.get(
    "/{session_id}/chat/statistics",
    response_model=ChatStatisticsResponse,
    summary="Retrieve session chat statistics",
)
@limiter.limit("30/minute")
async def get_chat_statistics(
    request: Request,
    response: Response,
    session_id: UUID,
    current_user: AuthenticatedUser,
):

    return await chat_response(
        chat_history_service.get_statistics(
            session_id=session_id,
            user_id=current_user.id,
        ),
        response,
    )


# ==========================================
# 7. Retrieve Supported Code Languages
# ==========================================

@router.get(
    "/{session_id}/chat/languages",
    summary="Retrieve supported chat code languages",
)
@limiter.limit("30/minute")
async def get_chat_languages(
    request: Request,
    response: Response,
    session_id: UUID,
    current_user: AuthenticatedUser,
):

    # Validate session access before returning
    # session-specific code snippet availability.

    status = await chat_response(
        chat_history_service.get_status(
            session_id=session_id,
            user_id=current_user.id,
        ),
        response,
    )

    return {
        "session_id": str(session_id),
        "enabled": status.enabled,
        "can_send_code": status.can_send_code,
        "languages": (
            code_snippet_service.get_supported_languages()
        ),
        "limits": (
            code_snippet_service.get_limits()
        ),
        "server_time": status.server_time,
    }