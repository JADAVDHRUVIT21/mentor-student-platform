
import asyncio
import logging

from dataclasses import dataclass
from datetime import datetime, timezone
from uuid import UUID

from app.models.session import SessionStatus

from app.websocket.connection import WebSocketConnection
from app.websocket.manager import websocket_manager
from app.websocket.events import websocket_event_service

from app.websocket.permissions import (
    WebSocketPermissionError,
    websocket_permission_service,
)

from app.websocket.constants import (
    WebSocketEventType,
)

from app.chat.constants import (
    ChatDeliveryStatus,
    ChatErrorCode,
    ChatMessageSource,
    ChatMessageType,
    CHAT_ENABLED,
    CHAT_DELIVERY_TIMEOUT_SECONDS,
)

from app.chat.schemas import (
    ChatMessageSendRequest,
    ChatMessageResponse,
    ChatMessageAcknowledgement,
)

from app.chat.service import (
    ChatServiceError,
    ChatPersistenceResult,
    chat_service,
)


logger = logging.getLogger(__name__)


# ==========================================
# Chat Delivery Result
# ==========================================

@dataclass(frozen=True, slots=True)
class ChatDeliveryResult:

    message: ChatMessageResponse

    duplicate: bool = False

    recipient_online: bool = False

    recipient_queued: bool = False

    sender_queued: bool = False

    delivery_failed: bool = False

    @property
    def persisted(self) -> bool:

        return True

    @property
    def delivery_status(self) -> ChatDeliveryStatus:

        if self.recipient_queued:

            return ChatDeliveryStatus.QUEUED

        return ChatDeliveryStatus.PERSISTED


# ==========================================
# System Message Delivery Result
# ==========================================

@dataclass(frozen=True, slots=True)
class SystemMessageDeliveryResult:

    message: ChatMessageResponse

    duplicate: bool = False

    queued_count: int = 0

    delivery_failed: bool = False


# ==========================================
# Chat Delivery Service
# ==========================================

