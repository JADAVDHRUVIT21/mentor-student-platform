
from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)

from app.models.session import (
    SessionStatus,
    ProgrammingLanguage,
)

from app.models.session_event import SessionEventType

from app.schemas.mentor_availability import normalize_datetime


# ==========================================
# Session Configuration
# ==========================================

SESSION_EARLY_JOIN_MINUTES = 5

SESSION_TITLE_MIN_LENGTH = 3

SESSION_TITLE_MAX_LENGTH = 150

SESSION_DESCRIPTION_MAX_LENGTH = 2000

SESSION_REASON_MAX_LENGTH = 500


# ==========================================
# Create Session Request
# ==========================================

class SessionCreate(BaseModel):

    availability_id: UUID

    title: str = Field(
        min_length=SESSION_TITLE_MIN_LENGTH,
        max_length=SESSION_TITLE_MAX_LENGTH,
    )

    description: str | None = Field(
        default=None,
        max_length=SESSION_DESCRIPTION_MAX_LENGTH,
    )

    programming_language: ProgrammingLanguage = (
        ProgrammingLanguage.PYTHON
    )

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )

    @field_validator("title")
    @classmethod
    def normalize_title(cls, value: str) -> str:

        value = " ".join(value.split())

        if len(value) < SESSION_TITLE_MIN_LENGTH:

            raise ValueError(
                "Session title must contain at least "
                f"{SESSION_TITLE_MIN_LENGTH} characters."
            )

        return value

    @field_validator("description")
    @classmethod
    def normalize_description(
        cls,
        value: str | None,
    ) -> str | None:

        if value is None:

            return None

        return value.strip() or None


# ==========================================
# Reject Session Request
# ==========================================

class SessionRejectRequest(BaseModel):

    reason: str | None = Field(
        default=None,
        max_length=SESSION_REASON_MAX_LENGTH,
    )

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )

    @field_validator("reason")
    @classmethod
    def normalize_reason(
        cls,
        value: str | None,
    ) -> str | None:

        if value is None:

            return None

        return value.strip() or None


# ==========================================
# Cancel Session Request
# ==========================================

class SessionCancelRequest(BaseModel):

    reason: str | None = Field(
        default=None,
        max_length=SESSION_REASON_MAX_LENGTH,
    )

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )

    @field_validator("reason")
    @classmethod
    def normalize_reason(
        cls,
        value: str | None,
    ) -> str | None:

        if value is None:

            return None

        return value.strip() or None


# ==========================================
# Session Participant Response
# ==========================================

class SessionParticipantResponse(BaseModel):

    id: UUID

    full_name: str

    role: Literal["mentor", "student"]

    avatar_url: str | None = None

    model_config = ConfigDict(
        from_attributes=True,
    )


# ==========================================
# Session Availability Response
# ==========================================

class SessionAvailabilityResponse(BaseModel):

    id: UUID

    mentor_id: UUID

    start_time: datetime

    end_time: datetime

    duration_minutes: int

    model_config = ConfigDict(
        from_attributes=True,
    )


# ==========================================
# Basic Session Response
# ==========================================

class SessionResponse(BaseModel):

    id: UUID

    mentor_id: UUID

    student_id: UUID

    availability_id: UUID

    title: str

    description: str | None = None

    programming_language: ProgrammingLanguage

    scheduled_start: datetime

    scheduled_end: datetime

    status: SessionStatus

    actual_start: datetime | None = None

    actual_end: datetime | None = None

    cancelled_by: UUID | None = None

    cancellation_reason: str | None = None

    duration_minutes: int

    actual_duration_minutes: int | None = None

    is_active: bool

    is_terminal: bool

    created_at: datetime

    updated_at: datetime

    model_config = ConfigDict(
        from_attributes=True,
    )


# ==========================================
# Complete Session Details Response
# ==========================================

class SessionDetailResponse(SessionResponse):

    mentor: SessionParticipantResponse

    student: SessionParticipantResponse

    availability: SessionAvailabilityResponse

    cancellation_actor: (
        SessionParticipantResponse | None
    ) = None


