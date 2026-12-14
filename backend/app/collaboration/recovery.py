
import asyncio
import logging

from dataclasses import dataclass
from datetime import datetime, timezone
from uuid import UUID

from app.collaboration.constants import (
    CollaborationErrorCode,
    DocumentStatus,
    DocumentSnapshotType,
    COLLABORATION_UPDATE_FORMAT,
    COLLABORATION_MAX_PENDING_UPDATES,
    COLLABORATION_MAX_PENDING_UPDATE_BYTES,
    COLLABORATION_UPDATE_BATCH_SIZE,
    COLLABORATION_MAX_DOCUMENT_STATE_SIZE_BYTES,
    COLLABORATION_MAX_UPDATE_SIZE_BYTES,
    COLLABORATION_SYNC_TIMEOUT_SECONDS,
)

from app.collaboration.document import (
    CRDTDocument,
    CollaborationDocumentError,
    crdt_document_factory,
)

from app.collaboration.repository import (
    collaboration_repository,
)

from app.collaboration.service import (
    CollaborationSyncResult,
    PersistedCodeUpdate,
    collaboration_service,
)

from app.collaboration.schemas import (
    CodeSyncRequest,
    CodeUpdateRequest,
)


logger = logging.getLogger(__name__)


# ==========================================
# Document Integrity Result
# ==========================================

@dataclass(frozen=True, slots=True)
class DocumentIntegrityResult:

    session_id: UUID

    document_id: UUID

    revision: int

    sequence: int

    is_valid: bool

    checksum: str | None

    checked_at: datetime

    message: str


# ==========================================
# Document Recovery Result
# ==========================================

@dataclass(frozen=True, slots=True)
class DocumentRecoveryResult:

    session_id: UUID

    document_id: UUID

    revision: int

    sequence: int

    recovered: bool

    snapshot_id: UUID | None

    recovery_snapshot_id: UUID | None

    replayed_updates: int

    checksum: str

    recovered_at: datetime


# ==========================================
# Offline Update Failure
# ==========================================

@dataclass(frozen=True, slots=True)
class OfflineUpdateFailure:

    client_update_id: UUID

    code: CollaborationErrorCode

    message: str


# ==========================================
# Offline Update Recovery Result
# ==========================================

@dataclass(frozen=True, slots=True)
class OfflineUpdateRecoveryResult:

    session_id: UUID

    document_id: UUID

    total_updates: int

    processed_updates: int

    accepted_updates: int

    duplicate_updates: int

    remaining_updates: int

    results: tuple[PersistedCodeUpdate, ...]

    failure: OfflineUpdateFailure | None

    completed: bool

    recovered_at: datetime


# ==========================================
# Reconnection Result
# ==========================================

@dataclass(frozen=True, slots=True)
class DocumentReconnectionResult:

    session_id: UUID

    document_id: UUID

    synchronization: CollaborationSyncResult

    offline_recovery: (
        OfflineUpdateRecoveryResult | None
    )

    reconnected_at: datetime


# ==========================================
# Collaboration Recovery Service
# ==========================================

