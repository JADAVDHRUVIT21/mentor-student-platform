
import asyncio
import logging

from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import AsyncIterator
from uuid import UUID

from pydantic import BaseModel, ValidationError

from app.collaboration.constants import (
    CollaborationErrorCode,
)

from app.collaboration.document import (
    CollaborationDocumentError,
)

from app.collaboration.schemas import (
    CodeSyncRequest,
    CodeSyncResponse,
    CodeSyncChunk,
    CodeUpdateRequest,
    CodeCursorUpdateRequest,
    CollaborationErrorResponse,
)

from app.collaboration.service import (
    collaboration_service,
)

from app.collaboration.synchronization import (
    collaboration_synchronization_service,
)

from app.collaboration.awareness import (
    collaboration_awareness_service,
)

from app.websocket.connection import (
    WebSocketConnection,
)

from app.websocket.constants import (
    WebSocketEventType,
    WebSocketCapability,
    WebSocketCloseCode,
)

from app.websocket.events import (
    websocket_event_service,
)

from app.websocket.manager import (
    websocket_manager,
)

from app.websocket.permissions import (
    WebSocketPermissionError,
    websocket_permission_service,
)


logger = logging.getLogger(__name__)


# ==========================================
# Collaboration Event Lock
# ==========================================

@dataclass(slots=True)
class CollaborationEventLock:

    lock: asyncio.Lock = field(
        default_factory=asyncio.Lock,
    )

    users: int = 0


# ==========================================
# Collaboration Event Handler
# ==========================================

