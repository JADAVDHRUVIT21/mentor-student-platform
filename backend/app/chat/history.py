
import asyncio
import logging
from collections.abc import Awaitable, Callable
from datetime import datetime, timezone
from typing import TypeVar
from uuid import UUID

from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.chat.constants import (
    CHAT_CODE_SNIPPETS_ENABLED,
    CHAT_ENABLED,
    CHAT_HISTORY_ENABLED,
    CHAT_HISTORY_TIMEOUT_SECONDS,
    CHAT_TYPING_INDICATORS_ENABLED,
    ChatErrorCode,
    ChatProgrammingLanguage,
)
from app.chat.repository import chat_repository
from app.chat.schemas import (
    ChatHistoryQueryParams,
    ChatHistoryResponse,
    ChatMessageResponse,
    ChatStatisticsResponse,
    ChatStatusResponse,
    ChatSyncRequest,
    ChatSyncResponse,
)
from app.chat.service import (
    AuthorizedChatSession,
    ChatServiceError,
    chat_service,
)
from app.db.database import AsyncSessionLocal

logger = logging.getLogger(__name__)

ResponseType = TypeVar("ResponseType")

MAX_DATABASE_SEQUENCE = (2 ** 63) - 1


# ==========================================
# Chat History Service
# ==========================================

