
"""Validate and register SDP negotiations before transport delivery.

The caller must authorize both participants and serialize signaling
delivery with room lifecycle operations.

SDP is not stored or logged here.
"""

from dataclasses import dataclass
from time import monotonic
from uuid import UUID

from app.webrtc.constants import (
    WebRTCCallStatus,
    WebRTCCallEndReason,
    WebRTCErrorCode,
    WebRTCSignalingState,
    WEBRTC_ENABLED,
    WEBRTC_ICE_RESTART_ENABLED,
    WEBRTC_RECONNECTION_ENABLED,
    WEBRTC_OFFER_TIMEOUT_SECONDS,
    WEBRTC_ICE_RESTART_TIMEOUT_SECONDS,
    WEBRTC_MAX_PARTICIPANTS,
    WEBRTC_MAX_RECONNECTION_ATTEMPTS,
    WEBRTC_MAX_ICE_RESTART_ATTEMPTS,
)

from app.webrtc.schemas import (
    WebRTCOfferRequest,
    WebRTCAnswerRequest,
    WebRTCCallStateResponse,
)

from app.webrtc.state import (
    CallRoom,
    WebRTCStateError,
    WebRTCStateManager,
    webrtc_state_manager,
)


# Bound negotiation replay protection memory.
MAX_NEGOTIATIONS_PER_CALL = 1024


@dataclass(frozen=True, slots=True)
class WebRTCSignalingResult:

    state: WebRTCCallStateResponse

    recipient_id: UUID

    recipient_connection_id: UUID

    payload: WebRTCOfferRequest | WebRTCAnswerRequest


