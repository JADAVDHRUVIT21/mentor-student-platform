
"""Authorized WebRTC event delivery.

All call mutations must use the WebRTC session lock.
SDP, ICE addresses, credentials and raw payloads must
never be written to application logs.
"""

import logging

from uuid import UUID

from pydantic import BaseModel, ValidationError

from app.webrtc.constants import (
    WebRTCErrorCode,
    WebRTCCallEndReason,
)

from app.webrtc.schemas import (
    WebRTCCallStateResponse,
    WebRTCErrorResponse,
)

from app.webrtc.state import (
    WebRTCStateError,
    webrtc_state_manager as state,
)

from app.webrtc.service import webrtc_service

from app.webrtc.signaling import WebRTCSignalingResult

from app.webrtc.ice import WebRTCICEResult

from app.webrtc.media import WebRTCMediaUpdateResult

from app.websocket.connection import WebSocketConnection

from app.websocket.constants import (
    WebSocketEventType as Event,
    WEBRTC_EVENTS,
    MEDIA_EVENTS,
)

from app.websocket.schemas import (
    INCOMING_PAYLOAD_SCHEMAS,
)

from app.websocket.events import websocket_event_service

from app.websocket.manager import websocket_manager

from app.websocket.permissions import WebSocketPermissionError


logger = logging.getLogger(__name__)


# ==============================================
# Non-Recoverable WebRTC Errors
# ==============================================

NON_RECOVERABLE_ERRORS = frozenset({
    WebRTCErrorCode.INTERNAL_ERROR,
    WebRTCErrorCode.WEBRTC_DISABLED,
    WebRTCErrorCode.SESSION_ENDED,
    WebRTCErrorCode.CALL_ENDED,
    WebRTCErrorCode.CALL_NOT_FOUND,
    WebRTCErrorCode.CONNECTION_REPLACED,
    WebRTCErrorCode.SIGNALING_FAILED,
    WebRTCErrorCode.CONNECTION_TIMEOUT,
    WebRTCErrorCode.PERMISSION_DENIED,
})


