import asyncio
import logging
import time

from datetime import datetime, timezone

from app.chat.constants import CHAT_ENABLED, CHAT_TYPING_INDICATORS_ENABLED
from app.chat.handlers import chat_event_handler

from app.websocket.connection import (
    WebSocketConnection,
)

from app.websocket.manager import (
    websocket_manager,
)

from app.websocket.presence import websocket_presence_service

from app.websocket.events import (
    websocket_event_service,
)

from app.websocket.permissions import (
    WebSocketPermissionError,
    websocket_permission_service,
)

from app.websocket.constants import (
    WEBSOCKET_HEARTBEAT_INTERVAL_SECONDS,
    WEBSOCKET_PERMISSION_CHECK_INTERVAL_SECONDS,
    WebSocketCloseCode,
)


logger = logging.getLogger(__name__)


# ==========================================
# Monitoring Configuration
# ==========================================

MONITOR_CHECK_INTERVAL_SECONDS = 1

PERMISSION_REFRESH_TIMEOUT_SECONDS = 5


# ==========================================
# WebSocket Connection Monitor
# ==========================================

class WebSocketConnectionMonitor:

    # ======================================
    # Current UTC Time
    # ======================================

    def get_current_time(self) -> datetime:

        return datetime.now(timezone.utc)

    # ======================================
    # Disconnect Monitored Connection
    # ======================================

    async def disconnect(
        self,
        connection: WebSocketConnection,
        *,
        code: WebSocketCloseCode,
        reason: str,
    ) -> None:

        # Closing the socket can wake the router and cancel this monitor.
        # Keep the presence operation alive until its bounded cleanup finishes.
        task = asyncio.create_task(
            websocket_presence_service.disconnect_participant(
                connection=connection,
                code=code,
                reason=reason,
            )
        )
        try:
            await asyncio.shield(task)
        except asyncio.CancelledError:
            try:
                await asyncio.wait_for(task, timeout=15)
            except Exception as exc:
                logger.warning(
                    "Presence disconnect cleanup failed: %s",
                    type(exc).__name__,
                )
            raise

    # ======================================
    # Validate Connection Health
    # ======================================

    async def validate_connection_health(
        self,
        connection: WebSocketConnection,
    ) -> bool:

        if not connection.is_connected:

            return False

        is_current = (
            await websocket_manager.is_current_connection(
                connection,
            )
        )

        if not is_current:

            await self.disconnect(
                connection,
                code=(
                    WebSocketCloseCode.CONNECTION_REPLACED
                ),
                reason="connection_replaced",
            )

            return False

        # Check JWT expiration.

        if connection.is_token_expired:

            await self.disconnect(
                connection,
                code=(
                    WebSocketCloseCode.AUTHENTICATION_REQUIRED
                ),
                reason="token_expired",
            )

            return False

        # Check scheduled session deadline.

        if (
            self.get_current_time()
            >= connection.session_access.scheduled_end
        ):

            await self.disconnect(
                connection,
                code=WebSocketCloseCode.SESSION_ENDED,
                reason="session_time_expired",
            )

            return False

        # Check heartbeat timeout.

        if connection.is_heartbeat_expired:

            await self.disconnect(
                connection,
                code=(
                    WebSocketCloseCode.HEARTBEAT_TIMEOUT
                ),
                reason="heartbeat_timeout",
            )

            return False

        return True

    # ======================================
    # Send Heartbeat Challenge
    # ======================================

    async def send_heartbeat(
        self,
        connection: WebSocketConnection,
    ) -> bool:

        if not await self.validate_connection_health(
            connection,
        ):

            return False

        # Do not send another challenge while
        # waiting for the previous response.

        if connection.pending_heartbeat_nonce is not None:

            return True

        queued = await websocket_event_service.send_ping(
            connection,
        )

        if not queued:

            await self.disconnect(
                connection,
                code=(
                    WebSocketCloseCode.TRY_AGAIN_LATER
                ),
                reason="heartbeat_delivery_failed",
            )

            return False

        return True

    # ======================================
    # Refresh Session Permissions
    # ======================================

    async def refresh_permissions(
        self,
        connection: WebSocketConnection,
    ) -> bool:

        if not await self.validate_connection_health(
            connection,
        ):

            return False

        previous_access = connection.session_access

        try:

            async with asyncio.timeout(
                PERMISSION_REFRESH_TIMEOUT_SECONDS,
            ):

                current_access = (
                    await websocket_permission_service
                    .refresh_session_access(
                        connection,
                    )
                )

        except WebSocketPermissionError as exc:

            await self.disconnect(
                connection,
                code=(
                    exc.close_code
                    or WebSocketCloseCode.FORBIDDEN
                ),
                reason=exc.code.value,
            )

            return False

        except TimeoutError:

            await self.disconnect(
                connection,
                code=(
                    WebSocketCloseCode.TRY_AGAIN_LATER
                ),
                reason="permission_refresh_timeout",
            )

            return False

        # Recheck connection health after the
        # asynchronous database operation.

        if not await self.validate_connection_health(
            connection,
        ):

            return False

        permissions_changed = (
            websocket_permission_service.permissions_changed(
                previous_access,
                current_access,
            )
        )

        status_changed = (
            websocket_permission_service.status_changed(
                previous_access,
                current_access,
            )
        )

        # Send participant-specific permission updates.

        if permissions_changed or status_changed:

            queued = (
                await websocket_event_service
                .send_permissions_updated(
                    connection,
                )
            )

            if not queued:

                return False

        # Send the updated room state to this
        # participant when session status changes.

        if status_changed:

            queued = (
                await websocket_event_service
                .send_room_state(
                    connection,
                )
            )

            if not queued:

                return False

        # Reconcile chat state after permission or status transitions.
        if CHAT_ENABLED and CHAT_TYPING_INDICATORS_ENABLED:
            try:
                async with asyncio.timeout(PERMISSION_REFRESH_TIMEOUT_SECONDS):
                    if not current_access.permissions.can_chat:
                        await chat_event_handler.clear_typing_after_message(connection)
                    elif not previous_access.permissions.can_chat or status_changed:
                        await chat_event_handler.send_typing_state(connection=connection)
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                logger.warning("Chat permission synchronization failed: %s", type(exc).__name__)

        return connection.is_connected

    # ======================================
    # Monitor Session Countdown
    # ======================================

    async def monitor_session_time(
        self,
        connection: WebSocketConnection,
    ) -> None:

        if not connection.is_connected:

            return

        await websocket_event_service.send_session_time_warnings(
            connection.session_access,
        )

    # ======================================
    # Heartbeat Monitoring Loop
    # ======================================

    async def heartbeat_loop(
        self,
        connection: WebSocketConnection,
    ) -> None:

        next_heartbeat_at = (
            time.monotonic()
            + WEBSOCKET_HEARTBEAT_INTERVAL_SECONDS
        )

        while connection.is_connected:

            healthy = (
                await self.validate_connection_health(
                    connection,
                )
            )

            if not healthy:

                return

            now = time.monotonic()

            if now >= next_heartbeat_at:

                heartbeat_sent = (
                    await self.send_heartbeat(
                        connection,
                    )
                )

                if not heartbeat_sent:

                    return

                next_heartbeat_at = (
                    time.monotonic()
                    + WEBSOCKET_HEARTBEAT_INTERVAL_SECONDS
                )

            await asyncio.sleep(
                MONITOR_CHECK_INTERVAL_SECONDS,
            )

    # ======================================
    # Permission Monitoring Loop
    # ======================================

    async def permission_loop(
        self,
        connection: WebSocketConnection,
    ) -> None:

        next_permission_check_at = time.monotonic()

        while connection.is_connected:

            if (
                time.monotonic()
                >= next_permission_check_at
            ):

                authorized = (
                    await self.refresh_permissions(
                        connection,
                    )
                )

                if not authorized:

                    return

                next_permission_check_at = (
                    time.monotonic()
                    + WEBSOCKET_PERMISSION_CHECK_INTERVAL_SECONDS
                )

            await self.monitor_session_time(
                connection,
            )

            await asyncio.sleep(
                MONITOR_CHECK_INTERVAL_SECONDS,
            )

    # ======================================
    # Monitor Individual Connection
    # ======================================

    async def monitor_connection(
        self,
        connection: WebSocketConnection,
    ) -> None:

        tasks: set[asyncio.Task] = set()

        try:

            if not await self.validate_connection_health(
                connection,
            ):

                return

            heartbeat_task = asyncio.create_task(
                self.heartbeat_loop(
                    connection,
                ),
                name=(
                    f"ws-heartbeat-{connection.connection_id}"
                ),
            )

            tasks.add(
                heartbeat_task,
            )

            permission_task = asyncio.create_task(
                self.permission_loop(
                    connection,
                ),
                name=(
                    f"ws-permissions-{connection.connection_id}"
                ),
            )

            tasks.add(
                permission_task,
            )

            closed_task = asyncio.create_task(
                connection.wait_closed(),
                name=(
                    f"ws-closed-{connection.connection_id}"
                ),
            )

            tasks.add(
                closed_task,
            )

            # Stop monitoring when any task finishes.
            # A failed monitoring task must not leave
            # an unmonitored connection active.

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

        except asyncio.CancelledError:

            raise

        except Exception as exc:

            logger.warning(
                "WebSocket monitoring failed: "
                "connection=%s error=%s",
                connection.connection_id,
                type(exc).__name__,
            )

            await self.disconnect(
                connection,
                code=WebSocketCloseCode.INTERNAL_ERROR,
                reason="connection_monitor_failed",
            )

        finally:

            for task in tasks:

                if not task.done():

                    task.cancel()

            if tasks:

                await asyncio.gather(
                    *tasks,
                    return_exceptions=True,
                )

            if connection.is_connected:

                await self.disconnect(
                    connection,
                    code=WebSocketCloseCode.GOING_AWAY,
                    reason="connection_monitor_stopped",
                )

            logger.debug(
                "WebSocket monitoring stopped: %s",
                connection.connection_id,
            )


# ==========================================
# Global WebSocket Connection Monitor
# ==========================================

websocket_connection_monitor = (
    WebSocketConnectionMonitor()
)