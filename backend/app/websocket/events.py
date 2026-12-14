import logging

from datetime import datetime, timezone
from typing import Any
from uuid import UUID

from app.db.database import AsyncSessionLocal

from app.models.session import SessionStatus

from app.schemas.session import SessionAccessResponse

from app.services.session_service import session_service

from app.websocket.connection import WebSocketConnection

from app.websocket.manager import websocket_manager

from app.websocket.permissions import (
    websocket_permission_service,
)

from app.websocket.constants import (
    RoomState,
    ParticipantRole,
    WebSocketEventType,
    WebSocketErrorCode,
    WebSocketCloseCode,
    EVENT_CAPABILITY_MAP,
    SESSION_TIME_WARNING_THRESHOLDS,
)

from app.websocket.schemas import (
    WebSocketPayload,
    ParticipantInfo,
    ParticipantPresencePayload,
    RoomStatePayload,
    SessionStatusPayload,
    PermissionsUpdatedPayload,
    SessionTimeWarningPayload,
    RoomClosedPayload,
    HeartbeatPayload,
    ErrorPayload,
    AcknowledgementPayload,
    create_outgoing_message,
)


logger = logging.getLogger(__name__)


# ==========================================
# WebSocket Event Service
# ==========================================

class WebSocketEventService:

    # ======================================
    # Current UTC Time
    # ======================================

    def get_current_time(self) -> datetime:

        return datetime.now(timezone.utc)

    # ======================================
    # Send Event to Individual Connection
    # ======================================

    async def send_event(
        self,
        *,
        connection: WebSocketConnection,
        event_type: WebSocketEventType,
        payload: WebSocketPayload | dict[str, Any] | None = None,
        request_id: UUID | None = None,
        sender_id: UUID | None = None,
    ) -> bool:

        message = create_outgoing_message(
            event_type,
            payload=payload,
            session_id=connection.session_id,
            sender_id=sender_id,
            request_id=request_id,
        )

        return await websocket_manager.send_to_connection(
            connection=connection,
            message=message,
        )

    # ======================================
    # Broadcast Event to Session Room
    # ======================================

    async def broadcast_event(
        self,
        *,
        session_id: UUID,
        event_type: WebSocketEventType,
        payload: WebSocketPayload | dict[str, Any] | None = None,
        exclude_user_id: UUID | None = None,
        exclude_connection_id: UUID | None = None,
        source_connection: WebSocketConnection | None = None,
        request_id: UUID | None = None,
    ) -> int:

        if source_connection is not None:

            if source_connection.session_id != session_id:

                return 0

            if not await websocket_manager.is_current_connection(
                source_connection,
            ):

                return 0

        message = create_outgoing_message(
            event_type,
            payload=payload,
            session_id=session_id,
            sender_id=(
                source_connection.user_id
                if source_connection is not None
                else None
            ),
            request_id=request_id,
        )

        return await websocket_manager.broadcast(
            session_id=session_id,
            message=message,
            exclude_user_id=exclude_user_id,
            exclude_connection_id=exclude_connection_id,
            source_connection=source_connection,
        )

    # ======================================
    # Forward Authorized Participant Event
    # ======================================

    async def forward_participant_event(
        self,
        *,
        connection: WebSocketConnection,
        event_type: WebSocketEventType,
        payload: WebSocketPayload,
        request_id: UUID | None = None,
    ) -> int:

        capability = EVENT_CAPABILITY_MAP.get(
            event_type,
        )

        if capability is None:

            raise ValueError(
                "This event cannot be forwarded."
            )

        await websocket_permission_service.authorize_event(
            connection=connection,
            event_type=event_type,
        )

        message = create_outgoing_message(
            event_type,
            payload=payload,
            session_id=connection.session_id,
            sender_id=connection.user_id,
            request_id=request_id,
        )

        participants = (
            await websocket_manager.get_room_connections(
                connection.session_id,
            )
        )

        delivered = 0

        for participant in participants:

            if participant.user_id == connection.user_id:

                continue

            if participant.is_token_expired:

                continue

            access = participant.session_access

            if not access.permissions.can_join:

                continue

            if access.status != SessionStatus.IN_PROGRESS:

                continue

            now = self.get_current_time()

            if not (
                access.scheduled_start
                <= now
                < access.scheduled_end
            ):

                continue

            if not websocket_permission_service.has_capability(
                access,
                capability,
            ):

                continue

            if not await websocket_manager.is_current_connection(
                connection,
            ):

                break

            queued = await websocket_manager.send_to_connection(
                connection=participant,
                message=message,
            )

            if queued:

                delivered += 1

        return delivered

    # ======================================
    # Send Structured Error
    # ======================================

    async def send_error(
        self,
        *,
        connection: WebSocketConnection,
        code: WebSocketErrorCode,
        message: str,
        recoverable: bool = True,
        request_id: UUID | None = None,
    ) -> bool:

        payload = ErrorPayload(
            code=code,
            message=message,
            recoverable=recoverable,
        )

        return await self.send_event(
            connection=connection,
            event_type=WebSocketEventType.ERROR,
            payload=payload,
            request_id=request_id,
        )

    # ======================================
    # Send Acknowledgement
    # ======================================

    async def send_acknowledgement(
        self,
        *,
        connection: WebSocketConnection,
        request_id: UUID,
        success: bool = True,
        message: str | None = None,
    ) -> bool:

        payload = AcknowledgementPayload(
            request_id=request_id,
            success=success,
            message=message,
        )

        return await self.send_event(
            connection=connection,
            event_type=(
                WebSocketEventType.ACKNOWLEDGEMENT
            ),
            payload=payload,
            request_id=request_id,
        )

    # ======================================
    # Send Heartbeat Ping
    # ======================================

    async def send_ping(
        self,
        connection: WebSocketConnection,
    ) -> bool:

        nonce = (
            connection.create_heartbeat_challenge()
        )

        payload = HeartbeatPayload(
            nonce=nonce,
        )

        return await self.send_event(
            connection=connection,
            event_type=WebSocketEventType.PING,
            payload=payload,
        )

    # ======================================
    # Send Heartbeat Pong
    # ======================================

    async def send_pong(
        self,
        *,
        connection: WebSocketConnection,
        nonce: UUID | None = None,
        request_id: UUID | None = None,
    ) -> bool:

        payload = HeartbeatPayload(
            nonce=nonce,
        )

        return await self.send_event(
            connection=connection,
            event_type=WebSocketEventType.PONG,
            payload=payload,
            request_id=request_id,
        )

    # ======================================
    # Retrieve All Session Participants
    # ======================================

    async def get_session_participants(
        self,
        connection: WebSocketConnection,
    ) -> list[ParticipantInfo]:

        await websocket_permission_service.validate_connection(
            connection,
        )

        async with AsyncSessionLocal() as db:

            session = (
                await session_service.get_session_by_id(
                    db=db,
                    session_id=connection.session_id,
                    load_relationships=True,
                )
            )

            if session is None:

                return []

            if connection.user_id not in {
                session.mentor_id,
                session.student_id,
            }:

                return []

            participants = [

                ParticipantInfo(
                    user_id=session.mentor.id,
                    full_name=session.mentor.full_name,
                    role=ParticipantRole.MENTOR,
                    avatar_url=session.mentor.avatar_url,
                ),

                ParticipantInfo(
                    user_id=session.student.id,
                    full_name=session.student.full_name,
                    role=ParticipantRole.STUDENT,
                    avatar_url=session.student.avatar_url,
                ),

            ]

        online_participants = (
            await websocket_manager.get_room_participants(
                connection.session_id,
            )
        )

        online_map = {

            participant.user_id: participant

            for participant in online_participants

        }

        return [

            online_map.get(
                participant.user_id,
                participant,
            )

            for participant in participants

        ]

    # ======================================
    # Send Current Room State
    # ======================================

    async def send_room_state(
        self,
        connection: WebSocketConnection,
    ) -> bool:

        access = (
            await websocket_permission_service
            .refresh_session_access(
                connection,
            )
        )

        participants = (
            await self.get_session_participants(
                connection,
            )
        )

        async with AsyncSessionLocal() as db:

            session = (
                await session_service.get_session_by_id(
                    db=db,
                    session_id=connection.session_id,
                    load_relationships=False,
                )
            )

            if session is None:

                return False

            programming_language = (
                session.programming_language
            )

        payload = RoomStatePayload(
            session_id=connection.session_id,
            room_state=(
                websocket_permission_service.get_room_state(
                    access,
                )
            ),
            session_status=access.status,
            programming_language=programming_language,
            scheduled_start=access.scheduled_start,
            scheduled_end=access.scheduled_end,
            remaining_seconds=(
                websocket_permission_service
                .get_remaining_seconds(access)
            ),
            participants=participants,
            permissions=access.permissions,
        )

        return await self.send_event(
            connection=connection,
            event_type=WebSocketEventType.ROOM_STATE,
            payload=payload,
        )

    # ======================================
    # Broadcast Room State
    # ======================================

    async def broadcast_room_state(
        self,
        session_id: UUID,
    ) -> int:

        connections = (
            await websocket_manager.get_room_connections(
                session_id,
            )
        )

        delivered = 0

        for connection in connections:

            if await self.send_room_state(
                connection,
            ):

                delivered += 1

        return delivered

    # ======================================
    # Notify Connection Joined Room
    # ======================================

    async def send_room_joined(
        self,
        connection: WebSocketConnection,
    ) -> bool:

        return await self.send_event(
            connection=connection,
            event_type=WebSocketEventType.ROOM_JOINED,
            payload={
                "connection_id": str(
                    connection.connection_id,
                ),
                "user_id": str(
                    connection.user_id,
                ),
                "role": connection.role.value,
                "connected_at": (
                    connection.connected_at.isoformat()
                ),
            },
        )

    # ======================================
    # Notify Participant Joined
    # ======================================

    async def notify_participant_joined(
        self,
        connection: WebSocketConnection,
    ) -> int:

        payload = ParticipantPresencePayload(
            participant=(
                connection.to_participant_info()
            ),
        )

        delivered = await self.broadcast_event(
            session_id=connection.session_id,
            event_type=(
                WebSocketEventType.PARTICIPANT_JOINED
            ),
            payload=payload,
            exclude_user_id=connection.user_id,
            source_connection=connection,
        )

        if await websocket_manager.is_current_connection(connection):
            await self.publish_chat_system_event(
                "participant_joined", session_id=connection.session_id,
                user_id=connection.user_id, connection_id=connection.connection_id,
                role=connection.role.value,
            )
        return delivered

    # ======================================
    # Notify Participant Left
    # ======================================

    async def notify_participant_left(
        self,
        connection: WebSocketConnection,
    ) -> int:

        # Do not announce an offline participant
        # if a replacement connection already exists.

        replacement = (
            await websocket_manager.get_connection(
                session_id=connection.session_id,
                user_id=connection.user_id,
            )
        )

        if replacement is not None:

            return 0

        participant = ParticipantInfo(
            user_id=connection.user_id,
            full_name=connection.full_name,
            role=connection.role,
            avatar_url=connection.avatar_url,
            is_online=False,
            connected_at=None,
        )

        payload = ParticipantPresencePayload(
            participant=participant,
        )

        delivered = await self.broadcast_event(
            session_id=connection.session_id,
            event_type=(
                WebSocketEventType.PARTICIPANT_LEFT
            ),
            payload=payload,
            exclude_user_id=connection.user_id,
        )

        if await websocket_manager.get_connection(
            session_id=connection.session_id, user_id=connection.user_id,
        ) is None:
            await self.publish_chat_system_event(
                "participant_left", session_id=connection.session_id,
                user_id=connection.user_id, connection_id=connection.connection_id,
                role=connection.role.value,
            )
        return delivered

    # ======================================
    # Broadcast Participant Presence
    # ======================================

    async def broadcast_presence(
        self,
        session_id: UUID,
    ) -> int:

        connections = (
            await websocket_manager.get_room_connections(
                session_id,
            )
        )

        if not connections:

            return 0

        participants = (
            await self.get_session_participants(
                connections[0],
            )
        )

        return await self.broadcast_event(
            session_id=session_id,
            event_type=WebSocketEventType.PRESENCE_UPDATE,
            payload={
                "participants": [

                    participant.model_dump(
                        mode="json",
                    )

                    for participant in participants

                ],
                "online_count": sum(
                    participant.is_online
                    for participant in participants
                ),
            },
        )

    # ======================================
    # Send Updated Session Permissions
    # ======================================

    async def send_permissions_updated(
        self,
        connection: WebSocketConnection,
    ) -> bool:

        payload = PermissionsUpdatedPayload(
            permissions=(
                connection.session_access.permissions
            ),
        )

        return await self.send_event(
            connection=connection,
            event_type=(
                WebSocketEventType.PERMISSIONS_UPDATED
            ),
            payload=payload,
        )

    # ======================================
    # Broadcast Session Status Change
    # ======================================

    async def broadcast_session_status(
        self,
        *,
        access: SessionAccessResponse,
        previous_status: SessionStatus | None = None,
        message: str | None = None,
    ) -> int:

        room_state = (
            websocket_permission_service.get_room_state(
                access,
            )
        )

        payload = SessionStatusPayload(
            session_id=access.session_id,
            previous_status=previous_status,
            status=access.status,
            room_state=room_state,
            scheduled_start=access.scheduled_start,
            scheduled_end=access.scheduled_end,
            message=message,
        )

        return await self.broadcast_event(
            session_id=access.session_id,
            event_type=(
                WebSocketEventType.SESSION_STATUS_CHANGED
            ),
            payload=payload,
        )

    # ======================================
    # Notify Session Started
    # ======================================

    async def notify_session_started(
        self,
        access: SessionAccessResponse,
    ) -> int:

        if access.status != SessionStatus.IN_PROGRESS:

            return 0

        if (
            websocket_permission_service.get_room_state(
                access,
            )
            != RoomState.ACTIVE
        ):

            return 0

        payload = SessionStatusPayload(
            session_id=access.session_id,
            previous_status=SessionStatus.CONFIRMED,
            status=access.status,
            room_state=RoomState.ACTIVE,
            scheduled_start=access.scheduled_start,
            scheduled_end=access.scheduled_end,
            message="The mentor has started the session.",
        )

        delivered = await self.broadcast_event(
            session_id=access.session_id,
            event_type=WebSocketEventType.SESSION_STARTED,
            payload=payload,
        )

        await self.publish_chat_system_event(
            "session_started", session_id=access.session_id,
        )
        return delivered

    # ======================================
    # Send Session Time Warnings
    # ======================================

    async def send_session_time_warnings(
        self,
        access: SessionAccessResponse,
    ) -> int:

        if access.status != SessionStatus.IN_PROGRESS:

            return 0

        remaining_seconds = (
            websocket_permission_service
            .get_remaining_seconds(access)
        )

        if remaining_seconds <= 0:

            return 0

        eligible_thresholds = [

            threshold

            for threshold in SESSION_TIME_WARNING_THRESHOLDS

            if remaining_seconds <= threshold

        ]

        if not eligible_thresholds:

            return 0

        # Send only the most urgent eligible warning.

        threshold = min(
            eligible_thresholds,
        )

        should_send = (
            await websocket_manager.register_time_warning(
                session_id=access.session_id,
                threshold_seconds=threshold,
            )
        )

        if not should_send:

            return 0

        # Mark older warnings as handled so they
        # are not delivered after a newer warning.

        for older_threshold in eligible_thresholds:

            if older_threshold != threshold:

                await websocket_manager.register_time_warning(
                    session_id=access.session_id,
                    threshold_seconds=older_threshold,
                )

        if threshold == 300:

            warning_message = (
                "Your session will end in 5 minutes or less."
            )

        elif threshold == 60:

            warning_message = (
                "Your session will end in 1 minute or less."
            )

        else:

            warning_message = (
                "Your session is about to end."
            )

        payload = SessionTimeWarningPayload(
            remaining_seconds=remaining_seconds,
            threshold_seconds=threshold,
            scheduled_end=access.scheduled_end,
            message=warning_message,
        )

        delivered = await self.broadcast_event(
            session_id=access.session_id,
            event_type=(
                WebSocketEventType.SESSION_TIME_WARNING
            ),
            payload=payload,
        )

    async def publish_chat_system_event(
        self, method: str, **kwargs: Any,
    ) -> int:
        # Call only after the originating database transaction commits.
        from app.chat.system import chat_system_message_service

        try:
            result = await getattr(chat_system_message_service, method)(**kwargs)
            return result.queued_count if result is not None else 0
        except Exception as exc:
            logger.warning("System chat publication failed: %s", type(exc).__name__)
            return 0

    async def broadcast_system_message(
        self, *, session_id: UUID, content: str,
    ) -> int:
        # Legacy callers have no stable event identity. Do not emit an
        # invalid text-only chat payload or guess a lifecycle event.
        logger.warning("Legacy system chat call ignored; use a typed lifecycle event.")
        return 0

        await self.publish_chat_system_event(
            "session_time_warning", session_id=access.session_id,
            remaining_seconds=threshold,
        )
        return delivered

    # ======================================
    # Notify Room Closure
    # ======================================

    async def notify_room_closed(
        self,
        *,
        session_id: UUID,
        status: SessionStatus,
        reason: str,
    ) -> int:

        payload = RoomClosedPayload(
            session_id=session_id,
            status=status,
            reason=reason,
        )

        delivered = await self.broadcast_event(
            session_id=session_id,
            event_type=WebSocketEventType.ROOM_CLOSED,
            payload=payload,
        )

        method = {
            SessionStatus.COMPLETED: "session_completed",
            SessionStatus.CANCELLED: "session_cancelled",
            SessionStatus.EXPIRED: "session_expired",
        }.get(status)
        if method is not None:
            await self.publish_chat_system_event(method, session_id=session_id)
        return delivered

    # ======================================
    # Determine Session Close Code
    # ======================================

    def get_session_close_code(
        self,
        status: SessionStatus,
    ) -> WebSocketCloseCode:

        if status == SessionStatus.COMPLETED:

            return WebSocketCloseCode.SESSION_ENDED

        if status == SessionStatus.CANCELLED:

            return WebSocketCloseCode.SESSION_CANCELLED

        if status == SessionStatus.EXPIRED:

            return WebSocketCloseCode.SESSION_EXPIRED

        return WebSocketCloseCode.SESSION_NOT_AVAILABLE

    # ======================================
    # Determine Terminal Session Event
    # ======================================

    def get_terminal_session_event(
        self,
        status: SessionStatus,
    ) -> WebSocketEventType:

        if status == SessionStatus.COMPLETED:

            return WebSocketEventType.SESSION_COMPLETED

        if status == SessionStatus.CANCELLED:

            return WebSocketEventType.SESSION_CANCELLED

        if status == SessionStatus.EXPIRED:

            return WebSocketEventType.SESSION_EXPIRED

        return WebSocketEventType.SESSION_STATUS_CHANGED


# ==========================================
# Global WebSocket Event Service
# ==========================================

websocket_event_service = (
    WebSocketEventService()
)
