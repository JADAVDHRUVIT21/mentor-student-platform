import base64
import binascii

from datetime import datetime, timezone
from typing import Any, Literal
from uuid import UUID, uuid4

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    SecretStr,
    field_validator,
    model_validator,
)

from app.collaboration.schemas import (
    CodeSyncRequest,
    CodeSyncResponse,
    CodeSyncChunk,
    CodeUpdateRequest,
    CodeUpdateResponse,
    CodeUpdateAcknowledgement,
    CursorPosition,
    CursorSelection,
    CodeCursorUpdateRequest,
    CodeCursorUpdateResponse,
    CodeAwarenessUpdateRequest,
    CollaborationPresenceResponse,
    CollaborationErrorResponse,
)

from app.chat.constants import ChatMessageSource, ChatMessageType as PersistentChatMessageType
from app.chat.schemas import (
    ChatMessageSendRequest,
    ChatMessageResponse,
    ChatMessageAcknowledgement,
    ChatTypingRequest,
    ChatTypingResponse,
    ChatTypingStateResponse,
    ChatErrorResponse,
)

from app.webrtc.schemas import (
    WebRTCOfferRequest, WebRTCAnswerRequest, WebRTCICECandidateRequest,
    WebRTCConfigurationRequest, WebRTCConfigurationResponse,
    WebRTCReadyRequest, WebRTCHangupRequest, WebRTCConnectionStateRequest,
    WebRTCMicrophoneUpdateRequest, WebRTCCameraUpdateRequest,
    WebRTCScreenShareStartRequest, WebRTCScreenShareStopRequest,
    WebRTCCallStateResponse, WebRTCMediaStateResponse, WebRTCErrorResponse,
)

from app.models.session import (
    SessionStatus,
    ProgrammingLanguage,
)

from app.schemas.session import (
    SessionAccessPermissions,
)

from app.websocket.constants import (
    WEBSOCKET_PROTOCOL_VERSION,
    WEBSOCKET_MAX_CHAT_MESSAGE_LENGTH,
    WEBSOCKET_MAX_CODE_SIZE_BYTES,
    CLIENT_ALLOWED_EVENTS,
    DISABLED_EVENTS,
    CODE_ALL_EVENTS,
    CODE_SERVER_EVENTS,
    CHAT_ALL_EVENTS,
    CHAT_SERVER_EVENTS,
    WEBRTC_ALL_EVENTS,
    MEDIA_ALL_EVENTS,
    WebSocketEventType,
    WebSocketErrorCode,
    ParticipantRole,
    RoomState,
)


# ==========================================
# Common Helpers
# ==========================================

def get_utc_now() -> datetime:

    return datetime.now(timezone.utc)


def validate_base64_data(value: str) -> str:

    try:

        decoded = base64.b64decode(
            value,
            validate=True,
        )

    except (ValueError, binascii.Error):

        raise ValueError(
            "Invalid Base64 encoded data."
        )

    if not decoded:

        raise ValueError(
            "Encoded data cannot be empty."
        )

    if len(decoded) > WEBSOCKET_MAX_CODE_SIZE_BYTES:

        raise ValueError(
            "Decoded payload exceeds the maximum allowed size."
        )

    return value


# ==========================================
# Base Payload Schema
# ==========================================

class WebSocketPayload(BaseModel):

    model_config = ConfigDict(
        extra="forbid",
        hide_input_in_errors=True,
    )


# ==========================================
# Incoming WebSocket Message
# ==========================================

class WebSocketIncomingMessage(WebSocketPayload):

    version: Literal["1.0"] = (
        WEBSOCKET_PROTOCOL_VERSION
    )

    type: WebSocketEventType

    request_id: UUID = Field(
        default_factory=uuid4,
    )

    payload: dict[str, Any] = Field(
        default_factory=dict,
    )

    @field_validator("type")
    @classmethod
    def validate_event_type(
        cls,
        value: WebSocketEventType,
    ) -> WebSocketEventType:

        if value not in CLIENT_ALLOWED_EVENTS:

            raise ValueError(
                "This event cannot be sent by clients."
            )

        return value


