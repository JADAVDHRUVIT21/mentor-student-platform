
import asyncio
import logging
import time

from collections import deque
from datetime import datetime, timezone
from uuid import UUID, uuid4

from fastapi import WebSocket, WebSocketDisconnect

from app.schemas.session import SessionAccessResponse

from app.websocket.authentication import (
    WebSocketAuthenticatedUser,
)

from app.websocket.constants import (
    ConnectionState,
    ParticipantRole,
    WebSocketCloseCode,
    WEBSOCKET_HEARTBEAT_TIMEOUT_SECONDS,
    WEBSOCKET_SEND_TIMEOUT_SECONDS,
    WEBSOCKET_MAX_MESSAGES_PER_SECOND,
    WEBSOCKET_MAX_MESSAGES_PER_MINUTE,
    WEBSOCKET_MAX_INVALID_MESSAGES,
    WEBSOCKET_MAX_OUTGOING_QUEUE_SIZE,
    WEBSOCKET_MAX_MESSAGE_SIZE_BYTES,
)

from app.websocket.schemas import (
    ParticipantInfo,
    WebSocketOutgoingMessage,
)


logger = logging.getLogger(__name__)


# ==========================================
# Connection Exceptions
# ==========================================

class WebSocketConnectionError(Exception):

    pass


class WebSocketQueueFullError(
    WebSocketConnectionError
):

    pass


class WebSocketConnectionClosedError(
    WebSocketConnectionError
):

    pass


# ==========================================
# WebSocket Message Rate Limiter
# ==========================================

class WebSocketMessageRateLimiter:

    def __init__(self) -> None:

        self._second_messages: deque[float] = deque()

        self._minute_messages: deque[float] = deque()

    # ======================================
    # Remove Expired Message Records
    # ======================================

    def _cleanup(
        self,
        now: float,
    ) -> None:

        while (
            self._second_messages
            and now - self._second_messages[0] >= 1
        ):

            self._second_messages.popleft()

        while (
            self._minute_messages
            and now - self._minute_messages[0] >= 60
        ):

            self._minute_messages.popleft()

    # ======================================
    # Check Message Rate Limit
    # ======================================

    def allow_message(self) -> bool:

        now = time.monotonic()

        self._cleanup(now)

        if (
            len(self._second_messages)
            >= WEBSOCKET_MAX_MESSAGES_PER_SECOND
        ):

            return False

        if (
            len(self._minute_messages)
            >= WEBSOCKET_MAX_MESSAGES_PER_MINUTE
        ):

            return False

        self._second_messages.append(now)

        self._minute_messages.append(now)

        return True

    # ======================================
    # Reset Rate Limiter
    # ======================================

    def reset(self) -> None:

        self._second_messages.clear()

        self._minute_messages.clear()


# ==========================================
# Individual WebSocket Connection
# ==========================================

