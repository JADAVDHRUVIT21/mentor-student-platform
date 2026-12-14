
from datetime import datetime
from typing import Self
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)

from app.chat.constants import (
    ChatMessageType,
    ChatMessageSource,
    ChatProgrammingLanguage,
    ChatDeliveryStatus,
    ChatSystemEventType,
    ChatErrorCode,
    CHAT_CLIENT_MESSAGE_TYPES,
    CHAT_MIN_MESSAGE_LENGTH,
    CHAT_MAX_MESSAGE_LENGTH,
    CHAT_MAX_MESSAGE_SIZE_BYTES,
    CHAT_MAX_CODE_LENGTH,
    CHAT_MAX_CODE_SIZE_BYTES,
    CHAT_MAX_CODE_LINES,
    CHAT_MAX_SYSTEM_MESSAGE_LENGTH,
    CHAT_DEFAULT_PAGE_SIZE,
    CHAT_MIN_PAGE_SIZE,
    CHAT_MAX_PAGE_SIZE,
    CHAT_MAX_SYNC_MESSAGES,
    CHAT_MAX_PARTICIPANTS,
    CHAT_TYPING_TIMEOUT_SECONDS,
)


# ==========================================
# Base Chat Schema
# ==========================================

class ChatBaseSchema(BaseModel):

    model_config = ConfigDict(
        extra="forbid",
        from_attributes=True,
    )


# ==========================================
# Shared Message Content Validation
# ==========================================

def validate_message_content(
    content: str,
    message_type: ChatMessageType,
    programming_language: ChatProgrammingLanguage | None,
) -> str:

    if "\x00" in content:

        raise ValueError(
            "Message content contains invalid characters."
        )

    # Normalize line endings while preserving code indentation.

    content = (
        content
        .replace("\r\n", "\n")
        .replace("\r", "\n")
    )

    if not content.strip():

        raise ValueError(
            "Message content cannot be empty."
        )

    try:

        content_size = len(
            content.encode("utf-8")
        )

    except UnicodeEncodeError as exc:

        raise ValueError(
            "Message content contains invalid Unicode."
        ) from exc

    # ======================================
    # Text Message Validation
    # ======================================

    if message_type == ChatMessageType.TEXT:

        if programming_language is not None:

            raise ValueError(
                "Text messages cannot have a programming language."
            )

        if len(content) < CHAT_MIN_MESSAGE_LENGTH:

            raise ValueError(
                "Message content is too short."
            )

        if len(content) > CHAT_MAX_MESSAGE_LENGTH:

            raise ValueError(
                f"Text messages cannot exceed "
                f"{CHAT_MAX_MESSAGE_LENGTH} characters."
            )

        if content_size > CHAT_MAX_MESSAGE_SIZE_BYTES:

            raise ValueError(
                "Text message exceeds the maximum byte size."
            )

    # ======================================
    # Code Snippet Validation
    # ======================================

    elif message_type == ChatMessageType.CODE:

        if programming_language is None:

            raise ValueError(
                "A programming language is required for code snippets."
            )

        if len(content) > CHAT_MAX_CODE_LENGTH:

            raise ValueError(
                f"Code snippets cannot exceed "
                f"{CHAT_MAX_CODE_LENGTH} characters."
            )

        if content_size > CHAT_MAX_CODE_SIZE_BYTES:

            raise ValueError(
                "Code snippet exceeds the maximum byte size."
            )

        line_count = content.count("\n") + 1

        if line_count > CHAT_MAX_CODE_LINES:

            raise ValueError(
                f"Code snippets cannot exceed "
                f"{CHAT_MAX_CODE_LINES} lines."
            )

    # ======================================
    # System Message Validation
    # ======================================

    elif message_type == ChatMessageType.SYSTEM:

        if programming_language is not None:

            raise ValueError(
                "System messages cannot have a programming language."
            )

        if len(content) > CHAT_MAX_SYSTEM_MESSAGE_LENGTH:

            raise ValueError(
                f"System messages cannot exceed "
                f"{CHAT_MAX_SYSTEM_MESSAGE_LENGTH} characters."
            )

    return content


# ==========================================
# Chat Message Send Request
# ==========================================

class ChatMessageSendRequest(ChatBaseSchema):

    client_message_id: UUID

    message_type: ChatMessageType = (
        ChatMessageType.TEXT
    )

    content: str = Field(
        min_length=1,
        max_length=CHAT_MAX_CODE_LENGTH,
    )

    programming_language: (
        ChatProgrammingLanguage | None
    ) = None

    @model_validator(mode="after")
    def validate_message(self) -> Self:

        if self.message_type not in CHAT_CLIENT_MESSAGE_TYPES:

            raise ValueError(
                "Clients can only send text or code messages."
            )

        self.content = validate_message_content(
            content=self.content,
            message_type=self.message_type,
            programming_language=self.programming_language,
        )

        return self


# ==========================================
# Chat Message Response
# ==========================================

