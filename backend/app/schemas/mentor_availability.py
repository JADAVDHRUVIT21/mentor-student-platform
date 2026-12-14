
from datetime import datetime, timedelta, timezone
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)


# ==========================================
# Availability Configuration
# ==========================================

MIN_AVAILABILITY_DURATION_MINUTES = 15

MAX_AVAILABILITY_DURATION_MINUTES = 120

DEFAULT_AVAILABILITY_DURATION_MINUTES = 30

MAX_ADVANCE_BOOKING_DAYS = 30


# ==========================================
# Availability Validation Helpers
# ==========================================

def normalize_datetime(value: datetime) -> datetime:

    if (
        value.tzinfo is None
        or value.utcoffset() is None
    ):

        raise ValueError(
            "Datetime must include timezone information."
        )

    return value.astimezone(timezone.utc)


def validate_availability_time_range(
    start_time: datetime,
    end_time: datetime,
) -> None:

    if end_time <= start_time:

        raise ValueError(
            "End time must be after start time."
        )

    duration = end_time - start_time

    if duration < timedelta(
        minutes=MIN_AVAILABILITY_DURATION_MINUTES
    ):

        raise ValueError(
            "Availability duration must be at least "
            f"{MIN_AVAILABILITY_DURATION_MINUTES} minutes."
        )

    if duration > timedelta(
        minutes=MAX_AVAILABILITY_DURATION_MINUTES
    ):

        raise ValueError(
            "Availability duration cannot exceed "
            f"{MAX_AVAILABILITY_DURATION_MINUTES} minutes."
        )


def validate_future_availability(
    start_time: datetime,
    end_time: datetime,
) -> None:

    now = datetime.now(timezone.utc)

    maximum_date = now + timedelta(
        days=MAX_ADVANCE_BOOKING_DAYS
    )

    if start_time <= now:

        raise ValueError(
            "Availability must start in the future."
        )

    if end_time > maximum_date:

        raise ValueError(
            "Availability cannot be scheduled more than "
            f"{MAX_ADVANCE_BOOKING_DAYS} days in advance."
        )


# ==========================================
# Create Mentor Availability Schema
# ==========================================

class MentorAvailabilityCreate(BaseModel):

    start_time: datetime

    end_time: datetime | None = None

    model_config = ConfigDict(
        extra="forbid",
    )

    @field_validator(
        "start_time",
        "end_time",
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
    def validate_availability(self):

        if self.end_time is None:

            self.end_time = (
                self.start_time
                + timedelta(
                    minutes=DEFAULT_AVAILABILITY_DURATION_MINUTES
                )
            )

        validate_availability_time_range(
            self.start_time,
            self.end_time,
        )

        validate_future_availability(
            self.start_time,
            self.end_time,
        )

        return self


# ==========================================
# Update Mentor Availability Schema
# ==========================================

class MentorAvailabilityUpdate(BaseModel):

    start_time: datetime | None = None

    end_time: datetime | None = None

    is_active: bool | None = None

    model_config = ConfigDict(
        extra="forbid",
    )

    @field_validator(
        "start_time",
        "end_time",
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
    def validate_update(self):

        if not self.model_fields_set:

            raise ValueError(
                "At least one field must be provided."
            )

        for field_name in self.model_fields_set:

            if getattr(self, field_name) is None:

                raise ValueError(
                    f"{field_name} cannot be null."
                )

        if self.start_time is not None:

            if self.start_time <= datetime.now(
                timezone.utc
            ):

                raise ValueError(
                    "Availability must start in the future."
                )

        if self.end_time is not None:

            if self.end_time <= datetime.now(
                timezone.utc
            ):

                raise ValueError(
                    "Availability must end in the future."
                )

        if (
            self.start_time is not None
            and self.end_time is not None
        ):

            validate_availability_time_range(
                self.start_time,
                self.end_time,
            )

            validate_future_availability(
                self.start_time,
                self.end_time,
            )

        return self


# ==========================================
# Mentor Availability Response Schema
# ==========================================

class MentorAvailabilityResponse(BaseModel):

    id: UUID

    mentor_id: UUID

    start_time: datetime

    end_time: datetime

    is_active: bool

    duration_minutes: int

    created_at: datetime

    updated_at: datetime

    model_config = ConfigDict(
        from_attributes=True,
    )


# ==========================================
# Public Mentor Availability Response
# ==========================================

class MentorPublicAvailabilityResponse(BaseModel):

    id: UUID

    mentor_id: UUID

    start_time: datetime

    end_time: datetime

    duration_minutes: int

    model_config = ConfigDict(
        from_attributes=True,
    )


# ==========================================
# Availability Query Parameters
# ==========================================

class MentorAvailabilityQueryParams(BaseModel):

    start_date: datetime | None = None

    end_date: datetime | None = None

    is_active: bool | None = None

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
# Public Availability Query Parameters
# ==========================================

class MentorPublicAvailabilityQueryParams(BaseModel):

    start_date: datetime | None = None

    end_date: datetime | None = None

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
# Mentor Availability List Response
# ==========================================

class MentorAvailabilityListResponse(BaseModel):

    items: list[MentorAvailabilityResponse]

    total: int

    page: int

    page_size: int

    total_pages: int

    has_next: bool

    has_previous: bool


# ==========================================
# Public Availability List Response
# ==========================================

class MentorPublicAvailabilityListResponse(BaseModel):

    items: list[MentorPublicAvailabilityResponse]

    total: int

    page: int

    page_size: int

    total_pages: int

    has_next: bool

    has_previous: bool


# ==========================================
# Availability Deactivation Response
# ==========================================

class MentorAvailabilityDeleteResponse(BaseModel):

    message: str = (
        "Availability deactivated successfully."
    )

    id: UUID

    is_active: bool = False
