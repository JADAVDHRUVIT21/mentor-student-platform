
import logging

from datetime import datetime, timezone

from fastapi import HTTPException, status

from sqlalchemy.exc import SQLAlchemyError

from app.db.database import AsyncSessionLocal

from app.models.session import SessionStatus

from app.schemas.session import SessionAccessResponse

from app.services.user_service import user_service

from app.services.session_access_service import (
    session_access_service,
)

from app.websocket.connection import (
    WebSocketConnection,
)

from app.websocket.manager import (
    websocket_manager,
)

from app.websocket.constants import (
    RoomState,
    WebSocketEventType,
    WebSocketErrorCode,
    WebSocketCloseCode,
    WebSocketCapability,
    WAITING_ROOM_ALLOWED_EVENTS,
    ACTIVE_SESSION_ALLOWED_EVENTS,
    EVENT_CAPABILITY_MAP,
)


logger = logging.getLogger(__name__)


# ==========================================
# WebSocket Permission Exception
# ==========================================

class WebSocketPermissionError(Exception):

    def __init__(
        self,
        *,
        code: WebSocketErrorCode,
        message: str,
        recoverable: bool = True,
        close_code: WebSocketCloseCode | None = None,
    ) -> None:

        super().__init__(message)

        self.code = code

        self.message = message

        self.recoverable = recoverable

        self.close_code = close_code


# ==========================================
# WebSocket Permission Service
# ==========================================