class CollaborationRecoveryService:

    def __init__(self) -> None:

        self._service = collaboration_service

        self._repository = (
            collaboration_repository
        )

        self._factory = crdt_document_factory

    # ======================================
    # Current UTC Time
    # ======================================

    @staticmethod
    def get_current_time() -> datetime:

        return datetime.now(timezone.utc)

    # ======================================
    # Validate Offline Update Batch
    # ======================================

    @staticmethod
    def validate_pending_updates(
        *,
        document_id: UUID,
        updates: list[CodeUpdateRequest],
    ) -> None:

        if (
            len(updates)
            > COLLABORATION_MAX_PENDING_UPDATES
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.UPDATE_TOO_LARGE,
                "Too many pending offline updates.",
            )

        total_size = 0

        seen_updates: dict[
            UUID,
            tuple[bytes, int],
        ] = {}

        for request in updates:

            if request.document_id != document_id:

                raise CollaborationDocumentError(
                    CollaborationErrorCode.INVALID_DOCUMENT,
                    "An offline update belongs to another document.",
                )

            update_bytes = (
                request.get_update_bytes()
            )

            if (
                len(update_bytes)
                > COLLABORATION_MAX_UPDATE_SIZE_BYTES
            ):

                raise CollaborationDocumentError(
                    CollaborationErrorCode.UPDATE_TOO_LARGE,
                    "An offline update exceeds the size limit.",
                )

            total_size += len(update_bytes)

            if (
                total_size
                > COLLABORATION_MAX_PENDING_UPDATE_BYTES
            ):

                raise CollaborationDocumentError(
                    CollaborationErrorCode.UPDATE_TOO_LARGE,
                    "Pending offline updates exceed the total size limit.",
                )

            checksum = CRDTDocument.generate_checksum(
                update_bytes
            )

            previous = seen_updates.get(
                request.client_update_id
            )

            current = (
                checksum.encode("ascii"),
                request.base_revision,
            )

            if (
                previous is not None
                and previous != current
            ):

                raise CollaborationDocumentError(
                    CollaborationErrorCode.INVALID_UPDATE,
                    "An offline update ID contains conflicting data.",
                )

            seen_updates[
                request.client_update_id
            ] = current

    # ======================================
    # Restore Stored Document State
    #
    # Bypass the in-memory cache when
    # checking database integrity.
    # ======================================

    def restore_stored_document(
        self,
        document,
    ) -> CRDTDocument:

        if (
            document.crdt_state is None
            or document.state_vector is None
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.RECOVERY_FAILED,
                "Stored CRDT state is missing.",
            )

        if (
            document.update_format
            != COLLABORATION_UPDATE_FORMAT
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.UNSUPPORTED_UPDATE_FORMAT,
                "Stored document format is unsupported.",
            )

        if (
            len(document.crdt_state)
            > COLLABORATION_MAX_DOCUMENT_STATE_SIZE_BYTES
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.DOCUMENT_TOO_LARGE,
                "Stored CRDT state exceeds the size limit.",
            )

        engine = self._factory.restore_document(
            programming_language=(
                document.programming_language
            ),
            crdt_state=document.crdt_state,
        )

        if engine.content != document.content:

            raise CollaborationDocumentError(
                CollaborationErrorCode.RECOVERY_FAILED,
                "Stored source code does not match the CRDT state.",
            )

        if (
            engine.get_state_vector()
            != document.state_vector
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.RECOVERY_FAILED,
                "Stored document state vector is inconsistent.",
            )

        return engine

    # ======================================
    # Verify Document Integrity
    # ======================================

    async def verify_document_integrity(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
    ) -> DocumentIntegrityResult:

        async with self._service.session_lock(
            session_id
        ):

            async with self._service.transaction() as db:

                session, current_user = (
                    await self._service.get_authorized_session(
                        db,
                        session_id=session_id,
                        user_id=user_id,
                    )
                )

                self._service.require_view_permission(
                    session,
                    current_user,
                )

                document = (
                    await self._service.require_session_document(
                        db,
                        session_id=session_id,
                        lock=True,
                    )
                )

                try:

                    engine = (
                        self.restore_stored_document(
                            document
                        )
                    )

                    state = engine.export_state()

                    return DocumentIntegrityResult(
                        session_id=session_id,
                        document_id=document.id,
                        revision=document.revision,
                        sequence=(
                            document.last_update_sequence
                        ),
                        is_valid=True,
                        checksum=state.checksum,
                        checked_at=self.get_current_time(),
                        message=(
                            "Stored document state is consistent."
                        ),
                    )

                except CollaborationDocumentError as exc:

                    return DocumentIntegrityResult(
                        session_id=session_id,
                        document_id=document.id,
                        revision=document.revision,
                        sequence=(
                            document.last_update_sequence
                        ),
                        is_valid=False,
                        checksum=None,
                        checked_at=self.get_current_time(),
                        message=exc.message,
                    )

    # ======================================
    # Validate Recovery Snapshot
    # ======================================

    def restore_snapshot(
        self,
        *,
        document,
        snapshot,
    ) -> CRDTDocument:

        if snapshot.document_id != document.id:

            raise CollaborationDocumentError(
                CollaborationErrorCode.RECOVERY_FAILED,
                "Snapshot document ownership is invalid.",
            )

        if (
            snapshot.version != document.version
            or snapshot.update_format
            != document.update_format
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.RECOVERY_FAILED,
                "Snapshot document version is incompatible.",
            )

        if (
            snapshot.sequence
            > document.last_update_sequence
            or snapshot.revision
            > document.revision
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.RECOVERY_FAILED,
                "Snapshot is ahead of the stored document history.",
            )

        if (
            snapshot.revision
            != snapshot.sequence
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.RECOVERY_FAILED,
                "Snapshot revision history is inconsistent.",
            )

        if not CRDTDocument.verify_checksum(
            snapshot.crdt_state,
            snapshot.checksum,
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.RECOVERY_FAILED,
                "Snapshot checksum verification failed.",
            )

        engine = self._factory.restore_document(
            programming_language=(
                document.programming_language
            ),
            crdt_state=snapshot.crdt_state,
            expected_checksum=snapshot.checksum,
        )

        if engine.content != snapshot.content:

            raise CollaborationDocumentError(
                CollaborationErrorCode.RECOVERY_FAILED,
                "Snapshot source code is inconsistent.",
            )

        if (
            engine.get_state_vector()
            != snapshot.state_vector
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.RECOVERY_FAILED,
                "Snapshot state vector is inconsistent.",
            )

        return engine

    # ======================================
    # Replay Persisted Document Updates
    #
    # Replay strictly in server sequence order.
    # Never skip a missing or damaged update.
    # ======================================

    async def replay_persisted_updates(
        self,
        db,
        *,
        document,
        engine: CRDTDocument,
        after_sequence: int,
    ) -> int:

        target_sequence = (
            document.last_update_sequence
        )

        if after_sequence > target_sequence:

            raise CollaborationDocumentError(
                CollaborationErrorCode.RECOVERY_FAILED,
                "Invalid recovery sequence.",
            )

        if (
            target_sequence - after_sequence
            > COLLABORATION_MAX_PENDING_UPDATES
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.RECOVERY_FAILED,
                "Recovery history exceeds the replay limit.",
            )

        current_sequence = after_sequence

        replayed_updates = 0

        total_size = 0

        verified_updates: list[bytes] = []

        while current_sequence < target_sequence:

            remaining = (
                target_sequence - current_sequence
            )

            batch = (
                await self._repository
                .get_updates_after_sequence(
                    db,
                    document_id=document.id,
                    after_sequence=current_sequence,
                    limit=min(
                        remaining,
                        COLLABORATION_UPDATE_BATCH_SIZE,
                    ),
                )
            )

            if not batch:

                raise CollaborationDocumentError(
                    CollaborationErrorCode.RECOVERY_FAILED,
                    "Required document updates are missing.",
                )

            for update in batch:

                expected_sequence = (
                    current_sequence + 1
                )

                if (
                    update.document_id != document.id
                    or update.sequence != expected_sequence
                ):

                    raise CollaborationDocumentError(
                        CollaborationErrorCode.RECOVERY_FAILED,
                        "Document update history contains a sequence gap.",
                    )

                if (
                    update.update_format
                    != COLLABORATION_UPDATE_FORMAT
                ):

                    raise CollaborationDocumentError(
                        CollaborationErrorCode.UNSUPPORTED_UPDATE_FORMAT,
                        "A stored update uses an unsupported format.",
                    )

                update_bytes = update.update_data

                if (
                    not update_bytes
                    or len(update_bytes)
                    > COLLABORATION_MAX_UPDATE_SIZE_BYTES
                ):

                    raise CollaborationDocumentError(
                        CollaborationErrorCode.RECOVERY_FAILED,
                        "A stored update has an invalid size.",
                    )

                if not CRDTDocument.verify_checksum(
                    update_bytes,
                    update.checksum,
                ):

                    raise CollaborationDocumentError(
                        CollaborationErrorCode.RECOVERY_FAILED,
                        "A stored update failed checksum verification.",
                    )

                total_size += len(update_bytes)

                if (
                    total_size
                    > COLLABORATION_MAX_PENDING_UPDATE_BYTES
                ):

                    raise CollaborationDocumentError(
                        CollaborationErrorCode.RECOVERY_FAILED,
                        "Recovery updates exceed the total size limit.",
                    )

                verified_updates.append(
                    update_bytes
                )

                current_sequence = (
                    update.sequence
                )

                replayed_updates += 1

        if current_sequence != target_sequence:

            raise CollaborationDocumentError(
                CollaborationErrorCode.RECOVERY_FAILED,
                "Document recovery did not reach the latest sequence.",
            )

        if verified_updates:

            engine.replay_updates(
                verified_updates
            )

        return replayed_updates

    # ======================================
    # Recover Document From Snapshot
    #
    # Internal maintenance operation.
    #
    # Do not expose directly as an
    # unrestricted public API endpoint.
    # ======================================

    async def recover_document(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
    ) -> DocumentRecoveryResult:

        async with self._service.session_lock(
            session_id
        ):

            async with self._service.transaction() as db:

                session, current_user = (
                    await self._service.get_authorized_session(
                        db,
                        session_id=session_id,
                        user_id=user_id,
                        require_edit=True,
                    )
                )

                document = (
                    await self._service.require_session_document(
                        db,
                        session_id=session_id,
                        lock=True,
                    )
                )

                if (
                    document.status
                    != DocumentStatus.ACTIVE.value
                ):

                    raise CollaborationDocumentError(
                        CollaborationErrorCode.PERMISSION_DENIED,
                        "Only active documents can be recovered.",
                    )

                snapshot_id = None

                recovery_snapshot_id = None

                replayed_updates = 0

                recovered = False

                try:

                    engine = (
                        self.restore_stored_document(
                            document
                        )
                    )

                except CollaborationDocumentError:

                    logger.warning(
                        "Stored document requires recovery: "
                        "session=%s document=%s",
                        session_id,
                        document.id,
                    )

                    snapshot = (
                        await self._repository
                        .get_latest_snapshot(
                            db,
                            document.id,
                        )
                    )

                    if snapshot is None:

                        raise CollaborationDocumentError(
                            CollaborationErrorCode.RECOVERY_FAILED,
                            "No recovery snapshot is available.",
                        )

                    snapshot_id = snapshot.id

                    engine = self.restore_snapshot(
                        document=document,
                        snapshot=snapshot,
                    )

                    replayed_updates = (
                        await self.replay_persisted_updates(
                            db,
                            document=document,
                            engine=engine,
                            after_sequence=(
                                snapshot.sequence
                            ),
                        )
                    )

                    recovered_state = (
                        engine.export_state()
                    )

                    self._repository.validate_document_state(
                        recovered_state
                    )

                    # Conservative recovery:
                    #
                    # Do not replace authoritative
                    # content or history with an
                    # unverifiable reconstructed state.

                    if (
                        recovered_state.content
                        != document.content
                    ):

                        raise CollaborationDocumentError(
                            CollaborationErrorCode.RECOVERY_FAILED,
                            "Recovered content differs from the stored document.",
                        )

                    if document.state_vector is None:

                        raise CollaborationDocumentError(
                            CollaborationErrorCode.RECOVERY_FAILED,
                            "Recovery cannot verify the original state vector.",
                        )

                    if (
                        recovered_state.state_vector
                        != document.state_vector
                    ):

                        raise CollaborationDocumentError(
                            CollaborationErrorCode.RECOVERY_FAILED,
                            "Recovered state vector differs from the stored history.",
                        )

                    self._service.require_edit_permission(
                        session,
                        current_user,
                    )

                    # Preserve revision and sequence.
                    #
                    # This repairs the stored binary
                    # representation, not user history.

                    document.crdt_state = (
                        recovered_state.crdt_state
                    )

                    document.state_vector = (
                        recovered_state.state_vector
                    )

                    document.updated_at = (
                        self.get_current_time()
                    )

                    await db.flush()

                    existing_snapshot = (
                        await self._repository
                        .get_snapshot_by_sequence(
                            db,
                            document_id=document.id,
                            sequence=(
                                document.last_update_sequence
                            ),
                            snapshot_type=(
                                DocumentSnapshotType.RECOVERY
                            ),
                        )
                    )

                    if existing_snapshot is None:

                        recovery_snapshot = (
                            await self._repository
                            .create_snapshot(
                                db,
                                document_id=document.id,
                                snapshot_type=(
                                    DocumentSnapshotType.RECOVERY
                                ),
                                created_by=user_id,
                            )
                        )

                        recovery_snapshot_id = (
                            recovery_snapshot.id
                        )

                    else:

                        self.restore_snapshot(
                            document=document,
                            snapshot=existing_snapshot,
                        )

                        recovery_snapshot_id = (
                            existing_snapshot.id
                        )

                    recovered = True

                self._service.require_edit_permission(
                    session,
                    current_user,
                )

                state = engine.export_state()

                result = DocumentRecoveryResult(
                    session_id=session_id,
                    document_id=document.id,
                    revision=document.revision,
                    sequence=(
                        document.last_update_sequence
                    ),
                    recovered=recovered,
                    snapshot_id=snapshot_id,
                    recovery_snapshot_id=(
                        recovery_snapshot_id
                    ),
                    replayed_updates=replayed_updates,
                    checksum=state.checksum,
                    recovered_at=self.get_current_time(),
                )

            # Database transaction committed.
            #
            # Never publish a recovered cache
            # before the transaction succeeds.

            await self._service.invalidate_cache(
                session_id
            )

            await self._service.cache_document(
                document_id=result.document_id,
                session_id=session_id,
                revision=result.revision,
                sequence=result.sequence,
                engine=engine,
            )

            if recovered:

                logger.info(
                    "Collaborative document recovered: "
                    "session=%s document=%s updates=%s",
                    session_id,
                    result.document_id,
                    result.replayed_updates,
                )

            return result

    # ======================================
    # Recover Offline Participant Updates
    #
    # Each update uses the normal authorized
    # collaboration persistence service.
    # ======================================

    async def recover_offline_updates(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        document_id: UUID,
        updates: list[CodeUpdateRequest],
        connection_id: UUID | None = None,
    ) -> OfflineUpdateRecoveryResult:

        self.validate_pending_updates(
            document_id=document_id,
            updates=updates,
        )

        document_response = (
            await self._service.get_document(
                session_id=session_id,
                user_id=user_id,
            )
        )

        if (
            document_response.document.id
            != document_id
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.DOCUMENT_NOT_FOUND,
                "Collaborative document was not found.",
            )

        if not document_response.permissions.can_edit:

            raise CollaborationDocumentError(
                CollaborationErrorCode.PERMISSION_DENIED,
                "Offline updates cannot be recovered for this session.",
            )

        results: list[PersistedCodeUpdate] = []

        failure = None

        # Preserve the original client update
        # order and original update UUIDs.

        for request in updates:

            try:

                result = (
                    await self._service.apply_update(
                        session_id=session_id,
                        user_id=user_id,
                        request=request,
                        connection_id=connection_id,
                    )
                )

                results.append(result)

            except asyncio.CancelledError:

                raise

            except CollaborationDocumentError as exc:

                failure = OfflineUpdateFailure(
                    client_update_id=(
                        request.client_update_id
                    ),
                    code=exc.code,
                    message=exc.message,
                )

                # Later updates may depend on
                # this failed CRDT update.
                #
                # Stop instead of skipping it.

                break

        processed_updates = len(results)

        duplicate_updates = sum(
            result.duplicate
            for result in results
        )

        accepted_updates = (
            processed_updates - duplicate_updates
        )

        remaining_updates = (
            len(updates) - processed_updates
        )

        return OfflineUpdateRecoveryResult(
            session_id=session_id,
            document_id=document_id,
            total_updates=len(updates),
            processed_updates=processed_updates,
            accepted_updates=accepted_updates,
            duplicate_updates=duplicate_updates,
            remaining_updates=remaining_updates,
            results=tuple(results),
            failure=failure,
            completed=(
                failure is None
                and remaining_updates == 0
            ),
            recovered_at=self.get_current_time(),
        )

    # ======================================
    # Reconnect Collaborative Document
    # ======================================

    async def reconnect_document(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        request: CodeSyncRequest,
        pending_updates: (
            list[CodeUpdateRequest] | None
        ) = None,
        connection_id: UUID | None = None,
    ) -> DocumentReconnectionResult:

        offline_recovery = None

        # Verify server history and participant
        # permissions before replaying offline edits.

        try:

            async with asyncio.timeout(
                COLLABORATION_SYNC_TIMEOUT_SECONDS
            ):

                initial_sync = (
                    await self._service.synchronize_document(
                        session_id=session_id,
                        user_id=user_id,
                        request=request,
                    )
                )

        except TimeoutError as exc:

            raise CollaborationDocumentError(
                CollaborationErrorCode.SYNC_TIMEOUT,
                "Document reconnection timed out.",
            ) from exc

        if pending_updates:

            offline_recovery = (
                await self.recover_offline_updates(
                    session_id=session_id,
                    user_id=user_id,
                    document_id=(
                        initial_sync.document_id
                    ),
                    updates=pending_updates,
                    connection_id=connection_id,
                )
            )

            # Generate a new synchronization result
            # after all successfully committed updates.

            try:

                async with asyncio.timeout(
                    COLLABORATION_SYNC_TIMEOUT_SECONDS
                ):

                    synchronization = (
                        await self._service
                        .synchronize_document(
                            session_id=session_id,
                            user_id=user_id,
                            request=request,
                        )
                    )

            except TimeoutError as exc:

                raise CollaborationDocumentError(
                    CollaborationErrorCode.SYNC_TIMEOUT,
                    "Post-recovery synchronization timed out.",
                ) from exc

        else:

            synchronization = initial_sync

        return DocumentReconnectionResult(
            session_id=session_id,
            document_id=synchronization.document_id,
            synchronization=synchronization,
            offline_recovery=offline_recovery,
            reconnected_at=self.get_current_time(),
        )

    # ======================================
    # Request Full Document Synchronization
    # ======================================

    async def request_full_synchronization(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        document_id: UUID,
    ) -> CollaborationSyncResult:

        request = CodeSyncRequest(
            document_id=document_id,
            state_vector=None,
            last_known_sequence=0,
            last_known_revision=0,
            update_format=(
                COLLABORATION_UPDATE_FORMAT
            ),
        )

        try:

            async with asyncio.timeout(
                COLLABORATION_SYNC_TIMEOUT_SECONDS
            ):

                return (
                    await self._service.synchronize_document(
                        session_id=session_id,
                        user_id=user_id,
                        request=request,
                    )
                )

        except TimeoutError as exc:

            raise CollaborationDocumentError(
                CollaborationErrorCode.SYNC_TIMEOUT,
                "Full document synchronization timed out.",
            ) from exc

    # ======================================
    # Recovery Configuration
    # ======================================

    @staticmethod
    def get_configuration() -> dict:

        return {
            "update_format": (
                COLLABORATION_UPDATE_FORMAT
            ),
            "max_pending_updates": (
                COLLABORATION_MAX_PENDING_UPDATES
            ),
            "max_pending_update_bytes": (
                COLLABORATION_MAX_PENDING_UPDATE_BYTES
            ),
            "update_batch_size": (
                COLLABORATION_UPDATE_BATCH_SIZE
            ),
            "max_document_state_bytes": (
                COLLABORATION_MAX_DOCUMENT_STATE_SIZE_BYTES
            ),
            "max_update_size_bytes": (
                COLLABORATION_MAX_UPDATE_SIZE_BYTES
            ),
            "sync_timeout_seconds": (
                COLLABORATION_SYNC_TIMEOUT_SECONDS
            ),
            "checksum_algorithm": "sha256",
            "preserve_update_history": True,
            "preserve_document_revision": True,
            "stop_on_failed_update": True,
            "automatic_destructive_recovery": False,
        }


# ==========================================
# Global Collaboration Recovery Service
# ==========================================

collaboration_recovery_service = (
    CollaborationRecoveryService()
)