# ==========================================
# Outgoing WebSocket Message
# ==========================================

class WebSocketOutgoingMessage(WebSocketPayload):

    version: Literal["1.0"] = (
        WEBSOCKET_PROTOCOL_VERSION
    )

    id: UUID = Field(
        default_factory=uuid4,
    )

    type: WebSocketEventType

    session_id: UUID | None = None

    sender_id: UUID | None = None

    request_id: UUID | None = None

    timestamp: datetime = Field(
        default_factory=get_utc_now,
    )

    payload: dict[str, Any] = Field(
        default_factory=dict,
    )


# ==========================================
# Empty Payload
# ==========================================

class EmptyPayload(WebSocketPayload):

    pass


# ==========================================
# Authentication Payload
# ==========================================

class AuthenticationPayload(WebSocketPayload):

    access_token: SecretStr = Field(
        min_length=20,
        max_length=8192,
    )

    @field_validator("access_token")
    @classmethod
    def validate_access_token(
        cls,
        value: SecretStr,
    ) -> SecretStr:

        token = value.get_secret_value()

        if token != token.strip():

            raise ValueError(
                "Access token contains invalid whitespace."
            )

        if len(token.split(".")) != 3:

            raise ValueError(
                "Invalid JWT token format."
            )

        return value


# ==========================================
# Authentication Success Payload
# ==========================================

class AuthenticationSuccessPayload(WebSocketPayload):

    connection_id: UUID

    user_id: UUID

    session_id: UUID

    role: ParticipantRole

    token_expires_at: datetime

    server_time: datetime = Field(
        default_factory=get_utc_now,
    )


# ==========================================
# Error Payload
# ==========================================

class ErrorPayload(WebSocketPayload):

    code: WebSocketErrorCode

    message: str = Field(
        min_length=1,
        max_length=500,
    )

    recoverable: bool = True


# ==========================================
# Heartbeat Payload
# ==========================================

class HeartbeatPayload(WebSocketPayload):

    nonce: UUID | None = None


# ==========================================
# Participant Information
# ==========================================

class ParticipantInfo(WebSocketPayload):

    user_id: UUID

    full_name: str

    role: ParticipantRole

    avatar_url: str | None = None

    is_online: bool = False

    connected_at: datetime | None = None


# ==========================================
# Participant Presence Payload
# ==========================================

class ParticipantPresencePayload(WebSocketPayload):

    participant: ParticipantInfo

    timestamp: datetime = Field(
        default_factory=get_utc_now,
    )


# ==========================================
# Room State Payload
# ==========================================

class RoomStatePayload(WebSocketPayload):

    session_id: UUID

    room_state: RoomState

    session_status: SessionStatus

    programming_language: ProgrammingLanguage

    scheduled_start: datetime

    scheduled_end: datetime

    server_time: datetime = Field(
        default_factory=get_utc_now,
    )

    remaining_seconds: int = Field(
        ge=0,
    )

    participants: list[ParticipantInfo] = Field(
        default_factory=list,
        max_length=2,
    )

    permissions: SessionAccessPermissions


# ==========================================
# Session Status Payload
# ==========================================

class SessionStatusPayload(WebSocketPayload):

    session_id: UUID

    previous_status: SessionStatus | None = None

    status: SessionStatus

    room_state: RoomState

    scheduled_start: datetime

    scheduled_end: datetime

    actual_start: datetime | None = None

    actual_end: datetime | None = None

    message: str | None = Field(
        default=None,
        max_length=500,
    )

    server_time: datetime = Field(
        default_factory=get_utc_now,
    )


# ==========================================
# Session Permissions Payload
# ==========================================

