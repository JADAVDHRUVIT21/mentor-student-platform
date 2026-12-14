
import asyncio

from dataclasses import dataclass, field
from datetime import datetime, timezone
from time import monotonic
from uuid import UUID, uuid4

from app.webrtc.constants import (
    WebRTCCallStatus,
    WebRTCCallEndReason,
    WebRTCErrorCode,
    WebRTCPeerConnectionState,
    WEBRTC_MAX_PARTICIPANTS,
    WEBRTC_MAX_ACTIVE_ROOMS,
    WEBRTC_STATE_TTL_SECONDS,
    WEBRTC_AUDIO_ENABLED,
    WEBRTC_VIDEO_ENABLED,
    WEBRTC_ENABLED,
    WEBRTC_CONNECTION_TIMEOUT_SECONDS,
    WEBRTC_DISCONNECTION_GRACE_SECONDS,
    WEBRTC_RECONNECTION_TIMEOUT_SECONDS,
)

from app.webrtc.schemas import (
    WebRTCReadyRequest,
    WebRTCParticipantMediaState,
    WebRTCParticipantConnectionState,
    WebRTCCallStateResponse,
)


class WebRTCStateError(Exception):

    def __init__(
        self,
        code: WebRTCErrorCode,
        message: str,
    ):
        super().__init__(message)

        self.code = code
        self.message = message


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


@dataclass(slots=True)
class CallRoom:

    session_id: UUID

    call_id: UUID = field(default_factory=uuid4)

    negotiation_id: UUID | None = None

    offerer_id: UUID | None = None

    offer_deadline: float | None = None

    used_negotiation_ids: set[UUID] = field(
        default_factory=set,
    )

    ice_candidates: dict[UUID, set[tuple]] = field(
        default_factory=dict,
    )

    ice_generation_id: UUID | None = None

    status: WebRTCCallStatus = WebRTCCallStatus.IDLE

    initiator_id: UUID | None = None

    participants: dict[
        UUID,
        WebRTCParticipantConnectionState,
    ] = field(default_factory=dict)

    owners: dict[UUID, UUID] = field(
        default_factory=dict,
    )

    started_at: datetime | None = None

    connected_at: datetime | None = None

    ended_at: datetime | None = None

    end_reason: WebRTCCallEndReason | None = None

    reconnection_attempts: int = 0

    touched_at: float = field(default_factory=monotonic)

    # Dedicated lifecycle deadlines.
    # These must not be extended by ordinary signaling traffic.

    ready_deadline: float | None = None

    connection_deadline: float | None = None

    disconnection_deadline: float | None = None

    reconnection_deadline: float | None = None

    ice_restart_deadline: float | None = None

    def snapshot(self) -> WebRTCCallStateResponse:

        return WebRTCCallStateResponse(
            session_id=self.session_id,
            call_id=self.call_id,
            negotiation_id=self.negotiation_id,
            status=self.status,
            initiator_id=self.initiator_id,
            participants=[
                participant.model_copy(deep=True)
                for participant in self.participants.values()
            ],
            reconnection_attempts=self.reconnection_attempts,
            started_at=self.started_at,
            connected_at=self.connected_at,
            ended_at=self.ended_at,
            end_reason=self.end_reason,
            server_time=utcnow(),
        )


