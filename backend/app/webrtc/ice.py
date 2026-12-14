
"""ICE candidate admission and validation.

Transport must serialize delivery per session.
The lifecycle worker owns call expiration and cleanup.
"""

from dataclasses import dataclass
from time import monotonic
from uuid import UUID

from app.webrtc.constants import (
    WEBRTC_MAX_ICE_CANDIDATES,
    WebRTCErrorCode,
)

from app.webrtc.schemas import (
    WebRTCICECandidateRequest,
)

from app.webrtc.signaling import (
    WebRTCSignalingService,
)

from app.webrtc.state import (
    WebRTCStateError,
    WebRTCStateManager,
    webrtc_state_manager,
)


@dataclass(frozen=True, slots=True)
class WebRTCICEResult:

    recipient_id: UUID

    recipient_connection_id: UUID

    payload: WebRTCICECandidateRequest

    duplicate: bool = False


class WebRTCICEService:

    def __init__(
        self,
        state: WebRTCStateManager = webrtc_state_manager,
    ):

        self._state = state

        self._signaling = WebRTCSignalingService(state)

    # ==========================================
    # Accept ICE Candidate
    # ==========================================

    async def accept_candidate(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        connection_id: UUID,
        payload: WebRTCICECandidateRequest,
    ) -> WebRTCICEResult:

        async with self._state._lock:

            # Validate call state, ownership,
            # participant readiness and deadlines.

            room = self._signaling._require_active(
                session_id,
                payload.call_id,
                user_id,
                connection_id,
            )

            now = monotonic()

            # ==================================
            # Validate Offer Deadline
            # ==================================

            if (
                room.offer_deadline is not None
                and now >= room.offer_deadline
            ):

                # Do not reset the negotiation.
                # Lifecycle owns expiration and notification.

                raise WebRTCStateError(
                    WebRTCErrorCode.OFFER_TIMEOUT,
                    "Offer expired.",
                )

            # ==================================
            # Validate Connection Deadlines
            # ==================================

            if self._state._timeout_reason(
                room,
                now,
            ) is not None:

                raise WebRTCStateError(
                    WebRTCErrorCode.CONNECTION_TIMEOUT,
                    "Call connection or recovery deadline expired.",
                )

            # ==================================
            # Validate Negotiation ID
            # ==================================

            if (
                room.negotiation_id is None
                or room.negotiation_id != payload.negotiation_id
            ):

                raise WebRTCStateError(
                    WebRTCErrorCode.INVALID_ICE_CANDIDATE,
                    "Stale or unknown negotiation.",
                )

            # ==================================
            # Synchronize ICE Generation
            # ==================================

            if room.ice_generation_id != room.negotiation_id:

                room.ice_candidates.clear()

                room.ice_generation_id = (
                    room.negotiation_id
                )

            # ==================================
            # Resolve Candidate Identity
            # ==================================

            candidate = payload.candidate

            if candidate is None:

                # End-of-candidates marker.
                key = (None,)

            else:

                key = (
                    candidate.candidate,
                    candidate.sdp_mid,
                    candidate.sdp_mline_index,
                    candidate.username_fragment,
                )

            # ==================================
            # Duplicate Candidate Protection
            # ==================================

            seen = room.ice_candidates.setdefault(
                user_id,
                set(),
            )

            duplicate = key in seen

            # ==================================
            # Candidate Memory Limit
            # ==================================

            if not duplicate:

                if len(seen) >= WEBRTC_MAX_ICE_CANDIDATES:

                    raise WebRTCStateError(
                        WebRTCErrorCode.ICE_CANDIDATE_LIMIT_EXCEEDED,
                        "ICE candidate limit reached.",
                    )

                seen.add(key)

            # ==================================
            # Resolve Remote Participant
            # ==================================

            recipient = self._signaling._recipient(
                room,
                user_id,
            )

            # Update activity without extending
            # connection or recovery deadlines.

            room.touched_at = now

            # ==================================
            # Return ICE Delivery Result
            # ==================================

            return WebRTCICEResult(
                recipient_id=recipient,
                recipient_connection_id=room.owners[recipient],
                payload=payload.model_copy(deep=True),
                duplicate=duplicate,
            )


webrtc_ice_service = WebRTCICEService()