class PermissionsUpdatedPayload(WebSocketPayload):

    permissions: SessionAccessPermissions

    server_time: datetime = Field(
        default_factory=get_utc_now,
    )


# ==========================================
# Session Time Warning Payload
# ==========================================

class SessionTimeWarningPayload(WebSocketPayload):

    remaining_seconds: int = Field(
        ge=0,
    )

    threshold_seconds: Literal[300, 60, 10]

    scheduled_end: datetime

    message: str = Field(
        min_length=1,
        max_length=500,
    )


# ==========================================
# Room Closed Payload
# ==========================================

class RoomClosedPayload(WebSocketPayload):

    session_id: UUID

    status: SessionStatus

    reason: str = Field(
        min_length=1,
        max_length=500,
    )

    closed_at: datetime = Field(
        default_factory=get_utc_now,
    )


# ==========================================
# Collaborative Code Sync Request
# ==========================================

# Reuse the canonical collaboration schemas. Legacy names are
# retained for compatibility with existing handler imports.
CodeSyncRequestPayload = CodeSyncRequest
CodeSyncResponsePayload = CodeSyncResponse
CodeUpdatePayload = CodeUpdateRequest
CodeCursorUpdatePayload = CodeCursorUpdateRequest
CodeAwarenessUpdatePayload = CodeAwarenessUpdateRequest
CodeSelection = CursorSelection
CodeSyncChunkPayload = CodeSyncChunk
CodeUpdateAcknowledgementPayload = CodeUpdateAcknowledgement
CodeUpdateResponsePayload = CodeUpdateResponse
CodeCursorUpdateResponsePayload = CodeCursorUpdateResponse
CodePresencePayload = CollaborationPresenceResponse
CodeErrorPayload = CollaborationErrorResponse


ChatMessageType = Literal[
    "text",
    "code",
]


# ==========================================
# Send Chat Message
# ==========================================

ChatMessageSendPayload = ChatMessageSendRequest


class ChatTypingStartRequest(ChatTypingRequest):
    is_typing: bool = Field(default=True, strict=True)

    @model_validator(mode="after")
    def validate_direction(self):
        if not self.is_typing:
            raise ValueError("Typing start requires is_typing=true.")
        return self


class ChatTypingStopRequest(ChatTypingRequest):
    is_typing: bool = Field(default=False, strict=True)

    @model_validator(mode="after")
    def validate_direction(self):
        if self.is_typing:
            raise ValueError("Typing stop requires is_typing=false.")
        return self


# ==========================================
# Received Chat Message
# ==========================================

class ChatMessageReceivedPayload(
    ChatMessageSendPayload
):

    message_id: UUID

    session_id: UUID

    sender_id: UUID

    sender_name: str

    sender_role: ParticipantRole

    created_at: datetime = Field(
        default_factory=get_utc_now,
    )


# ==========================================
# Chat Typing Indicator
# ==========================================

class ChatTypingPayload(WebSocketPayload):

    user_id: UUID

    is_typing: bool


# ==========================================
# System Chat Message
# ==========================================

class ChatSystemMessagePayload(WebSocketPayload):

    message_id: UUID = Field(
        default_factory=uuid4,
    )

    content: str = Field(
        min_length=1,
        max_length=500,
    )

    created_at: datetime = Field(
        default_factory=get_utc_now,
    )


# ==========================================
# WebRTC Offer Payload
# ==========================================

class WebRTCOfferPayload(WebSocketPayload):

    type: Literal["offer"] = "offer"

    sdp: str = Field(
        min_length=1,
        max_length=65_536,
    )

    negotiation_id: UUID


# ==========================================
# WebRTC Answer Payload
# ==========================================

class WebRTCAnswerPayload(WebSocketPayload):

    type: Literal["answer"] = "answer"

    sdp: str = Field(
        min_length=1,
        max_length=65_536,
    )

    negotiation_id: UUID


# ==========================================
# WebRTC ICE Candidate Payload
# ==========================================