class WebRTCStateManager:
    """
    Process-local WebRTC call state.

    Callers must authorize session access and serialize
    signaling, lifecycle operations and event delivery.

    No network or database operations are performed
    while holding the internal state lock.
    """

    def __init__(self):

        self._rooms: dict[UUID, CallRoom] = {}

        self._lock = asyncio.Lock()

    def _require_room(
        self,
        session_id: UUID,
        call_id: UUID,
    ) -> CallRoom:

        room = self._rooms.get(session_id)

        if room is None or room.call_id != call_id:

            raise WebRTCStateError(
                WebRTCErrorCode.CALL_NOT_FOUND,
                "Call not found.",
            )

        return room

    def _require_owner(
        self,
        room: CallRoom,
        user_id: UUID,
        connection_id: UUID,
    ) -> None:

        if room.owners.get(user_id) != connection_id:

            raise WebRTCStateError(
                WebRTCErrorCode.CONNECTION_REPLACED,
                "Connection does not own this call participant.",
            )

    def _clear_deadlines(
        self,
        room: CallRoom,
    ) -> None:

        room.ready_deadline = None

        room.connection_deadline = None

        room.disconnection_deadline = None

        room.reconnection_deadline = None

        room.ice_restart_deadline = None

        room.offer_deadline = None

    def _end(
        self,
        room: CallRoom,
        reason: WebRTCCallEndReason,
    ) -> None:

        if room.status == WebRTCCallStatus.ENDED:
            return

        now = utcnow()

        room.status = WebRTCCallStatus.ENDED

        self._clear_deadlines(room)

        room.offerer_id = None

        room.ice_candidates.clear()

        room.ice_generation_id = None

        room.used_negotiation_ids.clear()

        room.ended_at = now

        room.end_reason = reason

        room.touched_at = monotonic()

        for user_id in room.participants:

            room.participants[user_id] = (
                WebRTCParticipantConnectionState(
                    user_id=user_id,
                    connection_state=(
                        WebRTCPeerConnectionState.CLOSED
                    ),
                    media=WebRTCParticipantMediaState(
                        user_id=user_id,
                        updated_at=now,
                    ),
                )
            )

    def _timeout_reason(
        self,
        room: CallRoom,
        now: float,
    ) -> WebRTCCallEndReason | None:

        if room.status == WebRTCCallStatus.ENDED:
            return None

        if room.status == WebRTCCallStatus.FAILED:

            return WebRTCCallEndReason.CONNECTION_FAILED

        if room.status == WebRTCCallStatus.IDLE:

            if (
                room.ready_deadline is not None
                and now >= room.ready_deadline
            ):

                return WebRTCCallEndReason.CONNECTION_TIMEOUT

        if (
            room.offer_deadline is not None
            and now >= room.offer_deadline
        ):

            return WebRTCCallEndReason.CONNECTION_TIMEOUT

        if room.status == WebRTCCallStatus.CONNECTING:

            if (
                room.connection_deadline is not None
                and now >= room.connection_deadline
            ):

                return WebRTCCallEndReason.CONNECTION_TIMEOUT

        if room.status == WebRTCCallStatus.DISCONNECTED:

            if (
                room.disconnection_deadline is not None
                and now >= room.disconnection_deadline
            ):

                return WebRTCCallEndReason.CONNECTION_TIMEOUT

        if room.status == WebRTCCallStatus.RECONNECTING:

            if (
                room.reconnection_deadline is not None
                and now >= room.reconnection_deadline
            ):

                return WebRTCCallEndReason.CONNECTION_TIMEOUT

        if (
            room.ice_restart_deadline is not None
            and now >= room.ice_restart_deadline
        ):

            return WebRTCCallEndReason.CONNECTION_TIMEOUT

        return None

    async def ready(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        connection_id: UUID,
        payload: WebRTCReadyRequest,
    ) -> WebRTCCallStateResponse:

        if not WEBRTC_ENABLED:

            raise WebRTCStateError(
                WebRTCErrorCode.WEBRTC_DISABLED,
                "WebRTC is disabled.",
            )

        if payload.audio_enabled and not WEBRTC_AUDIO_ENABLED:

            raise WebRTCStateError(
                WebRTCErrorCode.AUDIO_DISABLED,
                "Audio is disabled.",
            )

        if payload.video_enabled and not WEBRTC_VIDEO_ENABLED:

            raise WebRTCStateError(
                WebRTCErrorCode.VIDEO_DISABLED,
                "Video is disabled.",
            )

        async with self._lock:

            room = self._rooms.get(session_id)

            if (
                room is None
                or room.status == WebRTCCallStatus.ENDED
            ):

                if (
                    room is None
                    and len(self._rooms) >= WEBRTC_MAX_ACTIVE_ROOMS
                ):

                    raise WebRTCStateError(
                        WebRTCErrorCode.ROOM_CAPACITY_EXCEEDED,
                        "Call capacity reached.",
                    )

                room = CallRoom(session_id=session_id)

                room.ready_deadline = (
                    monotonic()
                    + WEBRTC_CONNECTION_TIMEOUT_SECONDS
                )

                self._rooms[session_id] = room

            existing = room.participants.get(user_id)

            if existing is not None:

                self._require_owner(
                    room,
                    user_id,
                    connection_id,
                )

                return room.snapshot()

            if len(room.participants) >= WEBRTC_MAX_PARTICIPANTS:

                raise WebRTCStateError(
                    WebRTCErrorCode.ROOM_CAPACITY_EXCEEDED,
                    "Call is full.",
                )

            now = utcnow()

            room.participants[user_id] = (
                WebRTCParticipantConnectionState(
                    user_id=user_id,
                    ready=True,
                    media=WebRTCParticipantMediaState(
                        user_id=user_id,
                        audio_enabled=payload.audio_enabled,
                        video_enabled=payload.video_enabled,
                        updated_at=now,
                    ),
                )
            )

            room.owners[user_id] = connection_id

            if len(room.participants) == WEBRTC_MAX_PARTICIPANTS:

                room.status = WebRTCCallStatus.CONNECTING

                room.started_at = now

                room.initiator_id = next(
                    iter(room.participants)
                )

                room.ready_deadline = None

                room.connection_deadline = (
                    monotonic()
                    + WEBRTC_CONNECTION_TIMEOUT_SECONDS
                )

            room.touched_at = monotonic()

            return room.snapshot()

    async def get_state(
        self,
        session_id: UUID,
    ) -> WebRTCCallStateResponse | None:

        async with self._lock:

            room = self._rooms.get(session_id)

            return room.snapshot() if room else None

    async def get_session_ids(self) -> list[UUID]:

        async with self._lock:

            return list(self._rooms)

    async def expire_call(
        self,
        *,
        session_id: UUID,
    ) -> WebRTCCallStateResponse | None:
        """
        Check one call for lifecycle expiration.

        The caller must hold the WebRTC session lock
        through expiration and notification delivery.
        """

        async with self._lock:

            room = self._rooms.get(session_id)

            if room is None:
                return None

            if room.status == WebRTCCallStatus.ENDED:
                return None

            now = monotonic()

            # Compatibility with the existing central service.
            # Later, connection-state transitions will set these
            # deadlines immediately.

            if room.status == WebRTCCallStatus.CONNECTED:

                room.connection_deadline = None

                room.disconnection_deadline = None

                room.reconnection_deadline = None

                room.ice_restart_deadline = None

            elif room.status == WebRTCCallStatus.DISCONNECTED:

                if room.disconnection_deadline is None:

                    room.disconnection_deadline = (
                        now + WEBRTC_DISCONNECTION_GRACE_SECONDS
                    )

            elif room.status == WebRTCCallStatus.RECONNECTING:

                if room.reconnection_deadline is None:

                    room.reconnection_deadline = (
                        now + WEBRTC_RECONNECTION_TIMEOUT_SECONDS
                    )

            reason = self._timeout_reason(room, now)

            if reason is None:
                return None

            self._end(room, reason)

            return room.snapshot()

    async def hangup(
        self,
        *,
        session_id: UUID,
        call_id: UUID,
        user_id: UUID,
        connection_id: UUID,
    ) -> WebRTCCallStateResponse:

        async with self._lock:

            room = self._require_room(
                session_id,
                call_id,
            )

            self._require_owner(
                room,
                user_id,
                connection_id,
            )

            self._end(
                room,
                WebRTCCallEndReason.PARTICIPANT_ENDED,
            )

            return room.snapshot()

    async def disconnect(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        connection_id: UUID,
    ) -> WebRTCCallStateResponse | None:

        async with self._lock:

            room = self._rooms.get(session_id)

            if (
                room is None
                or room.owners.get(user_id) != connection_id
            ):
                return None

            if room.status == WebRTCCallStatus.ENDED:
                return None

            self._end(
                room,
                WebRTCCallEndReason.PARTICIPANT_LEFT,
            )

            return room.snapshot()

    async def end_session(
        self,
        *,
        session_id: UUID,
        reason: WebRTCCallEndReason,
    ) -> WebRTCCallStateResponse | None:

        async with self._lock:

            room = self._rooms.get(session_id)

            if room is None:
                return None

            self._end(room, reason)

            return room.snapshot()

    async def cleanup_expired(self) -> int:

        async with self._lock:

            now = monotonic()

            expired = [
                session_id
                for session_id, room in self._rooms.items()
                if room.status == WebRTCCallStatus.ENDED
                and now - room.touched_at >= WEBRTC_STATE_TTL_SECONDS
            ]

            for session_id in expired:

                del self._rooms[session_id]

            return len(expired)

    async def clear_all(self) -> None:

        async with self._lock:

            self._rooms.clear()


webrtc_state_manager = WebRTCStateManager()