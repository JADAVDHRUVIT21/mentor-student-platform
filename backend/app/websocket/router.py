import asyncio
import logging

from uuid import UUID

from fastapi import (
    APIRouter,
    WebSocket,
    WebSocketDisconnect,
)

from app.chat.constants import CHAT_ENABLED, CHAT_TYPING_INDICATORS_ENABLED
from app.chat.handlers import chat_event_handler
from app.chat.typing import chat_typing_service

from app.collaboration.awareness import (
    collaboration_awareness_service,
)

from app.collaboration.handlers import (
    collaboration_event_handler,
)

from app.websocket.authentication import (
    WebSocketAuthenticationError,
    websocket_authentication_service,
)

from app.websocket.connection import (
    WebSocketConnection,
    WebSocketConnectionError,
)

from app.websocket.constants import (
    WebSocketCloseCode,
    WebSocketErrorCode,
    WebSocketEventType,
    WEBSOCKET_SEND_TIMEOUT_SECONDS,
)

from app.websocket.manager import websocket_manager

from app.websocket.events import websocket_event_service

from app.websocket.permissions import (
    WebSocketPermissionError,
    websocket_permission_service,
)

from app.websocket.handlers import (
    websocket_message_handler,
)

from app.websocket.monitor import (
    websocket_connection_monitor,
)

from app.websocket.presence import (
    websocket_presence_service,
)

from app.websocket.lifecycle import (
    websocket_room_lifecycle_service,
)


logger = logging.getLogger(__name__)


# ==========================================
# WebSocket API Router
# ==========================================

router = APIRouter(
    prefix="/ws",
    tags=["WebSocket"],
)


# ==========================================
# Safely Close Raw WebSocket
# ==========================================

async def close_websocket(
    websocket: WebSocket,
    *,
    code: WebSocketCloseCode,
    reason: str,
) -> None:

    try:

        safe_reason = (
            reason.encode("utf-8")[:123]
            .decode("utf-8", errors="ignore")
        )

        await asyncio.wait_for(
            websocket.close(
                code=int(code),
                reason=safe_reason,
            ),
            timeout=WEBSOCKET_SEND_TIMEOUT_SECONDS,
        )

    except (
        WebSocketDisconnect,
        RuntimeError,
        OSError,
        TimeoutError,
    ):

        pass


# ==========================================
# Run Active WebSocket Connection
# ==========================================

async def run_connection(
    connection: WebSocketConnection,
) -> None:

    tasks: set[asyncio.Task] = set()

    try:

        # Receive incoming client messages.

        receive_task = asyncio.create_task(
            websocket_message_handler.receive_messages(
                connection,
            ),
            name=(
                f"ws-receive-{connection.connection_id}"
            ),
        )

        tasks.add(
            receive_task,
        )

        # Monitor heartbeat, token expiration,
        # session deadline and permissions.

        monitor_task = asyncio.create_task(
            websocket_connection_monitor.monitor_connection(
                connection,
            ),
            name=(
                f"ws-monitor-{connection.connection_id}"
            ),
        )

        tasks.add(
            monitor_task,
        )

        # Wait for the connection to close.

        closed_task = asyncio.create_task(
            connection.wait_closed(),
            name=(
                f"ws-wait-closed-{connection.connection_id}"
            ),
        )

        tasks.add(
            closed_task,
        )

        # If any task completes, terminate the
        # remaining connection tasks.

        done, pending = await asyncio.wait(
            tasks,
            return_when=asyncio.FIRST_COMPLETED,
        )

        for task in done:

            if task.cancelled():

                continue

            exception = task.exception()

            if exception is not None:

                raise exception

    finally:

        for task in tasks:

            if not task.done():

                task.cancel()

        if tasks:

            await asyncio.gather(
                *tasks,
                return_exceptions=True,
            )


# ==========================================
# Validate Room Availability
# ==========================================

