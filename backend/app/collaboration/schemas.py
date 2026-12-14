
import base64
import binascii

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

from app.models.session import ProgrammingLanguage

from app.collaboration.constants import (
    DocumentStatus,
    DocumentSyncStatus,
    DocumentSaveStatus,
    DocumentSnapshotType,
    DocumentUpdateSource,
    CollaborationErrorCode,
    COLLABORATION_DOCUMENT_VERSION,
    COLLABORATION_UPDATE_FORMAT,
    COLLABORATION_MAX_DOCUMENT_SIZE_BYTES,
    COLLABORATION_MAX_DOCUMENT_CHARACTERS,
    COLLABORATION_MAX_DOCUMENT_LINES,
    COLLABORATION_MAX_DOCUMENT_STATE_SIZE_BYTES,
    COLLABORATION_MAX_FILE_NAME_LENGTH,
    COLLABORATION_MAX_UPDATE_SIZE_BYTES,
    COLLABORATION_MAX_BASE64_UPDATE_LENGTH,
    COLLABORATION_MAX_STATE_VECTOR_SIZE_BYTES,
    COLLABORATION_MAX_SYNC_CHUNK_SIZE_BYTES,
    COLLABORATION_MAX_AWARENESS_SIZE_BYTES,
    COLLABORATION_MAX_CURSOR_LINE,
    COLLABORATION_MAX_CURSOR_COLUMN,
)


# ==========================================
# Shared Types
# ==========================================

ParticipantRole = Literal["mentor", "student"]

UpdateFormat = Literal["yjs-v1"]

Checksum = Annotated[
    str,
    StringConstraints(
        min_length=64,
        max_length=64,
        pattern=r"^[0-9a-f]{64}$",
    ),
]

CursorColor = Annotated[
    str,
    StringConstraints(
        pattern=r"^#[0-9A-Fa-f]{6}$",
    ),
]


# ==========================================
# Base64 Validation Utilities
# ==========================================