class WebSocketPermissionService:

    # ======================================
    # Get Current UTC Time
    # ======================================

    def get_current_time(self) -> datetime:

        return datetime.now(timezone.utc)

    # ======================================
    # Determine Room State
    # ======================================

    def get_room_state(
        self,
        access: SessionAccessResponse,
    ) -> RoomState:

        now = self.get_current_time()

        if now >= access.scheduled_end:

            return RoomState.CLOSED

        if not access.permissions.can_join:

            return RoomState.CLOSED

        if access.status == SessionStatus.IN_PROGRESS:

            return RoomState.ACTIVE

        if access.status == SessionStatus.CONFIRMED:

            return RoomState.WAITING

        return RoomState.CLOSED

    # ======================================
    # Validate Connection Identity
    # ======================================

    async def validate_connection(
        self,
        connection: WebSocketConnection,
    ) -> None:

        if not connection.is_connected:

            raise WebSocketPermissionError(
                code=WebSocketErrorCode.FORBIDDEN,
                message="WebSocket connection is not active.",
                recoverable=False,
                close_code=WebSocketCloseCode.FORBIDDEN,
            )

        if connection.is_token_expired:

            raise WebSocketPermissionError(
                code=WebSocketErrorCode.TOKEN_EXPIRED,
                message="Access token has expired.",
                recoverable=False,
                close_code=(
                    WebSocketCloseCode.AUTHENTICATION_REQUIRED
                ),
            )

        is_current = (
            await websocket_manager.is_current_connection(
                connection,
            )
        )

        if not is_current:

            raise WebSocketPermissionError(
                code=WebSocketErrorCode.FORBIDDEN,
                message="This connection is no longer active.",
                recoverable=False,
                close_code=(
                    WebSocketCloseCode.CONNECTION_REPLACED
                ),
            )

    # ======================================
    # Validate Session Access
    # ======================================

    def validate_session_access(
        self,
        access: SessionAccessResponse,
    ) -> None:

        now = self.get_current_time()

        if access.status == SessionStatus.CANCELLED:

            raise WebSocketPermissionError(
                code=WebSocketErrorCode.SESSION_NOT_AVAILABLE,
                message="This session has been cancelled.",
                recoverable=False,
                close_code=WebSocketCloseCode.SESSION_CANCELLED,
            )

        if access.status == SessionStatus.EXPIRED:

            raise WebSocketPermissionError(
                code=WebSocketErrorCode.SESSION_NOT_AVAILABLE,
                message="This session has expired.",
                recoverable=False,
                close_code=WebSocketCloseCode.SESSION_EXPIRED,
            )

        if (
            access.status == SessionStatus.COMPLETED
            or now >= access.scheduled_end
        ):

            raise WebSocketPermissionError(
                code=WebSocketErrorCode.SESSION_ENDED,
                message="This session has ended.",
                recoverable=False,
                close_code=WebSocketCloseCode.SESSION_ENDED,
            )

        if access.status in {
            SessionStatus.PENDING,
            SessionStatus.REJECTED,
        }:

            raise WebSocketPermissionError(
                code=WebSocketErrorCode.SESSION_NOT_AVAILABLE,
                message="This session is not available.",
                recoverable=False,
                close_code=(
                    WebSocketCloseCode.SESSION_NOT_AVAILABLE
                ),
            )

        if not access.permissions.can_join:

            raise WebSocketPermissionError(
                code=WebSocketErrorCode.FORBIDDEN,
                message="Session access is no longer allowed.",
                recoverable=False,
                close_code=WebSocketCloseCode.FORBIDDEN,
            )

        if now < access.join_available_at:

            raise WebSocketPermissionError(
                code=WebSocketErrorCode.SESSION_NOT_AVAILABLE,
                message="The session waiting room is not open.",
                recoverable=False,
                close_code=(
                    WebSocketCloseCode.SESSION_NOT_AVAILABLE
                ),
            )

    # ======================================
    # Refresh Session Access From Database
    # ======================================

    async def refresh_session_access(
        self,
        connection: WebSocketConnection,
    ) -> SessionAccessResponse:

        await self.validate_connection(
            connection,
        )

        try:

            async with AsyncSessionLocal() as db:

                current_user = (
                    await user_service.get_active_user(
                        db=db,
                        user_id=connection.user_id,
                    )
                )

                if current_user.role != connection.role.value:

                    raise WebSocketPermissionError(
                        code=WebSocketErrorCode.FORBIDDEN,
                        message="Your participant role has changed.",
                        recoverable=False,
                        close_code=WebSocketCloseCode.FORBIDDEN,
                    )

                access = (
                    await session_access_service
                    .get_session_access(
                        db=db,
                        current_user=current_user,
                        session_id=connection.session_id,
                    )
                )

        except HTTPException as exc:

            if exc.status_code == status.HTTP_404_NOT_FOUND:

                raise WebSocketPermissionError(
                    code=WebSocketErrorCode.SESSION_NOT_FOUND,
                    message="Session is unavailable or access is denied.",
                    recoverable=False,
                    close_code=(
                        WebSocketCloseCode.SESSION_NOT_FOUND
                    ),
                ) from None

            if exc.status_code in {
                status.HTTP_401_UNAUTHORIZED,
                status.HTTP_403_FORBIDDEN,
            }:

                raise WebSocketPermissionError(
                    code=WebSocketErrorCode.FORBIDDEN,
                    message="Session access has been revoked.",
                    recoverable=False,
                    close_code=WebSocketCloseCode.FORBIDDEN,
                ) from None

            if exc.status_code == status.HTTP_409_CONFLICT:

                raise WebSocketPermissionError(
                    code=WebSocketErrorCode.SESSION_NOT_AVAILABLE,
                    message="Session is no longer available.",
                    recoverable=False,
                    close_code=(
                        WebSocketCloseCode.SESSION_NOT_AVAILABLE
                    ),
                ) from None

            if exc.status_code >= 500:

                raise WebSocketPermissionError(
                    code=WebSocketErrorCode.SERVICE_UNAVAILABLE,
                    message="Unable to verify session permissions.",
                    recoverable=False,
                    close_code=WebSocketCloseCode.TRY_AGAIN_LATER,
                ) from None

            raise WebSocketPermissionError(
                code=WebSocketErrorCode.FORBIDDEN,
                message="Session authorization failed.",
                recoverable=False,
                close_code=WebSocketCloseCode.FORBIDDEN,
            ) from None

        except SQLAlchemyError:

            logger.warning(
                "Database error during WebSocket permission refresh."
            )

            raise WebSocketPermissionError(
                code=WebSocketErrorCode.SERVICE_UNAVAILABLE,
                message="Session authorization is temporarily unavailable.",
                recoverable=False,
                close_code=WebSocketCloseCode.TRY_AGAIN_LATER,
            ) from None

        # Recheck identity after asynchronous database
        # operations in case this connection was replaced.

        await self.validate_connection(
            connection,
        )

        if (
            access.session_id != connection.session_id
            or access.role != connection.role.value
        ):

            raise WebSocketPermissionError(
                code=WebSocketErrorCode.FORBIDDEN,
                message="Invalid session participant identity.",
                recoverable=False,
                close_code=WebSocketCloseCode.FORBIDDEN,
            )

        # Store the latest authoritative session state.

        connection.update_session_access(
            access,
        )

        self.validate_session_access(
            access,
        )

        room_state = self.get_room_state(
            access,
        )

        if room_state != RoomState.CLOSED:

            await websocket_manager.update_room_state(
                session_id=connection.session_id,
                state=room_state,
            )

        return access

    # ======================================
    # Check Session Capability
    # ======================================

    def has_capability(
        self,
        access: SessionAccessResponse,
        capability: WebSocketCapability,
    ) -> bool:

        permissions = access.permissions

        if capability == WebSocketCapability.JOIN:

            return permissions.can_join

        if capability == WebSocketCapability.CHAT:

            return permissions.can_chat

        if capability == WebSocketCapability.EDIT_CODE:

            return permissions.can_edit_code

        if capability == WebSocketCapability.VIDEO:

            return permissions.can_use_video

        return False

    # ======================================
    # Validate Collaboration Time Window
    # ======================================

    def validate_collaboration_window(
        self,
        access: SessionAccessResponse,
    ) -> None:

        now = self.get_current_time()

        if access.status != SessionStatus.IN_PROGRESS:

            raise WebSocketPermissionError(
                code=WebSocketErrorCode.CAPABILITY_NOT_ALLOWED,
                message=(
                    "Collaboration is available only "
                    "after the mentor starts the session."
                ),
            )

        if now < access.scheduled_start:

            raise WebSocketPermissionError(
                code=WebSocketErrorCode.CAPABILITY_NOT_ALLOWED,
                message="The scheduled session has not started.",
            )

        if now >= access.scheduled_end:

            raise WebSocketPermissionError(
                code=WebSocketErrorCode.SESSION_ENDED,
                message="The scheduled session has ended.",
                recoverable=False,
                close_code=WebSocketCloseCode.SESSION_ENDED,
            )

    # ======================================
    # Validate Incoming Event
    # ======================================

    async def authorize_event(
        self,
        *,
        connection: WebSocketConnection,
        event_type: WebSocketEventType,
        refresh: bool = False,
    ) -> SessionAccessResponse:

        await self.validate_connection(
            connection,
        )

        # Authentication is allowed only during
        # the initial connection handshake.

        if event_type == WebSocketEventType.AUTHENTICATE:

            raise WebSocketPermissionError(
                code=WebSocketErrorCode.INVALID_EVENT_TYPE,
                message="This connection is already authenticated.",
            )

        if (
            event_type not in ACTIVE_SESSION_ALLOWED_EVENTS
            and event_type not in WAITING_ROOM_ALLOWED_EVENTS
        ):

            raise WebSocketPermissionError(
                code=WebSocketErrorCode.UNSUPPORTED_EVENT,
                message="This event is not allowed.",
            )

        access = connection.session_access

        if refresh:

            access = await self.refresh_session_access(
                connection,
            )

        self.validate_session_access(
            access,
        )

        room_state = self.get_room_state(
            access,
        )

        # ==================================
        # Waiting Room Permissions
        # ==================================

        if room_state == RoomState.WAITING:

            if event_type not in WAITING_ROOM_ALLOWED_EVENTS:

                raise WebSocketPermissionError(
                    code=WebSocketErrorCode.CAPABILITY_NOT_ALLOWED,
                    message=(
                        "Please wait until the mentor "
                        "starts the session."
                    ),
                )

            return access

        # ==================================
        # Closed Room Protection
        # ==================================

        if room_state == RoomState.CLOSED:

            raise WebSocketPermissionError(
                code=WebSocketErrorCode.SESSION_NOT_AVAILABLE,
                message="Session room is closed.",
                recoverable=False,
                close_code=(
                    WebSocketCloseCode.SESSION_NOT_AVAILABLE
                ),
            )

        # ==================================
        # Active Room Permissions
        # ==================================

        if event_type not in ACTIVE_SESSION_ALLOWED_EVENTS:

            raise WebSocketPermissionError(
                code=WebSocketErrorCode.UNSUPPORTED_EVENT,
                message="This event is not allowed.",
            )

        capability = EVENT_CAPABILITY_MAP.get(
            event_type,
        )

        # Heartbeat events do not require
        # collaboration capabilities.

        if capability is None:

            return access

        self.validate_collaboration_window(
            access,
        )

        if not self.has_capability(
            access,
            capability,
        ):

            raise WebSocketPermissionError(
                code=WebSocketErrorCode.CAPABILITY_NOT_ALLOWED,
                message=(
                    f"The {capability.value} capability "
                    "is not currently available."
                ),
            )

        return access

    # ======================================
    # Explicit Capability Authorization
    # ======================================

    async def authorize_capability(
        self,
        *,
        connection: WebSocketConnection,
        capability: WebSocketCapability,
        refresh: bool = True,
    ) -> SessionAccessResponse:

        await self.validate_connection(
            connection,
        )

        access = connection.session_access

        if refresh:

            access = await self.refresh_session_access(
                connection,
            )

        self.validate_session_access(
            access,
        )

        if capability != WebSocketCapability.JOIN:

            self.validate_collaboration_window(
                access,
            )

        if not self.has_capability(
            access,
            capability,
        ):

            raise WebSocketPermissionError(
                code=WebSocketErrorCode.CAPABILITY_NOT_ALLOWED,
                message=(
                    f"The {capability.value} capability "
                    "is not currently available."
                ),
            )

        return access

    # ======================================
    # Calculate Remaining Session Time
    # ======================================

    def get_remaining_seconds(
        self,
        access: SessionAccessResponse,
    ) -> int:

        remaining = (
            access.scheduled_end
            - self.get_current_time()
        ).total_seconds()

        return max(
            0,
            int(remaining),
        )

    # ======================================
    # Check Permission Changes
    # ======================================

    def permissions_changed(
        self,
        previous_access: SessionAccessResponse,
        current_access: SessionAccessResponse,
    ) -> bool:

        return (
            previous_access.permissions
            != current_access.permissions
        )

    # ======================================
    # Check Session Status Changes
    # ======================================

    def status_changed(
        self,
        previous_access: SessionAccessResponse,
        current_access: SessionAccessResponse,
    ) -> bool:

        return (
            previous_access.status
            != current_access.status
        )


# ==========================================
# Global WebSocket Permission Service
# ==========================================

websocket_permission_service = (
    WebSocketPermissionService()
)