async def validate_room_availability(
    session_id: UUID,
) -> None:

    # Prevent new connections if the lifecycle
    # worker is unavailable.

    if not websocket_room_lifecycle_service.is_running:

        raise WebSocketAuthenticationError(
            code=WebSocketErrorCode.SERVICE_UNAVAILABLE,
            message=(
                "Real-time session service is "
                "temporarily unavailable."
            ),
            close_code=(
                WebSocketCloseCode.TRY_AGAIN_LATER
            ),
        )

    # Prevent registration while the room
    # is being terminated.

    if await websocket_room_lifecycle_service.is_room_closing(
        session_id,
    ):

        raise WebSocketAuthenticationError(
            code=(
                WebSocketErrorCode.SESSION_NOT_AVAILABLE
            ),
            message="This session room is closing.",
            close_code=(
                WebSocketCloseCode.SESSION_NOT_AVAILABLE
            ),
        )


# ==========================================
# Cleanup Collaboration Awareness
# ==========================================

async def cleanup_collaboration(
    connection: WebSocketConnection,
) -> None:

    async with collaboration_event_handler.session_event_lock(
        connection.session_id,
    ):

        cursor = await collaboration_awareness_service.remove_participant(
            session_id=connection.session_id,
            user_id=connection.user_id,
            connection_id=connection.connection_id,
        )

        if cursor is None:
            return

        # A replacement may already be registered.
        # Do not send an old connection's cursor removal.
        replacement = await websocket_manager.get_connection(
            session_id=connection.session_id,
            user_id=connection.user_id,
        )

        if replacement is not None:
            return

        await collaboration_event_handler.broadcast_event(
            session_id=connection.session_id,
            event_type=WebSocketEventType.CODE_CURSOR_UPDATE,
            payload=cursor,
            exclude_user_id=connection.user_id,
            sender_id=connection.user_id,
        )

        # This method builds presence using each remaining
        # authorized connection, not the disconnected one.
        await collaboration_event_handler.broadcast_presence(
            connection=connection,
            document_id=cursor.document_id,
        )


async def cleanup_webrtc(connection: WebSocketConnection) -> None:
    from app.webrtc.service import webrtc_service
    from app.webrtc.state import webrtc_state_manager
    from app.webrtc.handlers import webrtc_event_handler

    async with webrtc_service.session_lock(connection.session_id):
        snapshot = await webrtc_state_manager.disconnect(
            session_id=connection.session_id,
            user_id=connection.user_id,
            connection_id=connection.connection_id,
        )
        if snapshot is not None:
            await webrtc_event_handler.publish_state(
                connection.session_id,
                WebSocketEventType.WEBRTC_CALL_STATE,
                snapshot,
            )


async def cleanup_chat(connection: WebSocketConnection) -> None:
    state = await chat_typing_service.remove_participant(
        session_id=connection.session_id,
        user_id=connection.user_id,
        connection_id=connection.connection_id,
    )
    if state is not None:
        await chat_event_handler.broadcast_typing_change(state)


async def synchronize_chat(connection: WebSocketConnection) -> None:
    if not CHAT_ENABLED or not CHAT_TYPING_INDICATORS_ENABLED:
        return
    if not connection.session_access.permissions.can_chat:
        return
    try:
        await asyncio.wait_for(
            chat_event_handler.send_typing_state(connection=connection),
            timeout=WEBSOCKET_SEND_TIMEOUT_SECONDS,
        )
    except asyncio.CancelledError:
        raise
    except Exception as exc:
        logger.warning("Chat synchronization failed: %s", type(exc).__name__)


# ==========================================
# Cleanup Registered Connection
# ==========================================

async def cleanup_connection(
    *,
    connection: WebSocketConnection,
    code: WebSocketCloseCode,
    reason: str,
) -> None:

    try:

        await websocket_presence_service.disconnect_participant(
            connection=connection,
            code=code,
            reason=reason,
        )

    except asyncio.CancelledError:

        raise

    except Exception as exc:

        logger.warning(
            "WebSocket cleanup failed: "
            "connection=%s error=%s",
            connection.connection_id,
            type(exc).__name__,
        )

    finally:

        try:

            if not connection.is_closed:

                await connection.close(
                    code=code,
                    reason=reason,
                )

        finally:

            try:
                try:

                    await asyncio.wait_for(
                        cleanup_collaboration(connection),
                        timeout=WEBSOCKET_SEND_TIMEOUT_SECONDS,
                    )

                except asyncio.CancelledError:

                    raise

                except Exception as exc:

                    logger.warning(
                        "Collaboration cleanup failed: "
                        "connection=%s error=%s",
                        connection.connection_id,
                        type(exc).__name__,
                    )
            finally:
                try:
                    await asyncio.wait_for(
                        cleanup_chat(connection),
                        timeout=WEBSOCKET_SEND_TIMEOUT_SECONDS,
                    )
                except asyncio.CancelledError:
                    raise
                except Exception as exc:
                    logger.warning("Chat cleanup failed: %s", type(exc).__name__)
                finally:
                    try:
                        await cleanup_webrtc(connection)
                    except asyncio.CancelledError:
                        raise
                    except Exception as exc:
                        logger.warning("WebRTC cleanup failed: %s", type(exc).__name__)