class WebRTCIceCandidatePayload(WebSocketPayload):

    candidate: str | None = Field(
        default=None,
        max_length=8192,
    )

    sdp_mid: str | None = Field(
        default=None,
        max_length=256,
    )

    sdp_mline_index: int | None = Field(
        default=None,
        ge=0,
        le=65535,
    )

    username_fragment: str | None = Field(
        default=None,
        max_length=256,
    )

    negotiation_id: UUID

    @model_validator(mode="after")
    def validate_candidate(self):

        if self.candidate:

            if (
                self.sdp_mid is None
                and self.sdp_mline_index is None
            ):

                raise ValueError(
                    "An ICE candidate requires sdp_mid "
                    "or sdp_mline_index."
                )

        return self


# ==========================================
# WebRTC Ready Payload
# ==========================================

class WebRTCReadyPayload(WebSocketPayload):

    ready: bool = True


# ==========================================
# WebRTC Hangup Payload
# ==========================================

class WebRTCHangupPayload(WebSocketPayload):

    negotiation_id: UUID | None = None

    reason: str | None = Field(
        default=None,
        max_length=200,
    )


# ==========================================
# Media Microphone / Camera Payload
# ==========================================

class MediaStatePayload(WebSocketPayload):

    enabled: bool


# ==========================================
# Screen Sharing Payload
# ==========================================

class ScreenSharePayload(WebSocketPayload):

    enabled: bool


# ==========================================
# Acknowledgement Payload
# ==========================================

class AcknowledgementPayload(WebSocketPayload):

    request_id: UUID

    success: bool = True

    message: str | None = Field(
        default=None,
        max_length=500,
    )


# ==========================================
# Incoming Event Payload Mapping
# ==========================================

INCOMING_PAYLOAD_SCHEMAS: dict[
    WebSocketEventType,
    type[BaseModel],
] = {

    # Authentication

    WebSocketEventType.AUTHENTICATE:
        AuthenticationPayload,

    # Heartbeat

    WebSocketEventType.PING:
        HeartbeatPayload,

    WebSocketEventType.PONG:
        HeartbeatPayload,

    # Collaborative Code Editor

    WebSocketEventType.CODE_SYNC_REQUEST:
        CodeSyncRequestPayload,


    WebSocketEventType.CODE_UPDATE:
        CodeUpdatePayload,

    WebSocketEventType.CODE_CURSOR_UPDATE:
        CodeCursorUpdatePayload,


    # Chat

    WebSocketEventType.CHAT_MESSAGE_SEND:
        ChatMessageSendPayload,

    WebSocketEventType.CHAT_TYPING_START:
        ChatTypingStartRequest,

    WebSocketEventType.CHAT_TYPING_STOP:
        ChatTypingStopRequest,

    # WebRTC

    WebSocketEventType.WEBRTC_CONFIGURATION_REQUEST:
        WebRTCConfigurationRequest,

    WebSocketEventType.WEBRTC_OFFER:
        WebRTCOfferRequest,

    WebSocketEventType.WEBRTC_ANSWER:
        WebRTCAnswerRequest,

    WebSocketEventType.WEBRTC_ICE_CANDIDATE:
        WebRTCICECandidateRequest,

    WebSocketEventType.WEBRTC_READY:
        WebRTCReadyRequest,

    WebSocketEventType.WEBRTC_HANGUP:
        WebRTCHangupRequest,

    WebSocketEventType.WEBRTC_CONNECTION_STATE:
        WebRTCConnectionStateRequest,

    # Media Controls

    WebSocketEventType.MEDIA_MICROPHONE_UPDATE:
        WebRTCMicrophoneUpdateRequest,

    WebSocketEventType.MEDIA_CAMERA_UPDATE:
        WebRTCCameraUpdateRequest,

    WebSocketEventType.MEDIA_SCREEN_SHARE_START:
        WebRTCScreenShareStartRequest,

    WebSocketEventType.MEDIA_SCREEN_SHARE_STOP:
        WebRTCScreenShareStopRequest,

}


