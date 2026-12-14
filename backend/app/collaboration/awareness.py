
import asyncio
import time

from collections import deque
from dataclasses import dataclass, field
from datetime import datetime, timezone
from uuid import UUID

from app.collaboration.constants import (
    CollaborationErrorCode,
    COLLABORATION_MAX_PARTICIPANTS,
    COLLABORATION_MAX_CURSOR_UPDATES_PER_SECOND,
    COLLABORATION_AWARENESS_TIMEOUT_SECONDS,
    COLLABORATION_AWARENESS_REFRESH_SECONDS,
    COLLABORATION_AWARENESS_CLEANUP_INTERVAL_SECONDS,
    COLLABORATION_MAX_AWARENESS_SIZE_BYTES,
    COLLABORATION_MAX_CACHED_DOCUMENTS,
    PARTICIPANT_CURSOR_COLORS,
)

from app.collaboration.document import (
    CollaborationDocumentError,
)

from app.collaboration.schemas import (
    CursorPosition,
    CursorSelection,
    CodeCursorUpdateRequest,
    CodeCursorUpdateResponse,
    CodeAwarenessUpdateRequest,
    CollaborationParticipant,
    CollaborationPresenceResponse,
)

from app.collaboration.service import (
    collaboration_service,
)

from app.websocket.connection import (
    WebSocketConnection,
)

from app.websocket.constants import (
    WebSocketCapability,
)

from app.websocket.manager import (
    websocket_manager,
)

from app.websocket.permissions import (
    websocket_permission_service,
)

from app.websocket.presence import (
    websocket_presence_service,
)


# ==========================================
# Participant Awareness State
# ==========================================

@dataclass(slots=True)
class ParticipantAwarenessState:

    session_id: UUID

    document_id: UUID

    user_id: UUID

    connection_id: UUID

    full_name: str

    role: str

    color: str

    avatar_url: str | None = None

    position: CursorPosition | None = None

    selection: CursorSelection | None = None

    revision: int = 0

    is_active: bool = False

    updated_at: datetime = field(
        default_factory=lambda: datetime.now(
            timezone.utc
        )
    )

    last_activity: float = field(
        default_factory=time.monotonic
    )

    cursor_update_times: deque[float] = field(
        default_factory=deque
    )


# ==========================================
# Document Awareness Room
# ==========================================

@dataclass(slots=True)
class DocumentAwarenessRoom:

    session_id: UUID

    document_id: UUID

    participants: dict[
        UUID,
        ParticipantAwarenessState,
    ] = field(default_factory=dict)


# ==========================================
# Expired Awareness Result
# ==========================================

@dataclass(frozen=True, slots=True)
class ExpiredAwareness:

    session_id: UUID

    document_id: UUID

    user_id: UUID

    connection_id: UUID

    cursor: CodeCursorUpdateResponse


# ==========================================
# Collaboration Awareness Service
# ==========================================

