import asyncio
import logging

from datetime import datetime, timezone
from uuid import UUID

from app.chat.constants import CHAT_TYPING_CLEANUP_INTERVAL_SECONDS
from app.chat.typing import chat_typing_service

from app.db.database import AsyncSessionLocal

from app.models.session import SessionStatus
from app.models.session_event import SessionEventType

from app.services.session_service import session_service
from app.services.session_lifecycle_service import (
    session_lifecycle_service,
)

from app.websocket.connection import WebSocketConnection

from app.websocket.manager import websocket_manager

from app.websocket.events import websocket_event_service

from app.websocket.presence import websocket_presence_service

from app.websocket.constants import (
    WebSocketCloseCode,
    RoomState,
)


logger = logging.getLogger(__name__)


# ==========================================
# Lifecycle Configuration
# ==========================================

ROOM_LIFECYCLE_CHECK_INTERVAL_SECONDS = 1

ROOM_DATABASE_CHECK_INTERVAL_SECONDS = 5

ROOM_DATABASE_TIMEOUT_SECONDS = 5


TERMINAL_SESSION_STATUSES = frozenset({
    SessionStatus.COMPLETED,
    SessionStatus.CANCELLED,
    SessionStatus.EXPIRED,
    SessionStatus.REJECTED,
})


# ==========================================
# WebSocket Room Lifecycle Service
# ==========================================

