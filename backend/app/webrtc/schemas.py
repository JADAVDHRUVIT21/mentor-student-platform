from datetime import datetime
from typing import Annotated
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StrictBool,
    field_validator,
    model_validator,
)

from app.webrtc.constants import (
    WebRTCCallStatus,
    WebRTCSignalingState,
    WebRTCPeerConnectionState,
    WebRTCICEConnectionState,
    WebRTCICEGatheringState,
    WebRTCSDPType,
    WebRTCCallEndReason,
    WebRTCErrorCode,
    WebRTCICETransportPolicy,
    WEBRTC_PROTOCOL_VERSION,
    WEBRTC_MAX_PARTICIPANTS,
    WEBRTC_MAX_SDP_SIZE_BYTES,
    WEBRTC_MAX_ICE_CANDIDATE_SIZE_BYTES,
    WEBRTC_MAX_ICE_USERNAME_FRAGMENT_LENGTH,
    WEBRTC_MAX_SDP_MID_LENGTH,
    WEBRTC_MAX_SDP_MLINE_INDEX,
    WEBRTC_MAX_RECONNECTION_ATTEMPTS,
    WEBRTC_ICE_CANDIDATE_POOL_SIZE,
)


# ==========================================
# Base WebRTC Schema
# ==========================================

class WebRTCBaseSchema(BaseModel):

    model_config = ConfigDict(
        extra="forbid",
        from_attributes=True,
        validate_assignment=True,
    )


# ==========================================
# Common Validation Utilities
# ==========================================

def validate_binary_length(
    value: str,
    max_bytes: int,
    field_name: str,
) -> str:

    if "\x00" in value:
        raise ValueError(
            f"{field_name} contains invalid null characters."
        )

    try:
        encoded = value.encode("utf-8")
    except UnicodeEncodeError as exc:
        raise ValueError(
            f"{field_name} contains invalid Unicode."
        ) from exc

    if len(encoded) > max_bytes:
        raise ValueError(
            f"{field_name} exceeds the maximum allowed size."
        )

    return value


def validate_aware_datetime(
    value: datetime,
) -> datetime:

    if value.tzinfo is None or value.utcoffset() is None:
        raise ValueError(
            "Datetime must include timezone information."
        )

    return value


# ==========================================
# SDP Description
# ==========================================

class WebRTCSessionDescription(WebRTCBaseSchema):

    type: WebRTCSDPType

    sdp: str = Field(
        min_length=1,
        max_length=WEBRTC_MAX_SDP_SIZE_BYTES,
    )

    @field_validator("sdp")
    @classmethod
    def validate_sdp(cls, value: str) -> str:

        validate_binary_length(
            value,
            WEBRTC_MAX_SDP_SIZE_BYTES,
            "SDP",
        )

        lines = value.splitlines()

        if not lines or lines[0] != "v=0":
            raise ValueError(
                "Invalid SDP version."
            )

        required_prefixes = (
            "o=",
            "s=",
            "t=",
            "m=",
        )

        for prefix in required_prefixes:
            if not any(
                line.startswith(prefix)
                for line in lines
            ):
                raise ValueError(
                    f"SDP is missing required field: {prefix}"
                )

        return value

    @field_validator("type")
    @classmethod
    def validate_description_type(
        cls,
        value: WebRTCSDPType,
    ) -> WebRTCSDPType:

        if value not in (
            WebRTCSDPType.OFFER,
            WebRTCSDPType.ANSWER,
        ):
            raise ValueError(
                "Unsupported SDP description type."
            )

        return value


# ==========================================
# Call Ready Request
# ==========================================

class WebRTCConfigurationRequest(WebRTCBaseSchema):
    pass


class WebRTCReadyRequest(WebRTCBaseSchema):

    audio_enabled: StrictBool = False

    video_enabled: StrictBool = False


# ==========================================
# SDP Offer Request
# ==========================================

class WebRTCOfferRequest(WebRTCBaseSchema):

    call_id: UUID

    negotiation_id: UUID

    description: WebRTCSessionDescription

    ice_restart: StrictBool = False

    @model_validator(mode="after")
    def validate_offer(self):

        if self.description.type != WebRTCSDPType.OFFER:
            raise ValueError(
                "An offer must contain an SDP offer."
            )

        return self


# ==========================================
# SDP Answer Request
# ==========================================

class WebRTCAnswerRequest(WebRTCBaseSchema):

    call_id: UUID

    negotiation_id: UUID

    description: WebRTCSessionDescription

    @model_validator(mode="after")
    def validate_answer(self):

        if self.description.type != WebRTCSDPType.ANSWER:
            raise ValueError(
                "An answer must contain an SDP answer."
            )

        return self


# ==========================================
# ICE Candidate
# ==========================================

