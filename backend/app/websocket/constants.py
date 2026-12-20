
from enum import Enum, IntEnum


# ==========================================
# WebSocket Protocol Configuration
# ==========================================

WEBSOCKET_PROTOCOL_VERSION = "1.0"

WEBSOCKET_AUTH_TIMEOUT_SECONDS = 10

WEBSOCKET_HEARTBEAT_INTERVAL_SECONDS = 20

WEBSOCKET_HEARTBEAT_TIMEOUT_SECONDS = 45

WEBSOCKET_PERMISSION_CHECK_INTERVAL_SECONDS = 5

WEBSOCKET_SEND_TIMEOUT_SECONDS = 5

WEBSOCKET_MAX_MESSAGE_SIZE_BYTES = 256 * 1024

WEBSOCKET_MAX_CONNECTIONS_PER_ROOM = 2

WEBSOCKET_MAX_CONNECTIONS_PER_USER_PER_ROOM = 1

WEBSOCKET_MAX_MESSAGES_PER_SECOND = 60

WEBSOCKET_MAX_MESSAGES_PER_MINUTE = 1800

WEBSOCKET_MAX_CHAT_MESSAGE_LENGTH = 4000

WEBSOCKET_MAX_CODE_SIZE_BYTES = 128 * 1024

WEBSOCKET_MAX_INVALID_MESSAGES = 5

WEBSOCKET_MAX_OUTGOING_QUEUE_SIZE = 128


# ==========================================
# WebSocket Connection States
# ==========================================

class ConnectionState(str, Enum):

    CONNECTING = "connecting"

    AUTHENTICATING = "authenticating"

    AUTHENTICATED = "authenticated"

    CONNECTED = "connected"

    DISCONNECTING = "disconnecting"

    DISCONNECTED = "disconnected"


# ==========================================
# WebSocket Room States
# ==========================================

class RoomState(str, Enum):

    WAITING = "waiting"

    ACTIVE = "active"

    CLOSED = "closed"


# ==========================================
# WebSocket Participant Roles
# ==========================================

class ParticipantRole(str, Enum):

    MENTOR = "mentor"

    STUDENT = "student"


# ==========================================
# WebSocket Event Types
# ==========================================

class WebSocketEventType(str, Enum):

    # Authentication Events

    AUTHENTICATE = "auth.authenticate"

    AUTH_SUCCESS = "auth.success"

    AUTH_ERROR = "auth.error"

    # Connection Events

    CONNECTED = "connection.connected"

    DISCONNECTED = "connection.disconnected"

    CONNECTION_REPLACED = "connection.replaced"

    # Heartbeat Events

    PING = "heartbeat.ping"

    PONG = "heartbeat.pong"

    # Room Events

    ROOM_JOINED = "room.joined"

    ROOM_STATE = "room.state"

    ROOM_CLOSED = "room.closed"

    # Participant Presence Events

    PARTICIPANT_JOINED = "participant.joined"

    PARTICIPANT_LEFT = "participant.left"

    PARTICIPANT_ONLINE = "participant.online"

    PARTICIPANT_OFFLINE = "participant.offline"

    PRESENCE_UPDATE = "presence.update"

    # Session Lifecycle Events

    SESSION_WAITING = "session.waiting"

    SESSION_STARTED = "session.started"

    SESSION_COMPLETED = "session.completed"

    SESSION_CANCELLED = "session.cancelled"

    SESSION_EXPIRED = "session.expired"

    SESSION_STATUS_CHANGED = "session.status_changed"

    SESSION_TIME_WARNING = "session.time_warning"

    PERMISSIONS_UPDATED = "session.permissions_updated"

    # ======================================
    # Collaborative Code Editor Events
    # ======================================

    # Document Synchronization

    CODE_SYNC_REQUEST = "code.sync_request"

    CODE_SYNC_RESPONSE = "code.sync_response"

    CODE_SYNC_CHUNK = "code.sync_chunk"

    # CRDT Document Updates

    CODE_UPDATE = "code.update"

    CODE_UPDATE_ACK = "code.update_ack"

    # Live Cursor and Selection

    CODE_CURSOR_UPDATE = "code.cursor_update"

    # Participant Awareness

    CODE_AWARENESS_UPDATE = "code.awareness_update"

    CODE_PRESENCE = "code.presence"

    # Collaboration Errors

    CODE_ERROR = "code.error"

    # ======================================
    # Chat Events
    # ======================================

    CHAT_MESSAGE_SEND = "chat.message_send"

    CHAT_MESSAGE_RECEIVED = "chat.message_received"

    CHAT_TYPING_START = "chat.typing_start"

    CHAT_TYPING_STOP = "chat.typing_stop"

    CHAT_SYSTEM_MESSAGE = "chat.system_message"

    CHAT_MESSAGE_ACK = "chat.message_ack"
    CHAT_TYPING_STATE = "chat.typing_state"
    CHAT_ERROR = "chat.error"

    # WebRTC Signaling Events

    WEBRTC_OFFER = "webrtc.offer"

    WEBRTC_ANSWER = "webrtc.answer"

    WEBRTC_ICE_CANDIDATE = "webrtc.ice_candidate"

    WEBRTC_CONFIGURATION_REQUEST = "webrtc.configuration_request"

    WEBRTC_CONFIGURATION = "webrtc.configuration"

    WEBRTC_READY = "webrtc.ready"

    WEBRTC_HANGUP = "webrtc.hangup"

    WEBRTC_ICE_RESTART = "webrtc.ice_restart"
    WEBRTC_CONNECTION_STATE = "webrtc.connection_state"
    WEBRTC_CALL_STATE = "webrtc.call_state"
    WEBRTC_MEDIA_STATE = "webrtc.media_state"
    WEBRTC_ERROR = "webrtc.error"

    # Media State Events

    MEDIA_MICROPHONE_UPDATE = "media.microphone_update"

    MEDIA_CAMERA_UPDATE = "media.camera_update"

    MEDIA_SCREEN_SHARE_START = "media.screen_share_start"

    MEDIA_SCREEN_SHARE_STOP = "media.screen_share_stop"

    # General Events

    ACKNOWLEDGEMENT = "acknowledgement"

    ERROR = "error"


