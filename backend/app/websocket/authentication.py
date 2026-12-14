
import asyncio
import logging

from dataclasses import dataclass
from datetime import datetime, timezone
from uuid import UUID

from fastapi import (
    HTTPException,
    WebSocket,
    WebSocketDisconnect,
    status,
)

from pydantic import ValidationError

from sqlalchemy.exc import SQLAlchemyError

from anyio import to_thread

from app.core.config import settings

from app.core.security import verify_access_token

from app.db.database import AsyncSessionLocal

from app.models.session import SessionStatus

from app.schemas.session import SessionAccessResponse

from app.services.user_service import user_service

from app.services.session_access_service import (
    session_access_service,
)

from app.websocket.constants import (
    WEBSOCKET_AUTH_TIMEOUT_SECONDS,
    WEBSOCKET_MAX_MESSAGE_SIZE_BYTES,
    WebSocketEventType,
    WebSocketErrorCode,
    WebSocketCloseCode,
    ParticipantRole,
)

from app.websocket.schemas import (
    AuthenticationPayload,
    AuthenticationSuccessPayload,
    ErrorPayload,
    WebSocketIncomingMessage,
    parse_incoming_message,
    create_outgoing_message,
)


logger = logging.getLogger(__name__)


# ==========================================
# WebSocket Authentication Exception
# ==========================================

class WebSocketAuthenticationError(Exception):

    def __init__(
        self,
        *,
        code: WebSocketErrorCode,
        message: str,
        close_code: WebSocketCloseCode,
    ) -> None:

        super().__init__(message)

        self.code = code

        self.message = message

        self.close_code = close_code


# ==========================================
# Authenticated WebSocket User
# ==========================================

@dataclass(frozen=True, slots=True)
class WebSocketAuthenticatedUser:

    user_id: UUID

    session_id: UUID

    full_name: str

    role: ParticipantRole

    avatar_url: str | None

    token_expires_at: datetime

    session_access: SessionAccessResponse

    @property
    def is_token_expired(self) -> bool:

        return (
            datetime.now(timezone.utc)
            >= self.token_expires_at
        )


# ==========================================
# WebSocket Authentication Service
# ==========================================

