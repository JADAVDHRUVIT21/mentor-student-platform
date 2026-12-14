
import logging

from dataclasses import dataclass
from uuid import UUID

from app.chat.constants import (
    ChatErrorCode,
    ChatSystemEventType,
    CHAT_ENABLED,
    CHAT_SYSTEM_MESSAGES_ENABLED,
)

from app.chat.schemas import (
    ChatSystemMessageRequest,
    ChatMessageResponse,
)

from app.chat.service import (
    ChatServiceError,
    chat_service,
)

from app.chat.delivery import (
    chat_delivery_service,
)


logger = logging.getLogger(__name__)


# ==========================================
# System Message Result
# ==========================================

@dataclass(frozen=True, slots=True)
class ChatSystemMessageResult:

    message: ChatMessageResponse

    duplicate: bool = False

    queued_count: int = 0

    delivery_failed: bool = False


# ==========================================
# Chat System Message Service
# ==========================================

class ChatSystemMessageService:

    # ======================================
    # Session Lifecycle Message Configuration
    # ======================================

    SESSION_MESSAGES = {

        ChatSystemEventType.SESSION_STARTED:
            "The session has started.",

        ChatSystemEventType.SESSION_COMPLETED:
            "The session has been completed.",

        ChatSystemEventType.SESSION_CANCELLED:
            "The session has been cancelled.",

        ChatSystemEventType.SESSION_EXPIRED:
            "The session has expired.",
    }

    PARTICIPANT_ROLES = {
        "mentor": "Mentor",
        "student": "Student",
    }

    # ======================================
    # Check Feature Availability
    # ======================================

    @staticmethod
    def is_enabled() -> bool:

        return (
            CHAT_ENABLED
            and CHAT_SYSTEM_MESSAGES_ENABLED
        )

    # ======================================
    # Validate Participant Role
    # ======================================

    def get_role_name(
        self,
        role: str,
    ) -> str:

        role_name = self.PARTICIPANT_ROLES.get(
            role
        )

        if role_name is None:

            raise ChatServiceError(
                code=ChatErrorCode.INVALID_SYSTEM_EVENT,
                message="Invalid system event participant role.",
            )

        return role_name

    # ======================================
    # Build Session Event Key
    # ======================================

    @staticmethod
    def build_session_event_key(
        event_type: ChatSystemEventType,
    ) -> str:

        return f"session:{event_type.value}"

    # ======================================
    # Build Participant Event Key
    # ======================================

    @staticmethod
    def build_participant_event_key(
        *,
        event_type: ChatSystemEventType,
        user_id: UUID,
        connection_id: UUID,
    ) -> str:

        return (
            f"participant:{event_type.value}:"
            f"{user_id}:{connection_id}"
        )

    # ======================================
    # Build Time Warning Event Key
    # ======================================

    @staticmethod
    def build_warning_event_key(
        remaining_seconds: int,
    ) -> str:

        return (
            f"session:time_warning:"
            f"{remaining_seconds}"
        )

    # ======================================
    # Format Remaining Session Time
    # ======================================

    @staticmethod
    def format_remaining_time(
        remaining_seconds: int,
    ) -> str:

        if (
            isinstance(remaining_seconds, bool)
            or not isinstance(remaining_seconds, int)
            or remaining_seconds <= 0
        ):

            raise ChatServiceError(
                code=ChatErrorCode.INVALID_SYSTEM_EVENT,
                message="Remaining time must be a positive integer.",
            )

        minutes, seconds = divmod(
            remaining_seconds,
            60,
        )

        parts = []

        if minutes:

            unit = (
                "minute"
                if minutes == 1
                else "minutes"
            )

            parts.append(
                f"{minutes} {unit}"
            )

        if seconds:

            unit = (
                "second"
                if seconds == 1
                else "seconds"
            )

            parts.append(
                f"{seconds} {unit}"
            )

        return " and ".join(parts)

    # ======================================
    # Persist and Deliver System Message
    # ======================================

    async def publish(
        self,
        *,
        session_id: UUID,
        event_type: ChatSystemEventType,
        event_key: str,
        content: str,
        broadcast: bool = True,
    ) -> ChatSystemMessageResult | None:

        if not self.is_enabled():

            return None

        payload = ChatSystemMessageRequest(
            session_id=session_id,
            system_event_type=event_type,
            system_event_key=event_key,
            content=content,
        )

        # Persist the system message before attempting
        # any real-time WebSocket delivery.

        persistence = (
            await chat_service.create_system_message(
                payload=payload,
            )
        )

        # Repeated lifecycle notifications must not
        # create or broadcast duplicate system messages.

        if persistence.duplicate:

            return ChatSystemMessageResult(
                message=persistence.message,
                duplicate=True,
            )

        if not broadcast:

            return ChatSystemMessageResult(
                message=persistence.message,
                duplicate=False,
            )

        try:

            delivery = (
                await chat_delivery_service
                .deliver_system_message(
                    persistence=persistence,
                )
            )

            return ChatSystemMessageResult(
                message=delivery.message,
                duplicate=delivery.duplicate,
                queued_count=delivery.queued_count,
                delivery_failed=delivery.delivery_failed,
            )

        except Exception as exc:

            # Delivery failure must not invalidate
            # an already committed database message.

            logger.warning(
                "System chat message delivery failed: %s",
                type(exc).__name__,
            )

            return ChatSystemMessageResult(
                message=persistence.message,
                duplicate=False,
                delivery_failed=True,
            )

    # ======================================
    # Publish Session Lifecycle Event
    # ======================================

    async def publish_session_event(
        self,
        *,
        session_id: UUID,
        event_type: ChatSystemEventType,
        broadcast: bool = True,
    ) -> ChatSystemMessageResult | None:

        content = self.SESSION_MESSAGES.get(
            event_type
        )

        if content is None:

            raise ChatServiceError(
                code=ChatErrorCode.INVALID_SYSTEM_EVENT,
                message="Unsupported session lifecycle event.",
            )

        event_key = self.build_session_event_key(
            event_type
        )

        return await self.publish(
            session_id=session_id,
            event_type=event_type,
            event_key=event_key,
            content=content,
            broadcast=broadcast,
        )

    # ======================================
    # Session Started
    # ======================================

    async def session_started(
        self,
        *,
        session_id: UUID,
    ) -> ChatSystemMessageResult | None:

        return await self.publish_session_event(
            session_id=session_id,
            event_type=(
                ChatSystemEventType.SESSION_STARTED
            ),
        )

    # ======================================
    # Session Completed
    # ======================================

    async def session_completed(
        self,
        *,
        session_id: UUID,
    ) -> ChatSystemMessageResult | None:

        return await self.publish_session_event(
            session_id=session_id,
            event_type=(
                ChatSystemEventType.SESSION_COMPLETED
            ),
            broadcast=False,
        )

    # ======================================
    # Session Cancelled
    # ======================================

    async def session_cancelled(
        self,
        *,
        session_id: UUID,
    ) -> ChatSystemMessageResult | None:

        return await self.publish_session_event(
            session_id=session_id,
            event_type=(
                ChatSystemEventType.SESSION_CANCELLED
            ),
            broadcast=False,
        )

    # ======================================
    # Session Expired
    # ======================================

    async def session_expired(
        self,
        *,
        session_id: UUID,
    ) -> ChatSystemMessageResult | None:

        return await self.publish_session_event(
            session_id=session_id,
            event_type=(
                ChatSystemEventType.SESSION_EXPIRED
            ),
            broadcast=False,
        )

    # ======================================
    # Participant Joined
    # ======================================

    async def participant_joined(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        connection_id: UUID,
        role: str,
    ) -> ChatSystemMessageResult | None:

        role_name = self.get_role_name(
            role
        )

        event_type = (
            ChatSystemEventType.PARTICIPANT_JOINED
        )

        event_key = (
            self.build_participant_event_key(
                event_type=event_type,
                user_id=user_id,
                connection_id=connection_id,
            )
        )

        return await self.publish(
            session_id=session_id,
            event_type=event_type,
            event_key=event_key,
            content=(
                f"{role_name} has joined the session."
            ),
        )

    # ======================================
    # Participant Left
    # ======================================

    async def participant_left(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        connection_id: UUID,
        role: str,
    ) -> ChatSystemMessageResult | None:

        role_name = self.get_role_name(
            role
        )

        event_type = (
            ChatSystemEventType.PARTICIPANT_LEFT
        )

        event_key = (
            self.build_participant_event_key(
                event_type=event_type,
                user_id=user_id,
                connection_id=connection_id,
            )
        )

        return await self.publish(
            session_id=session_id,
            event_type=event_type,
            event_key=event_key,
            content=(
                f"{role_name} has left the session."
            ),
        )

    # ======================================
    # Session Time Warning
    # ======================================

    async def session_time_warning(
        self,
        *,
        session_id: UUID,
        remaining_seconds: int,
    ) -> ChatSystemMessageResult | None:

        remaining_time = (
            self.format_remaining_time(
                remaining_seconds
            )
        )

        event_key = self.build_warning_event_key(
            remaining_seconds
        )

        return await self.publish(
            session_id=session_id,
            event_type=(
                ChatSystemEventType.SESSION_TIME_WARNING
            ),
            event_key=event_key,
            content=(
                f"{remaining_time} remaining "
                f"in this session."
            ),
        )


# ==========================================
# System Message Service Singleton
# ==========================================

chat_system_message_service = (
    ChatSystemMessageService()
)