class CollaborationEventHandler:

    def __init__(self) -> None:

        self._service = collaboration_service

        self._synchronization = (
            collaboration_synchronization_service
        )

        self._awareness = (
            collaboration_awareness_service
        )

        self._events = websocket_event_service

        self._permissions = (
            websocket_permission_service
        )

        self._manager = websocket_manager

        self._locks: dict[
            UUID,
            CollaborationEventLock,
        ] = {}

        self._registry_lock = asyncio.Lock()

    # ======================================
    # Current UTC Time
    # ======================================

    @staticmethod
    def get_current_time() -> datetime:

        return datetime.now(timezone.utc)

    # ======================================
    # Serialize Collaboration Events
    #
    # Separate from document service locks.
    # ======================================

    @asynccontextmanager
    async def session_event_lock(
        self,
        session_id: UUID,
    ) -> AsyncIterator[None]:

        async with self._registry_lock:

            entry = self._locks.get(session_id)

            if entry is None:

                entry = CollaborationEventLock()

                self._locks[session_id] = entry

            entry.users += 1

        try:

            async with entry.lock:

                yield

        finally:

            async with self._registry_lock:

                entry.users -= 1

                if entry.users == 0:

                    self._locks.pop(
                        session_id,
                        None,
                    )

    # ======================================
    # Validate Collaboration Access
    # ======================================

    async def validate_access(
        self,
        connection: WebSocketConnection,
        *,
        refresh: bool = True,
    ) -> None:

        await self._permissions.authorize_capability(
            connection=connection,
            capability=WebSocketCapability.EDIT_CODE,
            refresh=refresh,
        )

        await self._permissions.validate_connection(
            connection,
        )

        if (
            self.get_current_time()
            >= connection.session_access.scheduled_end
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.SESSION_ENDED,
                "The collaboration session has ended.",
            )

    # ======================================
    # Normalize Payload
    # ======================================

    @staticmethod
    def normalize_payload(
        payload: BaseModel | dict | None,
    ) -> dict:

        if isinstance(payload, BaseModel):

            return payload.model_dump(
                mode="json",
            )

        if isinstance(payload, dict):

            return payload

        raise CollaborationDocumentError(
            CollaborationErrorCode.INVALID_DOCUMENT,
            "Invalid collaboration event payload.",
        )

    # ======================================
    # Send Collaboration Event
    # ======================================

    async def send_event(
        self,
        *,
        connection: WebSocketConnection,
        event_type: WebSocketEventType,
        payload: BaseModel,
        request_id: UUID | None = None,
        sender_id: UUID | None = None,
    ) -> bool:

        await self.validate_access(
            connection,
            refresh=False,
        )

        return await self._events.send_event(
            connection=connection,
            event_type=event_type,
            payload=payload.model_dump(
                mode="json",
            ),
            request_id=request_id,
            sender_id=sender_id,
        )

    # ======================================
    # Send Collaboration Error
    # ======================================

    async def send_error(
        self,
        *,
        connection: WebSocketConnection,
        code: CollaborationErrorCode,
        message: str,
        document_id: UUID | None = None,
        client_update_id: UUID | None = None,
        request_id: UUID | None = None,
        recoverable: bool = True,
    ) -> bool:

        if not await self._manager.is_current_connection(
            connection,
        ):

            return False

        if (
            not connection.is_connected
            or connection.is_token_expired
        ):

            return False

        payload = CollaborationErrorResponse(
            code=code,
            message=message[:500],
            document_id=document_id,
            client_update_id=client_update_id,
            recoverable=recoverable,
            server_time=self.get_current_time(),
        )

        return await self._events.send_event(
            connection=connection,
            event_type=WebSocketEventType.CODE_ERROR,
            payload=payload.model_dump(
                mode="json",
            ),
            request_id=request_id,
        )

    # ======================================
    # Determine Recoverable Errors
    # ======================================

    @staticmethod
    def is_recoverable(
        code: CollaborationErrorCode,
    ) -> bool:

        return code not in {

            CollaborationErrorCode.PERMISSION_DENIED,

            CollaborationErrorCode.SESSION_ENDED,

            CollaborationErrorCode.DOCUMENT_ARCHIVED,

            CollaborationErrorCode.UNSUPPORTED_LANGUAGE,

            CollaborationErrorCode.UNSUPPORTED_UPDATE_FORMAT,

        }

    # ======================================
    # Disconnect On Failed Delivery
    #
    # A disconnected client can request
    # synchronization after reconnecting.
    # ======================================

    async def disconnect_failed_delivery(
        self,
        connection: WebSocketConnection,
    ) -> None:

        if not await self._manager.is_current_connection(
            connection,
        ):

            return

        await connection.close(
            code=WebSocketCloseCode.TRY_AGAIN_LATER,
            reason="Collaboration delivery failed. Reconnect.",
        )

    # ======================================
    # Broadcast Authorized Collaboration Event
    #
    # Validate each recipient independently.
    # ======================================

    async def broadcast_event(
        self,
        *,
        session_id: UUID,
        event_type: WebSocketEventType,
        payload: BaseModel,
        exclude_user_id: UUID | None = None,
        sender_id: UUID | None = None,
        source_connection: WebSocketConnection | None = None,
        disconnect_on_failure: bool = False,
    ) -> int:

        participants = (
            await self._manager.get_room_connections(
                session_id,
            )
        )

        queued_count = 0

        for participant in participants:

            if (
                exclude_user_id is not None
                and participant.user_id == exclude_user_id
            ):

                continue

            if source_connection is not None:

                if not await self._manager.is_current_connection(
                    source_connection,
                ):

                    break

            try:

                await self.validate_access(
                    participant,
                    refresh=True,
                )

                queued = await self.send_event(
                    connection=participant,
                    event_type=event_type,
                    payload=payload,
                    sender_id=sender_id,
                )

                if queued:

                    queued_count += 1

                elif disconnect_on_failure:

                    await self.disconnect_failed_delivery(
                        participant,
                    )

            except asyncio.CancelledError:

                raise

            except (
                WebSocketPermissionError,
                CollaborationDocumentError,
            ):

                continue

            except Exception:

                logger.exception(
                    "Collaboration broadcast failed: "
                    "session=%s user=%s event=%s",
                    session_id,
                    participant.user_id,
                    event_type.value,
                )

                if disconnect_on_failure:

                    await self.disconnect_failed_delivery(
                        participant,
                    )

        return queued_count

    # ======================================
    # Broadcast Collaboration Presence
    # ======================================

    async def broadcast_presence(
        self,
        *,
        connection: WebSocketConnection,
        document_id: UUID,
    ) -> int:

        participants = (
            await self._manager.get_room_connections(
                connection.session_id,
            )
        )

        queued_count = 0

        for participant in participants:

            try:

                await self.validate_access(
                    participant,
                    refresh=True,
                )

                presence = (
                    await self._awareness.get_presence(
                        connection=participant,
                        document_id=document_id,
                    )
                )

                queued = await self.send_event(
                    connection=participant,
                    event_type=WebSocketEventType.CODE_PRESENCE,
                    payload=presence,
                )

                if queued:

                    queued_count += 1

            except asyncio.CancelledError:

                raise

            except (
                WebSocketPermissionError,
                CollaborationDocumentError,
            ):

                continue

            except Exception:

                logger.exception(
                    "Collaboration presence delivery failed: "
                    "session=%s user=%s",
                    participant.session_id,
                    participant.user_id,
                )

        return queued_count

    # ======================================
    # Handle Document Synchronization
    # ======================================

    async def handle_sync_request(
        self,
        *,
        connection: WebSocketConnection,
        request: CodeSyncRequest,
        request_id: UUID | None = None,
    ) -> None:

        await self.validate_access(
            connection,
            refresh=True,
        )

        # Initialize only when no document exists.
        # An explicitly supplied document ID
        # must match the existing document.

        if request.document_id is None:

            await self._service.initialize_document(
                session_id=connection.session_id,
                user_id=connection.user_id,
            )

        package = (
            await self._synchronization.synchronize_with_retry(
                session_id=connection.session_id,
                user_id=connection.user_id,
                request=request,
            )
        )

        # ==================================
        # Synchronization Delivery Callbacks
        # ==================================

        async def validate_delivery_access() -> None:

            await self.validate_access(
                connection,
                refresh=False,
            )

        async def send_response(
            response: CodeSyncResponse,
        ) -> bool:

            return await self.send_event(
                connection=connection,
                event_type=WebSocketEventType.CODE_SYNC_RESPONSE,
                payload=response,
                request_id=request_id,
            )

        async def send_chunk(
            chunk: CodeSyncChunk,
        ) -> bool:

            return await self.send_event(
                connection=connection,
                event_type=WebSocketEventType.CODE_SYNC_CHUNK,
                payload=chunk,
                request_id=request_id,
            )

        try:

            delivery = (
                await self._synchronization.deliver_package(
                    package=package,
                    send_response=send_response,
                    send_chunk=send_chunk,
                    validate_access=validate_delivery_access,
                )
            )

        except asyncio.CancelledError:

            raise

        except Exception:

            # The client may have received only
            # part of the synchronization package.

            await self.disconnect_failed_delivery(
                connection,
            )

            raise

        # ==================================
        # Register Editor Participant
        # ==================================

        await self._awareness.register_participant(
            connection=connection,
            document_id=package.document_id,
        )

        await self.broadcast_presence(
            connection=connection,
            document_id=package.document_id,
        )

        logger.debug(
            "Collaboration synchronization queued: "
            "session=%s document=%s revision=%s chunks=%s",
            connection.session_id,
            package.document_id,
            package.revision,
            delivery.queued_chunks,
        )

    # ======================================
    # Handle Collaborative Code Update
    # ======================================

    async def handle_code_update(
        self,
        *,
        connection: WebSocketConnection,
        request: CodeUpdateRequest,
        request_id: UUID | None = None,
    ) -> None:

        await self.validate_access(
            connection,
            refresh=True,
        )

        # ==================================
        # Persist CRDT Update
        #
        # The service commits the database
        # transaction before returning.
        # ==================================

        result = await self._service.apply_update(
            session_id=connection.session_id,
            user_id=connection.user_id,
            request=request,
            connection_id=connection.connection_id,
        )

        # ==================================
        # Broadcast Committed Update
        #
        # Duplicate updates are acknowledged
        # without broadcasting them again.
        # ==================================

        if not result.duplicate:

            await self.broadcast_event(
                session_id=connection.session_id,
                event_type=WebSocketEventType.CODE_UPDATE,
                payload=result.update,
                exclude_user_id=connection.user_id,
                sender_id=connection.user_id,
                disconnect_on_failure=True,
            )

        # ==================================
        # Send Persistent Acknowledgement
        # ==================================

        try:

            acknowledged = await self.send_event(
                connection=connection,
                event_type=WebSocketEventType.CODE_UPDATE_ACK,
                payload=result.acknowledgement,
                request_id=request_id,
            )

            if not acknowledged:

                await self.disconnect_failed_delivery(
                    connection,
                )

        except (
            WebSocketPermissionError,
            CollaborationDocumentError,
        ):

            # The update is already committed.
            # Do not roll back or claim it failed.

            logger.debug(
                "Committed update acknowledgement "
                "could not be delivered: update=%s",
                request.client_update_id,
            )

            return

        logger.debug(
            "Collaboration update committed: "
            "session=%s document=%s sequence=%s duplicate=%s",
            connection.session_id,
            request.document_id,
            result.acknowledgement.sequence,
            result.duplicate,
        )

    # ======================================
    # Handle Live Cursor Update
    # ======================================

    async def handle_cursor_update(
        self,
        *,
        connection: WebSocketConnection,
        request: CodeCursorUpdateRequest,
        request_id: UUID | None = None,
    ) -> None:

        await self.validate_access(
            connection,
            refresh=True,
        )

        cursor = await self._awareness.update_cursor(
            connection=connection,
            request=request,
        )

        await self.broadcast_event(
            session_id=connection.session_id,
            event_type=WebSocketEventType.CODE_CURSOR_UPDATE,
            payload=cursor,
            exclude_user_id=connection.user_id,
            sender_id=connection.user_id,
            source_connection=connection,
        )

    # ======================================
    # Handle Restricted Awareness Events
    # ======================================

    async def handle_awareness_update(
        self,
        *,
        connection: WebSocketConnection,
        request_id: UUID | None = None,
    ) -> None:

        await self.send_error(
            connection=connection,
            code=CollaborationErrorCode.INVALID_AWARENESS,
            message=(
                "Raw Yjs awareness is disabled. "
                "Use structured cursor updates."
            ),
            request_id=request_id,
            recoverable=False,
        )

    # ======================================
    # Handle Collaboration Event
    #
    # Main entry point for the existing
    # WebSocket message handler.
    # ======================================

    async def handle_event(
        self,
        *,
        connection: WebSocketConnection,
        event_type: WebSocketEventType,
        payload: BaseModel | dict | None,
        request_id: UUID | None = None,
    ) -> None:

        document_id: UUID | None = None

        client_update_id: UUID | None = None

        try:

            async with self.session_event_lock(
                connection.session_id,
            ):

                await self.validate_access(
                    connection,
                    refresh=True,
                )

                # ==========================
                # Document Synchronization
                # ==========================

                if (
                    event_type
                    == WebSocketEventType.CODE_SYNC_REQUEST
                ):

                    request = CodeSyncRequest.model_validate(
                        self.normalize_payload(payload),
                    )

                    document_id = request.document_id

                    await self.handle_sync_request(
                        connection=connection,
                        request=request,
                        request_id=request_id,
                    )

                    return

                # ==========================
                # CRDT Document Update
                # ==========================

                if (
                    event_type
                    == WebSocketEventType.CODE_UPDATE
                ):

                    request = CodeUpdateRequest.model_validate(
                        self.normalize_payload(payload),
                    )

                    document_id = request.document_id

                    client_update_id = (
                        request.client_update_id
                    )

                    await self.handle_code_update(
                        connection=connection,
                        request=request,
                        request_id=request_id,
                    )

                    return

                # ==========================
                # Live Cursor Update
                # ==========================

                if (
                    event_type
                    == WebSocketEventType.CODE_CURSOR_UPDATE
                ):

                    request = (
                        CodeCursorUpdateRequest.model_validate(
                            self.normalize_payload(payload),
                        )
                    )

                    document_id = request.document_id

                    await self.handle_cursor_update(
                        connection=connection,
                        request=request,
                        request_id=request_id,
                    )

                    return

                # ==========================
                # Restricted Raw Awareness
                # ==========================

                if (
                    event_type
                    == WebSocketEventType.CODE_AWARENESS_UPDATE
                ):

                    await self.handle_awareness_update(
                        connection=connection,
                        request_id=request_id,
                    )

                    return

                # ==========================
                # Unsupported Event
                # ==========================

                raise CollaborationDocumentError(
                    CollaborationErrorCode.INVALID_UPDATE,
                    "Unsupported collaboration event.",
                )

        # ==================================
        # Task Cancellation
        # ==================================

        except asyncio.CancelledError:

            raise

        # ==================================
        # WebSocket Permission Errors
        #
        # Let the existing WebSocket handler
        # process permission and close codes.
        # ==================================

        except WebSocketPermissionError:

            raise

        # ==================================
        # Collaboration Domain Errors
        # ==================================

        except CollaborationDocumentError as exc:

            await self.send_error(
                connection=connection,
                code=exc.code,
                message=exc.message,
                document_id=document_id,
                client_update_id=client_update_id,
                request_id=request_id,
                recoverable=self.is_recoverable(
                    exc.code,
                ),
            )

        # ==================================
        # Pydantic Validation Errors
        # ==================================

        except ValidationError:

            await self.send_error(
                connection=connection,
                code=CollaborationErrorCode.INVALID_UPDATE,
                message="Invalid collaboration event payload.",
                document_id=document_id,
                client_update_id=client_update_id,
                request_id=request_id,
                recoverable=True,
            )

        # ==================================
        # Unexpected Internal Errors
        # ==================================

        except Exception:

            logger.exception(
                "Unexpected collaboration event failure: "
                "session=%s user=%s event=%s",
                connection.session_id,
                connection.user_id,
                event_type.value,
            )

            await self.send_error(
                connection=connection,
                code=CollaborationErrorCode.INTERNAL_ERROR,
                message=(
                    "A collaboration operation could not "
                    "be completed. Synchronize and retry "
                    "using the original update ID."
                ),
                document_id=document_id,
                client_update_id=client_update_id,
                request_id=request_id,
                recoverable=True,
            )

    # ======================================
    # Handler Statistics
    # ======================================

    async def get_statistics(self) -> dict:

        async with self._registry_lock:

            return {

                "active_session_locks": len(
                    self._locks,
                ),

                "active_collaboration_operations": sum(
                    entry.users
                    for entry in self._locks.values()
                ),

                "raw_awareness_enabled": False,

                "persistent_update_acknowledgements": True,

                "duplicate_update_broadcasting": False,

            }


# ==========================================
# Global Collaboration Event Handler
# ==========================================

collaboration_event_handler = (
    CollaborationEventHandler()
)