class WebRTCICECandidate(WebRTCBaseSchema):

    candidate: str = Field(
        max_length=WEBRTC_MAX_ICE_CANDIDATE_SIZE_BYTES,
    )

    sdp_mid: str | None = Field(
        default=None,
        max_length=WEBRTC_MAX_SDP_MID_LENGTH,
    )

    sdp_mline_index: Annotated[
        int,
        Field(
            strict=True,
            ge=0,
            le=WEBRTC_MAX_SDP_MLINE_INDEX,
        ),
    ] | None = None

    username_fragment: str | None = Field(
        default=None,
        max_length=WEBRTC_MAX_ICE_USERNAME_FRAGMENT_LENGTH,
    )

    @field_validator("candidate")
    @classmethod
    def validate_candidate(cls, value: str) -> str:

        validate_binary_length(
            value,
            WEBRTC_MAX_ICE_CANDIDATE_SIZE_BYTES,
            "ICE candidate",
        )

        if "\r" in value or "\n" in value:
            raise ValueError(
                "ICE candidate cannot contain line breaks."
            )

        # Empty candidate indicates the end of
        # candidates for an ICE generation.

        if value and not value.startswith("candidate:"):
            raise ValueError(
                "Invalid ICE candidate format."
            )

        return value

    @field_validator("sdp_mid", "username_fragment")
    @classmethod
    def validate_optional_identifier(
        cls,
        value: str | None,
    ) -> str | None:

        if value is None:
            return None

        if not value or any(
            char.isspace() or ord(char) < 32
            for char in value
        ):
            raise ValueError(
                "Invalid ICE identifier."
            )

        return value

    @model_validator(mode="after")
    def validate_candidate_location(self):

        if self.candidate and (
            self.sdp_mid is None
            and self.sdp_mline_index is None
        ):
            raise ValueError(
                "ICE candidate requires sdp_mid "
                "or sdp_mline_index."
            )

        return self


# ==========================================
# ICE Candidate Request
# ==========================================

class WebRTCICECandidateRequest(WebRTCBaseSchema):

    call_id: UUID

    negotiation_id: UUID

    candidate: WebRTCICECandidate | None


# ==========================================
# ICE Restart Request
# ==========================================

class WebRTCICERestartRequest(WebRTCBaseSchema):

    call_id: UUID


# ==========================================
# Connection State Request
# ==========================================

class WebRTCConnectionStateRequest(WebRTCBaseSchema):

    call_id: UUID

    negotiation_id: UUID

    connection_state: WebRTCPeerConnectionState

    ice_connection_state: WebRTCICEConnectionState

    ice_gathering_state: WebRTCICEGatheringState

    signaling_state: WebRTCSignalingState


# ==========================================
# Microphone Update Request
# ==========================================

class WebRTCMicrophoneUpdateRequest(WebRTCBaseSchema):

    call_id: UUID

    enabled: StrictBool


# ==========================================
# Camera Update Request
# ==========================================

class WebRTCCameraUpdateRequest(WebRTCBaseSchema):

    call_id: UUID

    enabled: StrictBool


# ==========================================
# Screen Sharing Requests
# ==========================================

class WebRTCScreenShareStartRequest(WebRTCBaseSchema):

    call_id: UUID


class WebRTCScreenShareStopRequest(WebRTCBaseSchema):

    call_id: UUID


# ==========================================
# Call Hangup Request
# ==========================================

class WebRTCHangupRequest(WebRTCBaseSchema):

    call_id: UUID


# ==========================================
# Participant Media State
# ==========================================

class WebRTCParticipantMediaState(WebRTCBaseSchema):

    user_id: UUID

    audio_enabled: StrictBool = False

    video_enabled: StrictBool = False

    screen_sharing: StrictBool = False

    updated_at: datetime

    @field_validator("updated_at")
    @classmethod
    def validate_updated_at(
        cls,
        value: datetime,
    ) -> datetime:

        return validate_aware_datetime(value)


# ==========================================
# Participant Connection State
# ==========================================

class WebRTCParticipantConnectionState(WebRTCBaseSchema):

    user_id: UUID

    ready: StrictBool = False

    connection_state: WebRTCPeerConnectionState = (
        WebRTCPeerConnectionState.NEW
    )

    ice_connection_state: WebRTCICEConnectionState = (
        WebRTCICEConnectionState.NEW
    )

    ice_gathering_state: WebRTCICEGatheringState = (
        WebRTCICEGatheringState.NEW
    )

    signaling_state: WebRTCSignalingState = (
        WebRTCSignalingState.STABLE
    )

    media: WebRTCParticipantMediaState

    @model_validator(mode="after")
    def validate_media_owner(self):

        if self.media.user_id != self.user_id:
            raise ValueError(
                "Participant media ownership mismatch."
            )

        return self


# ==========================================
# Call State Response
# ==========================================

