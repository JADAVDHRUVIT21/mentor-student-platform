from dataclasses import dataclass
from time import monotonic
from uuid import UUID

from app.webrtc.constants import (
    WEBRTC_ENABLED, WEBRTC_AUDIO_ENABLED, WEBRTC_VIDEO_ENABLED,
    WebRTCCallStatus, WebRTCErrorCode,
)
from app.webrtc.schemas import (
    WebRTCMicrophoneUpdateRequest, WebRTCCameraUpdateRequest,
    WebRTCMediaStateResponse, WebRTCParticipantMediaState,
)
from app.webrtc.state import (
    WebRTCStateManager, WebRTCStateError, webrtc_state_manager, utcnow,
)


@dataclass(frozen=True, slots=True)
class WebRTCMediaUpdateResult:
    state: WebRTCMediaStateResponse
    changed: bool


class WebRTCMediaService:
    """Process-local media metadata; callers must authorize session access
    and verify current WebSocket ownership before dispatch.
    """

    def __init__(self, state: WebRTCStateManager = webrtc_state_manager):
        self._state = state

    async def _update(self, *, session_id: UUID, user_id: UUID,
                      connection_id: UUID, call_id: UUID,
                      audio_enabled: bool | None = None,
                      video_enabled: bool | None = None) -> WebRTCMediaUpdateResult:
        if not WEBRTC_ENABLED:
            raise WebRTCStateError(WebRTCErrorCode.WEBRTC_DISABLED, 'WebRTC is disabled.')
        if audio_enabled is True and not WEBRTC_AUDIO_ENABLED:
            raise WebRTCStateError(WebRTCErrorCode.AUDIO_DISABLED, 'Audio is disabled.')
        if video_enabled is True and not WEBRTC_VIDEO_ENABLED:
            raise WebRTCStateError(WebRTCErrorCode.VIDEO_DISABLED, 'Video is disabled.')
        async with self._state._lock:
            room = self._state._require_room(session_id, call_id)
            self._state._require_owner(room, user_id, connection_id)
            if room.status == WebRTCCallStatus.ENDED:
                raise WebRTCStateError(WebRTCErrorCode.CALL_ENDED, 'Call has ended.')
            if room.status == WebRTCCallStatus.FAILED:
                raise WebRTCStateError(WebRTCErrorCode.INVALID_CALL_STATE, 'Call has failed.')
            participant = room.participants.get(user_id)
            if participant is None or not participant.ready:
                raise WebRTCStateError(WebRTCErrorCode.INVALID_CALL_STATE, 'Participant is not ready.')
            old = participant.media
            audio = old.audio_enabled if audio_enabled is None else audio_enabled
            video = old.video_enabled if video_enabled is None else video_enabled
            changed = audio != old.audio_enabled or video != old.video_enabled
            if changed:
                participant.media = WebRTCParticipantMediaState(
                    user_id=user_id, audio_enabled=audio, video_enabled=video,
                    screen_sharing=old.screen_sharing, updated_at=utcnow(),
                )
                room.touched_at = monotonic()
            return WebRTCMediaUpdateResult(
                state=WebRTCMediaStateResponse(
                    session_id=session_id, call_id=call_id,
                    participants=[p.media.model_copy(deep=True) for p in room.participants.values()],
                    server_time=utcnow(),
                ), changed=changed,
            )

    async def update_microphone(self, *, session_id: UUID, user_id: UUID,
                                connection_id: UUID, payload: WebRTCMicrophoneUpdateRequest) -> WebRTCMediaUpdateResult:
        return await self._update(session_id=session_id, user_id=user_id,
                                  connection_id=connection_id, call_id=payload.call_id,
                                  audio_enabled=payload.enabled)

    async def update_camera(self, *, session_id: UUID, user_id: UUID,
                            connection_id: UUID, payload: WebRTCCameraUpdateRequest) -> WebRTCMediaUpdateResult:
        return await self._update(session_id=session_id, user_id=user_id,
                                  connection_id=connection_id, call_id=payload.call_id,
                                  video_enabled=payload.enabled)

    async def get_state(self, *, session_id: UUID, call_id: UUID,
                        user_id: UUID, connection_id: UUID) -> WebRTCMediaStateResponse:
        async with self._state._lock:
            room = self._state._require_room(session_id, call_id)
            self._state._require_owner(room, user_id, connection_id)
            return WebRTCMediaStateResponse(
                session_id=session_id, call_id=call_id,
                participants=[p.media.model_copy(deep=True) for p in room.participants.values()],
                server_time=utcnow(),
            )


webrtc_media_service = WebRTCMediaService()