# ==========================================
# WebSocket Close Codes
# ==========================================

class WebSocketCloseCode(IntEnum):

    # Standard WebSocket Close Codes

    NORMAL_CLOSURE = 1000

    GOING_AWAY = 1001

    PROTOCOL_ERROR = 1002

    UNSUPPORTED_DATA = 1003

    INVALID_PAYLOAD = 1007

    POLICY_VIOLATION = 1008

    MESSAGE_TOO_BIG = 1009

    INTERNAL_ERROR = 1011

    SERVICE_RESTART = 1012

    TRY_AGAIN_LATER = 1013

    # Application-Specific Close Codes

    AUTHENTICATION_REQUIRED = 4401

    AUTHENTICATION_TIMEOUT = 4402

    FORBIDDEN = 4403

    SESSION_NOT_FOUND = 4404

    SESSION_NOT_AVAILABLE = 4405

    SESSION_ENDED = 4406

    SESSION_CANCELLED = 4407

    SESSION_EXPIRED = 4408

    CONNECTION_REPLACED = 4409

    ROOM_FULL = 4410

    HEARTBEAT_TIMEOUT = 4411

    RATE_LIMIT_EXCEEDED = 4429


# ==========================================
# WebSocket Error Codes
# ==========================================

class WebSocketErrorCode(str, Enum):

    AUTHENTICATION_REQUIRED = "authentication_required"

    AUTHENTICATION_FAILED = "authentication_failed"

    AUTHENTICATION_TIMEOUT = "authentication_timeout"

    TOKEN_EXPIRED = "token_expired"

    INVALID_TOKEN = "invalid_token"

    FORBIDDEN = "forbidden"

    INVALID_ORIGIN = "invalid_origin"

    SESSION_NOT_FOUND = "session_not_found"

    SESSION_NOT_AVAILABLE = "session_not_available"

    SESSION_ENDED = "session_ended"

    INVALID_MESSAGE = "invalid_message"

    INVALID_EVENT_TYPE = "invalid_event_type"

    INVALID_PAYLOAD = "invalid_payload"

    UNSUPPORTED_EVENT = "unsupported_event"

    MESSAGE_TOO_LARGE = "message_too_large"

    RATE_LIMIT_EXCEEDED = "rate_limit_exceeded"

    ROOM_FULL = "room_full"

    PARTICIPANT_NOT_CONNECTED = "participant_not_connected"

    CAPABILITY_NOT_ALLOWED = "capability_not_allowed"

    SERVICE_UNAVAILABLE = "service_unavailable"

    INTERNAL_ERROR = "internal_error"