class ChatHistoryService:

    # ======================================
    # Current UTC Time
    # ======================================

    @staticmethod
    def get_current_time() -> datetime:

        return datetime.now(timezone.utc)

    # ======================================
    # Check History Availability
    # ======================================

    @staticmethod
    def ensure_enabled() -> None:

        if not CHAT_ENABLED:

            raise ChatServiceError(
                code=ChatErrorCode.CHAT_DISABLED,
                message="Chat is currently disabled.",
            )

        if not CHAT_HISTORY_ENABLED:

            raise ChatServiceError(
                code=ChatErrorCode.CHAT_DISABLED,
                message="Chat history is disabled.",
            )

    # ======================================
    # Validate Database Sequence
    # ======================================

    @staticmethod
    def validate_sequence(
        sequence: int | None,
        *,
        minimum: int = 0,
    ) -> None:

        if sequence is None:

            return

        if (
            isinstance(sequence, bool)
            or not isinstance(sequence, int)
            or sequence < minimum
            or sequence > MAX_DATABASE_SEQUENCE
        ):

            raise ChatServiceError(
                code=ChatErrorCode.INVALID_PAGINATION,
                message="Invalid message sequence.",
            )

    # ======================================
    # Authorize History Access
    # ======================================

    async def get_authorized_access(
        self,
        db: AsyncSession,
        *,
        session_id: UUID,
        user_id: UUID,
        load_relationships: bool = False,
    ) -> AuthorizedChatSession:

        self.ensure_enabled()

        access = await chat_service.get_authorized_session(
            db=db,
            session_id=session_id,
            user_id=user_id,
            lock=False,
            load_relationships=load_relationships,
        )

        chat_service.ensure_history_access(
            access
        )

        return access

    # ======================================
    # Execute History Operation
    # ======================================

    async def execute_operation(
        self,
        operation: Callable[
            [AsyncSession],
            Awaitable[ResponseType],
        ],
    ) -> ResponseType:

        try:

            async with asyncio.timeout(
                CHAT_HISTORY_TIMEOUT_SECONDS
            ):

                async with AsyncSessionLocal() as db:

                    async with db.begin():

                        return await operation(db)

        except ChatServiceError:

            raise

        except asyncio.CancelledError:

            raise

        except TimeoutError as exc:

            logger.warning(
                "Chat history operation timed out."
            )

            raise ChatServiceError(
                code=ChatErrorCode.HISTORY_TIMEOUT,
                message=(
                    "Chat history request timed out. "
                    "Please try again."
                ),
            ) from exc

        except SQLAlchemyError as exc:

            logger.error(
                "Chat history database error: %s",
                type(exc).__name__,
            )

            raise ChatServiceError(
                code=ChatErrorCode.HISTORY_FAILED,
                message="Unable to retrieve chat history.",
            ) from exc

        except Exception as exc:

            logger.error(
                "Unexpected chat history error: %s",
                type(exc).__name__,
            )

            raise ChatServiceError(
                code=ChatErrorCode.INTERNAL_ERROR,
                message="Unable to process chat history.",
            ) from exc

    # ======================================
    # Retrieve Paginated Chat History
    # ======================================

    async def get_history(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        query: ChatHistoryQueryParams,
    ) -> ChatHistoryResponse:

        self.validate_sequence(
            query.before_sequence,
            minimum=1,
        )

        self.validate_sequence(
            query.after_sequence,
            minimum=0,
        )

        if (
            query.before_sequence is not None
            and query.after_sequence is not None
        ):

            raise ChatServiceError(
                code=ChatErrorCode.INVALID_PAGINATION,
                message=(
                    "Use either before_sequence "
                    "or after_sequence, not both."
                ),
            )

        async def operation(
            db: AsyncSession,
        ) -> ChatHistoryResponse:

            await self.get_authorized_access(
                db=db,
                session_id=session_id,
                user_id=user_id,
            )

            records, has_more = (
                await chat_repository.get_history(
                    db=db,
                    session_id=session_id,
                    limit=query.limit,
                    before_sequence=query.before_sequence,
                    after_sequence=query.after_sequence,
                    message_type=query.message_type,
                )
            )

            total_messages = (
                await chat_repository.count_messages(
                    db=db,
                    session_id=session_id,
                    message_type=query.message_type,
                )
            )

            messages = [

                chat_service.serialize_message(record)

                for record in records
            ]

            oldest_sequence = (
                messages[0].sequence
                if messages
                else None
            )

            newest_sequence = (
                messages[-1].sequence
                if messages
                else None
            )

            next_before_sequence = None

            next_after_sequence = None

            if query.after_sequence is not None:

                next_after_sequence = (
                    newest_sequence
                    if newest_sequence is not None
                    else query.after_sequence
                )

            else:

                if has_more:

                    next_before_sequence = (
                        oldest_sequence
                    )

                next_after_sequence = (
                    newest_sequence
                )

            return ChatHistoryResponse(
                session_id=session_id,
                messages=messages,
                limit=query.limit,
                total_messages=total_messages,
                has_more=has_more,
                oldest_sequence=oldest_sequence,
                newest_sequence=newest_sequence,
                next_before_sequence=next_before_sequence,
                next_after_sequence=next_after_sequence,
                server_time=self.get_current_time(),
            )

        return await self.execute_operation(
            operation
        )

    # ======================================
    # Retrieve Individual Message
    # ======================================

    async def get_message(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        message_id: UUID,
    ) -> ChatMessageResponse:

        async def operation(
            db: AsyncSession,
        ) -> ChatMessageResponse:

            await self.get_authorized_access(
                db=db,
                session_id=session_id,
                user_id=user_id,
            )

            message = (
                await chat_repository.get_message_by_id(
                    db=db,
                    session_id=session_id,
                    message_id=message_id,
                )
            )

            if message is None:

                raise ChatServiceError(
                    code=ChatErrorCode.MESSAGE_NOT_FOUND,
                    message="Chat message not found.",
                )

            return chat_service.serialize_message(
                message
            )

        return await self.execute_operation(
            operation
        )

    # ======================================
    # Retrieve Message by Sequence
    # ======================================

    async def get_message_by_sequence(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        sequence: int,
    ) -> ChatMessageResponse:

        self.validate_sequence(
            sequence,
            minimum=1,
        )

        async def operation(
            db: AsyncSession,
        ) -> ChatMessageResponse:

            await self.get_authorized_access(
                db=db,
                session_id=session_id,
                user_id=user_id,
            )

            message = (
                await chat_repository.get_message_by_sequence(
                    db=db,
                    session_id=session_id,
                    sequence=sequence,
                )
            )

            if message is None:

                raise ChatServiceError(
                    code=ChatErrorCode.MESSAGE_NOT_FOUND,
                    message="Chat message not found.",
                )

            return chat_service.serialize_message(
                message
            )

        return await self.execute_operation(
            operation
        )

    # ======================================
    # Synchronize Missed Messages
    # ======================================

    async def synchronize_messages(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        payload: ChatSyncRequest,
    ) -> ChatSyncResponse:

        self.validate_sequence(
            payload.last_received_sequence,
            minimum=0,
        )

        async def operation(
            db: AsyncSession,
        ) -> ChatSyncResponse:

            await self.get_authorized_access(
                db=db,
                session_id=session_id,
                user_id=user_id,
            )

            last_sequence = (
                await chat_repository.get_last_sequence(
                    db=db,
                    session_id=session_id,
                )
            )

            requested_sequence = (
                payload.last_received_sequence
            )

            if requested_sequence > last_sequence:

                raise ChatServiceError(
                    code=ChatErrorCode.INVALID_PAGINATION,
                    message=(
                        "Client sequence is ahead of the "
                        "server. Reload chat history."
                    ),
                )

            records, has_more = (
                await chat_repository.get_messages_after(
                    db=db,
                    session_id=session_id,
                    after_sequence=requested_sequence,
                    limit=payload.limit,
                )
            )

            messages = [

                chat_service.serialize_message(record)

                for record in records
            ]

            next_after_sequence = (

                messages[-1].sequence

                if messages

                else requested_sequence
            )

            synchronized = (

                not has_more

                and next_after_sequence == last_sequence
            )

            return ChatSyncResponse(
                session_id=session_id,
                messages=messages,
                requested_after_sequence=requested_sequence,
                last_sequence=last_sequence,
                next_after_sequence=next_after_sequence,
                has_more=has_more,
                synchronized=synchronized,
                server_time=self.get_current_time(),
            )

        return await self.execute_operation(
            operation
        )

    # ======================================
    # Retrieve Chat Status
    # ======================================

    async def get_status(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
    ) -> ChatStatusResponse:

        async def operation(
            db: AsyncSession,
        ) -> ChatStatusResponse:

            access = (
                await self.get_authorized_access(
                    db=db,
                    session_id=session_id,
                    user_id=user_id,
                    load_relationships=True,
                )
            )

            can_send_messages = True

            try:

                chat_service.ensure_send_access(
                    access
                )

            except ChatServiceError as exc:

                if exc.code not in (
                    ChatErrorCode.SESSION_NOT_ACTIVE,
                    ChatErrorCode.SESSION_ENDED,
                    ChatErrorCode.PERMISSION_DENIED,
                ):

                    raise

                can_send_messages = False

            statistics = (
                await chat_repository.get_statistics(
                    db=db,
                    session_id=session_id,
                )
            )

            return ChatStatusResponse(
                session_id=session_id,
                enabled=CHAT_ENABLED,
                can_send_messages=can_send_messages,
                can_view_history=True,
                can_send_code=(
                    can_send_messages
                    and CHAT_CODE_SNIPPETS_ENABLED
                ),
                typing_enabled=(
                    can_send_messages
                    and CHAT_TYPING_INDICATORS_ENABLED
                ),
                total_messages=(
                    statistics["total_messages"]
                ),
                last_sequence=(
                    statistics["last_sequence"]
                ),
                last_message_at=(
                    statistics["last_message_at"]
                ),
                supported_languages=[
                    ChatProgrammingLanguage.PYTHON,
                    ChatProgrammingLanguage.JAVASCRIPT,
                ],
                server_time=self.get_current_time(),
            )

        return await self.execute_operation(
            operation
        )

    # ======================================
    # Retrieve Chat Statistics
    # ======================================

    async def get_statistics(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
    ) -> ChatStatisticsResponse:

        async def operation(
            db: AsyncSession,
        ) -> ChatStatisticsResponse:

            await self.get_authorized_access(
                db=db,
                session_id=session_id,
                user_id=user_id,
            )

            statistics = (
                await chat_repository.get_statistics(
                    db=db,
                    session_id=session_id,
                )
            )

            return ChatStatisticsResponse(
                session_id=session_id,
                total_messages=statistics["total_messages"],
                text_messages=statistics["text_messages"],
                code_messages=statistics["code_messages"],
                system_messages=statistics["system_messages"],
                mentor_messages=statistics["mentor_messages"],
                student_messages=statistics["student_messages"],
                first_message_at=statistics["first_message_at"],
                last_message_at=statistics["last_message_at"],
                last_sequence=statistics["last_sequence"],
                server_time=self.get_current_time(),
            )

        return await self.execute_operation(
            operation
        )

    # ======================================
    # Count Missed Messages
    # ======================================

    async def count_missed_messages(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        last_received_sequence: int = 0,
    ) -> int:

        self.validate_sequence(
            last_received_sequence,
            minimum=0,
        )

        async def operation(
            db: AsyncSession,
        ) -> int:

            await self.get_authorized_access(
                db=db,
                session_id=session_id,
                user_id=user_id,
            )

            last_sequence = (
                await chat_repository.get_last_sequence(
                    db=db,
                    session_id=session_id,
                )
            )

            if last_received_sequence > last_sequence:

                raise ChatServiceError(
                    code=ChatErrorCode.INVALID_PAGINATION,
                    message="Invalid synchronization sequence.",
                )

            return (
                await chat_repository.count_messages_after(
                    db=db,
                    session_id=session_id,
                    after_sequence=last_received_sequence,
                )
            )

        return await self.execute_operation(
            operation
        )


# ==========================================
# Chat History Service Singleton
# ==========================================

chat_history_service = ChatHistoryService()