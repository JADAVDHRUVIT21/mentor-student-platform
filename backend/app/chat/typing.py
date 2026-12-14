import asyncio
import math

from collections import deque
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from time import monotonic
from uuid import UUID

from app.chat.constants import (
    ChatErrorCode,
    CHAT_ENABLED,
    CHAT_TYPING_INDICATORS_ENABLED,
    CHAT_TYPING_TIMEOUT_SECONDS,
    CHAT_MAX_TYPING_EVENTS_PER_SECOND,
    CHAT_MAX_PARTICIPANTS,
)

from app.chat.schemas import (
    ChatTypingResponse,
    ChatTypingStateResponse,
)

from app.chat.service import ChatServiceError


# ==========================================
# Internal Typing Entry
# ==========================================

@dataclass(slots=True)
class TypingEntry:

    connection_id: UUID

    state: ChatTypingResponse

    expires_at_monotonic: float


# ==========================================
# Typing Rate Limit Entry
# ==========================================

@dataclass(slots=True)
class TypingRateLimitEntry:

    connection_id: UUID

    timestamps: deque[float]


# ==========================================
# Chat Typing Service
# ==========================================

class ChatTypingService:

    def __init__(self) -> None:

        self._rooms: dict[
            UUID,
            dict[UUID, TypingEntry],
        ] = {}

        self._rate_limits: dict[
            tuple[UUID, UUID],
            TypingRateLimitEntry,
        ] = {}

        self._lock = asyncio.Lock()

    @staticmethod
    async def _is_current_owner(
        session_id: UUID, user_id: UUID, connection_id: UUID
    ) -> bool:
        from app.websocket.manager import websocket_manager

        connection = await websocket_manager.get_connection(
            session_id=session_id, user_id=user_id
        )
        return (
            connection is not None
            and connection.connection_id == connection_id
            and connection.is_connected
            and not connection.is_token_expired
            and connection.session_access.permissions.can_chat
            and datetime.now(timezone.utc) < connection.session_access.scheduled_end
            and await websocket_manager.is_current_connection(connection)
        )

    async def _require_current_owner(
        self, session_id: UUID, user_id: UUID, connection_id: UUID
    ) -> None:
        if not await self._is_current_owner(session_id, user_id, connection_id):
            raise ChatServiceError(
                code=ChatErrorCode.PERMISSION_DENIED,
                message="Typing connection is no longer authorized.",
                recoverable=False,
            )

    # ======================================
    # Current UTC Time
    # ======================================

    @staticmethod
    def get_current_time() -> datetime:

        return datetime.now(timezone.utc)

    # ======================================
    # Check Feature Availability
    # ======================================

    @staticmethod
    def ensure_enabled() -> None:

        if not CHAT_ENABLED:

            raise ChatServiceError(
                code=ChatErrorCode.CHAT_DISABLED,
                message="Chat is currently disabled.",
            )

        if not CHAT_TYPING_INDICATORS_ENABLED:

            raise ChatServiceError(
                code=ChatErrorCode.INVALID_TYPING_EVENT,
                message="Typing indicators are disabled.",
            )

    # ======================================
    # Validate Participant Information
    # ======================================

    @staticmethod
    def validate_participant(
        full_name: str,
        role: str,
    ) -> None:

        if role not in ("mentor", "student"):

            raise ChatServiceError(
                code=ChatErrorCode.PERMISSION_DENIED,
                message="Invalid participant role.",
            )

        if (
            not full_name.strip()
            or len(full_name) > 255
        ):

            raise ChatServiceError(
                code=ChatErrorCode.INVALID_TYPING_EVENT,
                message="Invalid participant name.",
            )

    # ======================================
    # Enforce Typing Event Rate Limit
    # ======================================

    def _enforce_rate_limit(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        connection_id: UUID,
        now: float,
    ) -> None:

        key = (session_id, user_id)

        entry = self._rate_limits.get(key)

        if entry is None:

            entry = TypingRateLimitEntry(
                connection_id=connection_id,
                timestamps=deque(),
            )

            self._rate_limits[key] = entry

        elif entry.connection_id != connection_id:

            # Preserve the user's existing rate limit
            # when a WebSocket connection is replaced.

            entry.connection_id = connection_id

        timestamps = entry.timestamps

        cutoff = now - 1.0

        while timestamps and timestamps[0] <= cutoff:

            timestamps.popleft()

        if (
            len(timestamps)
            >= CHAT_MAX_TYPING_EVENTS_PER_SECOND
        ):

            retry_after = max(
                1,
                math.ceil(
                    timestamps[0] + 1.0 - now
                ),
            )

            raise ChatServiceError(
                code=ChatErrorCode.RATE_LIMIT_EXCEEDED,
                message="Too many typing events.",
                retry_after_seconds=retry_after,
            )

        timestamps.append(now)

    # ======================================
    # Build Inactive Typing State
    # ======================================

    def _build_inactive_state(
        self,
        state: ChatTypingResponse,
    ) -> ChatTypingResponse:

        return ChatTypingResponse(
            session_id=state.session_id,
            user_id=state.user_id,
            full_name=state.full_name,
            role=state.role,
            is_typing=False,
            expires_at=None,
            updated_at=self.get_current_time(),
        )

    # ======================================
    # Start or Refresh Typing State
    # ======================================

    async def start_typing(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        connection_id: UUID,
        full_name: str,
        role: str,
    ) -> ChatTypingResponse:

        self.ensure_enabled()

        self.validate_participant(
            full_name=full_name,
            role=role,
        )

        async with self._lock:

            await self._require_current_owner(session_id, user_id, connection_id)
            now = self.get_current_time()

            current_monotonic = monotonic()

            room = self._rooms.get(session_id)

            if room is None:

                room = {}

            existing = room.get(user_id)

            if (
                existing is None
                and len(room) >= CHAT_MAX_PARTICIPANTS
            ):

                raise ChatServiceError(
                    code=ChatErrorCode.PERMISSION_DENIED,
                    message="Typing room capacity exceeded.",
                )

            self._enforce_rate_limit(
                session_id=session_id,
                user_id=user_id,
                connection_id=connection_id,
                now=current_monotonic,
            )

            expires_at = now + timedelta(
                seconds=CHAT_TYPING_TIMEOUT_SECONDS
            )

            state = ChatTypingResponse(
                session_id=session_id,
                user_id=user_id,
                full_name=full_name,
                role=role,
                is_typing=True,
                expires_at=expires_at,
                updated_at=now,
            )

            room[user_id] = TypingEntry(
                connection_id=connection_id,
                state=state,
                expires_at_monotonic=(
                    current_monotonic
                    + CHAT_TYPING_TIMEOUT_SECONDS
                ),
            )

            self._rooms[session_id] = room

            return state.model_copy(deep=True)

    # ======================================
    # Stop Typing State
    # ======================================

    async def stop_typing(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        connection_id: UUID,
        enforce_rate_limit: bool = True,
    ) -> ChatTypingResponse | None:

        async with self._lock:

            if enforce_rate_limit:
                self.ensure_enabled()
                await self._require_current_owner(session_id, user_id, connection_id)

            if enforce_rate_limit:

                self._enforce_rate_limit(
                    session_id=session_id,
                    user_id=user_id,
                    connection_id=connection_id,
                    now=monotonic(),
                )

            room = self._rooms.get(session_id)

            if room is None:

                return None

            entry = room.get(user_id)

            if entry is None:

                return None

            # An old connection must not clear the
            # typing state of a replacement connection.

            if entry.connection_id != connection_id:

                return None

            state = self._build_inactive_state(
                entry.state
            )

            room.pop(user_id, None)

            if not room:

                self._rooms.pop(session_id, None)

            return state

    # ======================================
    # Update Typing State
    # ======================================

    async def update_typing(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        connection_id: UUID,
        full_name: str,
        role: str,
        is_typing: bool,
    ) -> ChatTypingResponse | None:

        self.ensure_enabled()

        if not isinstance(is_typing, bool):

            raise ChatServiceError(
                code=ChatErrorCode.INVALID_TYPING_EVENT,
                message="Invalid typing state.",
            )

        if is_typing:

            return await self.start_typing(
                session_id=session_id,
                user_id=user_id,
                connection_id=connection_id,
                full_name=full_name,
                role=role,
            )

        return await self.stop_typing(
            session_id=session_id,
            user_id=user_id,
            connection_id=connection_id,
        )

    # ======================================
    # Get Participant Typing State
    # ======================================

    async def get_participant_state(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
    ) -> ChatTypingResponse | None:

        async with self._lock:

            room = self._rooms.get(session_id)

            if room is None:

                return None

            entry = room.get(user_id)

            if entry is None:

                return None

            if (
                entry.expires_at_monotonic
                <= monotonic()
            ):

                return None

            if not await self._is_current_owner(session_id, user_id, entry.connection_id):
                return None

            return entry.state.model_copy(
                deep=True
            )

    # ======================================
    # Get Current Session Typing States
    # ======================================

    async def get_session_state(
        self,
        *,
        session_id: UUID,
        exclude_user_id: UUID | None = None,
    ) -> ChatTypingStateResponse:

        async with self._lock:

            room = self._rooms.get(
                session_id,
                {},
            )

            now = monotonic()

            participants = [

                entry.state.model_copy(deep=True)

                for user_id, entry in room.items()

                if user_id != exclude_user_id

                and entry.expires_at_monotonic > now
                and await self._is_current_owner(session_id, user_id, entry.connection_id)
                and entry.expires_at_monotonic > monotonic()
            ]

            return ChatTypingStateResponse(
                session_id=session_id,
                participants=participants,
                timeout_seconds=(
                    CHAT_TYPING_TIMEOUT_SECONDS
                ),
                server_time=self.get_current_time(),
            )

    # ======================================
    # Check Whether Participant Is Typing
    # ======================================

    async def is_typing(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
    ) -> bool:

        state = await self.get_participant_state(
            session_id=session_id,
            user_id=user_id,
        )

        return (
            state is not None
            and state.is_typing
        )

    # ======================================
    # Clear Typing After Sending Message
    # ======================================

    async def clear_after_message(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        connection_id: UUID,
    ) -> ChatTypingResponse | None:

        return await self.stop_typing(
            session_id=session_id,
            user_id=user_id,
            connection_id=connection_id,
            enforce_rate_limit=False,
        )

    # ======================================
    # Remove Disconnected Participant
    # ======================================

    async def remove_participant(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        connection_id: UUID,
    ) -> ChatTypingResponse | None:

        return await self.stop_typing(
            session_id=session_id,
            user_id=user_id,
            connection_id=connection_id,
            enforce_rate_limit=False,
        )

    # ======================================
    # Cleanup Expired Typing States
    # ======================================

    async def cleanup_expired(
        self,
    ) -> list[ChatTypingResponse]:

        expired_states: list[
            ChatTypingResponse
        ] = []

        async with self._lock:

            now = monotonic()

            for session_id, room in list(
                self._rooms.items()
            ):

                for user_id, entry in list(
                    room.items()
                ):

                    if (
                        entry.expires_at_monotonic
                        > now
                        and await self._is_current_owner(session_id, user_id, entry.connection_id)
                    ):

                        continue

                    expired_states.append(
                        self._build_inactive_state(
                            entry.state
                        )
                    )

                    room.pop(user_id, None)

                if not room:

                    self._rooms.pop(
                        session_id,
                        None,
                    )

            # Remove unused rate limit entries.

            cutoff = now - 1.0

            for key, entry in list(
                self._rate_limits.items()
            ):

                timestamps = entry.timestamps

                while (
                    timestamps
                    and timestamps[0] <= cutoff
                ):

                    timestamps.popleft()

                if not timestamps:

                    self._rate_limits.pop(
                        key,
                        None,
                    )

        return expired_states

    # ======================================
    # Clear Session Typing State
    # ======================================

    async def clear_session(
        self,
        session_id: UUID,
    ) -> list[ChatTypingResponse]:

        async with self._lock:

            room = self._rooms.pop(
                session_id,
                {},
            )

            states = [

                self._build_inactive_state(
                    entry.state
                )

                for entry in room.values()
            ]

            for key in list(
                self._rate_limits
            ):

                if key[0] == session_id:

                    self._rate_limits.pop(
                        key,
                        None,
                    )

            return states

    # ======================================
    # Clear All Typing States
    # ======================================

    async def clear_all(self) -> None:

        async with self._lock:

            self._rooms.clear()

            self._rate_limits.clear()

    # ======================================
    # Get Internal Service Statistics
    # ======================================

    async def get_statistics(
        self,
    ) -> dict[str, int]:

        async with self._lock:

            now = monotonic()

            active_rooms = 0

            active_participants = 0

            for room in self._rooms.values():

                active_count = sum(

                    1

                    for entry in room.values()

                    if entry.expires_at_monotonic > now
                )

                if active_count:

                    active_rooms += 1

                    active_participants += active_count

            return {
                "active_rooms": active_rooms,
                "typing_participants": active_participants,
                "rate_limit_entries": len(
                    self._rate_limits
                ),
            }


# ==========================================
# Chat Typing Service Singleton
# ==========================================

chat_typing_service = ChatTypingService()