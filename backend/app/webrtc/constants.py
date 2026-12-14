from enum import StrEnum


# ==========================================
# WebRTC Feature Configuration
# ==========================================

WEBRTC_ENABLED = True

WEBRTC_VIDEO_ENABLED = True
WEBRTC_AUDIO_ENABLED = True
WEBRTC_SCREEN_SHARING_ENABLED = True

WEBRTC_RECONNECTION_ENABLED = True
WEBRTC_ICE_RESTART_ENABLED = True
WEBRTC_MEDIA_STATE_SYNC_ENABLED = True

WEBRTC_RECORDING_ENABLED = False
WEBRTC_GROUP_CALLS_ENABLED = False


# ==========================================
# WebRTC Protocol Configuration
# ==========================================

WEBRTC_PROTOCOL_VERSION = "1.0"

WEBRTC_MAX_PARTICIPANTS = 2

WEBRTC_DEFAULT_VIDEO_ENABLED = True
WEBRTC_DEFAULT_AUDIO_ENABLED = True
WEBRTC_DEFAULT_SCREEN_SHARING = False


# ==========================================
# Signaling Configuration
# ==========================================

WEBRTC_MAX_SDP_SIZE_BYTES = 64 * 1024

WEBRTC_MAX_ICE_CANDIDATE_SIZE_BYTES = 4096

WEBRTC_MAX_ICE_CANDIDATES = 256

WEBRTC_MAX_PENDING_ICE_CANDIDATES = 100

WEBRTC_MAX_ICE_USERNAME_FRAGMENT_LENGTH = 256

WEBRTC_MAX_SDP_MID_LENGTH = 256

WEBRTC_MAX_SDP_MLINE_INDEX = 255


# ==========================================
# Connection Timeouts
# ==========================================

WEBRTC_SIGNALING_TIMEOUT_SECONDS = 10

WEBRTC_OFFER_TIMEOUT_SECONDS = 30

WEBRTC_CONNECTION_TIMEOUT_SECONDS = 30

WEBRTC_RECONNECTION_TIMEOUT_SECONDS = 30

WEBRTC_DISCONNECTION_GRACE_SECONDS = 10

WEBRTC_ICE_GATHERING_TIMEOUT_SECONDS = 15

WEBRTC_ICE_RESTART_TIMEOUT_SECONDS = 20


# ==========================================
# Reconnection Configuration
# ==========================================

WEBRTC_MAX_RECONNECTION_ATTEMPTS = 3

WEBRTC_RECONNECTION_DELAY_SECONDS = 2

WEBRTC_MAX_ICE_RESTART_ATTEMPTS = 3


# ==========================================
# Signaling Rate Limits
# ==========================================

WEBRTC_MAX_SIGNALS_PER_SECOND = 30

WEBRTC_MAX_SIGNALS_PER_MINUTE = 300

WEBRTC_MAX_OFFERS_PER_MINUTE = 10

WEBRTC_MAX_MEDIA_UPDATES_PER_SECOND = 5

WEBRTC_MAX_ICE_RESTARTS_PER_MINUTE = 3


# ==========================================
# Call State Configuration
# ==========================================

WEBRTC_STATE_CLEANUP_INTERVAL_SECONDS = 5

WEBRTC_STATE_TTL_SECONDS = 300

WEBRTC_MAX_ACTIVE_ROOMS = 1000


# ==========================================
# Default Video Configuration
# ==========================================

WEBRTC_DEFAULT_VIDEO_WIDTH = 1280

WEBRTC_DEFAULT_VIDEO_HEIGHT = 720

WEBRTC_DEFAULT_VIDEO_FRAME_RATE = 30

WEBRTC_MAX_VIDEO_WIDTH = 1920

WEBRTC_MAX_VIDEO_HEIGHT = 1080

WEBRTC_MAX_VIDEO_FRAME_RATE = 30


