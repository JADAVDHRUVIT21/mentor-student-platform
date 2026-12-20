
import asyncio
import logging
import math
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.chat.constants import (
    CHAT_CODE_SNIPPETS_ENABLED,
    CHAT_ENABLED,
    CHAT_HISTORY_AFTER_SESSION_ENABLED,
    CHAT_HISTORY_ENABLED,
    CHAT_MAX_MESSAGES_PER_MINUTE,
    CHAT_MAX_MESSAGES_PER_SECOND,
    CHAT_PERSISTENCE_TIMEOUT_SECONDS,
    CHAT_RATE_LIMIT_WINDOW_SECONDS,
    CHAT_SYSTEM_MESSAGES_ENABLED,
    ChatErrorCode,
    ChatMessageSource,
    ChatMessageType,
)
from app.chat.repository import chat_repository
from app.chat.schemas import (
    ChatMessageResponse,
    ChatMessageSendRequest,
    ChatSystemMessageRequest,
)
from app.db.database import AsyncSessionLocal
from app.models.chat_message import ChatMessage
from app.models.session import Session, SessionStatus
from app.models.user import User
from app.services.session_access_service import (
    session_access_service,
)
from app.services.session_service import session_service

logger = logging.getLogger(__name__)


# ==========================================
# Chat Service Exception
# ==========================================

class ChatServiceError(Exception):

    def __init__(
        self,
        code: ChatErrorCode,
        message: str,
        *,
        recoverable: bool = True,
        retry_after_seconds: int | None = None,
    ) -> None:

        super().__init__(message)

        self.code = code

        self.message = message

        self.recoverable = recoverable

        self.retry_after_seconds = (
            retry_after_seconds
        )


# ==========================================
# Chat Persistence Result
# ==========================================

@dataclass(frozen=True, slots=True)
class ChatPersistenceResult:

    message: ChatMessageResponse

    duplicate: bool = False


# ==========================================
# Authorized Chat Session
# ==========================================

@dataclass(frozen=True, slots=True)
class AuthorizedChatSession:

    session: Session

    user: User

    role: str


# ==========================================
# Chat Service
# ==========================================