# ==========================================
# Validate Incoming Event Payload
# ==========================================

OUTGOING_COLLABORATION_PAYLOAD_SCHEMAS: dict[
    WebSocketEventType, type[BaseModel]
] = {
    WebSocketEventType.CODE_SYNC_RESPONSE: CodeSyncResponse,
    WebSocketEventType.CODE_SYNC_CHUNK: CodeSyncChunk,
    WebSocketEventType.CODE_UPDATE: CodeUpdateResponse,
    WebSocketEventType.CODE_UPDATE_ACK: CodeUpdateAcknowledgement,
    WebSocketEventType.CODE_CURSOR_UPDATE: CodeCursorUpdateResponse,
    WebSocketEventType.CODE_PRESENCE: CollaborationPresenceResponse,
    WebSocketEventType.CODE_ERROR: CollaborationErrorResponse,
}


# Persistent chat wire schemas. Legacy payload classes above are retained
# temporarily for existing imports; they are not valid outgoing wire payloads.
OUTGOING_CHAT_PAYLOAD_SCHEMAS: dict[WebSocketEventType, type[BaseModel]] = {
    WebSocketEventType.CHAT_MESSAGE_RECEIVED: ChatMessageResponse,
    WebSocketEventType.CHAT_MESSAGE_ACK: ChatMessageAcknowledgement,
    WebSocketEventType.CHAT_TYPING_START: ChatTypingResponse,
    WebSocketEventType.CHAT_TYPING_STOP: ChatTypingResponse,
    WebSocketEventType.CHAT_TYPING_STATE: ChatTypingStateResponse,
    WebSocketEventType.CHAT_SYSTEM_MESSAGE: ChatMessageResponse,
    WebSocketEventType.CHAT_ERROR: ChatErrorResponse,
}


OUTGOING_WEBRTC_PAYLOAD_SCHEMAS: dict[WebSocketEventType, type[BaseModel]] = {
    WebSocketEventType.WEBRTC_CONFIGURATION: WebRTCConfigurationResponse,
    WebSocketEventType.WEBRTC_OFFER: WebRTCOfferRequest,
    WebSocketEventType.WEBRTC_ANSWER: WebRTCAnswerRequest,
    WebSocketEventType.WEBRTC_ICE_CANDIDATE: WebRTCICECandidateRequest,
    WebSocketEventType.WEBRTC_CALL_STATE: WebRTCCallStateResponse,
    WebSocketEventType.WEBRTC_MEDIA_STATE: WebRTCMediaStateResponse,
    WebSocketEventType.WEBRTC_ERROR: WebRTCErrorResponse,
}


def validate_event_payload(
    message: WebSocketIncomingMessage,
) -> BaseModel:

    if message.type not in CLIENT_ALLOWED_EVENTS:
        raise ValueError("This event cannot be sent by clients.")

    schema = INCOMING_PAYLOAD_SCHEMAS.get(
        message.type,
    )

    if schema is None:

        raise ValueError(
            "Unsupported WebSocket event type."
        )

    return schema.model_validate(
        message.payload,
    )


# ==========================================
# Parse Incoming WebSocket Message
# ==========================================

def parse_incoming_message(
    raw_message: str,
) -> tuple[
    WebSocketIncomingMessage,
    BaseModel,
]:

    message = (
        WebSocketIncomingMessage.model_validate_json(
            raw_message,
        )
    )

    payload = validate_event_payload(
        message,
    )

    return message, payload


# ==========================================
# Create Outgoing WebSocket Message
# ==========================================

