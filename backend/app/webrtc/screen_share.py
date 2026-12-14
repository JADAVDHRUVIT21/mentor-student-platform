from time import monotonic
from uuid import UUID

from app.webrtc.constants import (
    WEBRTC_ENABLED,
    WEBRTC_SCREEN_SHARING_ENABLED,
    WEBRTC_MAX_SCREEN_SHARING_PARTICIPANTS,
    WebRTCCallStatus,
    WebRTCErrorCode,
)
from app.webrtc.schemas import (
    WebRTCScreenShareStartRequest,
    WebRTCScreenShareStopRequest,
    WebRTCMediaStateResponse,
    WebRTCParticipantMediaState,
)
from app.webrtc.media import WebRTCMediaUpdateResult
from app.webrtc.state import (
    WebRTCStateManager,
    WebRTCStateError,
    webrtc_state_manager,
    utcnow,
)


class WebRTCScreenShareService:
    """Manage reported screen sharing metadata under the shared state lock.

    Callers must authorize session access and current WebSocket ownership.
    Browser capture and media transport are outside this service.
    """

    def __init__(self, state: WebRTCStateManager = webrtc_state_manager):
        self._state = state

    async def _update(
        self, *, session_id: UUID, user_id: UUID,
        connection_id: UUID, call_id: UUID, enabled: bool,
    ) -> WebRTCMediaUpdateResult:
        if enabled and not WEBRTC_ENABLED:
            raise WebRTCStateError(
                WebRTCErrorCode.WEBRTC_DISABLED, 'WebRTC is disabled.'
            )
        if enabled and not WEBRTC_SCREEN_SHARING_ENABLED:
            raise WebRTCStateError(
                WebRTCErrorCode.SCREEN_SHARING_DISABLED,
                'Screen sharing is disabled.',
            )
        async with self._state._lock:
            room = self._state._require_room(session_id, call_id)
            self._state._require_owner(room, user_id, connection_id)
            if room.status == WebRTCCallStatus.ENDED:
                raise WebRTCStateError(
                    WebRTCErrorCode.CALL_ENDED, 'Call has ended.'
                )
            participant = room.participants.get(user_id)
            if participant is None or not participant.ready:
                raise WebRTCStateError(
                    WebRTCErrorCode.INVALID_CALL_STATE, 'Participant is not ready.'
                )
            if enabled and room.status != WebRTCCallStatus.CONNECTED:
                raise WebRTCStateError(
                    WebRTCErrorCode.INVALID_CALL_STATE,
                    'Screen sharing requires a connected call.',
                )
            old = participant.media
            changed = old.screen_sharing != enabled
            if changed and enabled:
                sharing_count = sum(
                    p.media.screen_sharing for uid, p in room.participants.items()
                    if uid != user_id
                )
                if sharing_count >= WEBRTC_MAX_SCREEN_SHARING_PARTICIPANTS:
                    raise WebRTCStateError(
                        WebRTCErrorCode.SCREEN_SHARING_CONFLICT,
                        'Another participant is already sharing their screen.',
                    )
            if changed:
                participant.media = WebRTCParticipantMediaState(
                    user_id=user_id,
                    audio_enabled=old.audio_enabled,
                    video_enabled=old.video_enabled,
                    screen_sharing=enabled,
                    updated_at=utcnow(),
                )
                room.touched_at = monotonic()
            return WebRTCMediaUpdateResult(
                state=WebRTCMediaStateResponse(
                    session_id=session_id,
                    call_id=call_id,
                    participants=[
                        p.media.model_copy(deep=True)
                        for p in room.participants.values()
                    ],
                    server_time=utcnow(),
                ),
                changed=changed,
            )

    async def start_screen_share(
        self, *, session_id: UUID, user_id: UUID, connection_id: UUID,
        payload: WebRTCScreenShareStartRequest,
    ) -> WebRTCMediaUpdateResult:
        return await self._update(
            session_id=session_id, user_id=user_id,
            connection_id=connection_id, call_id=payload.call_id, enabled=True,
        )

    async def stop_screen_share(
        self, *, session_id: UUID, user_id: UUID, connection_id: UUID,
        payload: WebRTCScreenShareStopRequest,
    ) -> WebRTCMediaUpdateResult:
        return await self._update(
            session_id=session_id, user_id=user_id,
            connection_id=connection_id, call_id=payload.call_id, enabled=False,
        )


webrtc_screen_share_service = WebRTCScreenShareService()