# ==========================================
# WebSocket Session Capabilities
# ==========================================

class WebSocketCapability(str, Enum):

    JOIN = "join"

    CHAT = "chat"

    EDIT_CODE = "edit_code"

    VIDEO = "video"


# ==========================================
# Client Event Categories
# ==========================================

AUTHENTICATION_EVENTS = frozenset({

    WebSocketEventType.AUTHENTICATE,

})


HEARTBEAT_EVENTS = frozenset({

    WebSocketEventType.PING,

    WebSocketEventType.PONG,

})


# ==========================================
# Client Collaboration Events
#
# Only events that authenticated clients
# are permitted to submit.
# ==========================================

CODE_CLIENT_EVENTS = frozenset({

    WebSocketEventType.CODE_SYNC_REQUEST,

    WebSocketEventType.CODE_UPDATE,

    WebSocketEventType.CODE_CURSOR_UPDATE,

})


# ==========================================
# Restricted Collaboration Events
#
# Raw Yjs awareness is disabled until
# client ID ownership validation exists.
# ==========================================

CODE_RESTRICTED_EVENTS = frozenset({

    WebSocketEventType.CODE_AWARENESS_UPDATE,

})


# ==========================================
# Server-Only Collaboration Events
#
# These events must never be accepted
# as incoming client messages.
# ==========================================

CODE_SERVER_ONLY_EVENTS = frozenset({

    WebSocketEventType.CODE_SYNC_RESPONSE,

    WebSocketEventType.CODE_SYNC_CHUNK,

    WebSocketEventType.CODE_UPDATE_ACK,

    WebSocketEventType.CODE_PRESENCE,

    WebSocketEventType.CODE_ERROR,

})


# ==========================================
# Server Collaboration Events
#
# Includes events that can be generated
# by the backend and sent to clients.
# ==========================================

CODE_SERVER_EVENTS = frozenset(

    CODE_SERVER_ONLY_EVENTS

    | {

        WebSocketEventType.CODE_UPDATE,

        WebSocketEventType.CODE_CURSOR_UPDATE,

    }

)


# ==========================================
# All Collaboration Protocol Events
# ==========================================

CODE_ALL_EVENTS = frozenset(

    CODE_CLIENT_EVENTS

    | CODE_SERVER_EVENTS

    | CODE_RESTRICTED_EVENTS

)


# ==========================================
# Client Code Events
#
# Preserve the existing CODE_EVENTS name
# for WebSocket permissions and dispatch.
# ==========================================

CODE_EVENTS = CODE_CLIENT_EVENTS


# ==========================================
# Chat Client Events
# ==========================================

CHAT_CLIENT_EVENTS = frozenset({

    WebSocketEventType.CHAT_MESSAGE_SEND,

    WebSocketEventType.CHAT_TYPING_START,

    WebSocketEventType.CHAT_TYPING_STOP,

})


CHAT_SERVER_ONLY_EVENTS = frozenset({
    WebSocketEventType.CHAT_MESSAGE_RECEIVED,
    WebSocketEventType.CHAT_MESSAGE_ACK,
    WebSocketEventType.CHAT_TYPING_STATE,
    WebSocketEventType.CHAT_SYSTEM_MESSAGE,
    WebSocketEventType.CHAT_ERROR,
})

CHAT_SERVER_EVENTS = CHAT_SERVER_ONLY_EVENTS | frozenset({
    WebSocketEventType.CHAT_TYPING_START,
    WebSocketEventType.CHAT_TYPING_STOP,
})
CHAT_ALL_EVENTS = CHAT_CLIENT_EVENTS | CHAT_SERVER_EVENTS
CHAT_EVENTS = CHAT_CLIENT_EVENTS


# ==========================================
# WebRTC Client Events
# ==========================================

WEBRTC_CLIENT_EVENTS = frozenset({

    WebSocketEventType.WEBRTC_OFFER,

    WebSocketEventType.WEBRTC_ANSWER,

    WebSocketEventType.WEBRTC_ICE_CANDIDATE,

    WebSocketEventType.WEBRTC_CONFIGURATION_REQUEST,

    WebSocketEventType.WEBRTC_READY,

    WebSocketEventType.WEBRTC_HANGUP,
    WebSocketEventType.WEBRTC_ICE_RESTART,
    WebSocketEventType.WEBRTC_CONNECTION_STATE,

})