class CollaborationAwarenessService:

    def __init__(self) -> None:

        self._rooms: dict[
            UUID,
            DocumentAwarenessRoom,
        ] = {}

        self._lock = asyncio.Lock()

        self._service = collaboration_service

    # ======================================
    # Current UTC Time
    # ======================================

    @staticmethod
    def get_current_time() -> datetime:

        return datetime.now(timezone.utc)

    # ======================================
    # Participant Cursor Color
    # ======================================

    @staticmethod
    def get_participant_color(
        role: str,
    ) -> str:

        color = PARTICIPANT_CURSOR_COLORS.get(
            role
        )

        if color is None:

            raise CollaborationDocumentError(
                CollaborationErrorCode.PERMISSION_DENIED,
                "Invalid collaboration participant role.",
            )

        return color

    # ======================================
    # Validate Connection and Document
    # ======================================

    async def validate_document_access(
        self,
        *,
        connection: WebSocketConnection,
        document_id: UUID,
    ):

        await websocket_permission_service.authorize_capability(
            connection=connection,
            capability=WebSocketCapability.EDIT_CODE,
            refresh=True,
        )

        response = await self._service.get_document(
            session_id=connection.session_id,
            user_id=connection.user_id,
        )

        if response.document.id != document_id:

            raise CollaborationDocumentError(
                CollaborationErrorCode.DOCUMENT_NOT_FOUND,
                "Collaborative document was not found.",
            )

        if not response.permissions.can_edit:

            raise CollaborationDocumentError(
                CollaborationErrorCode.PERMISSION_DENIED,
                "Editor awareness is not currently available.",
            )

        await websocket_permission_service.validate_connection(
            connection
        )

        if (
            self.get_current_time()
            >= connection.session_access.scheduled_end
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.SESSION_ENDED,
                "The collaborative session has ended.",
            )

        return response.document

    # ======================================
    # Get or Create Awareness Room
    #
    # Must be called while holding _lock.
    # ======================================

    def _get_or_create_room(
        self,
        *,
        session_id: UUID,
        document_id: UUID,
    ) -> DocumentAwarenessRoom:

        room = self._rooms.get(
            session_id
        )

        if room is not None:

            if room.document_id != document_id:

                raise CollaborationDocumentError(
                    CollaborationErrorCode.INVALID_DOCUMENT,
                    "Awareness document does not match the session.",
                )

            return room

        if (
            len(self._rooms)
            >= COLLABORATION_MAX_CACHED_DOCUMENTS
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.CACHE_CAPACITY_EXCEEDED,
                "Editor awareness capacity has been reached.",
            )

        room = DocumentAwarenessRoom(
            session_id=session_id,
            document_id=document_id,
        )

        self._rooms[session_id] = room

        return room

    # ======================================
    # Get or Create Participant State
    #
    # Must be called while holding _lock.
    # ======================================

    def _get_or_create_participant(
        self,
        *,
        room: DocumentAwarenessRoom,
        connection: WebSocketConnection,
    ) -> ParticipantAwarenessState:

        participant = room.participants.get(
            connection.user_id
        )

        if participant is not None:

            if (
                participant.connection_id
                == connection.connection_id
            ):

                return participant

            # A replacement connection receives
            # a fresh awareness state.

        elif (
            len(room.participants)
            >= COLLABORATION_MAX_PARTICIPANTS
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.PERMISSION_DENIED,
                "Maximum collaboration participants reached.",
            )

        role = connection.role.value

        participant = ParticipantAwarenessState(
            session_id=connection.session_id,
            document_id=room.document_id,
            user_id=connection.user_id,
            connection_id=connection.connection_id,
            full_name=connection.full_name,
            role=role,
            color=self.get_participant_color(
                role
            ),
            avatar_url=connection.avatar_url,
        )

        room.participants[
            connection.user_id
        ] = participant

        return participant

    # ======================================
    # Validate Cursor Update Rate
    #
    # Sliding one-second rate limit.
    # ======================================

    @staticmethod
    def _validate_cursor_rate(
        participant: ParticipantAwarenessState,
    ) -> None:

        now = time.monotonic()

        timestamps = (
            participant.cursor_update_times
        )

        while (
            timestamps
            and now - timestamps[0] >= 1.0
        ):

            timestamps.popleft()

        if (
            len(timestamps)
            >= COLLABORATION_MAX_CURSOR_UPDATES_PER_SECOND
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.RATE_LIMIT_EXCEEDED,
                "Cursor updates are being sent too quickly.",
            )

        timestamps.append(now)

    # ======================================
    # Normalize Monaco Document Lines
    # ======================================

    @staticmethod
    def get_document_lines(
        content: str,
    ) -> list[str]:

        normalized_content = (
            content
            .replace("\r\n", "\n")
            .replace("\r", "\n")
        )

        return normalized_content.split("\n")

    # ======================================
    # Validate Cursor Position
    # ======================================

    @classmethod
    def validate_cursor_position(
        cls,
        *,
        position: CursorPosition,
        content: str,
    ) -> None:

        lines = cls.get_document_lines(
            content
        )

        if not (
            1 <= position.line_number
            <= len(lines)
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.INVALID_CURSOR,
                "Cursor line is outside the document.",
            )

        line = lines[
            position.line_number - 1
        ]

        # Monaco uses UTF-16 code units for
        # column positions.

        utf16_length = (
            len(line.encode("utf-16-le")) // 2
        )

        maximum_column = utf16_length + 1

        if not (
            1 <= position.column
            <= maximum_column
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.INVALID_CURSOR,
                "Cursor column is outside the document line.",
            )

    # ======================================
    # Validate Text Selection
    # ======================================

    @classmethod
    def validate_cursor_selection(
        cls,
        *,
        selection: CursorSelection,
        content: str,
    ) -> None:

        cls.validate_cursor_position(
            position=selection.anchor,
            content=content,
        )

        cls.validate_cursor_position(
            position=selection.head,
            content=content,
        )

    # ======================================
    # Build Cursor Response
    # ======================================

    @staticmethod
    def _build_cursor_response(
        participant: ParticipantAwarenessState,
    ) -> CodeCursorUpdateResponse:

        return CodeCursorUpdateResponse(
            document_id=participant.document_id,
            user_id=participant.user_id,
            full_name=participant.full_name,
            role=participant.role,
            color=participant.color,
            position=(
                participant.position.model_copy(
                    deep=True
                )
                if participant.position is not None
                else None
            ),
            selection=(
                participant.selection.model_copy(
                    deep=True
                )
                if participant.selection is not None
                else None
            ),
            revision=participant.revision,
            is_active=participant.is_active,
            updated_at=participant.updated_at,
        )

    # ======================================
    # Register Editor Participant
    # ======================================

    async def register_participant(
        self,
        *,
        connection: WebSocketConnection,
        document_id: UUID,
    ) -> CollaborationParticipant:

        await self.validate_document_access(
            connection=connection,
            document_id=document_id,
        )

        async with self._lock:

            await websocket_permission_service.validate_connection(
                connection
            )

            room = self._get_or_create_room(
                session_id=connection.session_id,
                document_id=document_id,
            )

            participant = (
                self._get_or_create_participant(
                    room=room,
                    connection=connection,
                )
            )

            participant.last_activity = (
                time.monotonic()
            )

            participant.updated_at = (
                self.get_current_time()
            )

            return CollaborationParticipant(
                user_id=participant.user_id,
                full_name=participant.full_name,
                role=participant.role,
                avatar_url=participant.avatar_url,
                color=participant.color,
                is_online=True,
                cursor=participant.position,
                selection=participant.selection,
                last_active_at=participant.updated_at,
            )

    # ======================================
    # Update Live Cursor
    # ======================================

    async def update_cursor(
        self,
        *,
        connection: WebSocketConnection,
        request: CodeCursorUpdateRequest,
    ) -> CodeCursorUpdateResponse:

        document = await self.validate_document_access(
            connection=connection,
            document_id=request.document_id,
        )

        # Absolute cursor coordinates are valid
        # only for the matching document revision.

        if request.is_active:

            if request.revision != document.revision:

                raise CollaborationDocumentError(
                    CollaborationErrorCode.INVALID_CURSOR,
                    "Cursor revision does not match the current document.",
                )

            if request.position is None:

                raise CollaborationDocumentError(
                    CollaborationErrorCode.INVALID_CURSOR,
                    "An active cursor requires a position.",
                )

            self.validate_cursor_position(
                position=request.position,
                content=document.content,
            )

            if request.selection is not None:

                self.validate_cursor_selection(
                    selection=request.selection,
                    content=document.content,
                )

        async with self._lock:

            await websocket_permission_service.validate_connection(
                connection
            )

            if (
                self.get_current_time()
                >= connection.session_access.scheduled_end
            ):

                raise CollaborationDocumentError(
                    CollaborationErrorCode.SESSION_ENDED,
                    "The collaborative session has ended.",
                )

            room = self._get_or_create_room(
                session_id=connection.session_id,
                document_id=request.document_id,
            )

            participant = (
                self._get_or_create_participant(
                    room=room,
                    connection=connection,
                )
            )

            self._validate_cursor_rate(
                participant
            )

            if (
                request.is_active
                and request.revision
                < participant.revision
            ):

                raise CollaborationDocumentError(
                    CollaborationErrorCode.INVALID_CURSOR,
                    "An outdated cursor update was received.",
                )

            participant.position = (
                request.position.model_copy(
                    deep=True
                )
                if request.is_active
                and request.position is not None
                else None
            )

            participant.selection = (
                request.selection.model_copy(
                    deep=True
                )
                if request.is_active
                and request.selection is not None
                else None
            )

            participant.revision = (
                document.revision
            )

            participant.is_active = (
                request.is_active
            )

            participant.updated_at = (
                self.get_current_time()
            )

            participant.last_activity = (
                time.monotonic()
            )

            return self._build_cursor_response(
                participant
            )

    # ======================================
    # Clear Participant Cursor
    # ======================================

    async def clear_cursor(
        self,
        *,
        connection: WebSocketConnection,
        document_id: UUID,
    ) -> CodeCursorUpdateResponse:

        request = CodeCursorUpdateRequest(
            document_id=document_id,
            position=None,
            selection=None,
            revision=0,
            is_active=False,
        )

        return await self.update_cursor(
            connection=connection,
            request=request,
        )

    # ======================================
    # Refresh Editor Awareness
    # ======================================

    async def refresh_awareness(
        self,
        *,
        connection: WebSocketConnection,
        document_id: UUID,
    ) -> CollaborationParticipant:

        return await self.register_participant(
            connection=connection,
            document_id=document_id,
        )

    # ======================================
    # Raw Yjs Awareness Validation
    #
    # Do not relay untrusted binary awareness
    # until client ID ownership is implemented.
    # ======================================

    async def update_awareness(
        self,
        *,
        connection: WebSocketConnection,
        request: CodeAwarenessUpdateRequest,
    ) -> None:

        await self.validate_document_access(
            connection=connection,
            document_id=request.document_id,
        )

        awareness_bytes = (
            request.get_awareness_bytes()
        )

        if (
            not awareness_bytes
            or len(awareness_bytes)
            > COLLABORATION_MAX_AWARENESS_SIZE_BYTES
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.INVALID_AWARENESS,
                "Invalid awareness payload size.",
            )

        # Raw awareness payloads can contain
        # arbitrary client IDs and participant data.
        #
        # Structured cursor events are supported.
        # Binary awareness relay is intentionally
        # disabled until ownership validation exists.

        raise CollaborationDocumentError(
            CollaborationErrorCode.INVALID_AWARENESS,
            "Raw awareness updates are not enabled. "
            "Use structured cursor updates.",
        )

    # ======================================
    # Retrieve Active Editor Presence
    # ======================================

    async def get_presence(
        self,
        *,
        connection: WebSocketConnection,
        document_id: UUID,
    ) -> CollaborationPresenceResponse:

        document = await self.validate_document_access(
            connection=connection,
            document_id=document_id,
        )

        presence = (
            await websocket_presence_service.get_presence_snapshot(
                connection
            )
        )

        participants = []

        now = time.monotonic()

        async with self._lock:

            await websocket_permission_service.validate_connection(
                connection
            )

            room = self._rooms.get(
                connection.session_id
            )

            if (
                room is not None
                and room.document_id != document_id
            ):

                raise CollaborationDocumentError(
                    CollaborationErrorCode.INVALID_DOCUMENT,
                    "Awareness document mismatch.",
                )

            for item in presence["participants"]:

                user_id = UUID(
                    str(item["user_id"])
                )

                role = item["role"]

                is_online = bool(
                    item["is_online"]
                )

                state = (
                    room.participants.get(user_id)
                    if room is not None
                    else None
                )

                cursor = None

                selection = None

                last_active_at = None

                if state is not None:

                    current_connection = (
                        await websocket_manager.get_connection(
                            session_id=connection.session_id,
                            user_id=user_id,
                        )
                    )

                    state_is_current = (
                        current_connection is not None
                        and current_connection.connection_id
                        == state.connection_id
                    )

                    state_is_fresh = (
                        now - state.last_activity
                        < COLLABORATION_AWARENESS_TIMEOUT_SECONDS
                    )

                    if state_is_current:

                        last_active_at = (
                            state.updated_at
                        )

                    if (
                        is_online
                        and state_is_current
                        and state_is_fresh
                        and state.is_active
                        and state.revision
                        == document.revision
                    ):

                        cursor = (
                            state.position.model_copy(
                                deep=True
                            )
                            if state.position is not None
                            else None
                        )

                        selection = (
                            state.selection.model_copy(
                                deep=True
                            )
                            if state.selection is not None
                            else None
                        )

                participants.append(
                    CollaborationParticipant(
                        user_id=user_id,
                        full_name=item["full_name"],
                        role=role,
                        avatar_url=item.get(
                            "avatar_url"
                        ),
                        color=self.get_participant_color(
                            role
                        ),
                        is_online=is_online,
                        cursor=cursor,
                        selection=selection,
                        last_active_at=last_active_at,
                    )
                )

        return CollaborationPresenceResponse(
            document_id=document_id,
            session_id=connection.session_id,
            participants=participants,
            online_count=sum(
                participant.is_online
                for participant in participants
            ),
            server_time=self.get_current_time(),
        )

    # ======================================
    # Remove Participant Awareness
    #
    # Connection-specific removal prevents an
    # old connection from clearing a new cursor.
    # ======================================

    async def remove_participant(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        connection_id: UUID,
    ) -> CodeCursorUpdateResponse | None:

        async with self._lock:

            room = self._rooms.get(
                session_id
            )

            if room is None:

                return None

            participant = room.participants.get(
                user_id
            )

            if participant is None:

                return None

            if (
                participant.connection_id
                != connection_id
            ):

                return None

            participant.position = None

            participant.selection = None

            participant.is_active = False

            participant.updated_at = (
                self.get_current_time()
            )

            response = (
                self._build_cursor_response(
                    participant
                )
            )

            room.participants.pop(
                user_id,
                None,
            )

            if not room.participants:

                self._rooms.pop(
                    session_id,
                    None,
                )

            return response

    # ======================================
    # Handle WebSocket Disconnect
    # ======================================

    async def handle_disconnect(
        self,
        connection: WebSocketConnection,
    ) -> CodeCursorUpdateResponse | None:

        return await self.remove_participant(
            session_id=connection.session_id,
            user_id=connection.user_id,
            connection_id=connection.connection_id,
        )

    # ======================================
    # Remove Expired Awareness States
    # ======================================

    async def cleanup_expired_awareness(
        self,
    ) -> tuple[ExpiredAwareness, ...]:

        expired: list[
            ExpiredAwareness
        ] = []

        now = time.monotonic()

        async with self._lock:

            for session_id, room in list(
                self._rooms.items()
            ):

                for user_id, participant in list(
                    room.participants.items()
                ):

                    connection = (
                        await websocket_manager.get_connection(
                            session_id=session_id,
                            user_id=user_id,
                        )
                    )

                    connection_invalid = (
                        connection is None
                        or connection.connection_id
                        != participant.connection_id
                        or not connection.is_connected
                        or connection.is_token_expired
                        or connection.is_heartbeat_expired
                        or self.get_current_time()
                        >= connection.session_access.scheduled_end
                    )

                    awareness_expired = (
                        now - participant.last_activity
                        >= COLLABORATION_AWARENESS_TIMEOUT_SECONDS
                    )

                    if not (
                        connection_invalid
                        or awareness_expired
                    ):

                        continue

                    participant.position = None

                    participant.selection = None

                    participant.is_active = False

                    participant.updated_at = (
                        self.get_current_time()
                    )

                    expired.append(
                        ExpiredAwareness(
                            session_id=session_id,
                            document_id=room.document_id,
                            user_id=user_id,
                            connection_id=(
                                participant.connection_id
                            ),
                            cursor=(
                                self._build_cursor_response(
                                    participant
                                )
                            ),
                        )
                    )

                    room.participants.pop(
                        user_id,
                        None,
                    )

                if not room.participants:

                    self._rooms.pop(
                        session_id,
                        None,
                    )

        return tuple(expired)

    # ======================================
    # Clear Awareness For Ended Session
    # ======================================

    async def clear_session(
        self,
        session_id: UUID,
    ) -> int:

        async with self._lock:

            room = self._rooms.pop(
                session_id,
                None,
            )

            if room is None:

                return 0

            return len(
                room.participants
            )

    # ======================================
    # Clear All Awareness States
    # ======================================

    async def clear_all(self) -> None:

        async with self._lock:

            self._rooms.clear()

    # ======================================
    # Awareness Statistics
    # ======================================

    async def get_statistics(self) -> dict:

        async with self._lock:

            participant_count = sum(
                len(room.participants)
                for room in self._rooms.values()
            )

            active_cursor_count = sum(
                participant.is_active
                for room in self._rooms.values()
                for participant
                in room.participants.values()
            )

            return {
                "awareness_rooms": len(
                    self._rooms
                ),
                "maximum_awareness_rooms": (
                    COLLABORATION_MAX_CACHED_DOCUMENTS
                ),
                "participants": participant_count,
                "active_cursors": active_cursor_count,
                "max_cursor_updates_per_second": (
                    COLLABORATION_MAX_CURSOR_UPDATES_PER_SECOND
                ),
                "awareness_timeout_seconds": (
                    COLLABORATION_AWARENESS_TIMEOUT_SECONDS
                ),
                "awareness_refresh_seconds": (
                    COLLABORATION_AWARENESS_REFRESH_SECONDS
                ),
                "cleanup_interval_seconds": (
                    COLLABORATION_AWARENESS_CLEANUP_INTERVAL_SECONDS
                ),
                "raw_awareness_enabled": False,
            }


# ==========================================
# Global Collaboration Awareness Service
# ==========================================

collaboration_awareness_service = (
    CollaborationAwarenessService()
)