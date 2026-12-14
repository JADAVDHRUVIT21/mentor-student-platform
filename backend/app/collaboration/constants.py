
from enum import Enum
from types import MappingProxyType

from app.models.session import ProgrammingLanguage

from app.websocket.constants import (
    WEBSOCKET_MAX_CODE_SIZE_BYTES,
    WEBSOCKET_MAX_MESSAGE_SIZE_BYTES,
)


# ==========================================
# Collaborative Editor Protocol
# ==========================================

COLLABORATION_PROTOCOL_VERSION = "1.0"

COLLABORATION_DOCUMENT_VERSION = 1

COLLABORATION_CRDT_ENGINE = "yjs"

COLLABORATION_UPDATE_FORMAT = "yjs-v1"

COLLABORATION_DOCUMENT_ROOT = "code"


# ==========================================
# Supported Programming Languages
# ==========================================

SUPPORTED_PROGRAMMING_LANGUAGES = frozenset({
    ProgrammingLanguage.PYTHON,
    ProgrammingLanguage.JAVASCRIPT,
})

DEFAULT_PROGRAMMING_LANGUAGE = (
    ProgrammingLanguage.PYTHON
)


# ==========================================
# Programming Language Configuration
# ==========================================

LANGUAGE_FILE_NAMES = MappingProxyType({
    ProgrammingLanguage.PYTHON: "main.py",
    ProgrammingLanguage.JAVASCRIPT: "main.js",
})

LANGUAGE_FILE_EXTENSIONS = MappingProxyType({
    ProgrammingLanguage.PYTHON: ".py",
    ProgrammingLanguage.JAVASCRIPT: ".js",
})

MONACO_LANGUAGE_IDS = MappingProxyType({
    ProgrammingLanguage.PYTHON: "python",
    ProgrammingLanguage.JAVASCRIPT: "javascript",
})

LANGUAGE_DISPLAY_NAMES = MappingProxyType({
    ProgrammingLanguage.PYTHON: "Python",
    ProgrammingLanguage.JAVASCRIPT: "JavaScript",
})


# ==========================================
# Default Code Templates
# ==========================================

DEFAULT_PYTHON_CODE = (
    "# Welcome to your collaborative coding session!\n"
    "# Write your Python code here.\n\n"
    'print("Hello, World!")\n'
)

DEFAULT_JAVASCRIPT_CODE = (
    "// Welcome to your collaborative coding session!\n"
    "// Write your JavaScript code here.\n\n"
    'console.log("Hello, World!");\n'
)

DEFAULT_CODE_TEMPLATES = MappingProxyType({
    ProgrammingLanguage.PYTHON: DEFAULT_PYTHON_CODE,
    ProgrammingLanguage.JAVASCRIPT: DEFAULT_JAVASCRIPT_CODE,
})


# ==========================================
# Document Configuration
# ==========================================

COLLABORATION_MAX_DOCUMENTS_PER_SESSION = 1

COLLABORATION_MAX_PARTICIPANTS = 2

COLLABORATION_MAX_FILE_NAME_LENGTH = 100

COLLABORATION_MAX_DOCUMENT_SIZE_BYTES = (
    128 * 1024
)

COLLABORATION_MAX_DOCUMENT_LINES = 10000

COLLABORATION_MAX_DOCUMENT_CHARACTERS = 100000

COLLABORATION_MAX_DOCUMENT_STATE_SIZE_BYTES = (
    2 * 1024 * 1024
)


# ==========================================
# CRDT Update Configuration
# ==========================================

COLLABORATION_MAX_UPDATE_SIZE_BYTES = min(
    128 * 1024,
    WEBSOCKET_MAX_CODE_SIZE_BYTES,
)

COLLABORATION_MAX_STATE_VECTOR_SIZE_BYTES = (
    16 * 1024
)

COLLABORATION_MAX_BASE64_UPDATE_LENGTH = (
    4 * (
        (COLLABORATION_MAX_UPDATE_SIZE_BYTES + 2)
        // 3
    )
)

COLLABORATION_MAX_WEBSOCKET_MESSAGE_SIZE_BYTES = (
    WEBSOCKET_MAX_MESSAGE_SIZE_BYTES
)

COLLABORATION_MAX_UPDATES_PER_SECOND = 30

COLLABORATION_MAX_UPDATES_PER_MINUTE = 900


# ==========================================
# Document Synchronization Configuration
# ==========================================

COLLABORATION_SYNC_TIMEOUT_SECONDS = 10

COLLABORATION_SYNC_RETRY_INTERVAL_SECONDS = 2

COLLABORATION_MAX_SYNC_RETRIES = 3

COLLABORATION_UPDATE_BATCH_SIZE = 100

COLLABORATION_MAX_SYNC_CHUNK_SIZE_BYTES = (
    64 * 1024
)


# ==========================================
# Auto Save Configuration
# ==========================================

COLLABORATION_AUTO_SAVE_ENABLED = True

COLLABORATION_AUTO_SAVE_INTERVAL_SECONDS = 5

COLLABORATION_SAVE_DEBOUNCE_SECONDS = 1

COLLABORATION_SAVE_TIMEOUT_SECONDS = 10

COLLABORATION_SAVE_RETRY_INTERVAL_SECONDS = 2

