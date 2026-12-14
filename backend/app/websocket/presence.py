
import asyncio
import logging

from datetime import datetime, timezone
from uuid import UUID

from app.db.database import AsyncSessionLocal

from app.models.session_event import SessionEventType

from app.services.session_service import session_service

from app.websocket.connection import WebSocketConnection

from app.websocket.manager import (
    ConnectionRegistrationResult,
    websocket_manager,
)

from app.websocket.events import websocket_event_service

from app.websocket.permissions import (
    websocket_permission_service,
)

from app.websocket.constants import (
    WebSocketEventType,
    WebSocketCloseCode,
)


logger = logging.getLogger(__name__)


# ==========================================
# Presence Configuration
# ==========================================

PRESENCE_DATABASE_TIMEOUT_SECONDS = 5


# ==========================================
# WebSocket Presence Service
# ==========================================

class WebSocketPresenceService:

    # ======================================
    # Current UTC Time
    # ======================================

    def get_current_time(self) -> datetime:

        return datetime.now(timezone.utc)

    # ======================================
    # Record Participant Activity
    # ======================================

    async def record_activity(
        self,
        *,
        connection: WebSocketConnection,
        event_type: SessionEventType,
        reason: str | None = None,
    ) -> bool:

        event_data = {
            "source": "websocket",
            "connection_id": str(
                connection.connection_id,
            ),
            "role": connection.role.value,
            "timestamp": (
                self.get_current_time().isoformat()
            ),
        }

        if reason is not None:

            event_data["reason"] = reason

        try:

            async with asyncio.timeout(
                PRESENCE_DATABASE_TIMEOUT_SECONDS,
            ):

                async with AsyncSessionLocal() as db:

                    try:

                        await session_service.record_event(
                            db=db,
                            session_id=connection.session_id,
                            event_type=event_type,
                            actor_id=connection.user_id,
                            event_data=event_data,
                        )

                        await db.commit()

                    except Exception:

                        await db.rollback()

                        raise

            return True

        except asyncio.CancelledError:

            raise

        except Exception as exc:

            logger.warning(
                "Unable to record participant activity: "
                "connection=%s event=%s error=%s",
                connection.connection_id,
                event_type.value,
                type(exc).__name__,
            )

            return False

    # ======================================
    # Check Participant Online Status
    # ======================================

    async def is_participant_online(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
    ) -> bool:

        connection = (
            await websocket_manager.get_connection(
                session_id=session_id,
                user_id=user_id,
            )
        )

        if connection is None:

            return False

        if not connection.is_connected:

            return False

        if connection.is_token_expired:

            return False

        if connection.is_heartbeat_expired:

            return False

        if (
            self.get_current_time()
            >= connection.session_access.scheduled_end
        ):

            return False

        return await websocket_manager.is_current_connection(
            connection,
        )

    # ======================================
    # Retrieve Presence Snapshot
    # ======================================

    async def get_presence_snapshot(
        self,
        connection: WebSocketConnection,
    ) -> dict:

        await websocket_permission_service.validate_connection(
            connection,
        )

        participants = (
            await websocket_event_service
            .get_session_participants(
                connection,
            )
        )

        participant_data = []

        for participant in participants:

            is_online = await self.is_participant_online(
                session_id=connection.session_id,
                user_id=participant.user_id,
            )

            data = participant.model_dump(
                mode="json",
            )

            data["is_online"] = is_online

            if not is_online:

                data["connected_at"] = None

            participant_data.append(
                data,
            )

        online_count = sum(
            participant["is_online"]
            for participant in participant_data
        )

        return {
            "participants": participant_data,
            "online_count": online_count,
        }

    # ======================================
    # Send Presence To Individual Participant
    # ======================================

    async def send_presence(
        self,
        connection: WebSocketConnection,
    ) -> bool:

        payload = await self.get_presence_snapshot(
            connection,
        )

        return await websocket_event_service.send_event(
            connection=connection,
            event_type=(
                WebSocketEventType.PRESENCE_UPDATE
            ),
            payload=payload,
        )

    # ======================================
    # Broadcast Current Presence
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

        for connection in connections:

            if not await self.is_participant_online(
                session_id=session_id,
                user_id=connection.user_id,
            ):

                continue

            try:

                payload = (
                    await self.get_presence_snapshot(
                        connection,
                    )
                )

                return await websocket_event_service.broadcast_event(
                    session_id=session_id,
                    event_type=(
                        WebSocketEventType.PRESENCE_UPDATE
                    ),
                    payload=payload,
                    source_connection=connection,
                )

            except asyncio.CancelledError:

                raise

            except Exception as exc:

                logger.warning(
                    "Presence snapshot failed: "
                    "session=%s error=%s",
                    session_id,
                    type(exc).__name__,
                )

        return 0

    # ======================================
    # Handle Participant Joined
    # ======================================

    async def handle_participant_joined(
        self,
        *,
        connection: WebSocketConnection,
        registration: ConnectionRegistrationResult,
    ) -> bool:

        await websocket_permission_service.validate_connection(
            connection,
        )

        if (
            registration.session_id
            != connection.session_id
            or registration.connection_id
            != connection.connection_id
        ):

            raise ValueError(
                "Invalid connection registration."
            )

        # Send initial room information.

        room_joined = (
            await websocket_event_service.send_room_joined(
                connection,
            )
        )

        if not room_joined:

            return False

        room_state_sent = (
            await websocket_event_service.send_room_state(
                connection,
            )
        )

        if not room_state_sent:

            return False

        await websocket_permission_service.validate_connection(
            connection,
        )

        # Record actual WebSocket connection activity.
        # This is separate from HTTP join authorization.

        await self.record_activity(
            connection=connection,
            event_type=SessionEventType.JOINED,
            reason=(
                "connection_replaced"
                if registration.connection_replaced
                else "participant_connected"
            ),
        )

        if not await websocket_manager.is_current_connection(
            connection,
        ):

            return False

        # Replacing an existing connection must not
        # generate an unnecessary offline/online cycle.

        if not registration.connection_replaced:

            await websocket_event_service.notify_participant_joined(
                connection,
            )

            await websocket_event_service.broadcast_event(
                session_id=connection.session_id,
                event_type=(
                    WebSocketEventType.PARTICIPANT_ONLINE
                ),
                payload={
                    "participant": (
                        connection.to_participant_info()
                        .model_dump(mode="json")
                    ),
                },
                exclude_user_id=connection.user_id,
                source_connection=connection,
            )

        await self.broadcast_presence(
            connection.session_id,
        )

        logger.info(
            "Participant connected: "
            "session=%s connection=%s role=%s replaced=%s",
            connection.session_id,
            connection.connection_id,
            connection.role.value,
            registration.connection_replaced,
        )

        return await websocket_manager.is_current_connection(
            connection,
        )

    # ======================================
    # Handle Participant Left
    # ======================================

    async def handle_participant_left(
        self,
        *,
        connection: WebSocketConnection,
        was_removed: bool,
        reason: str = "participant_disconnected",
    ) -> bool:

        # Only the removal of a current registered
        # connection should trigger departure events.

        if not was_removed:

            return False

        await self.record_activity(
            connection=connection,
            event_type=SessionEventType.LEFT,
            reason=reason,
        )

        # A participant may already have reconnected
        # while the departure event was being recorded.

        replacement = (
            await websocket_manager.get_connection(
                session_id=connection.session_id,
                user_id=connection.user_id,
            )
        )

        if replacement is not None:

            await self.broadcast_presence(
                connection.session_id,
            )

            return False

        await websocket_event_service.notify_participant_left(
            connection,
        )

        participant = (
            connection.to_participant_info()
            .model_dump(mode="json")
        )

        participant["is_online"] = False

        participant["connected_at"] = None

        # Check again before announcing offline status.

        if not await self.is_participant_online(
            session_id=connection.session_id,
            user_id=connection.user_id,
        ):

            await websocket_event_service.broadcast_event(
                session_id=connection.session_id,
                event_type=(
                    WebSocketEventType.PARTICIPANT_OFFLINE
                ),
                payload={
                    "participant": participant,
                },
                exclude_user_id=connection.user_id,
            )

        await self.broadcast_presence(
            connection.session_id,
        )

        logger.info(
            "Participant disconnected: "
            "session=%s connection=%s role=%s",
            connection.session_id,
            connection.connection_id,
            connection.role.value,
        )

        return True

    # ======================================
    # Disconnect With Presence Notification
    # ======================================

    async def disconnect_participant(
        self,
        *,
        connection: WebSocketConnection,
        code: WebSocketCloseCode = (
            WebSocketCloseCode.NORMAL_CLOSURE
        ),
        reason: str = "participant_disconnected",
    ) -> bool:

        was_removed = (
            await websocket_manager.disconnect(
                connection,
                code=code,
                reason=reason,
            )
        )

        await self.handle_participant_left(
            connection=connection,
            was_removed=was_removed,
            reason=reason,
        )

        return was_removed

    # ======================================
    # Check Both Participants Online
    # ======================================

    async def are_both_participants_online(
        self,
        connection: WebSocketConnection,
    ) -> bool:

        snapshot = (
            await self.get_presence_snapshot(
                connection,
            )
        )

        return (
            len(snapshot["participants"]) == 2
            and snapshot["online_count"] == 2
        )


# ==========================================
# Global WebSocket Presence Service
# ==========================================

websocket_presence_service = (
    WebSocketPresenceService()
)