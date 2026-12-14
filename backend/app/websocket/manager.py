
import asyncio
import logging

from dataclasses import dataclass, field
from datetime import datetime, timezone
from uuid import UUID

from app.websocket.connection import (
    WebSocketConnection,
    WebSocketConnectionError,
    WebSocketConnectionClosedError,
    WebSocketQueueFullError,
)

from app.websocket.constants import (
    RoomState,
    WebSocketEventType,
    WebSocketCloseCode,
    WEBSOCKET_MAX_CONNECTIONS_PER_ROOM,
)

from app.websocket.schemas import (
    ParticipantInfo,
    WebSocketOutgoingMessage,
    create_outgoing_message,
)


logger = logging.getLogger(__name__)


# ==========================================
# Room Exceptions
# ==========================================

class WebSocketRoomError(Exception):

    pass


class WebSocketRoomFullError(
    WebSocketRoomError
):

    pass


class WebSocketRoomClosedError(
    WebSocketRoomError
):

    pass


class WebSocketRoomNotFoundError(
    WebSocketRoomError
):

    pass


# ==========================================
# WebSocket Session Room
# ==========================================

@dataclass(slots=True)
class WebSocketRoom:

    session_id: UUID

    state: RoomState = RoomState.WAITING

    created_at: datetime = field(
        default_factory=lambda: datetime.now(
            timezone.utc,
        ),
    )

    connections: dict[
        UUID,
        WebSocketConnection,
    ] = field(
        default_factory=dict,
    )

    sent_warning_thresholds: set[int] = field(
        default_factory=set,
    )

    # ======================================
    # Room Properties
    # ======================================

    @property
    def connection_count(self) -> int:

        return sum(
            connection.is_connected
            for connection in self.connections.values()
        )

    @property
    def is_empty(self) -> bool:

        return self.connection_count == 0

    @property
    def is_full(self) -> bool:

        return (
            self.connection_count
            >= WEBSOCKET_MAX_CONNECTIONS_PER_ROOM
        )

    @property
    def is_closed(self) -> bool:

        return self.state == RoomState.CLOSED

    @property
    def is_active(self) -> bool:

        return self.state == RoomState.ACTIVE

    # ======================================
    # Get Participant Connection
    # ======================================

    def get_connection(
        self,
        user_id: UUID,
    ) -> WebSocketConnection | None:

        return self.connections.get(
            user_id,
        )

    # ======================================
    # Get Active Connections
    # ======================================

    def get_active_connections(
        self,
    ) -> list[WebSocketConnection]:

        return [

            connection

            for connection in self.connections.values()

            if connection.is_connected

        ]

    # ======================================
    # Get Participant Information
    # ======================================

    def get_participants(
        self,
    ) -> list[ParticipantInfo]:

        return [

            connection.to_participant_info()

            for connection in self.get_active_connections()

        ]


# ==========================================
# Connection Registration Result
# ==========================================

@dataclass(frozen=True, slots=True)
class ConnectionRegistrationResult:

    session_id: UUID

    connection_id: UUID

    room_created: bool

    connection_replaced: bool

    participant_count: int


# ==========================================
# WebSocket Connection Manager
# ==========================================