class WebRTCCallStateResponse(WebRTCBaseSchema):

    session_id: UUID

    call_id: UUID

    negotiation_id: UUID | None = None

    protocol_version: str = WEBRTC_PROTOCOL_VERSION

    status: WebRTCCallStatus

    initiator_id: UUID | None = None

    participants: list[
        WebRTCParticipantConnectionState
    ] = Field(
        default_factory=list,
        max_length=WEBRTC_MAX_PARTICIPANTS,
    )

    reconnection_attempts: int = Field(
        default=0,
        ge=0,
        le=WEBRTC_MAX_RECONNECTION_ATTEMPTS,
    )

    started_at: datetime | None = None

    connected_at: datetime | None = None

    ended_at: datetime | None = None

    end_reason: WebRTCCallEndReason | None = None

    server_time: datetime

    @field_validator(
        "started_at",
        "connected_at",
        "ended_at",
        "server_time",
    )
    @classmethod
    def validate_timestamps(
        cls,
        value: datetime | None,
    ) -> datetime | None:

        if value is None:
            return None

        return validate_aware_datetime(value)

    @model_validator(mode="after")
    def validate_call_state(self):

        participant_ids = [
            participant.user_id
            for participant in self.participants
        ]

        if len(participant_ids) != len(set(participant_ids)):
            raise ValueError(
                "Duplicate call participants."
            )

        if self.status == WebRTCCallStatus.ENDED:
            if self.ended_at is None or self.end_reason is None:
                raise ValueError(
                    "Ended calls require an end time and reason."
                )

        elif self.ended_at is not None or self.end_reason is not None:
            raise ValueError(
                "Non-ended calls cannot contain termination details."
            )

        if (
            self.started_at is not None
            and self.connected_at is not None
            and self.connected_at < self.started_at
        ):
            raise ValueError(
                "Invalid call connection time."
            )

        if (
            self.started_at is not None
            and self.ended_at is not None
            and self.ended_at < self.started_at
        ):
            raise ValueError(
                "Invalid call end time."
            )

        return self


# ==========================================
# Media State Response
# ==========================================

class WebRTCMediaStateResponse(WebRTCBaseSchema):

    session_id: UUID

    call_id: UUID

    participants: list[
        WebRTCParticipantMediaState
    ] = Field(
        default_factory=list,
        max_length=WEBRTC_MAX_PARTICIPANTS,
    )

    server_time: datetime

    @field_validator("server_time")
    @classmethod
    def validate_server_time(
        cls,
        value: datetime,
    ) -> datetime:

        return validate_aware_datetime(value)

    @model_validator(mode="after")
    def validate_participants(self):

        participant_ids = [
            participant.user_id
            for participant in self.participants
        ]

        if len(participant_ids) != len(set(participant_ids)):
            raise ValueError(
                "Duplicate media participants."
            )

        return self


# ==========================================
# ICE Server Configuration
# ==========================================

class WebRTCICEServer(WebRTCBaseSchema):

    urls: list[str] = Field(
        min_length=1,
        max_length=10,
    )

    username: str | None = Field(
        default=None,
        max_length=512,
    )

    credential: str | None = Field(
        default=None,
        max_length=1024,
        repr=False,
    )

    @field_validator("urls")
    @classmethod
    def validate_urls(
        cls,
        urls: list[str],
    ) -> list[str]:

        allowed_prefixes = (
            "stun:",
            "stuns:",
            "turn:",
            "turns:",
        )

        for url in urls:

            if not url.startswith(allowed_prefixes):
                raise ValueError(
                    "Unsupported ICE server URL."
                )

            if len(url) > 2048 or any(
                char.isspace() or ord(char) < 32
                for char in url
            ):
                raise ValueError(
                    "Invalid ICE server URL."
                )

            if not url.split(":", 1)[1]:
                raise ValueError(
                    "ICE server address is missing."
                )

        return urls

    @model_validator(mode="after")
    def validate_credentials(self):

        has_turn = any(
            url.startswith(("turn:", "turns:"))
            for url in self.urls
        )

        if has_turn:
            if not self.username or not self.credential:
                raise ValueError(
                    "TURN servers require credentials."
                )

        elif self.username is not None or self.credential is not None:
            raise ValueError(
                "STUN servers must not contain TURN credentials."
            )

        return self


# ==========================================
# WebRTC Configuration Response
# ==========================================

class WebRTCConfigurationResponse(WebRTCBaseSchema):

    session_id: UUID

    enabled: StrictBool

    video_enabled: StrictBool

    audio_enabled: StrictBool

    screen_sharing_enabled: StrictBool

    ice_servers: list[WebRTCICEServer] = Field(
        default_factory=list,
        max_length=10,
    )

    ice_transport_policy: WebRTCICETransportPolicy = (
        WebRTCICETransportPolicy.ALL
    )

    ice_candidate_pool_size: int = Field(
        default=WEBRTC_ICE_CANDIDATE_POOL_SIZE,
        ge=0,
        le=10,
    )

    credentials_expires_at: datetime | None = None

    server_time: datetime

    @field_validator(
        "credentials_expires_at",
        "server_time",
    )
    @classmethod
    def validate_timestamps(
        cls,
        value: datetime | None,
    ) -> datetime | None:

        if value is None:
            return None

        return validate_aware_datetime(value)


# ==========================================
# WebRTC Error Response
# ==========================================

class WebRTCErrorResponse(WebRTCBaseSchema):

    code: WebRTCErrorCode

    message: str = Field(
        min_length=1,
        max_length=500,
    )

    session_id: UUID

    call_id: UUID | None = None

    negotiation_id: UUID | None = None

    recoverable: StrictBool = True

    retry_after_seconds: int | None = Field(
        default=None,
        ge=1,
    )