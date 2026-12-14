import logging

from datetime import datetime, timezone
from uuid import UUID

from fastapi import WebSocketDisconnect

from pydantic import BaseModel, ValidationError

from app.chat.handlers import chat_event_handler
from app.webrtc.handlers import webrtc_event_handler

from app.collaboration.handlers import (
    collaboration_event_handler,
)

from app.websocket.connection import (
    WebSocketConnection,
    WebSocketConnectionError,
)

from app.websocket.manager import websocket_manager

from app.websocket.events import websocket_event_service

from app.websocket.permissions import (
    WebSocketPermissionError,
    websocket_permission_service,
)

from app.websocket.constants import (
    WebSocketEventType,
    WebSocketErrorCode,
    WebSocketCloseCode,
    WEBSOCKET_MAX_MESSAGE_SIZE_BYTES,
    CODE_CLIENT_EVENTS,
    CHAT_CLIENT_EVENTS,
    WEBRTC_EVENTS,
    MEDIA_EVENTS,
)

from app.websocket.schemas import (
    WebSocketIncomingMessage,
    WebSocketPayload,
    HeartbeatPayload,
    parse_incoming_message,
)


logger = logging.getLogger(__name__)


# ==========================================
# WebSocket Message Handler
# ==========================================

class WebSocketMessageHandler:

    # ======================================
    # Current UTC Time
    # ======================================

    def get_current_time(self) -> datetime:

        return datetime.now(timezone.utc)

    # ======================================
    # Disconnect Connection
    # ======================================

    async def disconnect(
        self,
        connection: WebSocketConnection,
        *,
        code: WebSocketCloseCode,
        reason: str,
    ) -> None:

        await websocket_manager.disconnect(
            connection,
            code=code,
            reason=reason,
        )

    # ======================================
    # Handle Invalid Message
    # ======================================

    async def handle_invalid_message(
        self,
        *,
        connection: WebSocketConnection,
        code: WebSocketErrorCode,
        message: str,
        request_id: UUID | None = None,
    ) -> None:

        connection.register_invalid_message()

        if connection.has_exceeded_invalid_messages:

            await self.disconnect(
                connection,
                code=WebSocketCloseCode.POLICY_VIOLATION,
                reason="too_many_invalid_messages",
            )

            return

        await websocket_event_service.send_error(
            connection=connection,
            code=code,
            message=message,
            recoverable=True,
            request_id=request_id,
        )

    # ======================================
    # Handle Permission Error
    # ======================================

    async def handle_permission_error(
        self,
        *,
        connection: WebSocketConnection,
        error: WebSocketPermissionError,
        request_id: UUID | None = None,
    ) -> None:

        if not error.recoverable:

            await self.disconnect(
                connection,
                code=(
                    error.close_code
                    or WebSocketCloseCode.FORBIDDEN
                ),
                reason=error.code.value,
            )

            return

        await websocket_event_service.send_error(
            connection=connection,
            code=error.code,
            message=error.message,
            recoverable=True,
            request_id=request_id,
        )

    # ======================================
    # Validate Incoming Message Rate
    # ======================================

    async def validate_message_rate(
        self,
        connection: WebSocketConnection,
    ) -> bool:

        await websocket_permission_service.validate_connection(
            connection,
        )

        websocket_permission_service.validate_session_access(
            connection.session_access,
        )

        if connection.allow_incoming_message():

            return True

        # Recheck expiration before treating
        # a rejected message as a rate violation.

        await websocket_permission_service.validate_connection(
            connection,
        )

        websocket_permission_service.validate_session_access(
            connection.session_access,
        )

        await self.disconnect(
            connection,
            code=WebSocketCloseCode.RATE_LIMIT_EXCEEDED,
            reason="rate_limit_exceeded",
        )

        return False

    # ======================================
    # Handle Raw Incoming Message
    # ======================================

    async def handle_raw_message(
        self,
        *,
        connection: WebSocketConnection,
        raw_message: str,
    ) -> None:

        request_id: UUID | None = None

        try:

            if not await self.validate_message_rate(
                connection,
            ):

                return

            message_size = len(
                raw_message.encode("utf-8"),
            )

            if (
                message_size
                > WEBSOCKET_MAX_MESSAGE_SIZE_BYTES
            ):

                await self.disconnect(
                    connection,
                    code=WebSocketCloseCode.MESSAGE_TOO_BIG,
                    reason="message_too_large",
                )

                return

            try:

                message, payload = (
                    parse_incoming_message(
                        raw_message,
                    )
                )

                request_id = message.request_id

            except (ValidationError, ValueError):

                await self.handle_invalid_message(
                    connection=connection,
                    code=WebSocketErrorCode.INVALID_PAYLOAD,
                    message="Invalid WebSocket message or payload.",
                )

                return

            await websocket_permission_service.authorize_event(
                connection=connection,
                event_type=message.type,
            )

            await self.dispatch_event(
                connection=connection,
                message=message,
                payload=payload,
            )

        except WebSocketPermissionError as exc:

            await self.handle_permission_error(
                connection=connection,
                error=exc,
                request_id=request_id,
            )

        except WebSocketDisconnect:

            raise

        except WebSocketConnectionError:

            await self.disconnect(
                connection,
                code=WebSocketCloseCode.INTERNAL_ERROR,
                reason="connection_error",
            )

        except Exception as exc:

            # Never log raw client messages,
            # JWT tokens, SDP or chat content.

            logger.warning(
                "WebSocket message processing failed: "
                "connection=%s error=%s",
                connection.connection_id,
                type(exc).__name__,
            )

            await self.disconnect(
                connection,
                code=WebSocketCloseCode.INTERNAL_ERROR,
                reason="message_processing_failed",
            )

    # ======================================
    # Dispatch Incoming Event
    # ======================================

    async def dispatch_event(
        self,
        *,
        connection: WebSocketConnection,
        message: WebSocketIncomingMessage,
        payload: BaseModel,
    ) -> None:

        event_type = message.type

        # Heartbeat Events

        if event_type in {
            WebSocketEventType.PING,
            WebSocketEventType.PONG,
        }:

            await self.handle_heartbeat(
                connection=connection,
                message=message,
                payload=payload,
            )

            return

        # Collaborative Code Editor Events

        if event_type in CODE_CLIENT_EVENTS:

            await self.handle_code_event(
                connection=connection,
                message=message,
                payload=payload,
            )

            return

        # Persistent chat and typing events

        if event_type in CHAT_CLIENT_EVENTS:

            await chat_event_handler.handle_event(
                connection=connection,
                event_type=event_type,
                payload=payload,
                request_id=message.request_id,
            )

            return

        # Authorized WebRTC signaling and media controls.
        if event_type in WEBRTC_EVENTS | MEDIA_EVENTS:
            await webrtc_event_handler.handle_event(
                connection=connection,
                event_type=event_type,
                payload=payload,
                request_id=message.request_id,
            )
            return

        await self.handle_invalid_message(
            connection=connection,
            code=WebSocketErrorCode.UNSUPPORTED_EVENT,
            message="Unsupported WebSocket event.",
            request_id=message.request_id,
        )

    # ======================================
    # Handle Heartbeat Events
    # ======================================

    async def handle_heartbeat(
        self,
        *,
        connection: WebSocketConnection,
        message: WebSocketIncomingMessage,
        payload: WebSocketPayload,
    ) -> None:

        if not isinstance(
            payload,
            HeartbeatPayload,
        ):

            await self.handle_invalid_message(
                connection=connection,
                code=WebSocketErrorCode.INVALID_PAYLOAD,
                message="Invalid heartbeat payload.",
                request_id=message.request_id,
            )

            return

        # Client Ping

        if message.type == WebSocketEventType.PING:

            await websocket_event_service.send_pong(
                connection=connection,
                nonce=payload.nonce,
                request_id=message.request_id,
            )

            return

        # Client Pong

        acknowledged = connection.acknowledge_heartbeat(
            payload.nonce,
        )

        if not acknowledged:

            await self.handle_invalid_message(
                connection=connection,
                code=WebSocketErrorCode.INVALID_PAYLOAD,
                message="Invalid heartbeat response.",
                request_id=message.request_id,
            )

    # ======================================
    # Handle Collaborative Code Events
    # ======================================

    async def handle_code_event(
        self,
        *,
        connection: WebSocketConnection,
        message: WebSocketIncomingMessage,
        payload: BaseModel,
    ) -> None:

        await collaboration_event_handler.handle_event(
            connection=connection,
            event_type=message.type,
            payload=payload,
            request_id=message.request_id,
        )

    # ======================================

    # ======================================

    # ======================================
    # Receive WebSocket Messages
    # ======================================

    async def receive_messages(
        self,
        connection: WebSocketConnection,
    ) -> None:

        while connection.is_connected:

            frame = await connection.websocket.receive()

            if frame.get("type") == "websocket.disconnect":

                raise WebSocketDisconnect(
                    code=frame.get("code", 1000),
                )

            if frame.get("type") != "websocket.receive":

                await self.disconnect(
                    connection,
                    code=WebSocketCloseCode.PROTOCOL_ERROR,
                    reason="invalid_websocket_frame",
                )

                return

            raw_message = frame.get("text")

            # Our WebSocket protocol accepts
            # JSON text messages only.

            if not isinstance(raw_message, str):

                await self.disconnect(
                    connection,
                    code=WebSocketCloseCode.UNSUPPORTED_DATA,
                    reason="unsupported_message_format",
                )

                return

            await self.handle_raw_message(
                connection=connection,
                raw_message=raw_message,
            )


# ==========================================
# Global WebSocket Message Handler
# ==========================================

websocket_message_handler = (
    WebSocketMessageHandler()
)