class WebSocketConnectionManager:

    def __init__(self) -> None:

        self._rooms: dict[
            UUID,
            WebSocketRoom,
        ] = {}

        self._lock = asyncio.Lock()

        self._is_shutting_down = False

    # ======================================
    # Manager Properties
    # ======================================

    @property
    def room_count(self) -> int:

        return len(self._rooms)

    @property
    def connection_count(self) -> int:

        return sum(

            room.connection_count

            for room in self._rooms.values()

        )

    @property
    def is_shutting_down(self) -> bool:

        return self._is_shutting_down

    # ======================================
    # Initialize Connection Manager
    # ======================================

    async def start(self) -> None:

        async with self._lock:

            self._is_shutting_down = False

        logger.info(
            "WebSocket connection manager initialized"
        )

    # ======================================
    # Get Existing Room
    # ======================================

    async def get_room(
        self,
        session_id: UUID,
    ) -> WebSocketRoom | None:

        async with self._lock:

            return self._rooms.get(
                session_id,
            )

    # ======================================
    # Get All Room IDs
    # ======================================

    async def get_room_ids(
        self,
    ) -> list[UUID]:

        async with self._lock:

            return list(
                self._rooms.keys(),
            )

    # ======================================
    # Register WebSocket Connection
    # ======================================

    async def register(
        self,
        connection: WebSocketConnection,
    ) -> ConnectionRegistrationResult:

        previous_connection = None

        room_created = False

        async with self._lock:

            if self._is_shutting_down:

                raise WebSocketRoomClosedError(
                    "Connection manager is shutting down."
                )

            session_id = connection.session_id

            room = self._rooms.get(
                session_id,
            )

            if room is None:

                room = WebSocketRoom(
                    session_id=session_id,
                )

                room_created = True

            if room.is_closed:

                raise WebSocketRoomClosedError(
                    "Session room is closed."
                )

            previous_connection = (
                room.get_connection(
                    connection.user_id,
                )
            )

            if previous_connection is connection:

                raise WebSocketRoomError(
                    "Connection is already registered."
                )

            # Only two distinct participant identities
            # may occupy a session room.

            if (
                previous_connection is None
                and len(room.connections)
                >= WEBSOCKET_MAX_CONNECTIONS_PER_ROOM
            ):

                raise WebSocketRoomFullError(
                    "Session room is full."
                )

            # Prevent multiple identities from occupying
            # the same mentor or student role.

            for existing in room.connections.values():

                if (
                    existing.user_id != connection.user_id
                    and existing.role == connection.role
                ):

                    raise WebSocketRoomError(
                        "Participant role is already occupied."
                    )

            connection.activate()

            room.connections[
                connection.user_id
            ] = connection

            if room_created:

                if (
                    connection.session_access.permissions
                    .can_edit_code
                ):

                    room.state = RoomState.ACTIVE

                self._rooms[session_id] = room

            result = ConnectionRegistrationResult(
                session_id=session_id,
                connection_id=connection.connection_id,
                room_created=room_created,
                connection_replaced=(
                    previous_connection is not None
                ),
                participant_count=room.connection_count,
            )

        # Close the previous connection outside
        # the manager lock.

        if previous_connection is not None:

            await previous_connection.close(
                code=(
                    WebSocketCloseCode.CONNECTION_REPLACED
                ),
                reason="connection_replaced",
            )

        logger.debug(
            "WebSocket registered: session=%s connection=%s",
            connection.session_id,
            connection.connection_id,
        )

        return result

    # ======================================
    # Get Participant Connection
    # ======================================

    async def get_connection(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
    ) -> WebSocketConnection | None:

        async with self._lock:

            room = self._rooms.get(
                session_id,
            )

            if room is None:

                return None

            connection = room.get_connection(
                user_id,
            )

            if (
                connection is None
                or not connection.is_connected
            ):

                return None

            return connection

    # ======================================
    # Check Current Connection Identity
    # ======================================

    async def is_current_connection(
        self,
        connection: WebSocketConnection,
    ) -> bool:

        async with self._lock:

            room = self._rooms.get(
                connection.session_id,
            )

            if (
                room is None
                or room.is_closed
            ):

                return False

            current = room.get_connection(
                connection.user_id,
            )

            return (
                current is connection
                and connection.is_connected
            )

    # ======================================
    # Get Room Connections
    # ======================================

    async def get_room_connections(
        self,
        session_id: UUID,
    ) -> list[WebSocketConnection]:

        async with self._lock:

            room = self._rooms.get(
                session_id,
            )

            if room is None:

                return []

            return room.get_active_connections()

    # ======================================
    # Get All Active Connections
    # ======================================

    async def get_all_connections(
        self,
    ) -> list[WebSocketConnection]:

        async with self._lock:

            return [

                connection

                for room in self._rooms.values()

                for connection in (
                    room.get_active_connections()
                )

            ]

    # ======================================
    # Get Room Participants
    # ======================================

    async def get_room_participants(
        self,
        session_id: UUID,
    ) -> list[ParticipantInfo]:

        async with self._lock:

            room = self._rooms.get(
                session_id,
            )

            if room is None:

                return []

            return room.get_participants()

    # ======================================
    # Update Room State
    # ======================================

    async def update_room_state(
        self,
        *,
        session_id: UUID,
        state: RoomState,
    ) -> bool:

        if state == RoomState.CLOSED:

            raise WebSocketRoomError(
                "Use close_room to close a session room."
            )

        async with self._lock:

            room = self._rooms.get(
                session_id,
            )

            if (
                room is None
                or room.is_closed
            ):

                return False

            if room.state == state:

                return False

            room.state = state

            return True

    # ======================================
    # Register Session Time Warning
    # ======================================

    async def register_time_warning(
        self,
        *,
        session_id: UUID,
        threshold_seconds: int,
    ) -> bool:

        async with self._lock:

            room = self._rooms.get(
                session_id,
            )

            if (
                room is None
                or room.is_closed
            ):

                return False

            if (
                threshold_seconds
                in room.sent_warning_thresholds
            ):

                return False

            room.sent_warning_thresholds.add(
                threshold_seconds,
            )

            return True

    # ======================================
    # Disconnect Individual Connection
    # ======================================

    async def disconnect(
        self,
        connection: WebSocketConnection,
        *,
        code: WebSocketCloseCode = (
            WebSocketCloseCode.NORMAL_CLOSURE
        ),
        reason: str = "connection_closed",
    ) -> bool:

        removed = False

        async with self._lock:

            room = self._rooms.get(
                connection.session_id,
            )

            if room is not None:

                current = room.get_connection(
                    connection.user_id,
                )

                # An older connection must never remove
                # its newer replacement.

                if current is connection:

                    room.connections.pop(
                        connection.user_id,
                        None,
                    )

                    removed = True

                    if not room.connections:

                        self._rooms.pop(
                            connection.session_id,
                            None,
                        )

        await connection.close(
            code=code,
            reason=reason,
        )

        return removed

    # ======================================
    # Send Message to Individual Connection
    # ======================================

    async def send_to_connection(
        self,
        *,
        connection: WebSocketConnection,
        message: WebSocketOutgoingMessage,
    ) -> bool:

        overflow = False

        async with self._lock:

            room = self._rooms.get(
                connection.session_id,
            )

            if (
                room is None
                or room.is_closed
                or room.get_connection(
                    connection.user_id,
                ) is not connection
                or not connection.is_connected
            ):

                return False

            if connection.is_token_expired:

                return False

            try:

                connection.enqueue_message(
                    message,
                )

                return True

            except WebSocketQueueFullError:

                overflow = True

            except WebSocketConnectionClosedError:

                return False

            except WebSocketConnectionError:

                logger.warning(
                    "Unable to enqueue WebSocket message."
                )

                return False

        if overflow:

            await self.disconnect(
                connection,
                code=(
                    WebSocketCloseCode.TRY_AGAIN_LATER
                ),
                reason="outgoing_queue_full",
            )

        return False

    # ======================================
    # Send Message to Specific Participant
    # ======================================

    async def send_to_user(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        message: WebSocketOutgoingMessage,
    ) -> bool:

        connection = await self.get_connection(
            session_id=session_id,
            user_id=user_id,
        )

        if connection is None:

            return False

        return await self.send_to_connection(
            connection=connection,
            message=message,
        )

    # ======================================
    # Broadcast Message to Session Room
    # ======================================

    async def broadcast(
        self,
        *,
        session_id: UUID,
        message: WebSocketOutgoingMessage,
        exclude_user_id: UUID | None = None,
        exclude_connection_id: UUID | None = None,
        source_connection: WebSocketConnection | None = None,
    ) -> int:

        if (
            message.session_id is not None
            and message.session_id != session_id
        ):

            raise WebSocketRoomError(
                "Broadcast session identifier mismatch."
            )

        delivered = 0

        overflow_connections = []

        async with self._lock:

            room = self._rooms.get(
                session_id,
            )

            if (
                room is None
                or room.is_closed
            ):

                return 0

            # Client-originated broadcasts must come
            # from the current registered connection.

            if source_connection is not None:

                if (
                    source_connection.session_id != session_id
                    or room.get_connection(
                        source_connection.user_id,
                    ) is not source_connection
                    or not source_connection.is_connected
                    or source_connection.is_token_expired
                ):

                    return 0

            for connection in room.get_active_connections():

                if (
                    exclude_user_id is not None
                    and connection.user_id == exclude_user_id
                ):

                    continue

                if (
                    exclude_connection_id is not None
                    and connection.connection_id
                    == exclude_connection_id
                ):

                    continue

                if connection.is_token_expired:

                    continue

                try:

                    connection.enqueue_message(
                        message,
                    )

                    delivered += 1

                except WebSocketQueueFullError:

                    overflow_connections.append(
                        connection,
                    )

                except WebSocketConnectionError:

                    continue

        if overflow_connections:

            await asyncio.gather(

                *[

                    self.disconnect(
                        connection,
                        code=(
                            WebSocketCloseCode.TRY_AGAIN_LATER
                        ),
                        reason="outgoing_queue_full",
                    )

                    for connection in overflow_connections

                ],

                return_exceptions=True,

            )

        return delivered

    # ======================================
    # Broadcast Participant Presence
    # ======================================

    async def broadcast_presence(
        self,
        session_id: UUID,
    ) -> int:

        participants = (
            await self.get_room_participants(
                session_id,
            )
        )

        message = create_outgoing_message(
            WebSocketEventType.PRESENCE_UPDATE,
            session_id=session_id,
            payload={
                "participants": [

                    participant.model_dump(
                        mode="json",
                    )

                    for participant in participants

                ],
                "online_count": len(participants),
            },
        )

        return await self.broadcast(
            session_id=session_id,
            message=message,
        )

    # ======================================
    # Close Entire Session Room
    # ======================================

    async def close_room(
        self,
        *,
        session_id: UUID,
        code: WebSocketCloseCode = (
            WebSocketCloseCode.SESSION_ENDED
        ),
        reason: str = "session_ended",
    ) -> int:

        async with self._lock:

            room = self._rooms.pop(
                session_id,
                None,
            )

            if room is None:

                return 0

            room.state = RoomState.CLOSED

            connections = list(
                room.connections.values(),
            )

            room.connections.clear()

        await asyncio.gather(

            *[

                connection.close(
                    code=code,
                    reason=reason,
                )

                for connection in connections

            ],

            return_exceptions=True,

        )

        logger.info(
            "WebSocket room closed: session=%s participants=%s",
            session_id,
            len(connections),
        )

        return len(connections)

    # ======================================
    # Cleanup Disconnected Connections
    # ======================================

    async def cleanup_closed_connections(
        self,
    ) -> int:

        removed_count = 0

        async with self._lock:

            for session_id, room in list(
                self._rooms.items(),
            ):

                for user_id, connection in list(
                    room.connections.items(),
                ):

                    if connection.is_closed:

                        room.connections.pop(
                            user_id,
                            None,
                        )

                        removed_count += 1

                if not room.connections:

                    self._rooms.pop(
                        session_id,
                        None,
                    )

        return removed_count

    # ======================================
    # Manager Statistics
    # ======================================

    async def get_statistics(
        self,
    ) -> dict[str, int | bool]:

        async with self._lock:

            return {

                "total_rooms": len(
                    self._rooms,
                ),

                "active_connections": sum(

                    room.connection_count

                    for room in self._rooms.values()

                ),

                "waiting_rooms": sum(

                    room.state == RoomState.WAITING

                    for room in self._rooms.values()

                ),

                "active_rooms": sum(

                    room.state == RoomState.ACTIVE

                    for room in self._rooms.values()

                ),

                "is_shutting_down": (
                    self._is_shutting_down
                ),

            }

    # ======================================
    # Shutdown Connection Manager
    # ======================================

    async def shutdown(self) -> None:

        async with self._lock:

            self._is_shutting_down = True

            connections = [

                connection

                for room in self._rooms.values()

                for connection in room.connections.values()

            ]

            for room in self._rooms.values():

                room.state = RoomState.CLOSED

                room.connections.clear()

            self._rooms.clear()

        await asyncio.gather(

            *[

                connection.close(
                    code=WebSocketCloseCode.GOING_AWAY,
                    reason="server_shutdown",
                )

                for connection in connections

            ],

            return_exceptions=True,

        )

        logger.info(
            "WebSocket connection manager stopped"
        )


# ==========================================
# Global WebSocket Connection Manager
# ==========================================

websocket_manager = (
    WebSocketConnectionManager()
)