# ==========================================
# Session Query Parameters
# ==========================================

class SessionQueryParams(BaseModel):

    status: SessionStatus | None = None

    programming_language: (
        ProgrammingLanguage | None
    ) = None

    start_date: datetime | None = None

    end_date: datetime | None = None

    upcoming_only: bool = False

    page: int = Field(
        default=1,
        ge=1,
    )

    page_size: int = Field(
        default=20,
        ge=1,
        le=100,
    )

    model_config = ConfigDict(
        extra="forbid",
    )

    @field_validator(
        "start_date",
        "end_date",
    )
    @classmethod
    def validate_timezone(
        cls,
        value: datetime | None,
    ) -> datetime | None:

        if value is None:

            return None

        return normalize_datetime(value)

    @model_validator(mode="after")
    def validate_date_range(self):

        if (
            self.start_date is not None
            and self.end_date is not None
            and self.end_date <= self.start_date
        ):

            raise ValueError(
                "End date must be after start date."
            )

        return self


# ==========================================
# Session List Response
# ==========================================

class SessionListResponse(BaseModel):

    items: list[SessionDetailResponse]

    total: int

    page: int

    page_size: int

    total_pages: int

    has_next: bool

    has_previous: bool


# ==========================================
# Session Action Response
# ==========================================

class SessionActionResponse(BaseModel):

    message: str

    session: SessionDetailResponse


# ==========================================
# Session Access Permissions
# ==========================================

class SessionAccessPermissions(BaseModel):

    can_join: bool = False

    can_start: bool = False

    can_end: bool = False

    can_cancel: bool = False

    can_accept: bool = False

    can_reject: bool = False

    can_chat: bool = False

    can_edit_code: bool = False

    can_use_video: bool = False


# ==========================================
# Session Access Response
# ==========================================

class SessionAccessResponse(BaseModel):

    session_id: UUID

    status: SessionStatus

    role: Literal["mentor", "student"]

    scheduled_start: datetime

    scheduled_end: datetime

    join_available_at: datetime

    server_time: datetime

    permissions: SessionAccessPermissions

    message: str | None = None


# ==========================================
# Session Join Response
# ==========================================

class SessionJoinResponse(BaseModel):

    message: str

    session_id: UUID

    room_id: str

    user_id: UUID

    role: Literal["mentor", "student"]

    status: SessionStatus

    programming_language: ProgrammingLanguage

    scheduled_start: datetime

    scheduled_end: datetime

    server_time: datetime

    is_waiting_room: bool

    permissions: SessionAccessPermissions


# ==========================================
# Session Event Response
# ==========================================

class SessionEventResponse(BaseModel):

    id: UUID

    session_id: UUID

    actor_id: UUID | None = None

    event_type: SessionEventType

    previous_status: SessionStatus | None = None

    new_status: SessionStatus | None = None

    event_data: dict = Field(
        default_factory=dict,
    )

    is_status_change: bool

    has_actor: bool

    created_at: datetime

    model_config = ConfigDict(
        from_attributes=True,
    )


# ==========================================
# Session Event Detail Response
# ==========================================

class SessionEventDetailResponse(SessionEventResponse):

    actor: SessionParticipantResponse | None = None


# ==========================================
# Session Event Query Parameters
# ==========================================

class SessionEventQueryParams(BaseModel):

    event_type: SessionEventType | None = None

    status_changes_only: bool = False

    page: int = Field(
        default=1,
        ge=1,
    )

    page_size: int = Field(
        default=50,
        ge=1,
        le=100,
    )

    model_config = ConfigDict(
        extra="forbid",
    )


# ==========================================
# Session Event List Response
# ==========================================

class SessionEventListResponse(BaseModel):

    session_id: UUID

    items: list[SessionEventDetailResponse]

    total: int

    page: int

    page_size: int

    total_pages: int

    has_next: bool

    has_previous: bool