
from enum import Enum


# ==========================================
# Chat Protocol Configuration
# ==========================================

CHAT_PROTOCOL_VERSION = "1.0"

CHAT_ENABLED = True

CHAT_MAX_PARTICIPANTS = 2


# ==========================================
# Text Message Configuration
# ==========================================

CHAT_MIN_MESSAGE_LENGTH = 1

CHAT_MAX_MESSAGE_LENGTH = 5000

CHAT_MAX_MESSAGE_SIZE_BYTES = 20 * 1024

CHAT_ALLOW_EMPTY_MESSAGES = False


# ==========================================
# Code Snippet Configuration
# ==========================================

CHAT_CODE_SNIPPETS_ENABLED = True

CHAT_MAX_CODE_LENGTH = 20000

CHAT_MAX_CODE_SIZE_BYTES = 80 * 1024

CHAT_MAX_CODE_LINES = 1000

CHAT_SUPPORTED_LANGUAGES = frozenset({
    "python",
    "javascript",
})

CHAT_DEFAULT_CODE_LANGUAGE = "python"


# ==========================================
# Message Rate Limiting
# ==========================================

CHAT_MAX_MESSAGES_PER_SECOND = 5

CHAT_MAX_MESSAGES_PER_MINUTE = 60

CHAT_RATE_LIMIT_WINDOW_SECONDS = 60


# ==========================================
# Message Delivery Configuration
# ==========================================

CHAT_DELIVERY_TIMEOUT_SECONDS = 5

CHAT_PERSISTENCE_TIMEOUT_SECONDS = 10

CHAT_MAX_DELIVERY_RETRIES = 3

CHAT_DELIVERY_RETRY_INTERVAL_SECONDS = 2

CHAT_PERSIST_BEFORE_BROADCAST = True

CHAT_ALLOW_OFFLINE_RECIPIENT = True

CHAT_DUPLICATE_PREVENTION_ENABLED = True


# ==========================================
# Typing Indicator Configuration
# ==========================================

CHAT_TYPING_INDICATORS_ENABLED = True

CHAT_TYPING_TIMEOUT_SECONDS = 5

CHAT_TYPING_REFRESH_SECONDS = 2

CHAT_TYPING_DEBOUNCE_MS = 300

CHAT_MAX_TYPING_EVENTS_PER_SECOND = 5

CHAT_TYPING_CLEANUP_INTERVAL_SECONDS = 1


# ==========================================
# Message History Configuration
# ==========================================

CHAT_HISTORY_ENABLED = True

CHAT_DEFAULT_PAGE_SIZE = 50

CHAT_MIN_PAGE_SIZE = 1

CHAT_MAX_PAGE_SIZE = 100

CHAT_MAX_SYNC_MESSAGES = 100

CHAT_HISTORY_TIMEOUT_SECONDS = 10

CHAT_HISTORY_AFTER_SESSION_ENABLED = True


# ==========================================
# System Message Configuration
# ==========================================

CHAT_SYSTEM_MESSAGES_ENABLED = True

CHAT_MAX_SYSTEM_MESSAGE_LENGTH = 1000

CHAT_SYSTEM_SENDER_NAME = "System"


# ==========================================
# Message Retention Configuration
# ==========================================

CHAT_PERSIST_MESSAGES = True

CHAT_AUTO_DELETE_ENABLED = False

CHAT_MESSAGE_EDITING_ENABLED = False

CHAT_MESSAGE_DELETION_ENABLED = False

CHAT_ATTACHMENTS_ENABLED = False

CHAT_REACTIONS_ENABLED = False

CHAT_READ_RECEIPTS_ENABLED = False


# ==========================================
# Chat Participant Colors
# ==========================================

CHAT_MENTOR_COLOR = "#8B5CF6"

CHAT_STUDENT_COLOR = "#14B8A6"

CHAT_SYSTEM_COLOR = "#6B7280"


# ==========================================
# Chat Message Types
# ==========================================

class ChatMessageType(str, Enum):

    TEXT = "text"

    CODE = "code"

    SYSTEM = "system"


# ==========================================
# Chat Message Sources
# ==========================================

class ChatMessageSource(str, Enum):

    CLIENT = "client"

    SERVER = "server"


# ==========================================
# Chat Programming Languages
# ==========================================

class ChatProgrammingLanguage(str, Enum):

    PYTHON = "python"

    JAVASCRIPT = "javascript"


# ==========================================
# Chat Message Delivery Status
# ==========================================

class ChatDeliveryStatus(str, Enum):

    PENDING = "pending"

    PERSISTED = "persisted"

    QUEUED = "queued"

    FAILED = "failed"


# ==========================================
# Chat Typing Status
# ==========================================

class ChatTypingStatus(str, Enum):

    STARTED = "started"

    STOPPED = "stopped"


# ==========================================
# Chat System Event Types
# ==========================================

class ChatSystemEventType(str, Enum):

    SESSION_STARTED = "session_started"

    SESSION_COMPLETED = "session_completed"

    SESSION_CANCELLED = "session_cancelled"

    SESSION_EXPIRED = "session_expired"

    PARTICIPANT_JOINED = "participant_joined"

    PARTICIPANT_LEFT = "participant_left"

    SESSION_TIME_WARNING = "session_time_warning"


# ==========================================
# Chat Error Codes
# ==========================================

class ChatErrorCode(str, Enum):

    CHAT_DISABLED = "chat_disabled"

    MESSAGE_NOT_FOUND = "message_not_found"

    INVALID_MESSAGE = "invalid_message"

    INVALID_MESSAGE_TYPE = "invalid_message_type"

    EMPTY_MESSAGE = "empty_message"

    MESSAGE_TOO_LARGE = "message_too_large"

    INVALID_CODE_SNIPPET = "invalid_code_snippet"

    CODE_SNIPPET_TOO_LARGE = "code_snippet_too_large"

    UNSUPPORTED_LANGUAGE = "unsupported_language"

    DUPLICATE_MESSAGE_CONFLICT = "duplicate_message_conflict"

    SESSION_NOT_FOUND = "session_not_found"

    SESSION_NOT_ACTIVE = "session_not_active"

    SESSION_ENDED = "session_ended"

    PERMISSION_DENIED = "permission_denied"

    RATE_LIMIT_EXCEEDED = "rate_limit_exceeded"

    INVALID_TYPING_EVENT = "invalid_typing_event"

    INVALID_PAGINATION = "invalid_pagination"

    INVALID_SYSTEM_EVENT = "invalid_system_event"

    PERSISTENCE_FAILED = "persistence_failed"

    PERSISTENCE_TIMEOUT = "persistence_timeout"

    DELIVERY_FAILED = "delivery_failed"

    DELIVERY_TIMEOUT = "delivery_timeout"

    HISTORY_FAILED = "history_failed"

    HISTORY_TIMEOUT = "history_timeout"

    SERVICE_UNAVAILABLE = "service_unavailable"

    INTERNAL_ERROR = "internal_error"


# ==========================================
# Allowed Client Message Types
# ==========================================

CHAT_CLIENT_MESSAGE_TYPES = frozenset({
    ChatMessageType.TEXT,
    ChatMessageType.CODE,
})


# ==========================================
# Allowed Server Message Types
# ==========================================

CHAT_SERVER_MESSAGE_TYPES = frozenset({
    ChatMessageType.SYSTEM,
})


# ==========================================
# Supported Message Types
# ==========================================

CHAT_SUPPORTED_MESSAGE_TYPES = frozenset(
    CHAT_CLIENT_MESSAGE_TYPES
    | CHAT_SERVER_MESSAGE_TYPES
)