WEBRTC_SERVER_ONLY_EVENTS = frozenset({
    WebSocketEventType.WEBRTC_CONFIGURATION,
    WebSocketEventType.WEBRTC_CALL_STATE,
    WebSocketEventType.WEBRTC_MEDIA_STATE,
    WebSocketEventType.WEBRTC_ERROR,
})

WEBRTC_SERVER_EVENTS = WEBRTC_SERVER_ONLY_EVENTS | frozenset({
    WebSocketEventType.WEBRTC_OFFER,
    WebSocketEventType.WEBRTC_ANSWER,
    WebSocketEventType.WEBRTC_ICE_CANDIDATE,
})
WEBRTC_ALL_EVENTS = WEBRTC_CLIENT_EVENTS | WEBRTC_SERVER_EVENTS
WEBRTC_PENDING_EVENTS = frozenset({
    WebSocketEventType.WEBRTC_ICE_RESTART,
})
WEBRTC_EVENTS = WEBRTC_CLIENT_EVENTS - WEBRTC_PENDING_EVENTS


# ==========================================
# Media Client Events
# ==========================================

MEDIA_CLIENT_EVENTS = frozenset({

    WebSocketEventType.MEDIA_MICROPHONE_UPDATE,

    WebSocketEventType.MEDIA_CAMERA_UPDATE,

    WebSocketEventType.MEDIA_SCREEN_SHARE_START,

    WebSocketEventType.MEDIA_SCREEN_SHARE_STOP,

})


MEDIA_SERVER_EVENTS = frozenset()
MEDIA_ALL_EVENTS = MEDIA_CLIENT_EVENTS | MEDIA_SERVER_EVENTS
MEDIA_EVENTS = MEDIA_CLIENT_EVENTS


# ==========================================
# Allowed Client Events
# ==========================================

CLIENT_ALLOWED_EVENTS = frozenset(

    AUTHENTICATION_EVENTS

    | HEARTBEAT_EVENTS

    | CODE_CLIENT_EVENTS

    | CHAT_EVENTS

    | WEBRTC_EVENTS

    | MEDIA_EVENTS

)


# ==========================================
# Allowed Events Before Authentication
# ==========================================

UNAUTHENTICATED_ALLOWED_EVENTS = frozenset({

    WebSocketEventType.AUTHENTICATE,

})


# ==========================================
# Allowed Waiting Room Events
# ==========================================

WAITING_ROOM_ALLOWED_EVENTS = frozenset({

    WebSocketEventType.PING,

    WebSocketEventType.PONG,

})


# ==========================================
# Allowed Active Session Events
# ==========================================

ACTIVE_SESSION_ALLOWED_EVENTS = frozenset(

    HEARTBEAT_EVENTS

    | CODE_CLIENT_EVENTS

    | CHAT_EVENTS

    | WEBRTC_EVENTS

    | MEDIA_EVENTS

)


# ==========================================
# Disabled Protocol Events
# ==========================================

DISABLED_EVENTS = frozenset(

    CODE_RESTRICTED_EVENTS | WEBRTC_PENDING_EVENTS

)


# ==========================================
# Server-Only Events
#
# Disabled events are not classified as
# server-only because neither direction
# is currently supported.
# ==========================================

SERVER_ONLY_EVENTS = frozenset(

    set(WebSocketEventType)

    - CLIENT_ALLOWED_EVENTS

    - DISABLED_EVENTS

)


# ==========================================
# Rejected Client Events
#
# Includes server-only and disabled events.
# ==========================================

REJECTED_CLIENT_EVENTS = frozenset(

    SERVER_ONLY_EVENTS

    | DISABLED_EVENTS

)


# ==========================================
# Event Capability Mapping
# ==========================================

EVENT_CAPABILITY_MAP = {

    **{

        event: WebSocketCapability.EDIT_CODE

        for event in CODE_CLIENT_EVENTS

    },

    **{

        event: WebSocketCapability.CHAT

        for event in CHAT_EVENTS

    },

    **{

        event: WebSocketCapability.VIDEO

        for event in WEBRTC_EVENTS

    },

    **{

        event: WebSocketCapability.VIDEO

        for event in MEDIA_EVENTS

    },

}


# ==========================================
# Session Time Warning Thresholds
# ==========================================

SESSION_TIME_WARNING_THRESHOLDS = (

    300,  # 5 minutes remaining

    60,   # 1 minute remaining

    10,   # 10 seconds remaining

)