COLLABORATION_MAX_SAVE_RETRIES = 3

COLLABORATION_MAX_PENDING_UPDATES = 500

COLLABORATION_MAX_PENDING_UPDATE_BYTES = (
    8 * 1024 * 1024
)


# ==========================================
# Document Snapshot Configuration
# ==========================================

COLLABORATION_SNAPSHOT_INTERVAL_SECONDS = 60

COLLABORATION_SNAPSHOT_UPDATE_THRESHOLD = 100

COLLABORATION_MAX_SNAPSHOT_SIZE_BYTES = (
    COLLABORATION_MAX_DOCUMENT_STATE_SIZE_BYTES
)

COLLABORATION_SNAPSHOT_RETENTION_COUNT = 10

COLLABORATION_COMPACTION_BATCH_SIZE = 500


# ==========================================
# Live Cursor Configuration
# ==========================================

COLLABORATION_CURSOR_UPDATE_INTERVAL_MS = 100

COLLABORATION_MAX_CURSOR_UPDATES_PER_SECOND = 10

COLLABORATION_MAX_CURSOR_LINE = (
    COLLABORATION_MAX_DOCUMENT_LINES
)

COLLABORATION_MAX_CURSOR_COLUMN = (
    COLLABORATION_MAX_DOCUMENT_CHARACTERS + 1
)


# ==========================================
# Awareness Configuration
# ==========================================

COLLABORATION_AWARENESS_TIMEOUT_SECONDS = 30

COLLABORATION_AWARENESS_REFRESH_SECONDS = 10

COLLABORATION_MAX_AWARENESS_SIZE_BYTES = (
    4 * 1024
)

COLLABORATION_AWARENESS_CLEANUP_INTERVAL_SECONDS = 5


# ==========================================
# Participant Cursor Colors
# ==========================================

MENTOR_CURSOR_COLOR = "#8B5CF6"

STUDENT_CURSOR_COLOR = "#14B8A6"

PARTICIPANT_CURSOR_COLORS = MappingProxyType({
    "mentor": MENTOR_CURSOR_COLOR,
    "student": STUDENT_CURSOR_COLOR,
})


# ==========================================
# Document Cache Configuration
# ==========================================

COLLABORATION_MAX_CACHED_DOCUMENTS = 100

COLLABORATION_DOCUMENT_CACHE_TTL_SECONDS = 300

COLLABORATION_CACHE_CLEANUP_INTERVAL_SECONDS = 60


# ==========================================
# Document Status
# ==========================================

class DocumentStatus(str, Enum):

    ACTIVE = "active"

    LOCKED = "locked"

    ARCHIVED = "archived"


# ==========================================
# Document Synchronization Status
# ==========================================

class DocumentSyncStatus(str, Enum):

    IDLE = "idle"

    SYNCING = "syncing"

    SYNCED = "synced"

    OUT_OF_SYNC = "out_of_sync"

    FAILED = "failed"


# ==========================================
# Document Save Status
# ==========================================

class DocumentSaveStatus(str, Enum):

    SAVED = "saved"

    UNSAVED = "unsaved"

    SAVING = "saving"

    FAILED = "failed"


# ==========================================
# Document Snapshot Type
# ==========================================

class DocumentSnapshotType(str, Enum):

    INITIAL = "initial"

    AUTOMATIC = "automatic"

    MANUAL = "manual"

    RECOVERY = "recovery"

    FINAL = "final"


# ==========================================
# Document Update Source
# ==========================================

class DocumentUpdateSource(str, Enum):

    CLIENT = "client"

    SERVER = "server"

    RECOVERY = "recovery"


# ==========================================
# Collaboration Error Codes
# ==========================================

class CollaborationErrorCode(str, Enum):

    DOCUMENT_NOT_FOUND = "document_not_found"

    DOCUMENT_ALREADY_EXISTS = "document_already_exists"

    DOCUMENT_LOCKED = "document_locked"

    DOCUMENT_ARCHIVED = "document_archived"

    DOCUMENT_TOO_LARGE = "document_too_large"

    INVALID_DOCUMENT = "invalid_document"

    INVALID_UPDATE = "invalid_update"

    UPDATE_TOO_LARGE = "update_too_large"

    INVALID_STATE_VECTOR = "invalid_state_vector"

    INVALID_CURSOR = "invalid_cursor"

    INVALID_AWARENESS = "invalid_awareness"

    UNSUPPORTED_LANGUAGE = "unsupported_language"

    UNSUPPORTED_UPDATE_FORMAT = (
        "unsupported_update_format"
    )

    PERMISSION_DENIED = "permission_denied"

    SESSION_NOT_ACTIVE = "session_not_active"

    SESSION_ENDED = "session_ended"

    SYNC_FAILED = "sync_failed"

    SYNC_TIMEOUT = "sync_timeout"

    SAVE_FAILED = "save_failed"

    SAVE_TIMEOUT = "save_timeout"

    RECOVERY_FAILED = "recovery_failed"

    RATE_LIMIT_EXCEEDED = "rate_limit_exceeded"

    CACHE_CAPACITY_EXCEEDED = (
        "cache_capacity_exceeded"
    )

    SERVICE_UNAVAILABLE = "service_unavailable"

    INTERNAL_ERROR = "internal_error"