class WebSocketRoomLifecycleService:

    def __init__(self) -> None:

        self._task: asyncio.Task | None = None

        self._stop_event: asyncio.Event | None = None

        self._closing_rooms: set[UUID] = set()

        self._lock = asyncio.Lock()

    # ======================================
    # Current UTC Time
    # ======================================

    def get_current_time(self) -> datetime:

        return datetime.now(timezone.utc)

    # ======================================
    # Lifecycle Worker Status
    # ======================================

    @property
    def is_running(self) -> bool:

        return (
            self._task is not None
            and not self._task.done()
        )

    # ======================================
    # Check Whether Room Is Closing
    # ======================================

    async def is_room_closing(
        self,
        session_id: UUID,
    ) -> bool:

        async with self._lock:

            return session_id in self._closing_rooms

    # ======================================
    # Get Session Closure Reason
    # ======================================

    def get_closure_reason(
        self,
        status: SessionStatus,
    ) -> str:

        reasons = {
            SessionStatus.COMPLETED: "session_completed",
            SessionStatus.CANCELLED: "session_cancelled",
            SessionStatus.EXPIRED: "session_expired",
            SessionStatus.REJECTED: "session_rejected",
        }

        return reasons.get(
            status,
            "session_not_available",
        )

    # ======================================
    # Retrieve Authoritative Session Status
    # ======================================

    async def get_session_status(
        self,
        session_id: UUID,
    ) -> SessionStatus | None:

        async with asyncio.timeout(
            ROOM_DATABASE_TIMEOUT_SECONDS,
        ):

            async with AsyncSessionLocal() as db:

                try:

                    session = (
                        await session_service.get_session_by_id(
                            db=db,
                            session_id=session_id,
                            lock=True,
                            load_relationships=False,
                        )
                    )

                    if session is None:

                        return None

                    await session_lifecycle_service.reconcile_session(
                        db=db,
                        session=session,
                    )

                    session_status = SessionStatus(
                        session.status,
                    )

                    await db.commit()

                    return session_status

                except Exception:

                    await db.rollback()

                    raise

    # ======================================
    # Close Session Room
    # ======================================

    async def close_session_room(
        self,
        *,
        session_id: UUID,
        status: SessionStatus | None = None,
        reason: str | None = None,
        close_code: WebSocketCloseCode | None = None,
    ) -> int:

        async with self._lock:

            if session_id in self._closing_rooms:

                return 0

            self._closing_rooms.add(
                session_id,
            )

        try:

            if reason is None:

                reason = (
                    self.get_closure_reason(status)
                    if status is not None
                    else "session_not_available"
                )

            if close_code is None:

                close_code = (
                    websocket_event_service.get_session_close_code(
                        status,
                    )
                    if status is not None
                    else WebSocketCloseCode.SESSION_NOT_AVAILABLE
                )

            connections = (
                await websocket_manager.get_room_connections(
                    session_id,
                )
            )

            # End WebRTC state before closing the transport. Terminal session
            # notifications remain the authoritative client shutdown signal.
            from app.webrtc.constants import WebRTCCallEndReason, WebRTCCallStatus
            from app.webrtc.service import webrtc_service
            from app.webrtc.state import webrtc_state_manager

            call_reasons = {
                SessionStatus.COMPLETED: WebRTCCallEndReason.SESSION_COMPLETED,
                SessionStatus.CANCELLED: WebRTCCallEndReason.SESSION_CANCELLED,
                SessionStatus.EXPIRED: WebRTCCallEndReason.SESSION_EXPIRED,
                SessionStatus.REJECTED: WebRTCCallEndReason.SESSION_REJECTED,
            }
            call_reason = call_reasons.get(status, WebRTCCallEndReason.PERMISSION_REVOKED)
            if reason == "session_deadline_reached":
                call_reason = WebRTCCallEndReason.SESSION_EXPIRED
            async with webrtc_service.session_lock(session_id):
                current = await webrtc_state_manager.get_state(session_id)
                if current is not None and current.status != WebRTCCallStatus.ENDED:
                    await webrtc_state_manager.end_session(
                        session_id=session_id, reason=call_reason,
                    )

            # Terminal notifications are best-effort.
            # Connection closure must not depend on
            # successful notification delivery.

            if status is not None:

                try:

                    terminal_event = (
                        websocket_event_service
                        .get_terminal_session_event(
                            status,
                        )
                    )

                    await websocket_event_service.broadcast_event(
                        session_id=session_id,
                        event_type=terminal_event,
                        payload={
                            "session_id": str(session_id),
                            "status": status.value,
                            "room_state": RoomState.CLOSED.value,
                            "reason": reason,
                        },
                    )

                    await websocket_event_service.notify_room_closed(
                        session_id=session_id,
                        status=status,
                        reason=reason,
                    )

                except Exception as exc:

                    logger.warning(
                        "Terminal notification failed: "
                        "session=%s error=%s",
                        session_id,
                        type(exc).__name__,
                    )

            # Disconnect all registered participants.

            closed_count = (
                await websocket_manager.close_room(
                    session_id=session_id,
                    code=close_code,
                    reason=reason,
                )
            )

            # Clear ephemeral chat state after closing connections.
            await chat_typing_service.clear_session(session_id)

            # Record participant departure activity.

            if closed_count:

                await asyncio.gather(
                    *[
                        websocket_presence_service.record_activity(
                            connection=connection,
                            event_type=SessionEventType.LEFT,
                            reason=reason,
                        )
                        for connection in connections
                    ],
                    return_exceptions=True,
                )

            logger.info(
                "Session room terminated: "
                "session=%s status=%s connections=%s",
                session_id,
                status.value if status else "unavailable",
                closed_count,
            )

            return closed_count

        finally:

            async with self._lock:

                self._closing_rooms.discard(
                    session_id,
                )

    # ======================================
    # Handle Scheduled Session Deadline
    # ======================================

    async def close_expired_room(
        self,
        session_id: UUID,
    ) -> int:

        try:

            session_status = (
                await self.get_session_status(
                    session_id,
                )
            )

        except asyncio.CancelledError:

            raise

        except Exception as exc:

            logger.warning(
                "Session deadline reconciliation failed: "
                "session=%s error=%s",
                session_id,
                type(exc).__name__,
            )

            # Access must still be terminated even
            # when database reconciliation fails.

            return await self.close_session_room(
                session_id=session_id,
                reason="session_deadline_reached",
                close_code=WebSocketCloseCode.SESSION_ENDED,
            )

        if session_status in TERMINAL_SESSION_STATUSES:

            return await self.close_session_room(
                session_id=session_id,
                status=session_status,
            )

        if session_status is None:

            return await self.close_session_room(
                session_id=session_id,
                reason="session_not_found",
                close_code=WebSocketCloseCode.SESSION_NOT_FOUND,
            )

        return await self.close_session_room(
            session_id=session_id,
            reason="session_deadline_reached",
            close_code=WebSocketCloseCode.SESSION_ENDED,
        )

    # ======================================
    # Check Individual Room Deadline
    # ======================================

    async def check_room_deadline(
        self,
        session_id: UUID,
    ) -> bool:

        connections = (
            await websocket_manager.get_room_connections(
                session_id,
            )
        )

        if not connections:

            return False

        scheduled_end = min(
            connection.session_access.scheduled_end
            for connection in connections
        )

        if self.get_current_time() < scheduled_end:

            return False

        await self.close_expired_room(
            session_id,
        )

        return True

    # ======================================
    # Check Authoritative Room Status
    # ======================================

    async def check_room_status(
        self,
        session_id: UUID,
    ) -> bool:

        try:

            session_status = (
                await self.get_session_status(
                    session_id,
                )
            )

        except asyncio.CancelledError:

            raise

        except Exception as exc:

            logger.warning(
                "Room lifecycle verification failed: "
                "session=%s error=%s",
                session_id,
                type(exc).__name__,
            )

            await self.close_session_room(
                session_id=session_id,
                reason="session_verification_failed",
                close_code=WebSocketCloseCode.TRY_AGAIN_LATER,
            )

            return True

        if session_status is None:

            await self.close_session_room(
                session_id=session_id,
                reason="session_not_found",
                close_code=WebSocketCloseCode.SESSION_NOT_FOUND,
            )

            return True

        if session_status in TERMINAL_SESSION_STATUSES:

            await self.close_session_room(
                session_id=session_id,
                status=session_status,
            )

            return True

        if session_status not in {
            SessionStatus.CONFIRMED,
            SessionStatus.IN_PROGRESS,
        }:

            await self.close_session_room(
                session_id=session_id,
                reason="session_not_available",
                close_code=WebSocketCloseCode.SESSION_NOT_AVAILABLE,
            )

            return True

        room_state = (
            RoomState.ACTIVE
            if session_status == SessionStatus.IN_PROGRESS
            else RoomState.WAITING
        )

        await websocket_manager.update_room_state(
            session_id=session_id,
            state=room_state,
        )

        return False

    # ======================================
    # Check All Session Room Deadlines
    # ======================================

    async def check_all_deadlines(self) -> None:

        room_ids = (
            await websocket_manager.get_room_ids()
        )

        for session_id in room_ids:

            await self.check_room_deadline(
                session_id,
            )

    # ======================================
    # Check All Session Room Statuses
    # ======================================

    async def check_all_room_statuses(self) -> None:

        room_ids = (
            await websocket_manager.get_room_ids()
        )

        for session_id in room_ids:

            await self.check_room_status(
                session_id,
            )

    # ======================================
    # Wait For Stop Signal
    # ======================================

    async def wait(
        self,
        seconds: float,
    ) -> None:

        if self._stop_event is None:

            return

        try:

            await asyncio.wait_for(
                self._stop_event.wait(),
                timeout=seconds,
            )

        except TimeoutError:

            pass

    # ======================================
    # Deadline Monitoring Loop
    # ======================================

    async def deadline_loop(self) -> None:

        while (
            self._stop_event is not None
            and not self._stop_event.is_set()
        ):

            await self.check_all_deadlines()

            await self.wait(
                ROOM_LIFECYCLE_CHECK_INTERVAL_SECONDS,
            )

    # ======================================
    # Database Status Monitoring Loop
    # ======================================

    async def database_status_loop(self) -> None:

        while (
            self._stop_event is not None
            and not self._stop_event.is_set()
        ):

            await self.check_all_room_statuses()

            await websocket_manager.cleanup_closed_connections()

            await self.wait(
                ROOM_DATABASE_CHECK_INTERVAL_SECONDS,
            )

    # ======================================
    # Main Lifecycle Worker
    # ======================================

    async def typing_cleanup_loop(self) -> None:
        # Lazy import avoids coupling the lifecycle module to chat dispatch.
        from app.chat.handlers import chat_event_handler

        while self._stop_event is not None and not self._stop_event.is_set():
            try:
                expired = await chat_typing_service.cleanup_expired()
                for state in expired:
                    try:
                        async with asyncio.timeout(ROOM_DATABASE_TIMEOUT_SECONDS):
                            await chat_event_handler.broadcast_typing_change(state)
                    except asyncio.CancelledError:
                        raise
                    except Exception as exc:
                        logger.warning("Typing expiration delivery failed: %s", type(exc).__name__)
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                logger.warning("Typing expiration cleanup failed: %s", type(exc).__name__)
            await self.wait(CHAT_TYPING_CLEANUP_INTERVAL_SECONDS)

    async def webrtc_cleanup_loop(self) -> None:
        from app.webrtc.constants import WEBRTC_STATE_CLEANUP_INTERVAL_SECONDS
        from app.webrtc.state import webrtc_state_manager
        from app.webrtc.service import webrtc_service
        from app.webrtc.handlers import webrtc_event_handler
        from app.websocket.constants import WebSocketEventType

        while self._stop_event is not None and not self._stop_event.is_set():
            for session_id in await webrtc_state_manager.get_session_ids():
                if self._stop_event.is_set():
                    break
                try:
                    async with webrtc_service.session_lock(session_id):
                        snapshot = await webrtc_state_manager.expire_call(
                            session_id=session_id,
                        )
                        if snapshot is not None:
                            async with asyncio.timeout(ROOM_DATABASE_TIMEOUT_SECONDS):
                                await webrtc_event_handler.publish_state(
                                    session_id,
                                    WebSocketEventType.WEBRTC_CALL_STATE,
                                    snapshot,
                                )
                except asyncio.CancelledError:
                    raise
                except Exception as exc:
                    logger.warning(
                        "WebRTC timeout processing failed: session=%s error=%s",
                        session_id, type(exc).__name__,
                    )
            await webrtc_state_manager.cleanup_expired()
            await self.wait(WEBRTC_STATE_CLEANUP_INTERVAL_SECONDS)

    async def run(self) -> None:

        logger.info(
            "WebSocket room lifecycle worker started"
        )

        try:

            async with asyncio.TaskGroup() as group:

                group.create_task(
                    self.deadline_loop(),
                    name="ws-room-deadlines",
                )

                group.create_task(
                    self.database_status_loop(),
                    name="ws-room-statuses",
                )

                group.create_task(
                    self.typing_cleanup_loop(),
                    name="ws-chat-typing-cleanup",
                )

                group.create_task(
                    self.webrtc_cleanup_loop(),
                    name="ws-webrtc-cleanup",
                )

        except asyncio.CancelledError:

            raise

        except Exception as exc:

            logger.error(
                "Room lifecycle worker failed: %s",
                type(exc).__name__,
            )

            # Fail closed if the global room
            # lifecycle worker stops unexpectedly.

            await websocket_manager.shutdown()

        finally:

            logger.info(
                "WebSocket room lifecycle worker stopped"
            )

    # ======================================
    # Start Lifecycle Worker
    # ======================================

    async def start(self) -> None:

        if self.is_running:

            return

        self._stop_event = asyncio.Event()

        self._task = asyncio.create_task(
            self.run(),
            name="websocket-room-lifecycle-worker",
        )

    # ======================================
    # Stop Lifecycle Worker
    # ======================================

    async def stop(self) -> None:

        task = self._task

        if task is None:

            return

        if self._stop_event is not None:

            self._stop_event.set()

        try:

            await asyncio.wait_for(
                asyncio.shield(task),
                timeout=10,
            )

        except TimeoutError:

            task.cancel()

            await asyncio.gather(
                task,
                return_exceptions=True,
            )

        finally:

            self._task = None

            self._stop_event = None

            async with self._lock:

                self._closing_rooms.clear()

            from app.webrtc.state import webrtc_state_manager
            try:
                await chat_typing_service.clear_all()
            finally:
                await webrtc_state_manager.clear_all()


# ==========================================
# Global Room Lifecycle Service
# ==========================================

websocket_room_lifecycle_service = (
    WebSocketRoomLifecycleService()
)