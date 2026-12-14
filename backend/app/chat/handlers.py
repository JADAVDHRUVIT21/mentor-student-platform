import asyncio
import logging

from typing import Any
from uuid import UUID

from pydantic import BaseModel, ValidationError

from app.chat.constants import (
    CHAT_ENABLED,
    ChatErrorCode,
)

from app.chat.schemas import (
    ChatMessageSendRequest,
    ChatErrorResponse,
    ChatTypingRequest,
    ChatTypingResponse,
)

from app.chat.service import ChatServiceError

from app.chat.delivery import chat_delivery_service
from app.chat.typing import chat_typing_service

from app.websocket.connection import WebSocketConnection

from app.websocket.constants import (
    CHAT_CLIENT_EVENTS,
    WebSocketEventType,
    WebSocketCapability,
)

from app.websocket.manager import websocket_manager

from app.websocket.events import websocket_event_service

from app.websocket.permissions import (
    WebSocketPermissionError,
    websocket_permission_service,
)


logger = logging.getLogger(__name__)


# ==========================================
# Central Chat Event Handler
# ==========================================

class ChatEventHandler:

    # ======================================
    # Validate Chat Availability
    # ======================================

    @staticmethod
    def ensure_enabled() -> None:

        if not CHAT_ENABLED:

            raise ChatServiceError(
                code=ChatErrorCode.CHAT_DISABLED,
                message="Chat is currently disabled.",
            )

    # ======================================
    # Normalize Event Payload
    # ======================================

    @staticmethod
    def normalize_payload(
        payload: BaseModel | dict[str, Any] | None,
    ) -> dict[str, Any]:

        if payload is None:

            return {}

        if isinstance(payload, BaseModel):

            return payload.model_dump(
                mode="python"
            )

        if isinstance(payload, dict):

            return payload.copy()

        raise ChatServiceError(
            code=ChatErrorCode.INVALID_MESSAGE,
            message="Invalid chat event payload.",
        )

    # ======================================
    # Validate Current Connection
    # ======================================

    async def validate_connection(
        self,
        connection: WebSocketConnection,
    ) -> None:

        self.ensure_enabled()

        if (
            not connection.is_connected
            or connection.is_token_expired
        ):

            raise ChatServiceError(
                code=ChatErrorCode.PERMISSION_DENIED,
                message="Chat connection is not authorized.",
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
                message="Chat connection is no longer active.",
                recoverable=False,
            )

    # ======================================
    # Validate Chat Permissions
    # ======================================

    async def validate_access(
        self,
        connection: WebSocketConnection,
    ) -> None:

        await self.validate_connection(
            connection
        )

        await websocket_permission_service.authorize_capability(
            connection=connection,
            capability=WebSocketCapability.CHAT,
            refresh=True,
        )

        await self.validate_connection(
            connection
        )

    # ======================================
    # Send Chat Event
    # ======================================

    async def send_event(
        self,
        *,
        connection: WebSocketConnection,
        event_type: WebSocketEventType,
        payload: BaseModel | dict[str, Any],
        request_id: UUID | None = None,
        sender_id: UUID | None = None,
    ) -> bool:

        if (
            not connection.is_connected
            or connection.is_token_expired
        ):

            return False

        if not await websocket_manager.is_current_connection(
            connection
        ):

            return False

        if isinstance(payload, BaseModel):

            event_payload = payload.model_dump(
                mode="json"
            )

        else:

            event_payload = payload

        return await websocket_event_service.send_event(
            connection=connection,
            event_type=event_type,
            payload=event_payload,
            request_id=request_id,
            sender_id=sender_id,
        )

    # ======================================
    # Send Structured Chat Error
    # ======================================

    async def send_error(
        self,
        *,
        connection: WebSocketConnection,
        code: ChatErrorCode,
        message: str,
        request_id: UUID | None = None,
        client_message_id: UUID | None = None,
        recoverable: bool = True,
        retry_after_seconds: int | None = None,
    ) -> bool:

        try:

            payload = ChatErrorResponse(
                code=code,
                message=message,
                session_id=connection.session_id,
                client_message_id=client_message_id,
                recoverable=recoverable,
                retry_after_seconds=retry_after_seconds,
            )

            return await self.send_event(
                connection=connection,
                event_type=WebSocketEventType.CHAT_ERROR,
                payload=payload,
                request_id=request_id,
            )

        except asyncio.CancelledError:

            raise

        except Exception as exc:

            logger.warning(
                "Unable to send chat error: %s",
                type(exc).__name__,
            )

            return False

    # ======================================
    # Extract Client Message ID
    # ======================================

    @staticmethod
    def get_client_message_id(
        payload: dict[str, Any],
    ) -> UUID | None:

        value = payload.get(
            "client_message_id"
        )

        if value is None:

            return None

        try:

            return UUID(str(value))

        except (
            ValueError,
            TypeError,
            AttributeError,
        ):

            return None

    # ======================================
    # Handle Persistent Chat Message
    # ======================================

    async def handle_message_send(
        self,
        *,
        connection: WebSocketConnection,
        payload: dict[str, Any],
        request_id: UUID | None = None,
    ) -> None:

        request = ChatMessageSendRequest.model_validate(
            payload
        )

        await self.validate_access(
            connection
        )

        result = await chat_delivery_service.send_message(
            connection=connection,
            payload=request,
            request_id=request_id,
        )

        acknowledgement = (
            chat_delivery_service.build_acknowledgement(
                result
            )
        )

        queued = await self.send_event(
            connection=connection,
            event_type=WebSocketEventType.CHAT_MESSAGE_ACK,
            payload=acknowledgement,
            request_id=request_id,
        )

        if not queued:

            logger.warning(
                "Chat message persisted but acknowledgement "
                "could not be queued."
            )

        await self.clear_typing_after_message(connection)

    # ======================================
    # Broadcast Typing Changes
    # ======================================

    async def broadcast_typing_change(
        self, state: ChatTypingResponse,
    ) -> None:
        event_type = (
            WebSocketEventType.CHAT_TYPING_START
            if state.is_typing else WebSocketEventType.CHAT_TYPING_STOP
        )
        for participant in await websocket_manager.get_room_connections(
            state.session_id
        ):
            if participant.user_id == state.user_id:
                continue
            try:
                if not await chat_delivery_service.can_receive_message(
                    connection=participant, session_id=state.session_id
                ):
                    continue
                # Avoid broadcasting a change superseded by a newer state.
                current = await chat_typing_service.get_participant_state(
                    session_id=state.session_id, user_id=state.user_id
                )
                if state.is_typing and current != state:
                    continue
                if not state.is_typing and current is not None:
                    continue
                await self.send_event(
                    connection=participant,
                    event_type=event_type,
                    payload=state,
                    sender_id=state.user_id,
                )
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                logger.warning("Typing delivery failed: %s", type(exc).__name__)

    async def send_typing_state(
        self, *, connection: WebSocketConnection,
        request_id: UUID | None = None,
    ) -> bool:
        await self.validate_access(connection)
        state = await chat_typing_service.get_session_state(
            session_id=connection.session_id,
            exclude_user_id=connection.user_id,
        )
        return await self.send_event(
            connection=connection,
            event_type=WebSocketEventType.CHAT_TYPING_STATE,
            payload=state,
            request_id=request_id,
        )

    async def clear_typing_after_message(
        self, connection: WebSocketConnection,
    ) -> None:
        try:
            state = await chat_typing_service.clear_after_message(
                session_id=connection.session_id,
                user_id=connection.user_id,
                connection_id=connection.connection_id,
            )
            if state is not None:
                await self.broadcast_typing_change(state)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            logger.warning("Typing cleanup failed: %s", type(exc).__name__)

    async def handle_typing_event(
        self,
        *,
        connection: WebSocketConnection,
        event_type: WebSocketEventType,
        payload: dict[str, Any],
        request_id: UUID | None = None,
    ) -> None:
        expected = event_type == WebSocketEventType.CHAT_TYPING_START
        try:
            request = ChatTypingRequest.model_validate(
                payload if payload else {"is_typing": expected}
            )
        except ValidationError as exc:
            raise ChatServiceError(
                code=ChatErrorCode.INVALID_TYPING_EVENT,
                message="Invalid typing payload.",
            ) from exc
        if request.is_typing != expected:
            raise ChatServiceError(
                code=ChatErrorCode.INVALID_TYPING_EVENT,
                message="Typing payload does not match event type.",
            )
        await self.validate_access(connection)
        state = await chat_typing_service.update_typing(
            session_id=connection.session_id,
            user_id=connection.user_id,
            connection_id=connection.connection_id,
            full_name=connection.full_name,
            role=connection.role.value,
            is_typing=request.is_typing,
        )
        if not await websocket_manager.is_current_connection(connection):
            await chat_typing_service.remove_participant(
                session_id=connection.session_id,
                user_id=connection.user_id,
                connection_id=connection.connection_id,
            )
            return
        if state is not None:
            await self.broadcast_typing_change(state)

    # ======================================
    # Central Chat Event Dispatcher
    # ======================================

    async def handle_event(
        self,
        *,
        connection: WebSocketConnection,
        event_type: WebSocketEventType,
        payload: BaseModel | dict[str, Any] | None,
        request_id: UUID | None = None,
    ) -> None:

        client_message_id = None

        try:

            self.ensure_enabled()

            if event_type not in CHAT_CLIENT_EVENTS:

                raise ChatServiceError(
                    code=ChatErrorCode.INVALID_MESSAGE_TYPE,
                    message="Unsupported client chat event.",
                )

            normalized_payload = (
                self.normalize_payload(payload)
            )

            client_message_id = (
                self.get_client_message_id(
                    normalized_payload
                )
            )

            # Persistent Chat Message

            if event_type == (
                WebSocketEventType.CHAT_MESSAGE_SEND
            ):

                await self.handle_message_send(
                    connection=connection,
                    payload=normalized_payload,
                    request_id=request_id,
                )

                return

            # Typing Events

            if event_type in (
                WebSocketEventType.CHAT_TYPING_START,
                WebSocketEventType.CHAT_TYPING_STOP,
            ):

                await self.handle_typing_event(
                    connection=connection,
                    event_type=event_type,
                    payload=normalized_payload,
                    request_id=request_id,
                )

                return

            raise ChatServiceError(
                code=ChatErrorCode.INVALID_MESSAGE_TYPE,
                message="Unsupported chat event.",
            )

        # ==================================
        # Chat Service Errors
        # ==================================

        except ChatServiceError as exc:

            await self.send_error(
                connection=connection,
                code=exc.code,
                message=exc.message,
                request_id=request_id,
                client_message_id=client_message_id,
                recoverable=exc.recoverable,
                retry_after_seconds=exc.retry_after_seconds,
            )

        # ==================================
        # WebSocket Permission Errors
        # ==================================

        except WebSocketPermissionError as exc:

            # Preserve the existing WebSocket
            # permission and close-code handling.

            raise

        # ==================================
        # Payload Validation Errors
        # ==================================

        except ValidationError:

            await self.send_error(
                connection=connection,
                code=ChatErrorCode.INVALID_MESSAGE,
                message="Invalid chat message payload.",
                request_id=request_id,
                client_message_id=client_message_id,
            )

        # ==================================
        # Task Cancellation
        # ==================================

        except asyncio.CancelledError:

            raise

        # ==================================
        # Unexpected Errors
        # ==================================

        except Exception as exc:

            logger.error(
                "Unexpected chat event error: %s",
                type(exc).__name__,
            )

            await self.send_error(
                connection=connection,
                code=ChatErrorCode.INTERNAL_ERROR,
                message="Unable to process chat event.",
                request_id=request_id,
                client_message_id=client_message_id,
            )


# ==========================================
# Chat Event Handler Singleton
# ==========================================

chat_event_handler = ChatEventHandler()