class ChatMessageResponse(ChatBaseSchema):

    id: UUID

    session_id: UUID

    sender_id: UUID | None = None

    sender_name: str | None = Field(
        default=None,
        max_length=255,
    )

    sender_role: str | None = Field(
        default=None,
        pattern=r"^(mentor|student)$",
    )

    client_message_id: UUID | None = None

    sequence: int = Field(
        ge=1,
    )

    message_type: ChatMessageType

    source: ChatMessageSource

    content: str = Field(
        min_length=1,
        max_length=CHAT_MAX_CODE_LENGTH,
    )

    programming_language: (
        ChatProgrammingLanguage | None
    ) = None

    system_event_type: (
        ChatSystemEventType | None
    ) = None

    created_at: datetime

    @field_validator("created_at")
    @classmethod
    def validate_created_at(
        cls,
        value: datetime,
    ) -> datetime:

        if value.utcoffset() is None:

            raise ValueError(
                "Message timestamp must be timezone-aware."
            )

        return value

    @model_validator(mode="after")
    def validate_message_fields(self) -> Self:

        if self.source == ChatMessageSource.CLIENT:

            if self.message_type not in CHAT_CLIENT_MESSAGE_TYPES:

                raise ValueError(
                    "Invalid client message type."
                )

            if (
                self.sender_id is None
                or self.client_message_id is None
                or not self.sender_name
                or self.sender_role is None
            ):

                raise ValueError(
                    "Client message sender information is required."
                )

            if self.system_event_type is not None:

                raise ValueError(
                    "Client messages cannot contain system events."
                )

        elif self.source == ChatMessageSource.SERVER:

            if self.message_type != ChatMessageType.SYSTEM:

                raise ValueError(
                    "Invalid server message type."
                )

            if any(
                value is not None
                for value in (
                    self.sender_id,
                    self.sender_name,
                    self.sender_role,
                    self.client_message_id,
                )
            ):

                raise ValueError(
                    "System messages cannot contain client sender fields."
                )

            if self.system_event_type is None:

                raise ValueError(
                    "System event type is required."
                )

        validate_message_content(
            content=self.content,
            message_type=self.message_type,
            programming_language=self.programming_language,
        )

        return self


# ==========================================
# Chat Message Acknowledgement
# ==========================================

class ChatMessageAcknowledgement(ChatBaseSchema):

    message_id: UUID

    client_message_id: UUID

    session_id: UUID

    sequence: int = Field(
        ge=1,
    )

    persisted: bool = True

    duplicate: bool = False

    recipient_queued: bool = False

    delivery_status: ChatDeliveryStatus = (
        ChatDeliveryStatus.PERSISTED
    )

    created_at: datetime

    @model_validator(mode="after")
    def validate_delivery_status(self) -> Self:

        if not self.persisted:

            raise ValueError(
                "Successful acknowledgements require persistence."
            )

        expected_status = (
            ChatDeliveryStatus.QUEUED
            if self.recipient_queued
            else ChatDeliveryStatus.PERSISTED
        )

        if self.delivery_status != expected_status:

            raise ValueError(
                "Invalid acknowledgement delivery status."
            )

        if self.created_at.utcoffset() is None:

            raise ValueError(
                "Acknowledgement timestamp must be timezone-aware."
            )

        return self


# ==========================================
# Chat Typing Request
# ==========================================

class ChatTypingRequest(ChatBaseSchema):

    is_typing: bool = Field(
        strict=True,
    )


# ==========================================
# Chat Typing Response
# ==========================================

class ChatTypingResponse(ChatBaseSchema):

    session_id: UUID

    user_id: UUID

    full_name: str = Field(
        min_length=1,
        max_length=255,
    )

    role: str = Field(
        pattern=r"^(mentor|student)$",
    )

    is_typing: bool

    expires_at: datetime | None = None

    updated_at: datetime

    @model_validator(mode="after")
    def validate_typing_state(self) -> Self:

        if self.updated_at.utcoffset() is None:

            raise ValueError(
                "Typing timestamp must be timezone-aware."
            )

        if self.is_typing:

            if self.expires_at is None:

                raise ValueError(
                    "Active typing state requires an expiration time."
                )

            if self.expires_at.utcoffset() is None:

                raise ValueError(
                    "Typing expiration must be timezone-aware."
                )

            if self.expires_at <= self.updated_at:

                raise ValueError(
                    "Typing expiration must follow the update time."
                )

        elif self.expires_at is not None:

            raise ValueError(
                "Inactive typing state cannot have an expiration time."
            )

        return self


# ==========================================
# Chat Typing State Response
# ==========================================

class ChatTypingStateResponse(ChatBaseSchema):

    session_id: UUID

    participants: list[ChatTypingResponse] = Field(
        default_factory=list,
        max_length=CHAT_MAX_PARTICIPANTS,
    )

    timeout_seconds: int = (
        CHAT_TYPING_TIMEOUT_SECONDS
    )

    server_time: datetime


# ==========================================
# Internal System Message Request
# ==========================================