class WebSocketAuthenticationService:

    # ======================================
    # Validate WebSocket Origin
    # ======================================

    def validate_origin(
        self,
        websocket: WebSocket,
    ) -> None:

        origin = websocket.headers.get(
            "origin",
        )

        allowed_origins = {

            value.rstrip("/")

            for value in settings.CORS_ORIGINS

            if value and value != "*"

        }

        if (
            origin is None
            or origin.rstrip("/") not in allowed_origins
        ):

            raise WebSocketAuthenticationError(
                code=WebSocketErrorCode.INVALID_ORIGIN,
                message="WebSocket origin is not allowed.",
                close_code=WebSocketCloseCode.FORBIDDEN,
            )

    # ======================================
    # Receive Authentication Message
    # ======================================

    async def receive_authentication_message(
        self,
        websocket: WebSocket,
    ) -> tuple[
        WebSocketIncomingMessage,
        AuthenticationPayload,
    ]:

        frame = await websocket.receive()

        if frame.get("type") == "websocket.disconnect":

            raise WebSocketDisconnect(
                code=frame.get("code", 1000),
            )

        raw_message = frame.get("text")

        if not isinstance(raw_message, str):

            raise WebSocketAuthenticationError(
                code=WebSocketErrorCode.INVALID_MESSAGE,
                message="Authentication requires a JSON text message.",
                close_code=WebSocketCloseCode.UNSUPPORTED_DATA,
            )

        message_size = len(
            raw_message.encode("utf-8"),
        )

        if message_size > WEBSOCKET_MAX_MESSAGE_SIZE_BYTES:

            raise WebSocketAuthenticationError(
                code=WebSocketErrorCode.MESSAGE_TOO_LARGE,
                message="Authentication message is too large.",
                close_code=WebSocketCloseCode.MESSAGE_TOO_BIG,
            )

        try:

            message, payload = parse_incoming_message(
                raw_message,
            )

        except (ValidationError, ValueError):

            raise WebSocketAuthenticationError(
                code=WebSocketErrorCode.INVALID_PAYLOAD,
                message="Invalid authentication message.",
                close_code=WebSocketCloseCode.INVALID_PAYLOAD,
            ) from None

        if (
            message.type != WebSocketEventType.AUTHENTICATE
            or not isinstance(payload, AuthenticationPayload)
        ):

            raise WebSocketAuthenticationError(
                code=WebSocketErrorCode.AUTHENTICATION_REQUIRED,
                message="The first message must authenticate the connection.",
                close_code=WebSocketCloseCode.AUTHENTICATION_REQUIRED,
            )

        return message, payload

    # ======================================
    # Verify Supabase JWT
    # ======================================

    async def verify_token(
        self,
        payload: AuthenticationPayload,
    ) -> tuple[UUID, datetime]:

        access_token = (
            payload.access_token.get_secret_value()
        )

        try:

            token_payload = await to_thread.run_sync(
                verify_access_token,
                access_token,
                abandon_on_cancel=True,
            )

        except HTTPException as exc:

            if (
                exc.status_code
                == status.HTTP_503_SERVICE_UNAVAILABLE
            ):

                raise WebSocketAuthenticationError(
                    code=WebSocketErrorCode.SERVICE_UNAVAILABLE,
                    message="Authentication service is temporarily unavailable.",
                    close_code=WebSocketCloseCode.TRY_AGAIN_LATER,
                ) from None

            if exc.detail == "Access token has expired.":

                raise WebSocketAuthenticationError(
                    code=WebSocketErrorCode.TOKEN_EXPIRED,
                    message="Access token has expired.",
                    close_code=WebSocketCloseCode.AUTHENTICATION_REQUIRED,
                ) from None

            raise WebSocketAuthenticationError(
                code=WebSocketErrorCode.INVALID_TOKEN,
                message="Invalid authentication credentials.",
                close_code=WebSocketCloseCode.AUTHENTICATION_REQUIRED,
            ) from None

        try:

            user_id = UUID(
                str(token_payload["sub"]),
            )

            expires_at = datetime.fromtimestamp(
                int(token_payload["exp"]),
                tz=timezone.utc,
            )

        except (
            KeyError,
            ValueError,
            TypeError,
            OverflowError,
            OSError,
        ):

            raise WebSocketAuthenticationError(
                code=WebSocketErrorCode.INVALID_TOKEN,
                message="Invalid token claims.",
                close_code=WebSocketCloseCode.AUTHENTICATION_REQUIRED,
            ) from None

        # Do not apply JWT clock-skew leeway to
        # the lifetime of an active connection.

        if datetime.now(timezone.utc) >= expires_at:

            raise WebSocketAuthenticationError(
                code=WebSocketErrorCode.TOKEN_EXPIRED,
                message="Access token has expired.",
                close_code=WebSocketCloseCode.AUTHENTICATION_REQUIRED,
            )

        return user_id, expires_at

    # ======================================
    # Validate Session Access
    # ======================================

    def validate_session_access(
        self,
        access: SessionAccessResponse,
    ) -> None:

        if access.permissions.can_join:

            return

        if access.status == SessionStatus.COMPLETED:

            raise WebSocketAuthenticationError(
                code=WebSocketErrorCode.SESSION_ENDED,
                message="This session has ended.",
                close_code=WebSocketCloseCode.SESSION_ENDED,
            )

        if access.status == SessionStatus.CANCELLED:

            raise WebSocketAuthenticationError(
                code=WebSocketErrorCode.SESSION_NOT_AVAILABLE,
                message="This session has been cancelled.",
                close_code=WebSocketCloseCode.SESSION_CANCELLED,
            )

        if access.status == SessionStatus.EXPIRED:

            raise WebSocketAuthenticationError(
                code=WebSocketErrorCode.SESSION_NOT_AVAILABLE,
                message="This session has expired.",
                close_code=WebSocketCloseCode.SESSION_EXPIRED,
            )

        raise WebSocketAuthenticationError(
            code=WebSocketErrorCode.SESSION_NOT_AVAILABLE,
            message="This session is not currently available to join.",
            close_code=WebSocketCloseCode.SESSION_NOT_AVAILABLE,
        )

    # ======================================
    # Validate User and Session Membership
    # ======================================

    async def authenticate_user(
        self,
        *,
        user_id: UUID,
        session_id: UUID,
        token_expires_at: datetime,
    ) -> WebSocketAuthenticatedUser:

        try:

            async with AsyncSessionLocal() as db:

                current_user = (
                    await user_service.get_active_user(
                        db=db,
                        user_id=user_id,
                    )
                )

                if current_user.role not in {
                    "mentor",
                    "student",
                }:

                    raise WebSocketAuthenticationError(
                        code=WebSocketErrorCode.FORBIDDEN,
                        message="You cannot access this session.",
                        close_code=WebSocketCloseCode.FORBIDDEN,
                    )

                # Capture user details before the access
                # service commits its database transaction.

                full_name = current_user.full_name

                avatar_url = current_user.avatar_url

                role = ParticipantRole(
                    current_user.role,
                )

                session_access = (
                    await session_access_service
                    .get_session_access(
                        db=db,
                        current_user=current_user,
                        session_id=session_id,
                    )
                )

                self.validate_session_access(
                    session_access,
                )

                if session_access.role != role.value:

                    raise WebSocketAuthenticationError(
                        code=WebSocketErrorCode.FORBIDDEN,
                        message="Invalid session participant role.",
                        close_code=WebSocketCloseCode.FORBIDDEN,
                    )

                if (
                    datetime.now(timezone.utc)
                    >= token_expires_at
                ):

                    raise WebSocketAuthenticationError(
                        code=WebSocketErrorCode.TOKEN_EXPIRED,
                        message="Access token has expired.",
                        close_code=WebSocketCloseCode.AUTHENTICATION_REQUIRED,
                    )

                return WebSocketAuthenticatedUser(
                    user_id=user_id,
                    session_id=session_id,
                    full_name=full_name,
                    role=role,
                    avatar_url=avatar_url,
                    token_expires_at=token_expires_at,
                    session_access=session_access,
                )

        except HTTPException as exc:

            if exc.status_code == status.HTTP_404_NOT_FOUND:

                raise WebSocketAuthenticationError(
                    code=WebSocketErrorCode.SESSION_NOT_FOUND,
                    message="Session is unavailable or access is denied.",
                    close_code=WebSocketCloseCode.SESSION_NOT_FOUND,
                ) from None

            if exc.status_code in {
                status.HTTP_401_UNAUTHORIZED,
                status.HTTP_403_FORBIDDEN,
            }:

                raise WebSocketAuthenticationError(
                    code=WebSocketErrorCode.FORBIDDEN,
                    message="You are not authorized to access this session.",
                    close_code=WebSocketCloseCode.FORBIDDEN,
                ) from None

            if exc.status_code == status.HTTP_409_CONFLICT:

                raise WebSocketAuthenticationError(
                    code=WebSocketErrorCode.SESSION_NOT_AVAILABLE,
                    message="Session is not currently available.",
                    close_code=WebSocketCloseCode.SESSION_NOT_AVAILABLE,
                ) from None

            if exc.status_code >= 500:

                raise WebSocketAuthenticationError(
                    code=WebSocketErrorCode.SERVICE_UNAVAILABLE,
                    message="Session authorization is temporarily unavailable.",
                    close_code=WebSocketCloseCode.TRY_AGAIN_LATER,
                ) from None

            raise WebSocketAuthenticationError(
                code=WebSocketErrorCode.FORBIDDEN,
                message="Session authorization failed.",
                close_code=WebSocketCloseCode.FORBIDDEN,
            ) from None

        except SQLAlchemyError:

            logger.warning(
                "Database error during WebSocket authentication."
            )

            raise WebSocketAuthenticationError(
                code=WebSocketErrorCode.SERVICE_UNAVAILABLE,
                message="Authentication service is temporarily unavailable.",
                close_code=WebSocketCloseCode.TRY_AGAIN_LATER,
            ) from None

    # ======================================
    # Complete Authentication Process
    # ======================================

    async def _authenticate(
        self,
        *,
        websocket: WebSocket,
        session_id: UUID,
    ) -> tuple[
        WebSocketAuthenticatedUser,
        UUID,
    ]:

        message, payload = (
            await self.receive_authentication_message(
                websocket,
            )
        )

        user_id, token_expires_at = (
            await self.verify_token(
                payload,
            )
        )

        authenticated_user = (
            await self.authenticate_user(
                user_id=user_id,
                session_id=session_id,
                token_expires_at=token_expires_at,
            )
        )

        return (
            authenticated_user,
            message.request_id,
        )

    # ======================================
    # Authenticate With Timeout
    # ======================================

    async def authenticate(
        self,
        *,
        websocket: WebSocket,
        session_id: UUID,
    ) -> tuple[
        WebSocketAuthenticatedUser,
        UUID,
    ]:

        try:

            async with asyncio.timeout(
                WEBSOCKET_AUTH_TIMEOUT_SECONDS,
            ):

                return await self._authenticate(
                    websocket=websocket,
                    session_id=session_id,
                )

        except TimeoutError:

            raise WebSocketAuthenticationError(
                code=WebSocketErrorCode.AUTHENTICATION_TIMEOUT,
                message="WebSocket authentication timed out.",
                close_code=WebSocketCloseCode.AUTHENTICATION_TIMEOUT,
            ) from None

    # ======================================
    # Send Authentication Success
    # ======================================

    async def send_authentication_success(
        self,
        *,
        websocket: WebSocket,
        authenticated_user: WebSocketAuthenticatedUser,
        connection_id: UUID,
        request_id: UUID,
    ) -> None:

        payload = AuthenticationSuccessPayload(
            connection_id=connection_id,
            user_id=authenticated_user.user_id,
            session_id=authenticated_user.session_id,
            role=authenticated_user.role,
            token_expires_at=(
                authenticated_user.token_expires_at
            ),
        )

        message = create_outgoing_message(
            WebSocketEventType.AUTH_SUCCESS,
            payload=payload,
            session_id=authenticated_user.session_id,
            request_id=request_id,
        )

        await asyncio.wait_for(
            websocket.send_text(
                message.model_dump_json(),
            ),
            timeout=5,
        )

    # ======================================
    # Send Authentication Error and Close
    # ======================================

    async def send_authentication_error(
        self,
        *,
        websocket: WebSocket,
        error: WebSocketAuthenticationError,
        session_id: UUID | None = None,
        request_id: UUID | None = None,
    ) -> None:

        payload = ErrorPayload(
            code=error.code,
            message=error.message,
            recoverable=False,
        )

        message = create_outgoing_message(
            WebSocketEventType.AUTH_ERROR,
            payload=payload,
            session_id=session_id,
            request_id=request_id,
        )

        try:

            await asyncio.wait_for(
                websocket.send_text(
                    message.model_dump_json(),
                ),
                timeout=5,
            )

        except (
            WebSocketDisconnect,
            RuntimeError,
            OSError,
            TimeoutError,
        ):

            pass

        finally:

            try:

                await asyncio.wait_for(
                    websocket.close(
                        code=int(error.close_code),
                        reason=error.code.value,
                    ),
                    timeout=5,
                )

            except (
                WebSocketDisconnect,
                RuntimeError,
                OSError,
                TimeoutError,
            ):

                pass


# ==========================================
# Global Authentication Service
# ==========================================

websocket_authentication_service = (
    WebSocketAuthenticationService()
)