def create_outgoing_message(
    event_type: WebSocketEventType,
    *,
    payload: BaseModel | dict[str, Any] | None = None,
    session_id: UUID | None = None,
    sender_id: UUID | None = None,
    request_id: UUID | None = None,
) -> WebSocketOutgoingMessage:

    if isinstance(payload, AuthenticationPayload):

        raise ValueError(
            "Authentication credentials cannot be "
            "included in outgoing messages."
        )

    if isinstance(payload, BaseModel):

        payload_data = payload.model_dump(
            mode="json",
        )

    elif payload is None:

        payload_data = {}

    else:

        payload_data = payload

    if event_type in DISABLED_EVENTS:
        raise ValueError("This event is disabled.")

    if event_type in CODE_ALL_EVENTS:
        if event_type not in CODE_SERVER_EVENTS:
            raise ValueError("This collaboration event is not server-sendable.")

        schema = OUTGOING_COLLABORATION_PAYLOAD_SCHEMAS[event_type]
        validated = schema.model_validate(payload_data)
        payload_data = validated.model_dump(mode="json")

        payload_session_id = getattr(validated, "session_id", None)
        if payload_session_id is not None and payload_session_id != session_id:
            raise ValueError("Collaboration payload session mismatch.")

        actor_id = getattr(validated, "actor_id", None)
        user_id = getattr(validated, "user_id", None)
        if sender_id is not None:
            if actor_id is not None and actor_id != sender_id:
                raise ValueError("Collaboration actor mismatch.")
            if user_id is not None and user_id != sender_id:
                raise ValueError("Collaboration participant mismatch.")

    if event_type in CHAT_ALL_EVENTS:
        if event_type not in CHAT_SERVER_EVENTS:
            raise ValueError("This chat event is not server-sendable.")

        schema = OUTGOING_CHAT_PAYLOAD_SCHEMAS[event_type]
        validated = schema.model_validate(payload_data)
        payload_session_id = getattr(validated, "session_id", None)
        if payload_session_id is not None and payload_session_id != session_id:
            raise ValueError("Chat payload session mismatch.")

        if isinstance(validated, ChatMessageResponse):
            if event_type == WebSocketEventType.CHAT_SYSTEM_MESSAGE:
                if (validated.source != ChatMessageSource.SERVER
                    or validated.message_type != PersistentChatMessageType.SYSTEM
                    or sender_id is not None):
                    raise ValueError("Invalid system message envelope.")
            elif (validated.source != ChatMessageSource.CLIENT
                  or validated.sender_id != sender_id):
                raise ValueError("Invalid client message envelope.")

        if isinstance(validated, ChatTypingResponse):
            if validated.user_id != sender_id:
                raise ValueError("Typing participant mismatch.")
            if validated.is_typing != (event_type == WebSocketEventType.CHAT_TYPING_START):
                raise ValueError("Typing event direction mismatch.")

        if isinstance(validated, ChatTypingStateResponse):
            if any(p.session_id != session_id or not p.is_typing for p in validated.participants):
                raise ValueError("Invalid typing state participants.")

        payload_data = validated.model_dump(mode="json")

    if event_type in WEBRTC_ALL_EVENTS or event_type in MEDIA_ALL_EVENTS:
        schema = OUTGOING_WEBRTC_PAYLOAD_SCHEMAS.get(event_type)
        if schema is None:
            raise ValueError("This WebRTC event is not server-sendable.")
        if session_id is None:
            raise ValueError("WebRTC messages require a session ID.")
        validated = schema.model_validate(payload_data)
        if isinstance(validated, (WebRTCOfferRequest, WebRTCAnswerRequest, WebRTCICECandidateRequest)):
            if sender_id is None:
                raise ValueError("Forwarded signaling requires a sender ID.")
        else:
            if validated.session_id != session_id:
                raise ValueError("WebRTC payload session mismatch.")
            if sender_id is not None:
                raise ValueError("Server WebRTC snapshots and errors cannot have a sender ID.")
        payload_data = validated.model_dump(mode="json")

    return WebSocketOutgoingMessage(
        type=event_type,
        session_id=session_id,
        sender_id=sender_id,
        request_id=request_id,
        payload=payload_data,
    )