class ChatDeliveryService:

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
    # Validate Current Sender Connection
    # ======================================

    async def validate_sender_connection(
        self,
        connection: WebSocketConnection,
    ) -> None:

        self.ensure_chat_enabled()

        if not connection.is_connected:

            raise ChatServiceError(

                code=ChatErrorCode.PERMISSION_DENIED,

                message="The connection is no longer active.",

                recoverable=False,
            )

        if connection.is_token_expired:

            raise ChatServiceError(

                code=ChatErrorCode.PERMISSION_DENIED,

                message="Your authentication token has expired.",

                recoverable=False,
            )

        is_current = (
            await websocket_manager.is_current_connection(
                connection
            )
        )

        if not is_current:

            raise ChatServiceError(

                code=ChatErrorCode.PERMISSION_DENIED,

                message="The connection has been replaced.",

                recoverable=False,
            )

        try:

            await websocket_permission_service.validate_connection(
                connection
            )

        except WebSocketPermissionError as exc:

            raise ChatServiceError(

                code=ChatErrorCode.PERMISSION_DENIED,

                message="Chat connection access is not permitted.",

                recoverable=exc.recoverable,
            ) from exc

    # ======================================
    # Check Recipient Delivery Permissions
    # ======================================

    async def can_receive_message(
        self,
        *,
        connection: WebSocketConnection,
        session_id: UUID,
    ) -> bool:

        if connection.session_id != session_id:

            return False

        if not connection.is_connected:

            return False

        if connection.is_token_expired:

            return False

        if not await websocket_manager.is_current_connection(
            connection
        ):

            return False

        try:

            access = (
                await websocket_permission_service
                .refresh_session_access(connection)
            )

        except WebSocketPermissionError:

            return False

        if access.session_id != session_id:

            return False

        if not access.permissions.can_join:

            return False

        if not access.permissions.can_chat:

            return False

        if access.status != SessionStatus.IN_PROGRESS:

            return False

        now = self.get_current_time()

        if not (
            access.scheduled_start
            <= now
            < access.scheduled_end
        ):

            return False

        if connection.is_token_expired:

            return False

        return await websocket_manager.is_current_connection(
            connection
        )

    # ======================================
    # Build WebSocket Message Payload
    # ======================================

    @staticmethod
    def build_message_payload(
        message: ChatMessageResponse,
    ) -> dict:

        return message.model_dump(
            mode="json"
        )

    # ======================================
    # Build Persistence Acknowledgement
    # ======================================

    @staticmethod
    def build_acknowledgement(
        result: ChatDeliveryResult,
    ) -> ChatMessageAcknowledgement:

        message = result.message

        if message.client_message_id is None:

            raise ChatServiceError(

                code=ChatErrorCode.INVALID_MESSAGE,

                message="Client message identifier is missing.",
            )

        return ChatMessageAcknowledgement(

            message_id=message.id,

            client_message_id=message.client_message_id,

            session_id=message.session_id,

            sequence=message.sequence,

            persisted=True,

            duplicate=result.duplicate,

            recipient_queued=result.recipient_queued,

            delivery_status=result.delivery_status,

            created_at=message.created_at,
        )

    # ======================================
    # Queue Persisted Message
    # ======================================

    async def queue_message(
        self,
        *,
        connection: WebSocketConnection,
        message: ChatMessageResponse,
        request_id: UUID | None = None,
    ) -> bool:

        if connection.session_id != message.session_id:

            return False

        if not connection.is_connected:

            return False

        if connection.is_token_expired:

            return False

        if not await websocket_manager.is_current_connection(
            connection
        ):

            return False

        event_type = (

            WebSocketEventType.CHAT_SYSTEM_MESSAGE

            if message.message_type == ChatMessageType.SYSTEM

            else WebSocketEventType.CHAT_MESSAGE_RECEIVED
        )

        return await websocket_event_service.send_event(

            connection=connection,

            event_type=event_type,

            payload=self.build_message_payload(
                message
            ),

            request_id=request_id,

            sender_id=message.sender_id,
        )

    # ======================================
    # Deliver Message to Sender
    # ======================================

    async def deliver_to_sender(
        self,
        *,
        connection: WebSocketConnection,
        message: ChatMessageResponse,
        request_id: UUID | None = None,
    ) -> bool:

        if message.sender_id != connection.user_id:

            return False

        if message.session_id != connection.session_id:

            return False

        try:

            async with asyncio.timeout(
                CHAT_DELIVERY_TIMEOUT_SECONDS
            ):

                if not await self.can_receive_message(

                    connection=connection,

                    session_id=message.session_id,
                ):

                    return False

                return await self.queue_message(

                    connection=connection,

                    message=message,

                    request_id=request_id,
                )

        except asyncio.CancelledError:

            raise

        except TimeoutError:

            logger.warning(
                "Chat sender delivery timed out."
            )

            return False

        except Exception as exc:

            logger.warning(

                "Chat sender delivery failed: %s",

                type(exc).__name__,
            )

            return False

    # ======================================
    # Deliver Message to Recipient
    # ======================================

    async def deliver_to_recipient(
        self,
        *,
        message: ChatMessageResponse,
    ) -> tuple[bool, bool, bool]:

        recipient_online = False

        recipient_queued = False

        delivery_failed = False

        try:

            async with asyncio.timeout(
                CHAT_DELIVERY_TIMEOUT_SECONDS
            ):

                connections = (
                    await websocket_manager.get_room_connections(
                        message.session_id
                    )
                )

                for participant in connections:

                    if participant.user_id == message.sender_id:

                        continue

                    recipient_online = True

                    if not await self.can_receive_message(

                        connection=participant,

                        session_id=message.session_id,
                    ):

                        continue

                    recipient_queued = (
                        await self.queue_message(

                            connection=participant,

                            message=message,
                        )
                    )

                    if recipient_queued:

                        break

                    delivery_failed = True

        except asyncio.CancelledError:

            raise

        except TimeoutError:

            delivery_failed = True

            logger.warning(
                "Chat recipient delivery timed out."
            )

        except Exception as exc:

            delivery_failed = True

            logger.warning(

                "Chat recipient delivery failed: %s",

                type(exc).__name__,
            )

        return (

            recipient_online,

            recipient_queued,

            delivery_failed,
        )

    # ======================================
    # Deliver Persisted Client Message
    # ======================================

    async def deliver_client_message(
        self,
        *,
        connection: WebSocketConnection,
        persistence: ChatPersistenceResult,
        request_id: UUID | None = None,
    ) -> ChatDeliveryResult:

        message = persistence.message

        if message.source != ChatMessageSource.CLIENT:

            raise ChatServiceError(

                code=ChatErrorCode.INVALID_MESSAGE_TYPE,

                message="Invalid client message source.",
            )

        if message.message_type not in (

            ChatMessageType.TEXT,

            ChatMessageType.CODE,
        ):

            raise ChatServiceError(

                code=ChatErrorCode.INVALID_MESSAGE_TYPE,

                message="Invalid client message type.",
            )

        if (

            message.session_id != connection.session_id

            or message.sender_id != connection.user_id
        ):

            raise ChatServiceError(

                code=ChatErrorCode.PERMISSION_DENIED,

                message="Message ownership validation failed.",

                recoverable=False,
            )

        # The database transaction has already committed.
        # Delivery failure must not remove the saved message.

        recipient_result, sender_queued = (
            await asyncio.gather(

                self.deliver_to_recipient(
                    message=message
                ),

                self.deliver_to_sender(

                    connection=connection,

                    message=message,

                    request_id=request_id,
                ),
            )
        )

        (
            recipient_online,
            recipient_queued,
            delivery_failed,
        ) = recipient_result

        return ChatDeliveryResult(

            message=message,

            duplicate=persistence.duplicate,

            recipient_online=recipient_online,

            recipient_queued=recipient_queued,

            sender_queued=sender_queued,

            delivery_failed=delivery_failed,
        )

    # ======================================
    # Persist and Deliver Client Message
    # ======================================

    async def send_message(
        self,
        *,
        connection: WebSocketConnection,
        payload: ChatMessageSendRequest,
        request_id: UUID | None = None,
    ) -> ChatDeliveryResult:

        await self.validate_sender_connection(
            connection
        )

        # Persist before broadcasting.
        # Sender identity is taken from the authenticated
        # connection, not from the incoming payload.

        persistence = await chat_service.send_message(

            session_id=connection.session_id,

            user_id=connection.user_id,

            payload=payload,
        )

        return await self.deliver_client_message(

            connection=connection,

            persistence=persistence,

            request_id=request_id,
        )

    # ======================================
    # Send Generic WebSocket Acknowledgement
    # ======================================

    async def send_acknowledgement(
        self,
        *,
        connection: WebSocketConnection,
        result: ChatDeliveryResult,
        request_id: UUID | None = None,
    ) -> bool:

        if request_id is None:

            return False

        if (

            result.message.session_id != connection.session_id

            or result.message.sender_id != connection.user_id
        ):

            return False

        acknowledgement = (
            self.build_acknowledgement(result)
        )

        if acknowledgement.duplicate:

            status_message = (
                "Message was already saved."
            )

        elif acknowledgement.recipient_queued:

            status_message = (
                "Message saved and queued for recipient."
            )

        else:

            status_message = (
                "Message saved successfully."
            )

        try:

            async with asyncio.timeout(
                CHAT_DELIVERY_TIMEOUT_SECONDS
            ):

                await self.validate_sender_connection(
                    connection
                )

                return await websocket_event_service.send_acknowledgement(

                    connection=connection,

                    request_id=request_id,

                    success=True,

                    message=status_message,
                )

        except asyncio.CancelledError:

            raise

        except TimeoutError:

            logger.warning(
                "Chat acknowledgement timed out."
            )

            return False

        except Exception as exc:

            logger.warning(

                "Chat acknowledgement failed: %s",

                type(exc).__name__,
            )

            return False

    # ======================================
    # Deliver Internal System Message
    # ======================================

    async def deliver_system_message(
        self,
        *,
        persistence: ChatPersistenceResult,
    ) -> SystemMessageDeliveryResult:

        message = persistence.message

        if (

            message.source != ChatMessageSource.SERVER

            or message.message_type != ChatMessageType.SYSTEM

            or message.sender_id is not None
        ):

            raise ChatServiceError(

                code=ChatErrorCode.INVALID_SYSTEM_EVENT,

                message="Invalid persisted system message.",
            )

        queued_count = 0

        delivery_failed = False

        try:

            async with asyncio.timeout(
                CHAT_DELIVERY_TIMEOUT_SECONDS
            ):

                connections = (
                    await websocket_manager.get_room_connections(
                        message.session_id
                    )
                )

                for participant in connections:

                    if not await self.can_receive_message(

                        connection=participant,

                        session_id=message.session_id,
                    ):

                        continue

                    queued = await self.queue_message(

                        connection=participant,

                        message=message,
                    )

                    if queued:

                        queued_count += 1

                    else:

                        delivery_failed = True

        except asyncio.CancelledError:

            raise

        except TimeoutError:

            delivery_failed = True

            logger.warning(
                "System chat delivery timed out."
            )

        except Exception as exc:

            delivery_failed = True

            logger.warning(

                "System chat delivery failed: %s",

                type(exc).__name__,
            )

        return SystemMessageDeliveryResult(

            message=message,

            duplicate=persistence.duplicate,

            queued_count=queued_count,

            delivery_failed=delivery_failed,
        )


# ==========================================
# Chat Delivery Service Singleton
# ==========================================

chat_delivery_service = ChatDeliveryService()