# ==========================================
# Default Audio Configuration
# ==========================================

WEBRTC_AUDIO_ECHO_CANCELLATION = True

WEBRTC_AUDIO_NOISE_SUPPRESSION = True

WEBRTC_AUDIO_AUTO_GAIN_CONTROL = True


# ==========================================
# Screen Sharing Configuration
# ==========================================

WEBRTC_MAX_SCREEN_SHARING_PARTICIPANTS = 1

WEBRTC_SCREEN_SHARE_WIDTH = 1920

WEBRTC_SCREEN_SHARE_HEIGHT = 1080

WEBRTC_SCREEN_SHARE_FRAME_RATE = 30

WEBRTC_SCREEN_SHARE_AUDIO_ENABLED = False


# ==========================================
# STUN Server Configuration
# ==========================================

WEBRTC_DEFAULT_STUN_SERVERS = (
    "stun:stun.l.google.com:19302",
    "stun:stun1.l.google.com:19302",
)

WEBRTC_TURN_ENABLED = False

WEBRTC_TURN_CREDENTIAL_TTL_SECONDS = 3600

WEBRTC_ICE_CANDIDATE_POOL_SIZE = 2


# ==========================================
# Call Status
# ==========================================

class WebRTCCallStatus(StrEnum):

    IDLE = "idle"

    CONNECTING = "connecting"

    CONNECTED = "connected"

    RECONNECTING = "reconnecting"

    DISCONNECTED = "disconnected"

    FAILED = "failed"

    ENDED = "ended"


# ==========================================
# Signaling State
# ==========================================

class WebRTCSignalingState(StrEnum):

    STABLE = "stable"

    HAVE_LOCAL_OFFER = "have-local-offer"

    HAVE_REMOTE_OFFER = "have-remote-offer"

    HAVE_LOCAL_PRANSWER = "have-local-pranswer"

    HAVE_REMOTE_PRANSWER = "have-remote-pranswer"

    CLOSED = "closed"


# ==========================================
# Peer Connection State
# ==========================================

class WebRTCPeerConnectionState(StrEnum):

    NEW = "new"

    CONNECTING = "connecting"

    CONNECTED = "connected"

    DISCONNECTED = "disconnected"

    FAILED = "failed"

    CLOSED = "closed"


# ==========================================
# ICE Connection State
# ==========================================

class WebRTCICEConnectionState(StrEnum):

    NEW = "new"

    CHECKING = "checking"

    CONNECTED = "connected"

    COMPLETED = "completed"

    DISCONNECTED = "disconnected"

    FAILED = "failed"

    CLOSED = "closed"


# ==========================================
# ICE Gathering State
# ==========================================

class WebRTCICEGatheringState(StrEnum):

    NEW = "new"

    GATHERING = "gathering"

    COMPLETE = "complete"


# ==========================================
# SDP Description Type
# ==========================================

class WebRTCSDPType(StrEnum):

    OFFER = "offer"

    ANSWER = "answer"

    PRANSWER = "pranswer"

    ROLLBACK = "rollback"


WEBRTC_SUPPORTED_SDP_TYPES = frozenset({
    WebRTCSDPType.OFFER,
    WebRTCSDPType.ANSWER,
})


# ==========================================
# Media Type
# ==========================================

class WebRTCMediaType(StrEnum):

    AUDIO = "audio"

    VIDEO = "video"

    SCREEN = "screen"


# ==========================================
# ICE Transport Policy
# ==========================================

class WebRTCICETransportPolicy(StrEnum):

    ALL = "all"

    RELAY = "relay"


# ==========================================
# Call End Reason
# ==========================================

