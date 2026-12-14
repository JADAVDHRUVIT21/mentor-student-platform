
"""Authorized WebRTC orchestration.

Transport must hold the session lock through dispatch
and delivery. Lifecycle must use the same lock.
"""

import asyncio
from dataclasses import replace

from collections import deque
from contextlib import asynccontextmanager
from time import monotonic

from app.webrtc import constants as cfg

from app.webrtc.config import webrtc_configuration_service

from app.webrtc.state import (
    webrtc_state_manager as state,
    WebRTCStateError,
    utcnow,
)

from app.webrtc.signaling import webrtc_signaling_service
from app.webrtc.ice import webrtc_ice_service
from app.webrtc.media import webrtc_media_service
from app.webrtc.screen_share import webrtc_screen_share_service

from app.webrtc.schemas import WebRTCConnectionStateRequest

from app.websocket.constants import (
    WebSocketCapability,
    WebSocketEventType as Event,
)

from app.websocket.permissions import (
    websocket_permission_service as permissions,
)

from app.websocket.manager import websocket_manager


class WebRTCService:

    def __init__(self):

        # Fixed lock stripes prevent unbounded lock allocation.
        self._locks = [
            asyncio.Lock()
            for _ in range(256)
        ]

        self._rates = {}

    # ==========================================
    # Session Operation Lock
    # ==========================================

    @asynccontextmanager
    async def session_lock(self, session_id):

        async with self._locks[
            session_id.int % len(self._locks)
        ]:

            yield

    # ==========================================
    # WebRTC Authorization
    # ==========================================

    async def authorize(self, connection):

        if not cfg.WEBRTC_ENABLED:

            raise WebRTCStateError(
                cfg.WebRTCErrorCode.WEBRTC_DISABLED,
                "WebRTC is disabled.",
            )

        access = await permissions.authorize_capability(
            connection=connection,
            capability=WebSocketCapability.VIDEO,
            refresh=True,
        )

        await permissions.validate_connection(connection)

        permissions.validate_collaboration_window(access)

        return access

    # ==========================================
    # Signaling Rate Limiting
    # ==========================================

    def rate_limit(self, connection, event, payload):

        now = monotonic()

        for key, queue in list(self._rates.items()):

            while queue and queue[0][0] <= now - 60:

                queue.popleft()

            if not queue:

                del self._rates[key]

        key = (
            connection.session_id,
            connection.user_id,
        )

        if (
            key not in self._rates
            and len(self._rates)
            >= 2 * cfg.WEBRTC_MAX_ACTIVE_ROOMS
        ):

            raise WebRTCStateError(
                cfg.WebRTCErrorCode.ROOM_CAPACITY_EXCEEDED,
                "Signaling capacity reached.",
            )

        queue = self._rates.setdefault(
            key,
            deque(),
        )

        media = event in {
            Event.MEDIA_MICROPHONE_UPDATE,
            Event.MEDIA_CAMERA_UPDATE,
            Event.MEDIA_SCREEN_SHARE_START,
            Event.MEDIA_SCREEN_SHARE_STOP,
        }

        restart = (
            event == Event.WEBRTC_OFFER
            and payload.ice_restart
        )

        recent = [
            entry
            for entry in queue
            if entry[0] > now - 1
        ]

        if (
            len(queue)
            >= cfg.WEBRTC_MAX_SIGNALS_PER_MINUTE

            or len(recent)
            >= cfg.WEBRTC_MAX_SIGNALS_PER_SECOND

            or (
                media
                and sum(e[2] for e in recent)
                >= cfg.WEBRTC_MAX_MEDIA_UPDATES_PER_SECOND
            )

            or (
                event == Event.WEBRTC_OFFER
                and sum(
                    e[1] == Event.WEBRTC_OFFER
                    for e in queue
                )
                >= cfg.WEBRTC_MAX_OFFERS_PER_MINUTE
            )

            or (
                restart
                and sum(e[3] for e in queue)
                >= cfg.WEBRTC_MAX_ICE_RESTARTS_PER_MINUTE
            )
        ):

            raise WebRTCStateError(
                cfg.WebRTCErrorCode.RATE_LIMIT_EXCEEDED,
                "Signaling rate limit exceeded.",
            )

        queue.append(
            (now, event, media, restart)
        )

    # ==========================================
    # ICE Server Configuration
    # ==========================================

    async def get_configuration(self, connection):

        await self.authorize(connection)

        return (
            webrtc_configuration_service.get_configuration(
                session_id=connection.session_id,
                user_id=connection.user_id,
            )
        )

    # ==========================================
    # Peer Authorization
    # ==========================================

    async def authorize_peer(self, connection, call_id):

        async with state._lock:

            room = state._require_room(
                connection.session_id,
                call_id,
            )

            state._require_owner(
                room,
                connection.user_id,
                connection.connection_id,
            )

            peers = [
                (uid, cid)
                for uid, cid in room.owners.items()
                if uid != connection.user_id
            ]

        if len(peers) != 1:

            raise WebRTCStateError(
                cfg.WebRTCErrorCode.PARTICIPANT_NOT_CONNECTED,
                "Peer is not ready.",
            )

        uid, cid = peers[0]

        peer = await websocket_manager.get_connection(
            session_id=connection.session_id,
            user_id=uid,
        )

        if peer is None or peer.connection_id != cid:

            raise WebRTCStateError(
                cfg.WebRTCErrorCode.PARTICIPANT_NOT_CONNECTED,
                "Peer is not connected.",
            )

        await self.authorize(peer)

        await permissions.validate_connection(connection)

        return peer

    # ==========================================
    # Connection Deadline Management
    # ==========================================

    def clear_recovery_deadlines(self, room):

        room.connection_deadline = None

        room.disconnection_deadline = None

        room.reconnection_deadline = None

        room.ice_restart_deadline = None

    # ==========================================
    # Connection State Updates
    # ==========================================

    async def update_connection_state(
        self,
        connection,
        payload: WebRTCConnectionStateRequest,
    ):

        async with state._lock:

            room = state._require_room(
                connection.session_id,
                payload.call_id,
            )

            state._require_owner(
                room,
                connection.user_id,
                connection.connection_id,
            )

            call = cfg.WebRTCCallStatus
            pc = cfg.WebRTCPeerConnectionState
            ice = cfg.WebRTCICEConnectionState

            if room.status in {
                call.ENDED,
                call.FAILED,
            }:

                raise WebRTCStateError(
                    cfg.WebRTCErrorCode.INVALID_CALL_STATE,
                    "Call is not active.",
                )

            if (
                len(room.participants)
                != cfg.WEBRTC_MAX_PARTICIPANTS

                or not all(
                    p.ready
                    for p in room.participants.values()
                )
            ):

                raise WebRTCStateError(
                    cfg.WebRTCErrorCode.PARTICIPANT_NOT_CONNECTED,
                    "Both participants must be ready.",
                )

            if (
                room.negotiation_id is None
                or room.negotiation_id != payload.negotiation_id
            ):

                raise WebRTCStateError(
                    cfg.WebRTCErrorCode.INVALID_SIGNALING_STATE,
                    "Stale or missing negotiation.",
                )

            now = monotonic()

            reason = state._timeout_reason(room, now)

            if reason is not None:

                state._end(room, reason)

                return room.snapshot()

            participant = room.participants[
                connection.user_id
            ]

            participant.connection_state = (
                payload.connection_state
            )

            participant.ice_connection_state = (
                payload.ice_connection_state
            )

            participant.ice_gathering_state = (
                payload.ice_gathering_state
            )

            # The server remains authoritative for
            # offer/answer signaling state.

            statuses = {
                p.connection_state
                for p in room.participants.values()
            }

            ice_statuses = {
                p.ice_connection_state
                for p in room.participants.values()
            }

            # ==================================
            # Closed Peer Connection
            # ==================================

            if pc.CLOSED in statuses or ice.CLOSED in ice_statuses:

                state._end(
                    room,
                    cfg.WebRTCCallEndReason.CONNECTION_FAILED,
                )

                return room.snapshot()

            # ==================================
            # Successful Connection
            # ==================================

            fully_connected = (
                statuses == {pc.CONNECTED}

                and ice_statuses.issubset({
                    ice.CONNECTED,
                    ice.COMPLETED,
                })

                and room.offer_deadline is None
            )

            if fully_connected:

                room.status = call.CONNECTED

                room.connected_at = (
                    room.connected_at or utcnow()
                )

                self.clear_recovery_deadlines(room)

                room.touched_at = now

                return room.snapshot()

            # ==================================
            # Failed Peer Connection
            # ==================================

            if (
                pc.FAILED in statuses
                or ice.FAILED in ice_statuses
            ):

                if (
                    not cfg.WEBRTC_RECONNECTION_ENABLED

                    or not cfg.WEBRTC_ICE_RESTART_ENABLED

                    or room.connected_at is None

                    or (
                        room.reconnection_attempts
                        >= cfg.WEBRTC_MAX_RECONNECTION_ATTEMPTS
                        and room.ice_restart_deadline is None
                    )
                ):

                    state._end(
                        room,
                        cfg.WebRTCCallEndReason.CONNECTION_FAILED,
                    )

                    return room.snapshot()

                room.status = call.RECONNECTING

                room.connection_deadline = None

                room.disconnection_deadline = None

                if room.reconnection_deadline is None:

                    room.reconnection_deadline = (
                        now
                        + cfg.WEBRTC_RECONNECTION_TIMEOUT_SECONDS
                    )

            # ==================================
            # Temporary Disconnection
            # ==================================

            elif (
                pc.DISCONNECTED in statuses
                or ice.DISCONNECTED in ice_statuses
            ):

                if room.status != call.RECONNECTING:

                    room.status = call.DISCONNECTED

                    if room.disconnection_deadline is None:

                        room.disconnection_deadline = (
                            now
                            + cfg.WEBRTC_DISCONNECTION_GRACE_SECONDS
                        )

            # ==================================
            # Connection In Progress
            # ==================================

            elif (
                room.status == call.RECONNECTING
                or room.reconnection_deadline is not None
            ):

                room.status = call.RECONNECTING

            elif room.status == call.DISCONNECTED:

                # Preserve the existing grace deadline
                # until recovery is confirmed.

                room.status = call.DISCONNECTED

            elif room.connected_at is not None:

                room.status = call.RECONNECTING

                if room.reconnection_deadline is None:

                    room.reconnection_deadline = (
                        now
                        + cfg.WEBRTC_RECONNECTION_TIMEOUT_SECONDS
                    )

            else:

                room.status = call.CONNECTING

                if room.connection_deadline is None:

                    room.connection_deadline = (
                        now
                        + cfg.WEBRTC_CONNECTION_TIMEOUT_SECONDS
                    )

            room.touched_at = now

            return room.snapshot()

    # ==========================================
    # ICE Restart Offer Authorization
    # ==========================================

    async def validate_restart_offer(
        self,
        connection,
        payload,
    ):

        if not cfg.WEBRTC_RECONNECTION_ENABLED:

            raise WebRTCStateError(
                cfg.WebRTCErrorCode.RECONNECTION_FAILED,
                "Reconnection is disabled.",
            )

        if not cfg.WEBRTC_ICE_RESTART_ENABLED:

            raise WebRTCStateError(
                cfg.WebRTCErrorCode.ICE_RESTART_FAILED,
                "ICE restart is disabled.",
            )

        async with state._lock:

            room = state._require_room(
                connection.session_id,
                payload.call_id,
            )

            state._require_owner(
                room,
                connection.user_id,
                connection.connection_id,
            )

            if room.status not in {
                cfg.WebRTCCallStatus.CONNECTED,
                cfg.WebRTCCallStatus.DISCONNECTED,
                cfg.WebRTCCallStatus.RECONNECTING,
            }:

                raise WebRTCStateError(
                    cfg.WebRTCErrorCode.INVALID_CALL_STATE,
                    "Call cannot restart ICE.",
                )

            if (
                room.connected_at is None
                or room.negotiation_id is None
            ):

                raise WebRTCStateError(
                    cfg.WebRTCErrorCode.INVALID_SIGNALING_STATE,
                    "No established negotiation to restart.",
                )

            if room.offer_deadline is not None:

                raise WebRTCStateError(
                    cfg.WebRTCErrorCode.OFFER_CONFLICT,
                    "Another negotiation is in progress.",
                )

            if (
                room.reconnection_attempts
                >= min(
                    cfg.WEBRTC_MAX_RECONNECTION_ATTEMPTS,
                    cfg.WEBRTC_MAX_ICE_RESTART_ATTEMPTS,
                )
            ):

                raise WebRTCStateError(
                    cfg.WebRTCErrorCode.ICE_RESTART_LIMIT_EXCEEDED,
                    "Maximum ICE restart attempts reached.",
                )

            if state._timeout_reason(room, monotonic()) is not None:

                raise WebRTCStateError(
                    cfg.WebRTCErrorCode.CONNECTION_TIMEOUT,
                    "Connection recovery deadline expired.",
                )

    # ==========================================
    # Register Accepted ICE Restart
    # ==========================================

    async def register_restart_offer(
        self,
        connection,
        payload,
    ):

        async with state._lock:

            room = state._require_room(
                connection.session_id,
                payload.call_id,
            )

            state._require_owner(
                room,
                connection.user_id,
                connection.connection_id,
            )

            if room.negotiation_id != payload.negotiation_id:

                raise WebRTCStateError(
                    cfg.WebRTCErrorCode.INVALID_SIGNALING_STATE,
                    "ICE restart negotiation mismatch.",
                )

            now = monotonic()

            room.reconnection_attempts += 1

            room.status = cfg.WebRTCCallStatus.RECONNECTING

            room.connection_deadline = None

            room.disconnection_deadline = None

            if room.reconnection_deadline is None:

                room.reconnection_deadline = (
                    now
                    + cfg.WEBRTC_RECONNECTION_TIMEOUT_SECONDS
                )

            room.ice_restart_deadline = min(
                now + cfg.WEBRTC_ICE_RESTART_TIMEOUT_SECONDS,
                room.reconnection_deadline,
            )

            # Require fresh reports for the new negotiation.
            for participant in room.participants.values():

                participant.connection_state = (
                    cfg.WebRTCPeerConnectionState.CONNECTING
                )

                participant.ice_connection_state = (
                    cfg.WebRTCICEConnectionState.CHECKING
                )

            room.touched_at = now

            return room.snapshot()

    # ==========================================
    # WebRTC Event Dispatch
    # ==========================================

    async def dispatch(
        self,
        *,
        connection,
        event_type,
        payload,
    ):
        """
        Caller holds session_lock until result delivery.

        Payload must already be validated against the
        event-specific Pydantic schema.
        """

        await self.authorize(connection)

        self.rate_limit(
            connection,
            event_type,
            payload,
        )

        args = dict(
            session_id=connection.session_id,
            user_id=connection.user_id,
            connection_id=connection.connection_id,
        )

        if event_type == Event.WEBRTC_READY:

            return await state.ready(
                **args,
                payload=payload,
            )

        if event_type == Event.WEBRTC_HANGUP:

            return await state.hangup(
                **args,
                call_id=payload.call_id,
            )

        if event_type in {
            Event.WEBRTC_OFFER,
            Event.WEBRTC_ANSWER,
            Event.WEBRTC_ICE_CANDIDATE,
        }:

            await self.authorize_peer(
                connection,
                payload.call_id,
            )

        if event_type == Event.WEBRTC_CONNECTION_STATE:

            return await self.update_connection_state(
                connection,
                payload,
            )

        # ICE restart uses an ordinary SDP offer
        # containing ice_restart=True.

        if (
            event_type == Event.WEBRTC_OFFER
            and payload.ice_restart
        ):

            await self.validate_restart_offer(
                connection,
                payload,
            )

            result = await webrtc_signaling_service.accept_offer(
                **args,
                payload=payload,
            )

            recovery_state = await self.register_restart_offer(
                connection,
                payload,
            )

            return replace(
                result,
                state=recovery_state,
            )

        methods = {
            Event.WEBRTC_OFFER:
                webrtc_signaling_service.accept_offer,

            Event.WEBRTC_ANSWER:
                webrtc_signaling_service.accept_answer,

            Event.WEBRTC_ICE_CANDIDATE:
                webrtc_ice_service.accept_candidate,

            Event.MEDIA_MICROPHONE_UPDATE:
                webrtc_media_service.update_microphone,

            Event.MEDIA_CAMERA_UPDATE:
                webrtc_media_service.update_camera,

            Event.MEDIA_SCREEN_SHARE_START:
                webrtc_screen_share_service.start_screen_share,

            Event.MEDIA_SCREEN_SHARE_STOP:
                webrtc_screen_share_service.stop_screen_share,
        }

        method = methods.get(event_type)

        if method is None:

            raise WebRTCStateError(
                cfg.WebRTCErrorCode.INVALID_SIGNAL,
                "Unsupported WebRTC event.",
            )

        return await method(
            **args,
            payload=payload,
        )


webrtc_service = WebRTCService()