class WebRTCEventHandler:

    # ==========================================
    # Send WebRTC Event
    # ==========================================

    async def _send(
        self,
        connection,
        event,
        payload,
        *,
        request_id=None,
        sender_id=None,
    ):

        return await websocket_event_service.send_event(
            connection=connection,
            event_type=event,
            payload=payload,
            request_id=request_id,
            sender_id=sender_id,
        )

    # ==========================================
    # Publish Call or Media State
    # ==========================================

    async def publish_state(
        self,
        session_id,
        event,
        payload,
        *,
        source=None,
        request_id=None,
    ):
        """
        Caller must hold the WebRTC session lock.

        Never publish a call snapshot to a replacement
        connection that does not own the current call.
        """

        async with state._lock:

            room = state._rooms.get(session_id)

            if (
                room is None
                or room.call_id != payload.call_id
            ):

                return

            owners = dict(room.owners)

        for uid, cid in owners.items():

            try:

                peer = await websocket_manager.get_connection(
                    session_id=session_id,
                    user_id=uid,
                )

                if (
                    peer is None
                    or peer.connection_id != cid
                ):

                    continue

                # Terminal snapshots contain no SDP or
                # ICE credentials. Permit notification
                # to the current authenticated owner
                # even after the video window closes.

                terminal = (
                    event == Event.WEBRTC_CALL_STATE
                    and isinstance(
                        payload,
                        WebRTCCallStateResponse,
                    )
                    and payload.ended_at is not None
                )

                if terminal:

                    if peer.is_token_expired:

                        continue

                    if not await websocket_manager.is_current_connection(
                        peer,
                    ):

                        continue

                else:

                    await webrtc_service.authorize(peer)

                await self._send(
                    peer,
                    event,
                    payload,
                    request_id=(
                        request_id
                        if peer is source
                        else None
                    ),
                )

            except (
                WebSocketPermissionError,
                WebRTCStateError,
            ):

                continue

            except Exception as exc:

                # Log only the exception class.
                logger.warning(
                    "WebRTC state notification failed: %s",
                    type(exc).__name__,
                )

    # ==========================================
    # Terminate Failed Signaling Delivery
    # ==========================================

    async def _handle_delivery_failure(
        self,
        connection,
    ):

        ended = await state.end_session(
            session_id=connection.session_id,
            reason=(
                WebRTCCallEndReason.CONNECTION_FAILED
            ),
        )

        if ended is not None:

            await self.publish_state(
                connection.session_id,
                Event.WEBRTC_CALL_STATE,
                ended,
            )

        raise WebRTCStateError(
            WebRTCErrorCode.SIGNALING_FAILED,
            "Peer delivery failed; start a new call.",
        )

    # ==========================================
    # Forward SDP and ICE Events
    # ==========================================

    async def _forward(
        self,
        connection,
        event,
        result,
        request_id,
    ):

        peer = await websocket_manager.get_connection(
            session_id=connection.session_id,
            user_id=result.recipient_id,
        )

        delivered = False

        if (
            peer is not None
            and peer.connection_id
            == result.recipient_connection_id
        ):

            try:

                await webrtc_service.authorize(peer)

                await webrtc_service.authorize(connection)

                delivered = await self._send(
                    peer,
                    event,
                    result.payload,
                    sender_id=connection.user_id,
                )

            except (
                WebSocketPermissionError,
                WebRTCStateError,
            ):

                delivered = False

            except Exception as exc:

                logger.warning(
                    "WebRTC signaling delivery failed: %s",
                    type(exc).__name__,
                )

                delivered = False

        if not delivered:

            await self._handle_delivery_failure(
                connection,
            )

        # Publish the latest SDP negotiation state.
        # ICE restart results include the updated
        # recovery snapshot returned by the service.

        if isinstance(
            result,
            WebRTCSignalingResult,
        ):

            await self.publish_state(
                connection.session_id,
                Event.WEBRTC_CALL_STATE,
                result.state,
                source=connection,
                request_id=request_id,
            )

    # ==========================================
    # Send Structured WebRTC Error
    # ==========================================

    async def _error(
        self,
        connection,
        code,
        message,
        request_id,
        payload=None,
    ):

        error = WebRTCErrorResponse(
            code=code,
            message=message,
            session_id=connection.session_id,

            call_id=getattr(
                payload,
                "call_id",
                None,
            ),

            negotiation_id=getattr(
                payload,
                "negotiation_id",
                None,
            ),

            recoverable=(
                code not in NON_RECOVERABLE_ERRORS
            ),

            retry_after_seconds=(
                1
                if code
                == WebRTCErrorCode.RATE_LIMIT_EXCEEDED
                else None
            ),
        )

        try:

            await self._send(
                connection,
                Event.WEBRTC_ERROR,
                error,
                request_id=request_id,
            )

        except Exception as exc:

            logger.warning(
                "WebRTC error notification failed: %s",
                type(exc).__name__,
            )

    # ==========================================
    # Main WebRTC Event Handler
    # ==========================================

    async def handle_event(
        self,
        *,
        connection: WebSocketConnection,
        event_type: Event,
        payload: BaseModel | dict | None,
        request_id: UUID | None = None,
    ) -> None:

        validated = None

        async with webrtc_service.session_lock(
            connection.session_id,
        ):

            try:

                # ==============================
                # Validate Supported Event
                # ==============================

                if event_type not in (
                    WEBRTC_EVENTS | MEDIA_EVENTS
                ):

                    raise WebRTCStateError(
                        WebRTCErrorCode.INVALID_SIGNAL,
                        "Unsupported WebRTC event.",
                    )

                # ==============================
                # Validate Payload Schema
                # ==============================

                schema = INCOMING_PAYLOAD_SCHEMAS.get(
                    event_type,
                )

                if schema is None:

                    raise WebRTCStateError(
                        WebRTCErrorCode.INVALID_SIGNAL,
                        "Missing WebRTC payload schema.",
                    )

                data = (
                    payload.model_dump(mode="python")
                    if isinstance(payload, BaseModel)
                    else payload
                )

                validated = schema.model_validate(
                    {} if data is None else data,
                )

                if event_type == Event.WEBRTC_CONFIGURATION_REQUEST:
                    configuration = await webrtc_service.get_configuration(
                        connection,
                    )

                    await self._send(
                        connection,
                        Event.WEBRTC_CONFIGURATION,
                        configuration,
                        request_id=request_id,
                    )

                    return

                # ==============================
                # Dispatch Authorized Event
                # ==============================

                result = await webrtc_service.dispatch(
                    connection=connection,
                    event_type=event_type,
                    payload=validated,
                )

                # ==============================
                # SDP and ICE Delivery
                # ==============================

                if isinstance(
                    result,
                    (
                        WebRTCSignalingResult,
                        WebRTCICEResult,
                    ),
                ):

                    # Duplicate ICE candidates may be
                    # retried. The browser must deduplicate
                    # candidates within each generation.

                    await self._forward(
                        connection,
                        event_type,
                        result,
                        request_id,
                    )

                # ==============================
                # Media State Updates
                # ==============================

                elif isinstance(
                    result,
                    WebRTCMediaUpdateResult,
                ):

                    await self.publish_state(
                        connection.session_id,
                        Event.WEBRTC_MEDIA_STATE,
                        result.state,
                        source=connection,
                        request_id=request_id,
                    )

                # ==============================
                # Call State Updates
                # ==============================

                elif isinstance(
                    result,
                    WebRTCCallStateResponse,
                ):

                    await self.publish_state(
                        connection.session_id,
                        Event.WEBRTC_CALL_STATE,
                        result,
                        source=connection,
                        request_id=request_id,
                    )

                else:

                    raise RuntimeError(
                        "Unexpected WebRTC service result.",
                    )

            # ==================================
            # Permission Errors
            # ==================================

            except WebSocketPermissionError:

                # Preserve the central WebSocket
                # permission error handling.

                raise

            # ==================================
            # Payload Validation Errors
            # ==================================

            except ValidationError:

                await self._error(
                    connection,
                    WebRTCErrorCode.INVALID_SIGNAL,
                    "Invalid WebRTC payload.",
                    request_id,
                )

            # ==================================
            # WebRTC Domain Errors
            # ==================================

            except WebRTCStateError as exc:

                await self._error(
                    connection,
                    exc.code,
                    exc.message,
                    request_id,
                    validated,
                )

            # ==================================
            # Unexpected Internal Errors
            # ==================================

            except Exception as exc:

                logger.error(
                    "Unexpected WebRTC processing failure: %s",
                    type(exc).__name__,
                )

                await self._error(
                    connection,
                    WebRTCErrorCode.INTERNAL_ERROR,
                    "WebRTC processing failed.",
                    request_id,
                    validated,
                )


# ==============================================
# Global WebRTC Event Handler
# ==============================================

webrtc_event_handler = WebRTCEventHandler()