class WebRTCCallEndReason(StrEnum):

    PARTICIPANT_LEFT = "participant_left"

    PARTICIPANT_ENDED = "participant_ended"

    SESSION_COMPLETED = "session_completed"

    SESSION_CANCELLED = "session_cancelled"

    SESSION_EXPIRED = "session_expired"

    SESSION_REJECTED = "session_rejected"

    CONNECTION_FAILED = "connection_failed"

    CONNECTION_TIMEOUT = "connection_timeout"

    PERMISSION_REVOKED = "permission_revoked"

    SERVER_SHUTDOWN = "server_shutdown"

    INTERNAL_ERROR = "internal_error"


# ==========================================
# WebRTC Error Codes
# ==========================================

class WebRTCErrorCode(StrEnum):

    WEBRTC_DISABLED = "WEBRTC_DISABLED"

    VIDEO_DISABLED = "VIDEO_DISABLED"

    AUDIO_DISABLED = "AUDIO_DISABLED"

    SCREEN_SHARING_DISABLED = "SCREEN_SHARING_DISABLED"

    SESSION_NOT_FOUND = "SESSION_NOT_FOUND"

    SESSION_NOT_ACTIVE = "SESSION_NOT_ACTIVE"

    SESSION_ENDED = "SESSION_ENDED"

    PERMISSION_DENIED = "PERMISSION_DENIED"

    PARTICIPANT_NOT_FOUND = "PARTICIPANT_NOT_FOUND"

    PARTICIPANT_NOT_CONNECTED = "PARTICIPANT_NOT_CONNECTED"

    CONNECTION_REPLACED = "CONNECTION_REPLACED"

    CALL_NOT_FOUND = "CALL_NOT_FOUND"

    CALL_ALREADY_ACTIVE = "CALL_ALREADY_ACTIVE"

    CALL_ENDED = "CALL_ENDED"

    INVALID_CALL_STATE = "INVALID_CALL_STATE"

    INVALID_SIGNALING_STATE = "INVALID_SIGNALING_STATE"

    INVALID_SIGNAL = "INVALID_SIGNAL"

    INVALID_SDP = "INVALID_SDP"

    SDP_TOO_LARGE = "SDP_TOO_LARGE"

    INVALID_OFFER = "INVALID_OFFER"

    INVALID_ANSWER = "INVALID_ANSWER"

    OFFER_CONFLICT = "OFFER_CONFLICT"

    OFFER_TIMEOUT = "OFFER_TIMEOUT"

    INVALID_ICE_CANDIDATE = "INVALID_ICE_CANDIDATE"

    ICE_CANDIDATE_TOO_LARGE = "ICE_CANDIDATE_TOO_LARGE"

    ICE_CANDIDATE_LIMIT_EXCEEDED = (
        "ICE_CANDIDATE_LIMIT_EXCEEDED"
    )

    ICE_RESTART_FAILED = "ICE_RESTART_FAILED"

    ICE_RESTART_LIMIT_EXCEEDED = (
        "ICE_RESTART_LIMIT_EXCEEDED"
    )

    INVALID_MEDIA_STATE = "INVALID_MEDIA_STATE"

    SCREEN_SHARING_CONFLICT = "SCREEN_SHARING_CONFLICT"

    CONNECTION_FAILED = "CONNECTION_FAILED"

    CONNECTION_TIMEOUT = "CONNECTION_TIMEOUT"

    RECONNECTION_FAILED = "RECONNECTION_FAILED"

    RECONNECTION_LIMIT_EXCEEDED = (
        "RECONNECTION_LIMIT_EXCEEDED"
    )

    SIGNALING_FAILED = "SIGNALING_FAILED"

    SIGNALING_TIMEOUT = "SIGNALING_TIMEOUT"

    RATE_LIMIT_EXCEEDED = "RATE_LIMIT_EXCEEDED"

    ROOM_CAPACITY_EXCEEDED = "ROOM_CAPACITY_EXCEEDED"

    TURN_UNAVAILABLE = "TURN_UNAVAILABLE"

    SERVICE_UNAVAILABLE = "SERVICE_UNAVAILABLE"

    INTERNAL_ERROR = "INTERNAL_ERROR"