class ChatService:

    # ======================================
    # Current UTC Time
    # ======================================

    @staticmethod
    def get_current_time() -> datetime:

        return datetime.now(timezone.utc)

    # ======================================
    # Check Chat Availability
    # ======================================

    @staticmethod
    def ensure_chat_enabled() -> None:

        if not CHAT_ENABLED:

            raise ChatServiceError(

                code=ChatErrorCode.CHAT_DISABLED,

                message="Chat is currently disabled.",
            )

    # ======================================
    # Convert Session Permission Errors
    # ======================================

    @staticmethod
    def convert_http_error(
        exc: HTTPException,
    ) -> ChatServiceError:

        if exc.status_code == 404:

            return ChatServiceError(

                code=ChatErrorCode.SESSION_NOT_FOUND,

                message="Session not found.",

                recoverable=False,
            )

        if exc.status_code in (401, 403):

            return ChatServiceError(

                code=ChatErrorCode.PERMISSION_DENIED,

                message="Chat access is not permitted.",

                recoverable=False,
            )

        if exc.status_code == 409:

            return ChatServiceError(

                code=ChatErrorCode.SESSION_NOT_ACTIVE,

                message="The session is not available.",
            )

        return ChatServiceError(

            code=ChatErrorCode.SERVICE_UNAVAILABLE,

            message="Chat is temporarily unavailable.",
        )

    # ======================================
    # Load Current Authenticated User
    # ======================================

    async def get_current_user(
        self,
        db: AsyncSession,
        user_id: UUID,
    ) -> User:

        statement = (

            select(User)

            .where(
                User.id == user_id
            )

            .execution_options(
                populate_existing=True
            )
        )

        result = await db.execute(statement)

        user = result.scalar_one_or_none()

        if user is None:

            raise ChatServiceError(

                code=ChatErrorCode.PERMISSION_DENIED,

                message="User account is unavailable.",

                recoverable=False,
            )

        try:

            session_service.validate_user(user)

        except HTTPException as exc:

            raise self.convert_http_error(exc) from exc

        return user

    # ======================================
    # Authorize Session Participant
    # ======================================

    async def get_authorized_session(
        self,
        db: AsyncSession,
        *,
        session_id: UUID,
        user_id: UUID,
        lock: bool = True,
        load_relationships: bool = True,
    ) -> AuthorizedChatSession:

        self.ensure_chat_enabled()

        user = await self.get_current_user(

            db=db,

            user_id=user_id,
        )

        try:

            session = (
                await session_service.get_authorized_session(

                    db=db,

                    session_id=session_id,

                    current_user=user,

                    lock=lock,

                    load_relationships=load_relationships,
                )
            )

            # Recheck the user after waiting for
            # the session row lock.

            if lock:
                user = await self.get_current_user(

                    db=db,

                    user_id=user_id,
                )

            role = session_service.validate_participant(

                session=session,

                current_user=user,
            )

        except HTTPException as exc:

            raise self.convert_http_error(exc) from exc

        return AuthorizedChatSession(

            session=session,

            user=user,

            role=role,
        )

    # ======================================
    # Validate History Access
    # ======================================

    def ensure_history_access(
        self,
        access: AuthorizedChatSession,
    ) -> None:

        if not CHAT_HISTORY_ENABLED:

            raise ChatServiceError(

                code=ChatErrorCode.CHAT_DISABLED,

                message="Chat history is disabled.",
            )

        session = access.session

        current_status = SessionStatus(
            session.status
        )

        if current_status in (

            SessionStatus.PENDING,

            SessionStatus.REJECTED,
        ):

            raise ChatServiceError(

                code=ChatErrorCode.PERMISSION_DENIED,

                message="Chat history is unavailable.",
            )

        now = self.get_current_time()

        session_ended = (

            current_status in (

                SessionStatus.COMPLETED,

                SessionStatus.CANCELLED,

                SessionStatus.EXPIRED,
            )

            or now >= session.scheduled_end
        )

        if (
            session_ended
            and not CHAT_HISTORY_AFTER_SESSION_ENABLED
        ):

            raise ChatServiceError(

                code=ChatErrorCode.SESSION_ENDED,

                message="Chat history is no longer available.",
            )

    # ======================================
    # Validate Active Chat Permissions
    # ======================================

    def ensure_send_access(
        self,
        access: AuthorizedChatSession,
    ) -> None:

        session = access.session

        now = self.get_current_time()

        current_status = SessionStatus(
            session.status
        )

        if (

            current_status in (

                SessionStatus.COMPLETED,

                SessionStatus.CANCELLED,

                SessionStatus.EXPIRED,

                SessionStatus.REJECTED,
            )

            or now >= session.scheduled_end
        ):

            raise ChatServiceError(

                code=ChatErrorCode.SESSION_ENDED,

                message="This session has ended.",
            )

        if current_status != SessionStatus.IN_PROGRESS:

            raise ChatServiceError(

                code=ChatErrorCode.SESSION_NOT_ACTIVE,

                message=(
                    "Chat is available after "
                    "the session starts."
                ),
            )

        try:

            permissions = (
                session_access_service.calculate_permissions(

                    session=session,

                    current_user=access.user,

                    now=now,
                )
            )

        except HTTPException as exc:

            raise self.convert_http_error(exc) from exc

        if not permissions.can_chat:

            raise ChatServiceError(

                code=ChatErrorCode.PERMISSION_DENIED,

                message=(
                    "You cannot send messages "
                    "in this session right now."
                ),
            )

    # ======================================
    # Validate Client Message Payload
    # ======================================

    @staticmethod
    def validate_client_payload(
        payload: ChatMessageSendRequest,
    ) -> ChatMessageSendRequest:

        try:

            validated = (
                ChatMessageSendRequest.model_validate(
                    payload.model_dump()
                )
            )

        except ValidationError as exc:

            raise ChatServiceError(

                code=ChatErrorCode.INVALID_MESSAGE,

                message="Invalid chat message.",
            ) from exc

        if (

            validated.message_type
            == ChatMessageType.CODE

            and not CHAT_CODE_SNIPPETS_ENABLED
        ):

            raise ChatServiceError(

                code=ChatErrorCode.INVALID_CODE_SNIPPET,

                message="Code snippet messaging is disabled.",
            )

        return validated

    # ======================================
    # Validate Duplicate Client Message
    # ======================================

    @staticmethod
    def validate_duplicate_message(
        existing: ChatMessage,
        payload: ChatMessageSendRequest,
    ) -> None:

        requested_language = (

            payload.programming_language.value

            if payload.programming_language is not None

            else None
        )

        matches = (

            existing.message_type
            == payload.message_type.value

            and existing.content
            == payload.content

            and existing.programming_language
            == requested_language

            and existing.source
            == ChatMessageSource.CLIENT.value
        )

        if not matches:

            raise ChatServiceError(

                code=(
                    ChatErrorCode.DUPLICATE_MESSAGE_CONFLICT
                ),

                message=(
                    "This client message ID has already "
                    "been used for different content."
                ),
            )

    # ======================================
    # Validate Duplicate System Message
    # ======================================

    @staticmethod
    def validate_duplicate_system_message(
        existing: ChatMessage,
        payload: ChatSystemMessageRequest,
    ) -> None:

        matches = (

            existing.system_event_type
            == payload.system_event_type.value

            and existing.content
            == payload.content

            and existing.message_type
            == ChatMessageType.SYSTEM.value

            and existing.source
            == ChatMessageSource.SERVER.value
        )

        if not matches:

            raise ChatServiceError(

                code=(
                    ChatErrorCode.DUPLICATE_MESSAGE_CONFLICT
                ),

                message=(
                    "This system event key has already "
                    "been used for a different event."
                ),
            )

    # ======================================
    # Enforce Persistent Message Rate Limits
    # ======================================

    async def enforce_rate_limit(
        self,
        db: AsyncSession,
        *,
        session_id: UUID,
        sender_id: UUID,
    ) -> None:

        now = self.get_current_time()

        minute_cutoff = now - timedelta(

            seconds=CHAT_RATE_LIMIT_WINDOW_SECONDS
        )

        second_cutoff = now - timedelta(
            seconds=1
        )

        statement = (

            select(
                ChatMessage.created_at
            )

            .where(

                ChatMessage.session_id
                == session_id,

                ChatMessage.sender_id
                == sender_id,

                ChatMessage.source
                == ChatMessageSource.CLIENT.value,

                ChatMessage.created_at
                > minute_cutoff,
            )

            .order_by(
                ChatMessage.created_at.desc()
            )

            .limit(
                CHAT_MAX_MESSAGES_PER_MINUTE
            )
        )

        result = await db.execute(statement)

        timestamps = list(
            result.scalars().all()
        )

        recent_second = [

            timestamp

            for timestamp in timestamps

            if timestamp > second_cutoff
        ]

        retry_after = 0

        # Per-second rate limit.

        if (
            len(recent_second)
            >= CHAT_MAX_MESSAGES_PER_SECOND
        ):

            threshold_timestamp = recent_second[
                CHAT_MAX_MESSAGES_PER_SECOND - 1
            ]

            available_at = (
                threshold_timestamp
                + timedelta(seconds=1)
            )

            retry_after = max(

                retry_after,

                math.ceil(
                    (
                        available_at - now
                    ).total_seconds()
                ),

                1,
            )

        # Per-minute rate limit.

        if (
            len(timestamps)
            >= CHAT_MAX_MESSAGES_PER_MINUTE
        ):

            threshold_timestamp = timestamps[
                CHAT_MAX_MESSAGES_PER_MINUTE - 1
            ]

            available_at = (

                threshold_timestamp

                + timedelta(
                    seconds=CHAT_RATE_LIMIT_WINDOW_SECONDS
                )
            )

            retry_after = max(

                retry_after,

                math.ceil(
                    (
                        available_at - now
                    ).total_seconds()
                ),

                1,
            )

        if retry_after > 0:

            raise ChatServiceError(

                code=ChatErrorCode.RATE_LIMIT_EXCEEDED,

                message=(
                    "You are sending messages too quickly. "
                    "Please wait before trying again."
                ),

                retry_after_seconds=retry_after,
            )

    # ======================================
    # Serialize Persisted Message
    # ======================================

    @staticmethod
    def serialize_message(
        message: ChatMessage,
    ) -> ChatMessageResponse:

        return ChatMessageResponse.model_validate(
            message
        )

    # ======================================
    # Persist Client Message Transaction
    # ======================================

    async def persist_client_message(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        payload: ChatMessageSendRequest,
    ) -> ChatPersistenceResult:

        async with AsyncSessionLocal() as db:

            async with db.begin():

                # Authorize and lock the parent session.
                # The lock remains held until commit.

                access = await self.get_authorized_session(

                    db=db,

                    session_id=session_id,

                    user_id=user_id,

                    lock=True,
                )

                # Check idempotency before allocating
                # a sequence or consuming rate limits.

                existing = (
                    await chat_repository.get_client_message(

                        db=db,

                        session_id=session_id,

                        sender_id=user_id,

                        client_message_id=(
                            payload.client_message_id
                        ),
                    )
                )

                if existing is not None:

                    self.ensure_history_access(access)

                    self.validate_duplicate_message(

                        existing=existing,

                        payload=payload,
                    )

                    return ChatPersistenceResult(

                        message=self.serialize_message(
                            existing
                        ),

                        duplicate=True,
                    )

                # New messages require an active session.

                self.ensure_send_access(access)

                await self.enforce_rate_limit(

                    db=db,

                    session_id=session_id,

                    sender_id=user_id,
                )

                # Recheck the session time after
                # completing database queries.

                self.ensure_send_access(access)

                message = (
                    await chat_repository.create_client_message(

                        db=db,

                        session_id=session_id,

                        sender_id=access.user.id,

                        sender_name=access.user.full_name,

                        sender_role=access.role,

                        client_message_id=(
                            payload.client_message_id
                        ),

                        message_type=payload.message_type,

                        content=payload.content,

                        programming_language=(
                            payload.programming_language
                        ),
                    )
                )

                # Use the actual persistence time rather
                # than PostgreSQL's transaction start time.

                message.created_at = (
                    self.get_current_time()
                )

                await db.flush()

                # Validate the session deadline again
                # before allowing the transaction to commit.

                self.ensure_send_access(access)

                response = self.serialize_message(
                    message
                )

                result = ChatPersistenceResult(

                    message=response,

                    duplicate=False,
                )

            # Transaction committed successfully.

            return result

    # ======================================
    # Public Client Message Service
    # ======================================

    async def send_message(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        payload: ChatMessageSendRequest,
    ) -> ChatPersistenceResult:

        self.ensure_chat_enabled()

        payload = self.validate_client_payload(
            payload
        )

        try:

            async with asyncio.timeout(
                CHAT_PERSISTENCE_TIMEOUT_SECONDS
            ):

                return await self.persist_client_message(

                    session_id=session_id,

                    user_id=user_id,

                    payload=payload,
                )

        except ChatServiceError:

            raise

        except asyncio.CancelledError:

            raise

        except TimeoutError as exc:

            logger.warning(
                "Chat message persistence timed out."
            )

            raise ChatServiceError(

                code=ChatErrorCode.PERSISTENCE_TIMEOUT,

                message=(
                    "Message confirmation timed out. "
                    "Retry using the same client message ID."
                ),
            ) from exc

        except SQLAlchemyError as exc:

            logger.error(

                "Chat database operation failed: %s",

                type(exc).__name__,
            )

            raise ChatServiceError(

                code=ChatErrorCode.PERSISTENCE_FAILED,

                message=(
                    "Unable to confirm message persistence. "
                    "Please retry using the same message ID."
                ),
            ) from exc

        except Exception as exc:

            logger.error(

                "Unexpected chat service error: %s",

                type(exc).__name__,
            )

            raise ChatServiceError(

                code=ChatErrorCode.INTERNAL_ERROR,

                message="Unable to process the chat message.",
            ) from exc

    # ======================================
    # Persist Internal System Message
    # ======================================

    async def persist_system_message(
        self,
        *,
        payload: ChatSystemMessageRequest,
    ) -> ChatPersistenceResult:

        async with AsyncSessionLocal() as db:

            async with db.begin():

                # System messages do not have a
                # client sender or authenticated user.

                session = await chat_repository.lock_session(

                    db=db,

                    session_id=payload.session_id,
                )

                if session is None:

                    raise ChatServiceError(

                        code=ChatErrorCode.SESSION_NOT_FOUND,

                        message="Session not found.",
                    )

                existing = (
                    await chat_repository.get_system_message(

                        db=db,

                        session_id=payload.session_id,

                        system_event_key=(
                            payload.system_event_key
                        ),
                    )
                )

                if existing is not None:

                    self.validate_duplicate_system_message(

                        existing=existing,

                        payload=payload,
                    )

                    return ChatPersistenceResult(

                        message=self.serialize_message(
                            existing
                        ),

                        duplicate=True,
                    )

                if session.status in (

                    SessionStatus.PENDING.value,

                    SessionStatus.REJECTED.value,
                ):

                    raise ChatServiceError(

                        code=ChatErrorCode.SESSION_NOT_ACTIVE,

                        message=(
                            "System chat messages are "
                            "unavailable for this session."
                        ),
                    )

                message = (
                    await chat_repository.create_system_message(

                        db=db,

                        session_id=payload.session_id,

                        system_event_type=(
                            payload.system_event_type
                        ),

                        system_event_key=(
                            payload.system_event_key
                        ),

                        content=payload.content,
                    )
                )

                message.created_at = (
                    self.get_current_time()
                )

                await db.flush()

                result = ChatPersistenceResult(

                    message=self.serialize_message(
                        message
                    ),

                    duplicate=False,
                )

            return result

    # ======================================
    # Internal System Message Service
    # ======================================

    async def create_system_message(
        self,
        *,
        payload: ChatSystemMessageRequest,
    ) -> ChatPersistenceResult:

        self.ensure_chat_enabled()

        if not CHAT_SYSTEM_MESSAGES_ENABLED:

            raise ChatServiceError(

                code=ChatErrorCode.CHAT_DISABLED,

                message="System chat messages are disabled.",
            )

        try:

            payload = (
                ChatSystemMessageRequest.model_validate(
                    payload.model_dump()
                )
            )

        except ValidationError as exc:

            raise ChatServiceError(

                code=ChatErrorCode.INVALID_SYSTEM_EVENT,

                message="Invalid system message.",
            ) from exc

        try:

            async with asyncio.timeout(
                CHAT_PERSISTENCE_TIMEOUT_SECONDS
            ):

                return await self.persist_system_message(
                    payload=payload
                )

        except ChatServiceError:

            raise

        except asyncio.CancelledError:

            raise

        except TimeoutError as exc:

            logger.warning(
                "System chat message persistence timed out."
            )

            raise ChatServiceError(

                code=ChatErrorCode.PERSISTENCE_TIMEOUT,

                message=(
                    "System message confirmation timed out. "
                    "Retry using the same event key."
                ),
            ) from exc

        except SQLAlchemyError as exc:

            logger.error(

                "System chat database operation failed: %s",

                type(exc).__name__,
            )

            raise ChatServiceError(

                code=ChatErrorCode.PERSISTENCE_FAILED,

                message="Unable to persist the system message.",
            ) from exc

        except Exception as exc:

            logger.error(

                "Unexpected system chat error: %s",

                type(exc).__name__,
            )

            raise ChatServiceError(

                code=ChatErrorCode.INTERNAL_ERROR,

                message="Unable to process the system message.",
            ) from exc


# ==========================================
# Chat Service Singleton
# ==========================================

chat_service = ChatService()