# ==========================================
# Main Session WebSocket Endpoint
# ==========================================

@router.websocket("/sessions/{session_id}")
async def session_websocket(
    websocket: WebSocket,
    session_id: UUID,
) -> None:

    connection: WebSocketConnection | None = None

    request_id: UUID | None = None

    accepted = False

    registered = False

    authentication_completed = False

    close_code = WebSocketCloseCode.NORMAL_CLOSURE

    close_reason = "participant_disconnected"

    try:

        # ==================================
        # 1. Validate WebSocket Origin
        # ==================================

        websocket_authentication_service.validate_origin(
            websocket,
        )

        # ==================================
        # 2. Validate Room Availability
        # ==================================

        await validate_room_availability(
            session_id,
        )

        # ==================================
        # 3. Accept WebSocket Connection
        # ==================================

        await websocket.accept()

        accepted = True

        # ==================================
        # 4. Authenticate First Message
        # ==================================

        authenticated_user, request_id = (
            await websocket_authentication_service
            .authenticate(
                websocket=websocket,
                session_id=session_id,
            )
        )

        # Recheck room availability after
        # authentication and database access.

        await validate_room_availability(
            session_id,
        )

        # ==================================
        # 5. Create Connection Instance
        # ==================================

        connection = WebSocketConnection(
            websocket=websocket,
            authenticated_user=authenticated_user,
        )

        # ==================================
        # 6. Register Connection
        # ==================================

        registration = await websocket_manager.register(
            connection,
        )

        registered = True

        # ==================================
        # 7. Revalidate Session Access
        # ==================================

        await validate_room_availability(
            session_id,
        )

        await websocket_permission_service.refresh_session_access(
            connection,
        )

        await websocket_permission_service.validate_connection(
            connection,
        )

        websocket_permission_service.validate_session_access(
            connection.session_access,
        )

        # ==================================
        # 8. Send Authentication Success
        # ==================================

        # Authentication success is sent before
        # starting the outgoing message writer.

        await websocket_authentication_service.send_authentication_success(
            websocket=websocket,
            authenticated_user=authenticated_user,
            connection_id=connection.connection_id,
            request_id=request_id,
        )

        authentication_completed = True

        # ==================================
        # 9. Start Outgoing Message Writer
        # ==================================

        connection.start_writer()

        # ==================================
        # 10. Send Connection Information
        # ==================================

        connected_sent = (
            await websocket_event_service.send_event(
                connection=connection,
                event_type=WebSocketEventType.CONNECTED,
                payload={
                    "connection_id": str(
                        connection.connection_id,
                    ),
                    "session_id": str(
                        connection.session_id,
                    ),
                    "user_id": str(
                        connection.user_id,
                    ),
                    "role": connection.role.value,
                    "connected_at": (
                        connection.connected_at.isoformat()
                    ),
                    "connection_replaced": (
                        registration.connection_replaced
                    ),
                },
            )
        )

        if not connected_sent:

            close_code = (
                WebSocketCloseCode.TRY_AGAIN_LATER
            )

            close_reason = "connection_notification_failed"

            return

        # ==================================
        # 11. Initialize Participant Presence
        # ==================================

        joined = (
            await websocket_presence_service
            .handle_participant_joined(
                connection=connection,
                registration=registration,
            )
        )

        if not joined:

            close_code = (
                WebSocketCloseCode.TRY_AGAIN_LATER
            )

            close_reason = "room_initialization_failed"

            return

        if registration.connection_replaced:
            from app.webrtc.service import webrtc_service
            from app.webrtc.state import webrtc_state_manager
            from app.webrtc.handlers import webrtc_event_handler

            async with webrtc_service.session_lock(session_id):
                await websocket_permission_service.validate_connection(connection)
                async with webrtc_state_manager._lock:
                    room = webrtc_state_manager._rooms.get(session_id)
                    old_owner = room.owners.get(connection.user_id) if room else None
                if old_owner is not None and old_owner != connection.connection_id:
                    snapshot = await webrtc_state_manager.disconnect(
                        session_id=session_id,
                        user_id=connection.user_id,
                        connection_id=old_owner,
                    )
                    if snapshot is not None:
                        await webrtc_event_handler.publish_state(
                            session_id, WebSocketEventType.WEBRTC_CALL_STATE, snapshot,
                        )

        await synchronize_chat(connection)

        # ==================================
        # 12. Run Active Connection
        # ==================================

        logger.info(
            "WebSocket connection established: "
            "session=%s connection=%s role=%s",
            connection.session_id,
            connection.connection_id,
            connection.role.value,
        )

        # Initial connections and replacements both request
        # code.sync_request after authentication when editing
        # is permitted. Do not push an unsolicited full sync.
        await run_connection(
            connection,
        )

    # ======================================
    # Authentication Errors
    # ======================================

    except WebSocketAuthenticationError as exc:

        close_code = exc.close_code

        close_reason = exc.code.value

        if accepted and not authentication_completed:

            await websocket_authentication_service.send_authentication_error(
                websocket=websocket,
                error=exc,
                session_id=session_id,
                request_id=request_id,
            )

        elif not accepted:

            await close_websocket(
                websocket,
                code=close_code,
                reason=close_reason,
            )

    # ======================================
    # Session Permission Errors
    # ======================================

    except WebSocketPermissionError as exc:

        close_code = (
            exc.close_code
            or WebSocketCloseCode.FORBIDDEN
        )

        close_reason = exc.code.value

        if accepted and not authentication_completed:

            error = WebSocketAuthenticationError(
                code=exc.code,
                message=exc.message,
                close_code=close_code,
            )

            await websocket_authentication_service.send_authentication_error(
                websocket=websocket,
                error=error,
                session_id=session_id,
                request_id=request_id,
            )

    # ======================================
    # Client Disconnection
    # ======================================

    except WebSocketDisconnect:

        close_code = (
            WebSocketCloseCode.NORMAL_CLOSURE
        )

        close_reason = "client_disconnected"

    # ======================================
    # Connection Errors
    # ======================================

    except WebSocketConnectionError as exc:

        close_code = (
            WebSocketCloseCode.TRY_AGAIN_LATER
        )

        close_reason = "connection_unavailable"

        logger.warning(
            "WebSocket connection error: "
            "session=%s error=%s",
            session_id,
            type(exc).__name__,
        )

    # ======================================
    # Server Task Cancellation
    # ======================================

    except asyncio.CancelledError:

        close_code = WebSocketCloseCode.GOING_AWAY

        close_reason = "server_shutdown"

        raise

    # ======================================
    # Unexpected Server Errors
    # ======================================

    except Exception as exc:

        close_code = (
            WebSocketCloseCode.INTERNAL_ERROR
        )

        close_reason = "internal_server_error"

        # Never log authentication tokens,
        # raw messages or private session content.

        logger.warning(
            "WebSocket endpoint failed: "
            "session=%s error=%s",
            session_id,
            type(exc).__name__,
        )

        if accepted and not authentication_completed:

            error = WebSocketAuthenticationError(
                code=WebSocketErrorCode.INTERNAL_ERROR,
                message=(
                    "Unable to establish the "
                    "WebSocket connection."
                ),
                close_code=close_code,
            )

            await websocket_authentication_service.send_authentication_error(
                websocket=websocket,
                error=error,
                session_id=session_id,
                request_id=request_id,
            )

    # ======================================
    # Final Connection Cleanup
    # ======================================

    finally:

        if connection is not None:

            if registered:

                await cleanup_connection(
                    connection=connection,
                    code=close_code,
                    reason=close_reason,
                )

            elif not connection.is_closed:

                await connection.close(
                    code=close_code,
                    reason=close_reason,
                )

        elif accepted:

            await close_websocket(
                websocket,
                code=close_code,
                reason=close_reason,
            )

        logger.debug(
            "WebSocket endpoint finished: "
            "session=%s reason=%s",
            session_id,
            close_reason,
        )