class WebSocketConnection:

    def __init__(
        self,
        *,
        websocket: WebSocket,
        authenticated_user: WebSocketAuthenticatedUser,
    ) -> None:

        self.connection_id: UUID = uuid4()

        self.websocket = websocket

        self.authenticated_user = authenticated_user

        self.state = ConnectionState.AUTHENTICATED

        self.connected_at = datetime.now(
            timezone.utc,
        )

        self.last_activity_at = self.connected_at

        self.last_heartbeat_at = self.connected_at

        self._last_activity_monotonic = (
            time.monotonic()
        )

        self._last_heartbeat_monotonic = (
            time.monotonic()
        )

        self._session_access = (
            authenticated_user.session_access
        )

        self._invalid_message_count = 0

        self._rate_limiter = (
            WebSocketMessageRateLimiter()
        )

        self._outgoing_queue: asyncio.Queue[
            str
        ] = asyncio.Queue(
            maxsize=WEBSOCKET_MAX_OUTGOING_QUEUE_SIZE,
        )

        self._writer_task: asyncio.Task | None = None

        self._send_lock = asyncio.Lock()

        self._close_lock = asyncio.Lock()

        self._closed_event = asyncio.Event()

        self._pending_heartbeat_nonce: UUID | None = None

        self._sent_messages = 0

        self._received_messages = 0

    # ======================================
    # Connection Properties
    # ======================================

    @property
    def user_id(self) -> UUID:

        return self.authenticated_user.user_id

    @property
    def session_id(self) -> UUID:

        return self.authenticated_user.session_id

    @property
    def full_name(self) -> str:

        return self.authenticated_user.full_name

    @property
    def role(self) -> ParticipantRole:

        return self.authenticated_user.role

    @property
    def avatar_url(self) -> str | None:

        return self.authenticated_user.avatar_url

    @property
    def token_expires_at(self) -> datetime:

        return (
            self.authenticated_user.token_expires_at
        )

    @property
    def session_access(self) -> SessionAccessResponse:

        return self._session_access

    @property
    def is_connected(self) -> bool:

        return (
            self.state
            == ConnectionState.CONNECTED
        )

    @property
    def is_closed(self) -> bool:

        return (
            self.state
            == ConnectionState.DISCONNECTED
        )

    @property
    def is_closing(self) -> bool:

        return self.state in {
            ConnectionState.DISCONNECTING,
            ConnectionState.DISCONNECTED,
        }

    @property
    def is_token_expired(self) -> bool:

        return (
            datetime.now(timezone.utc)
            >= self.token_expires_at
        )

    @property
    def is_heartbeat_expired(self) -> bool:

        elapsed = (
            time.monotonic()
            - self._last_heartbeat_monotonic
        )

        return (
            elapsed
            >= WEBSOCKET_HEARTBEAT_TIMEOUT_SECONDS
        )

    @property
    def inactive_seconds(self) -> float:

        return max(
            0.0,
            time.monotonic()
            - self._last_activity_monotonic,
        )

    @property
    def invalid_message_count(self) -> int:

        return self._invalid_message_count

    @property
    def has_exceeded_invalid_messages(self) -> bool:

        return (
            self._invalid_message_count
            >= WEBSOCKET_MAX_INVALID_MESSAGES
        )

    @property
    def outgoing_queue_size(self) -> int:

        return self._outgoing_queue.qsize()

    @property
    def sent_messages(self) -> int:

        return self._sent_messages

    @property
    def received_messages(self) -> int:

        return self._received_messages

    @property
    def pending_heartbeat_nonce(self) -> UUID | None:

        return self._pending_heartbeat_nonce

    # ======================================
    # Activate Connection
    # ======================================

    def activate(self) -> None:

        if (
            self.state
            != ConnectionState.AUTHENTICATED
        ):

            raise WebSocketConnectionError(
                "Connection cannot be activated "
                "from its current state."
            )

        if self.is_token_expired:

            raise WebSocketConnectionError(
                "Authentication token has expired."
            )

        if not self.session_access.permissions.can_join:

            raise WebSocketConnectionError(
                "Session access is not allowed."
            )

        if (
            datetime.now(timezone.utc)
            >= self.session_access.scheduled_end
        ):

            raise WebSocketConnectionError(
                "The session has ended."
            )

        self.state = ConnectionState.CONNECTED

        self.connected_at = datetime.now(
            timezone.utc,
        )

        self.mark_activity()

        self.mark_heartbeat()

    # ======================================
    # Update Session Access
    # ======================================

    def update_session_access(
        self,
        access: SessionAccessResponse,
    ) -> None:

        if access.session_id != self.session_id:

            raise WebSocketConnectionError(
                "Session identifier mismatch."
            )

        if access.role != self.role.value:

            raise WebSocketConnectionError(
                "Session participant role mismatch."
            )

        self._session_access = access

    # ======================================
    # Activity Tracking
    # ======================================

    def mark_activity(self) -> None:

        self.last_activity_at = datetime.now(
            timezone.utc,
        )

        self._last_activity_monotonic = (
            time.monotonic()
        )

    # ======================================
    # Heartbeat Tracking
    # ======================================

    def mark_heartbeat(self) -> None:

        self.last_heartbeat_at = datetime.now(
            timezone.utc,
        )

        self._last_heartbeat_monotonic = (
            time.monotonic()
        )

        self.mark_activity()

    # ======================================
    # Create Heartbeat Challenge
    # ======================================

    def create_heartbeat_challenge(self) -> UUID:

        if self._pending_heartbeat_nonce is None:

            self._pending_heartbeat_nonce = uuid4()

        return self._pending_heartbeat_nonce

    # ======================================
    # Validate Heartbeat Response
    # ======================================

    def acknowledge_heartbeat(
        self,
        nonce: UUID | None,
    ) -> bool:

        if (
            nonce is None
            or self._pending_heartbeat_nonce is None
            or nonce != self._pending_heartbeat_nonce
        ):

            return False

        self._pending_heartbeat_nonce = None

        self.mark_heartbeat()

        return True

    # ======================================
    # Incoming Message Rate Limiting
    # ======================================

    def allow_incoming_message(self) -> bool:

        if not self.is_connected:

            return False

        if self.is_token_expired:

            return False

        if not self.session_access.permissions.can_join:

            return False

        if (
            datetime.now(timezone.utc)
            >= self.session_access.scheduled_end
        ):

            return False

        if not self._rate_limiter.allow_message():

            return False

        self._received_messages += 1

        self.mark_activity()

        return True

    # ======================================
    # Invalid Message Tracking
    # ======================================

    def register_invalid_message(self) -> int:

        self._invalid_message_count += 1

        return self._invalid_message_count

    # ======================================
    # Participant Information
    # ======================================

    def to_participant_info(
        self,
    ) -> ParticipantInfo:

        return ParticipantInfo(
            user_id=self.user_id,
            full_name=self.full_name,
            role=self.role,
            avatar_url=self.avatar_url,
            is_online=self.is_connected,
            connected_at=(
                self.connected_at
                if self.is_connected
                else None
            ),
        )

    # ======================================
    # Serialize Outgoing Message
    # ======================================

    def _serialize_message(
        self,
        message: WebSocketOutgoingMessage,
    ) -> str:

        if (
            message.session_id is not None
            and message.session_id != self.session_id
        ):

            raise WebSocketConnectionError(
                "Outgoing message session mismatch."
            )

        serialized = message.model_dump_json()

        message_size = len(
            serialized.encode("utf-8"),
        )

        if message_size > WEBSOCKET_MAX_MESSAGE_SIZE_BYTES:

            raise WebSocketConnectionError(
                "Outgoing message exceeds the size limit."
            )

        return serialized

    # ======================================
    # Add Message to Outgoing Queue
    # ======================================

    def enqueue_message(
        self,
        message: WebSocketOutgoingMessage,
    ) -> None:

        if not self.is_connected:

            raise WebSocketConnectionClosedError(
                "Connection is not active."
            )

        serialized = self._serialize_message(
            message,
        )

        try:

            self._outgoing_queue.put_nowait(
                serialized,
            )

        except asyncio.QueueFull:

            raise WebSocketQueueFullError(
                "Outgoing message queue is full."
            ) from None

    # ======================================
    # Send Message Directly
    # ======================================

    async def _send_text(
        self,
        serialized: str,
    ) -> None:

        async with self._send_lock:

            if self.is_closing:

                raise WebSocketConnectionClosedError(
                    "Connection is closing."
                )

            if self.is_token_expired:

                raise WebSocketConnectionClosedError(
                    "Authentication token has expired."
                )

            await asyncio.wait_for(
                self.websocket.send_text(
                    serialized,
                ),
                timeout=WEBSOCKET_SEND_TIMEOUT_SECONDS,
            )

            self._sent_messages += 1

    # ======================================
    # Send Immediate Message
    # ======================================

    async def send_immediate(
        self,
        message: WebSocketOutgoingMessage,
    ) -> None:

        if not self.is_connected:

            raise WebSocketConnectionClosedError(
                "Connection is not active."
            )

        if (
            self._writer_task is not None
            and not self._writer_task.done()
        ):

            raise WebSocketConnectionError(
                "Use the outgoing queue while "
                "the writer is running."
            )

        serialized = self._serialize_message(
            message,
        )

        await self._send_text(
            serialized,
        )

    # ======================================
    # Outgoing Message Writer
    # ======================================

    async def _writer_loop(self) -> None:

        try:

            while self.is_connected:

                serialized = (
                    await self._outgoing_queue.get()
                )

                try:

                    await self._send_text(
                        serialized,
                    )

                finally:

                    self._outgoing_queue.task_done()

        except asyncio.CancelledError:

            raise

        except (
            WebSocketDisconnect,
            WebSocketConnectionClosedError,
            RuntimeError,
            OSError,
            TimeoutError,
        ):

            logger.debug(
                "WebSocket writer stopped: %s",
                self.connection_id,
            )

        except Exception as exc:

            logger.warning(
                "WebSocket writer failure: %s",
                type(exc).__name__,
            )

        finally:

            # If the writer fails independently,
            # close the associated connection.

            if not self.is_closing:

                await self.close(
                    code=(
                        WebSocketCloseCode.AUTHENTICATION_REQUIRED
                        if self.is_token_expired
                        else WebSocketCloseCode.INTERNAL_ERROR
                    ),
                    reason=(
                        "token_expired"
                        if self.is_token_expired
                        else "message_writer_stopped"
                    ),
                )

    # ======================================
    # Start Outgoing Message Writer
    # ======================================

    def start_writer(self) -> None:

        if not self.is_connected:

            raise WebSocketConnectionClosedError(
                "Cannot start writer for inactive connection."
            )

        if (
            self._writer_task is not None
            and not self._writer_task.done()
        ):

            return

        self._writer_task = asyncio.create_task(
            self._writer_loop(),
            name=(
                f"websocket-writer-{self.connection_id}"
            ),
        )

    # ======================================
    # Stop Outgoing Message Writer
    # ======================================

    async def stop_writer(self) -> None:

        task = self._writer_task

        if task is None:

            return

        if task is asyncio.current_task():

            return

        if not task.done():

            task.cancel()

        await asyncio.gather(
            task,
            return_exceptions=True,
        )

        self._writer_task = None

    # ======================================
    # Clear Pending Messages
    # ======================================

    def clear_outgoing_queue(self) -> None:

        while True:

            try:

                self._outgoing_queue.get_nowait()

                self._outgoing_queue.task_done()

            except asyncio.QueueEmpty:

                break

    # ======================================
    # Wait Until Connection Closes
    # ======================================

    async def wait_closed(self) -> None:

        await self._closed_event.wait()

    # ======================================
    # Close WebSocket Connection
    # ======================================

    async def close(
        self,
        *,
        code: WebSocketCloseCode = (
            WebSocketCloseCode.NORMAL_CLOSURE
        ),
        reason: str = "connection_closed",
    ) -> None:

        async with self._close_lock:

            if self.is_closed:

                return

            self.state = (
                ConnectionState.DISCONNECTING
            )

            try:

                await self.stop_writer()

                self.clear_outgoing_queue()

                self._pending_heartbeat_nonce = None

                # WebSocket close reasons must not
                # exceed 123 UTF-8 bytes.

                safe_reason = (
                    reason.encode("utf-8")[:123]
                    .decode(
                        "utf-8",
                        errors="ignore",
                    )
                )

                async with self._send_lock:

                    await asyncio.wait_for(
                        self.websocket.close(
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

            finally:

                self.state = (
                    ConnectionState.DISCONNECTED
                )

                self._closed_event.set()

                logger.debug(
                    "WebSocket connection closed: %s",
                    self.connection_id,
                )