def get_max_base64_length(
    max_bytes: int,
) -> int:

    return 4 * ((max_bytes + 2) // 3)


def decode_binary_payload(
    value: str,
    *,
    max_bytes: int,
    allow_empty: bool = False,
) -> bytes:

    if not isinstance(value, str):

        raise ValueError(
            "Binary payload must be a Base64 string."
        )

    if len(value) > get_max_base64_length(max_bytes):

        raise ValueError(
            "Encoded binary payload exceeds the allowed size."
        )

    try:

        decoded = base64.b64decode(
            value,
            validate=True,
        )

    except (ValueError, binascii.Error) as exc:

        raise ValueError(
            "Invalid Base64 binary payload."
        ) from exc

    if not decoded and not allow_empty:

        raise ValueError(
            "Binary payload cannot be empty."
        )

    if len(decoded) > max_bytes:

        raise ValueError(
            "Decoded binary payload exceeds the allowed size."
        )

    if base64.b64encode(decoded).decode("ascii") != value:

        raise ValueError(
            "Binary payload must use canonical Base64 encoding."
        )

    return decoded


def encode_binary_payload(
    value: bytes,
) -> str:

    return base64.b64encode(value).decode("ascii")


# ==========================================
# Source Code Validation
# ==========================================

def validate_source_code(
    content: str,
) -> str:

    if "\x00" in content:

        raise ValueError(
            "Source code cannot contain null characters."
        )

    if len(content) > COLLABORATION_MAX_DOCUMENT_CHARACTERS:

        raise ValueError(
            "Source code exceeds the maximum character limit."
        )

    try:

        content_bytes = content.encode("utf-8")

    except UnicodeEncodeError as exc:

        raise ValueError(
            "Source code contains invalid Unicode."
        ) from exc

    if len(content_bytes) > COLLABORATION_MAX_DOCUMENT_SIZE_BYTES:

        raise ValueError(
            "Source code exceeds the maximum byte limit."
        )

    normalized = (
        content.replace("\r\n", "\n")
        .replace("\r", "\n")
    )

    if normalized.count("\n") + 1 > COLLABORATION_MAX_DOCUMENT_LINES:

        raise ValueError(
            "Source code exceeds the maximum line limit."
        )

    return content


# ==========================================
# Base Schema Configuration
# ==========================================

class CollaborationBaseSchema(BaseModel):

    model_config = ConfigDict(
        extra="forbid",
        validate_assignment=True,
    )


class CollaborationResponseSchema(BaseModel):

    model_config = ConfigDict(
        from_attributes=True,
        extra="forbid",
    )


# ==========================================
# Code Document Response
# ==========================================

class CodeDocumentResponse(
    CollaborationResponseSchema
):

    id: UUID

    session_id: UUID

    file_name: str = Field(
        min_length=1,
        max_length=COLLABORATION_MAX_FILE_NAME_LENGTH,
    )

    programming_language: ProgrammingLanguage

    status: DocumentStatus

    content: str = Field(
        max_length=COLLABORATION_MAX_DOCUMENT_CHARACTERS,
    )

    version: int = Field(
        ge=1,
    )

    revision: int = Field(
        ge=0,
    )

    last_update_sequence: int = Field(
        ge=0,
    )

    snapshot_sequence: int = Field(
        ge=0,
    )

    update_format: UpdateFormat

    created_by: UUID | None = None

    last_edited_by: UUID | None = None

    created_at: datetime

    updated_at: datetime

    last_saved_at: datetime | None = None

    last_snapshot_at: datetime | None = None

    locked_at: datetime | None = None

    archived_at: datetime | None = None

    character_count: int = Field(ge=0)

    line_count: int = Field(ge=1)

    content_size_bytes: int = Field(ge=0)

    is_editable: bool

    @field_validator("content")
    @classmethod
    def validate_content(
        cls,
        value: str,
    ) -> str:

        return validate_source_code(value)


# ==========================================
# Code Document Permissions
# ==========================================

class CodeDocumentPermissions(
    CollaborationBaseSchema
):

    can_view: bool = False

    can_edit: bool = False

    can_sync: bool = False

    can_save: bool = False

    can_download: bool = False

    can_view_snapshots: bool = False


# ==========================================
# Code Document Detail Response
# ==========================================

class CodeDocumentDetailResponse(
    CollaborationBaseSchema
):

    document: CodeDocumentResponse

    permissions: CodeDocumentPermissions

    sync_status: DocumentSyncStatus = (
        DocumentSyncStatus.IDLE
    )

    save_status: DocumentSaveStatus = (
        DocumentSaveStatus.SAVED
    )

    server_time: datetime


# ==========================================
# CRDT Update Request
# ==========================================

class CodeUpdateRequest(
    CollaborationBaseSchema
):

    document_id: UUID

    client_update_id: UUID

    update: str = Field(
        min_length=1,
        max_length=COLLABORATION_MAX_BASE64_UPDATE_LENGTH,
    )

    update_format: UpdateFormat = (
        COLLABORATION_UPDATE_FORMAT
    )

    base_revision: int = Field(
        default=0,
        ge=0,
    )

    @field_validator("update")
    @classmethod
    def validate_update(
        cls,
        value: str,
    ) -> str:

        decode_binary_payload(
            value,
            max_bytes=COLLABORATION_MAX_UPDATE_SIZE_BYTES,
        )

        return value

    def get_update_bytes(self) -> bytes:

        return decode_binary_payload(
            self.update,
            max_bytes=COLLABORATION_MAX_UPDATE_SIZE_BYTES,
        )


# ==========================================
# CRDT Update Response
# ==========================================

class CodeUpdateResponse(
    CollaborationBaseSchema
):

    document_id: UUID

    session_id: UUID

    client_update_id: UUID

    actor_id: UUID | None = None

    sequence: int = Field(ge=1)

    revision: int = Field(ge=0)

    update: str = Field(
        min_length=1,
        max_length=COLLABORATION_MAX_BASE64_UPDATE_LENGTH,
    )

    update_format: UpdateFormat = (
        COLLABORATION_UPDATE_FORMAT
    )

    source: DocumentUpdateSource

    checksum: Checksum

    created_at: datetime

    @field_validator("update")
    @classmethod
    def validate_update(
        cls,
        value: str,
    ) -> str:

        decode_binary_payload(
            value,
            max_bytes=COLLABORATION_MAX_UPDATE_SIZE_BYTES,
        )

        return value


# ==========================================
# Update Acknowledgement
# ==========================================

class CodeUpdateAcknowledgement(
    CollaborationBaseSchema
):

    document_id: UUID

    client_update_id: UUID

    sequence: int = Field(ge=1)

    revision: int = Field(ge=0)

    accepted: Literal[True] = True

    duplicate: bool = False

    persisted: Literal[True] = True

    saved_at: datetime


# ==========================================
# Document Synchronization Request
# ==========================================

class CodeSyncRequest(
    CollaborationBaseSchema
):

    document_id: UUID | None = None

    state_vector: str | None = Field(
        default=None,
        max_length=get_max_base64_length(
            COLLABORATION_MAX_STATE_VECTOR_SIZE_BYTES
        ),
    )

    last_known_sequence: int = Field(
        default=0,
        ge=0,
    )

    last_known_revision: int = Field(
        default=0,
        ge=0,
    )

    update_format: UpdateFormat = (
        COLLABORATION_UPDATE_FORMAT
    )

    @field_validator("state_vector")
    @classmethod
    def validate_state_vector(
        cls,
        value: str | None,
    ) -> str | None:

        if value is not None:

            decode_binary_payload(
                value,
                max_bytes=COLLABORATION_MAX_STATE_VECTOR_SIZE_BYTES,
            )

        return value

    def get_state_vector_bytes(
        self,
    ) -> bytes | None:

        if self.state_vector is None:

            return None

        return decode_binary_payload(
            self.state_vector,
            max_bytes=COLLABORATION_MAX_STATE_VECTOR_SIZE_BYTES,
        )


# ==========================================
# Document Synchronization Response
# ==========================================

class CodeSyncResponse(
    CollaborationBaseSchema
):

    sync_id: UUID

    document_id: UUID

    session_id: UUID

    programming_language: ProgrammingLanguage

    file_name: str

    version: int = Field(
        default=COLLABORATION_DOCUMENT_VERSION,
        ge=1,
    )

    revision: int = Field(ge=0)

    sequence: int = Field(ge=0)

    update_format: UpdateFormat = (
        COLLABORATION_UPDATE_FORMAT
    )

    state_vector: str = Field(
        min_length=1,
        max_length=get_max_base64_length(
            COLLABORATION_MAX_STATE_VECTOR_SIZE_BYTES
        ),
    )

    full_sync: bool

    total_chunks: int = Field(
        ge=1,
        le=(
            COLLABORATION_MAX_DOCUMENT_STATE_SIZE_BYTES
            + COLLABORATION_MAX_SYNC_CHUNK_SIZE_BYTES
            - 1
        ) // COLLABORATION_MAX_SYNC_CHUNK_SIZE_BYTES,
    )

    total_size_bytes: int = Field(
        ge=1,
        le=COLLABORATION_MAX_DOCUMENT_STATE_SIZE_BYTES,
    )

    checksum: Checksum

    server_time: datetime

    @field_validator("state_vector")
    @classmethod
    def validate_state_vector(
        cls,
        value: str,
    ) -> str:

        decode_binary_payload(
            value,
            max_bytes=COLLABORATION_MAX_STATE_VECTOR_SIZE_BYTES,
        )

        return value

    @model_validator(mode="after")
    def validate_chunk_count(self):

        expected_chunks = (
            self.total_size_bytes
            + COLLABORATION_MAX_SYNC_CHUNK_SIZE_BYTES
            - 1
        ) // COLLABORATION_MAX_SYNC_CHUNK_SIZE_BYTES

        if self.total_chunks != expected_chunks:

            raise ValueError(
                "Invalid synchronization chunk count."
            )

        return self


# ==========================================
# Synchronization Chunk
# ==========================================

class CodeSyncChunk(
    CollaborationBaseSchema
):

    sync_id: UUID

    document_id: UUID

    chunk_index: int = Field(ge=0)

    total_chunks: int = Field(
        ge=1,
        le=(
            COLLABORATION_MAX_DOCUMENT_STATE_SIZE_BYTES
            + COLLABORATION_MAX_SYNC_CHUNK_SIZE_BYTES
            - 1
        ) // COLLABORATION_MAX_SYNC_CHUNK_SIZE_BYTES,
    )

    data: str = Field(
        min_length=1,
        max_length=get_max_base64_length(
            COLLABORATION_MAX_SYNC_CHUNK_SIZE_BYTES
        ),
    )

    @field_validator("data")
    @classmethod
    def validate_chunk_data(
        cls,
        value: str,
    ) -> str:

        decode_binary_payload(
            value,
            max_bytes=COLLABORATION_MAX_SYNC_CHUNK_SIZE_BYTES,
        )

        return value

    @model_validator(mode="after")
    def validate_chunk(self):

        if self.chunk_index >= self.total_chunks:

            raise ValueError(
                "Chunk index exceeds the total chunk count."
            )

        if (
            self.chunk_index < self.total_chunks - 1
            and len(self.get_chunk_bytes())
            != COLLABORATION_MAX_SYNC_CHUNK_SIZE_BYTES
        ):

            raise ValueError(
                "Non-final chunks must have the configured chunk size."
            )

        return self

    def get_chunk_bytes(self) -> bytes:

        return decode_binary_payload(
            self.data,
            max_bytes=COLLABORATION_MAX_SYNC_CHUNK_SIZE_BYTES,
        )


# ==========================================
# Monaco Editor Cursor Position
# ==========================================

class CursorPosition(
    CollaborationBaseSchema
):

    line_number: int = Field(
        ge=1,
        le=COLLABORATION_MAX_CURSOR_LINE,
    )

    column: int = Field(
        ge=1,
        le=COLLABORATION_MAX_CURSOR_COLUMN,
    )


# ==========================================
# Editor Text Selection
# ==========================================

class CursorSelection(
    CollaborationBaseSchema
):

    anchor: CursorPosition

    head: CursorPosition


# ==========================================
# Cursor Update Request
# ==========================================

class CodeCursorUpdateRequest(
    CollaborationBaseSchema
):

    document_id: UUID

    position: CursorPosition | None = None

    selection: CursorSelection | None = None

    revision: int = Field(
        default=0,
        ge=0,
    )

    is_active: bool = True

    @model_validator(mode="after")
    def validate_cursor(self):

        if self.is_active and self.position is None:

            raise ValueError(
                "An active cursor requires a position."
            )

        if not self.is_active and (
            self.position is not None
            or self.selection is not None
        ):

            raise ValueError(
                "An inactive cursor cannot contain a position or selection."
            )

        return self


# ==========================================
# Cursor Update Response
# ==========================================

class CodeCursorUpdateResponse(
    CodeCursorUpdateRequest
):

    user_id: UUID

    full_name: str

    role: ParticipantRole

    color: CursorColor

    updated_at: datetime


# ==========================================
# Yjs Awareness Update Request
# ==========================================

class CodeAwarenessUpdateRequest(
    CollaborationBaseSchema
):

    document_id: UUID

    awareness_update: str = Field(
        min_length=1,
        max_length=get_max_base64_length(
            COLLABORATION_MAX_AWARENESS_SIZE_BYTES
        ),
    )

    @field_validator("awareness_update")
    @classmethod
    def validate_awareness(
        cls,
        value: str,
    ) -> str:

        decode_binary_payload(
            value,
            max_bytes=COLLABORATION_MAX_AWARENESS_SIZE_BYTES,
        )

        return value

    def get_awareness_bytes(self) -> bytes:

        return decode_binary_payload(
            self.awareness_update,
            max_bytes=COLLABORATION_MAX_AWARENESS_SIZE_BYTES,
        )


# ==========================================
# Yjs Awareness Update Response
# ==========================================

class CodeAwarenessUpdateResponse(
    CodeAwarenessUpdateRequest
):

    user_id: UUID

    role: ParticipantRole

    updated_at: datetime


# ==========================================
# Collaborative Participant Information
# ==========================================

class CollaborationParticipant(
    CollaborationBaseSchema
):

    user_id: UUID

    full_name: str

    role: ParticipantRole

    avatar_url: str | None = None

    color: CursorColor

    is_online: bool = False

    cursor: CursorPosition | None = None

    selection: CursorSelection | None = None

    last_active_at: datetime | None = None


# ==========================================
# Collaboration Presence Response
# ==========================================

class CollaborationPresenceResponse(
    CollaborationBaseSchema
):

    document_id: UUID

    session_id: UUID

    participants: list[CollaborationParticipant] = Field(
        default_factory=list,
        max_length=2,
    )

    online_count: int = Field(
        ge=0,
        le=2,
    )

    server_time: datetime

    @model_validator(mode="after")
    def validate_participants(self):

        participant_ids = {
            participant.user_id
            for participant in self.participants
        }

        if len(participant_ids) != len(self.participants):

            raise ValueError(
                "Duplicate collaboration participants."
            )

        actual_online_count = sum(
            participant.is_online
            for participant in self.participants
        )

        if self.online_count != actual_online_count:

            raise ValueError(
                "Invalid online participant count."
            )

        return self


# ==========================================
# Document Save Request
# ==========================================

class CodeDocumentSaveRequest(
    CollaborationBaseSchema
):

    expected_revision: int | None = Field(
        default=None,
        ge=0,
    )

    create_snapshot: bool = False


# ==========================================
# Document Save Response
# ==========================================

class CodeDocumentSaveResponse(
    CollaborationBaseSchema
):

    document_id: UUID

    session_id: UUID

    revision: int = Field(ge=0)

    sequence: int = Field(ge=0)

    save_status: DocumentSaveStatus

    saved_at: datetime | None = None

    snapshot_id: UUID | None = None

    message: str


# ==========================================
# Document Snapshot Response
# ==========================================

class CodeSnapshotResponse(
    CollaborationResponseSchema
):

    id: UUID

    document_id: UUID

    snapshot_type: DocumentSnapshotType

    version: int = Field(ge=1)

    revision: int = Field(ge=0)

    sequence: int = Field(ge=0)

    update_format: UpdateFormat

    checksum: Checksum

    created_by: UUID | None = None

    created_at: datetime

    character_count: int = Field(ge=0)

    line_count: int = Field(ge=1)

    content_size_bytes: int = Field(ge=0)

    crdt_state_size_bytes: int = Field(ge=0)

    state_vector_size_bytes: int = Field(ge=0)


# ==========================================
# Document Snapshot Detail Response
# ==========================================

class CodeSnapshotDetailResponse(
    CodeSnapshotResponse
):

    content: str = Field(
        max_length=COLLABORATION_MAX_DOCUMENT_CHARACTERS,
    )

    @field_validator("content")
    @classmethod
    def validate_content(
        cls,
        value: str,
    ) -> str:

        return validate_source_code(value)


# ==========================================
# Snapshot List Query Parameters
# ==========================================

class CodeSnapshotQueryParams(
    CollaborationBaseSchema
):

    page: int = Field(
        default=1,
        ge=1,
    )

    page_size: int = Field(
        default=20,
        ge=1,
        le=100,
    )

    snapshot_type: DocumentSnapshotType | None = None


# ==========================================
# Snapshot List Response
# ==========================================

class CodeSnapshotListResponse(
    CollaborationBaseSchema
):

    document_id: UUID

    items: list[CodeSnapshotResponse]

    total: int = Field(ge=0)

    page: int = Field(ge=1)

    page_size: int = Field(ge=1, le=100)

    total_pages: int = Field(ge=0)


# ==========================================
# Code Download Response
# ==========================================

class CodeDownloadResponse(
    CollaborationBaseSchema
):

    document_id: UUID

    file_name: str = Field(
        min_length=1,
        max_length=COLLABORATION_MAX_FILE_NAME_LENGTH,
    )

    programming_language: ProgrammingLanguage

    content: str = Field(
        max_length=COLLABORATION_MAX_DOCUMENT_CHARACTERS,
    )

    revision: int = Field(ge=0)

    downloaded_at: datetime

    @field_validator("content")
    @classmethod
    def validate_content(
        cls,
        value: str,
    ) -> str:

        return validate_source_code(value)


# ==========================================
# Document Status Response
# ==========================================

class CodeDocumentStatusResponse(
    CollaborationBaseSchema
):

    document_id: UUID

    session_id: UUID

    status: DocumentStatus

    sync_status: DocumentSyncStatus

    save_status: DocumentSaveStatus

    revision: int = Field(ge=0)

    sequence: int = Field(ge=0)

    last_saved_at: datetime | None = None

    server_time: datetime


# ==========================================
# Collaboration Error Response
# ==========================================

class CollaborationErrorResponse(
    CollaborationBaseSchema
):

    code: CollaborationErrorCode

    message: str = Field(
        min_length=1,
        max_length=500,
    )

    document_id: UUID | None = None

    client_update_id: UUID | None = None

    recoverable: bool = True

    server_time: datetime