class WebRTCSignalingService:

    def __init__(
        self,
        state: WebRTCStateManager = webrtc_state_manager,
    ):

        self._state = state

    # ==========================================
    # Validate Active Call
    # ==========================================

    def _require_active(
        self,
        session_id: UUID,
        call_id: UUID,
        user_id: UUID,
        connection_id: UUID,
    ) -> CallRoom:

        if not WEBRTC_ENABLED:

            raise WebRTCStateError(
                WebRTCErrorCode.WEBRTC_DISABLED,
                "WebRTC is disabled.",
            )

        room = self._state._require_room(
            session_id,
            call_id,
        )

        self._state._require_owner(
            room,
            user_id,
            connection_id,
        )

        if room.status == WebRTCCallStatus.ENDED:

            raise WebRTCStateError(
                WebRTCErrorCode.CALL_ENDED,
                "Call has ended.",
            )

        if room.status not in {
            WebRTCCallStatus.CONNECTING,
            WebRTCCallStatus.CONNECTED,
            WebRTCCallStatus.DISCONNECTED,
            WebRTCCallStatus.RECONNECTING,
        }:

            raise WebRTCStateError(
                WebRTCErrorCode.INVALID_CALL_STATE,
                "Call is not ready for negotiation.",
            )

        if (
            len(room.participants)
            != WEBRTC_MAX_PARTICIPANTS

            or not all(
                participant.ready
                for participant in room.participants.values()
            )
        ):

            raise WebRTCStateError(
                WebRTCErrorCode.PARTICIPANT_NOT_CONNECTED,
                "Both participants must be ready.",
            )

        now = monotonic()

        if (
            room.offer_deadline is not None
            and now >= room.offer_deadline
        ):

            raise WebRTCStateError(
                WebRTCErrorCode.OFFER_TIMEOUT,
                "Pending offer has expired.",
            )

        if self._state._timeout_reason(room, now) is not None:

            raise WebRTCStateError(
                WebRTCErrorCode.CONNECTION_TIMEOUT,
                "Call recovery deadline has expired.",
            )

        return room

    # ==========================================
    # Resolve Remote Participant
    # ==========================================

    @staticmethod
    def _recipient(
        room: CallRoom,
        user_id: UUID,
    ) -> UUID:

        return next(
            uid
            for uid in room.participants
            if uid != user_id
        )

    # ==========================================
    # Reset Pending Negotiation
    # ==========================================

    @staticmethod
    def _reset_pending(
        room: CallRoom,
    ) -> None:

        room.offerer_id = None

        room.offer_deadline = None

        room.negotiation_id = None

        room.ice_candidates.clear()

        room.ice_generation_id = None

        for participant in room.participants.values():

            participant.signaling_state = (
                WebRTCSignalingState.STABLE
            )

        room.touched_at = monotonic()

    # ==========================================
    # Validate ICE Restart
    # ==========================================

    def _validate_ice_restart(
        self,
        room: CallRoom,
    ) -> None:

        if (
            not WEBRTC_ICE_RESTART_ENABLED
            or not WEBRTC_RECONNECTION_ENABLED
        ):

            raise WebRTCStateError(
                WebRTCErrorCode.ICE_RESTART_FAILED,
                "ICE restart is disabled.",
            )

        if room.status not in {
            WebRTCCallStatus.CONNECTED,
            WebRTCCallStatus.DISCONNECTED,
            WebRTCCallStatus.RECONNECTING,
        }:

            raise WebRTCStateError(
                WebRTCErrorCode.INVALID_CALL_STATE,
                "Call cannot restart ICE.",
            )

        if (
            room.connected_at is None
            or room.negotiation_id is None
            or not room.used_negotiation_ids
        ):

            raise WebRTCStateError(
                WebRTCErrorCode.INVALID_SIGNALING_STATE,
                "No established negotiation to restart.",
            )

        if room.reconnection_attempts >= min(
            WEBRTC_MAX_RECONNECTION_ATTEMPTS,
            WEBRTC_MAX_ICE_RESTART_ATTEMPTS,
        ):

            raise WebRTCStateError(
                WebRTCErrorCode.ICE_RESTART_LIMIT_EXCEEDED,
                "Maximum ICE restart attempts reached.",
            )

    # ==========================================
    # Accept SDP Offer
    # ==========================================

    async def accept_offer(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        connection_id: UUID,
        payload: WebRTCOfferRequest,
    ) -> WebRTCSignalingResult:

        async with self._state._lock:

            room = self._require_active(
                session_id,
                payload.call_id,
                user_id,
                connection_id,
            )

            now = monotonic()

            # Prevent simultaneous or conflicting offers.

            if room.offer_deadline is not None:

                raise WebRTCStateError(
                    WebRTCErrorCode.OFFER_CONFLICT,
                    "An offer is already pending.",
                )

            # The initial offer must come from
            # the designated call initiator.

            if (
                not room.used_negotiation_ids
                and room.initiator_id != user_id
            ):

                raise WebRTCStateError(
                    WebRTCErrorCode.INVALID_OFFER,
                    "Initial offer must come from the call initiator.",
                )

            # Validate recovery offers separately.

            if payload.ice_restart:

                self._validate_ice_restart(room)

            elif room.status in {
                WebRTCCallStatus.DISCONNECTED,
                WebRTCCallStatus.RECONNECTING,
            }:

                raise WebRTCStateError(
                    WebRTCErrorCode.INVALID_OFFER,
                    "Connection recovery requires an ICE restart offer.",
                )

            # Reject replayed negotiation identifiers.

            if payload.negotiation_id in room.used_negotiation_ids:

                raise WebRTCStateError(
                    WebRTCErrorCode.INVALID_OFFER,
                    "Negotiation ID has already been used.",
                )

            if (
                len(room.used_negotiation_ids)
                >= MAX_NEGOTIATIONS_PER_CALL
            ):

                raise WebRTCStateError(
                    WebRTCErrorCode.INVALID_CALL_STATE,
                    "Negotiation capacity reached; start a new call.",
                )

            recipient = self._recipient(
                room,
                user_id,
            )

            # Register the new negotiation.

            room.used_negotiation_ids.add(
                payload.negotiation_id,
            )

            room.negotiation_id = (
                payload.negotiation_id
            )

            room.offerer_id = user_id

            room.offer_deadline = (
                now + WEBRTC_OFFER_TIMEOUT_SECONDS
            )

            # Bound restart offers by recovery deadlines.

            if payload.ice_restart:

                room.offer_deadline = min(
                    room.offer_deadline,
                    now + WEBRTC_ICE_RESTART_TIMEOUT_SECONDS,
                )

                if room.reconnection_deadline is not None:

                    room.offer_deadline = min(
                        room.offer_deadline,
                        room.reconnection_deadline,
                    )

            elif room.connection_deadline is not None:

                room.offer_deadline = min(
                    room.offer_deadline,
                    room.connection_deadline,
                )

            # Clear ICE candidates from the previous generation.

            room.ice_candidates.clear()

            room.ice_generation_id = (
                payload.negotiation_id
            )

            room.participants[user_id].signaling_state = (
                WebRTCSignalingState.HAVE_LOCAL_OFFER
            )

            room.participants[recipient].signaling_state = (
                WebRTCSignalingState.HAVE_REMOTE_OFFER
            )

            room.touched_at = now

            return WebRTCSignalingResult(
                state=room.snapshot(),
                recipient_id=recipient,
                recipient_connection_id=room.owners[recipient],
                payload=payload.model_copy(deep=True),
            )

    # ==========================================
    # Accept SDP Answer
    # ==========================================

    async def accept_answer(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        connection_id: UUID,
        payload: WebRTCAnswerRequest,
    ) -> WebRTCSignalingResult:

        async with self._state._lock:

            room = self._require_active(
                session_id,
                payload.call_id,
                user_id,
                connection_id,
            )

            now = monotonic()

            if (
                room.offer_deadline is None
                or room.negotiation_id != payload.negotiation_id
            ):

                raise WebRTCStateError(
                    WebRTCErrorCode.INVALID_ANSWER,
                    "No matching pending offer.",
                )

            if now >= room.offer_deadline:

                raise WebRTCStateError(
                    WebRTCErrorCode.OFFER_TIMEOUT,
                    "Offer expired.",
                )

            recipient = self._recipient(
                room,
                user_id,
            )

            if room.offerer_id != recipient:

                raise WebRTCStateError(
                    WebRTCErrorCode.INVALID_ANSWER,
                    "Only the remote participant may answer.",
                )

            room.offer_deadline = None

            room.offerer_id = None

            for participant in room.participants.values():

                participant.signaling_state = (
                    WebRTCSignalingState.STABLE
                )

            # Recovery deadlines remain active until
            # both participants report connectivity.

            room.touched_at = now

            return WebRTCSignalingResult(
                state=room.snapshot(),
                recipient_id=recipient,
                recipient_connection_id=room.owners[recipient],
                payload=payload.model_copy(deep=True),
            )

    # ==========================================
    # Expired Offer Discovery
    # ==========================================

    async def get_expired_offer_session_ids(
        self,
    ) -> list[UUID]:

        async with self._state._lock:

            now = monotonic()

            return [
                session_id
                for session_id, room in self._state._rooms.items()
                if room.status != WebRTCCallStatus.ENDED
                and room.offer_deadline is not None
                and now >= room.offer_deadline
            ]

    # ==========================================
    # Legacy Expired Offer Processing
    # ==========================================

    async def expire_offers(
        self,
    ) -> list[WebRTCCallStateResponse]:
        """
        Return expired offer snapshots without mutating calls.

        The lifecycle worker owns call expiration and
        notification under the WebRTC session lock.
        """

        async with self._state._lock:

            now = monotonic()

            return [
                room.snapshot()
                for room in self._state._rooms.values()
                if room.status != WebRTCCallStatus.ENDED
                and room.offer_deadline is not None
                and now >= room.offer_deadline
            ]


webrtc_signaling_service = WebRTCSignalingService()