class ChatSystemMessageRequest(ChatBaseSchema):

    session_id: UUID

    system_event_type: ChatSystemEventType

    system_event_key: str = Field(
        min_length=1,
        max_length=255,
    )

    content: str = Field(
        min_length=1,
        max_length=CHAT_MAX_SYSTEM_MESSAGE_LENGTH,
    )

    @field_validator("system_event_key")
    @classmethod
    def validate_event_key(
        cls,
        value: str,
    ) -> str:

        value = value.strip()

        if not value or "\x00" in value:

            raise ValueError(
                "Invalid system event key."
            )

        try:

            value.encode("utf-8")

        except UnicodeEncodeError as exc:

            raise ValueError(
                "Invalid system event key encoding."
            ) from exc

        return value

    @model_validator(mode="after")
    def validate_system_message(self) -> Self:

        self.content = validate_message_content(
            content=self.content,
            message_type=ChatMessageType.SYSTEM,
            programming_language=None,
        )

        return self


# ==========================================
# Chat History Query Parameters
# ==========================================

class ChatHistoryQueryParams(ChatBaseSchema):

    limit: int = Field(
        default=CHAT_DEFAULT_PAGE_SIZE,
        ge=CHAT_MIN_PAGE_SIZE,
        le=CHAT_MAX_PAGE_SIZE,
    )

    before_sequence: int | None = Field(
        default=None,
        ge=1,
    )

    after_sequence: int | None = Field(
        default=None,
        ge=0,
    )

    message_type: ChatMessageType | None = None

    @model_validator(mode="after")
    def validate_pagination(self) -> Self:

        if (
            self.before_sequence is not None
            and self.after_sequence is not None
        ):

            raise ValueError(
                "Use either before_sequence or "
                "after_sequence, not both."
            )

        return self


# ==========================================
# Chat History Response
# ==========================================

class ChatHistoryResponse(ChatBaseSchema):

    session_id: UUID

    messages: list[ChatMessageResponse] = Field(
        default_factory=list,
        max_length=CHAT_MAX_PAGE_SIZE,
    )

    limit: int = Field(
        ge=CHAT_MIN_PAGE_SIZE,
        le=CHAT_MAX_PAGE_SIZE,
    )

    total_messages: int = Field(
        ge=0,
    )

    has_more: bool = False

    oldest_sequence: int | None = Field(
        default=None,
        ge=1,
    )

    newest_sequence: int | None = Field(
        default=None,
        ge=1,
    )

    next_before_sequence: int | None = Field(
        default=None,
        ge=1,
    )

    next_after_sequence: int | None = Field(
        default=None,
        ge=0,
    )

    server_time: datetime


# ==========================================
# Chat Synchronization Request
# ==========================================

class ChatSyncRequest(ChatBaseSchema):

    last_received_sequence: int = Field(
        default=0,
        ge=0,
    )

    limit: int = Field(
        default=CHAT_MAX_SYNC_MESSAGES,
        ge=1,
        le=CHAT_MAX_SYNC_MESSAGES,
    )


# ==========================================
# Chat Synchronization Response
# ==========================================

class ChatSyncResponse(ChatBaseSchema):

    session_id: UUID

    messages: list[ChatMessageResponse] = Field(
        default_factory=list,
        max_length=CHAT_MAX_SYNC_MESSAGES,
    )

    requested_after_sequence: int = Field(
        ge=0,
    )

    last_sequence: int = Field(
        ge=0,
    )

    next_after_sequence: int = Field(
        ge=0,
    )

    has_more: bool = False

    synchronized: bool = False

    server_time: datetime


# ==========================================
# Chat Status Response
# ==========================================

class ChatStatusResponse(ChatBaseSchema):

    session_id: UUID

    enabled: bool

    can_send_messages: bool

    can_view_history: bool

    can_send_code: bool

    typing_enabled: bool

    total_messages: int = Field(
        default=0,
        ge=0,
    )

    last_sequence: int = Field(
        default=0,
        ge=0,
    )

    last_message_at: datetime | None = None

    supported_languages: list[
        ChatProgrammingLanguage
    ] = Field(
        default_factory=lambda: [
            ChatProgrammingLanguage.PYTHON,
            ChatProgrammingLanguage.JAVASCRIPT,
        ],
    )

    server_time: datetime


# ==========================================
# Chat Error Response
# ==========================================

class ChatErrorResponse(ChatBaseSchema):

    code: ChatErrorCode

    message: str = Field(
        min_length=1,
        max_length=500,
    )

    session_id: UUID | None = None

    client_message_id: UUID | None = None

    recoverable: bool = True

    retry_after_seconds: int | None = Field(
        default=None,
        ge=1,
    )


# ==========================================
# Chat Statistics Response
# ==========================================

class ChatStatisticsResponse(ChatBaseSchema):

    session_id: UUID

    total_messages: int = Field(
        default=0,
        ge=0,
    )

    text_messages: int = Field(
        default=0,
        ge=0,
    )

    code_messages: int = Field(
        default=0,
        ge=0,
    )

    system_messages: int = Field(
        default=0,
        ge=0,
    )

    mentor_messages: int = Field(
        default=0,
        ge=0,
    )

    student_messages: int = Field(
        default=0,
        ge=0,
    )

    first_message_at: datetime | None = None

    last_message_at: datetime | None = None

    last_sequence: int = Field(
        default=0,
        ge=0,
    )

    server_time: datetime