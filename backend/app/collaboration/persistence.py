
import asyncio
import logging
import time

from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Awaitable, Callable
from uuid import UUID

from sqlalchemy import select

from app.db.database import AsyncSessionLocal

from app.models.session import (
    Session,
    SessionStatus,
)

from app.models.code_document import (
    CodeDocument,
)

from app.collaboration.constants import (
    CollaborationErrorCode,
    DocumentStatus,
    DocumentSnapshotType,
    COLLABORATION_AUTO_SAVE_ENABLED,
    COLLABORATION_AUTO_SAVE_INTERVAL_SECONDS,
    COLLABORATION_SAVE_DEBOUNCE_SECONDS,
    COLLABORATION_SAVE_TIMEOUT_SECONDS,
    COLLABORATION_SAVE_RETRY_INTERVAL_SECONDS,
    COLLABORATION_MAX_SAVE_RETRIES,
    COLLABORATION_SNAPSHOT_INTERVAL_SECONDS,
    COLLABORATION_SNAPSHOT_UPDATE_THRESHOLD,
    COLLABORATION_SNAPSHOT_RETENTION_COUNT,
    COLLABORATION_CACHE_CLEANUP_INTERVAL_SECONDS,
    COLLABORATION_AWARENESS_CLEANUP_INTERVAL_SECONDS,
)

from app.collaboration.document import (
    CollaborationDocumentError,
)

from app.collaboration.repository import (
    collaboration_repository,
)

from app.collaboration.service import (
    collaboration_service,
)

from app.collaboration.awareness import (
    ExpiredAwareness,
    collaboration_awareness_service,
)


logger = logging.getLogger(__name__)


# ==========================================
# Persistence Worker Configuration
# ==========================================

PERSISTENCE_WORKER_INTERVAL_SECONDS = 5

PERSISTENCE_WORKER_BATCH_SIZE = 100

PERSISTENCE_WORKER_SHUTDOWN_TIMEOUT_SECONDS = 10


TERMINAL_SESSION_STATUSES = (
    SessionStatus.COMPLETED.value,
    SessionStatus.CANCELLED.value,
    SessionStatus.EXPIRED.value,
    SessionStatus.REJECTED.value,
)


# ==========================================
# Persistence Result
# ==========================================

@dataclass(frozen=True, slots=True)
class DocumentPersistenceResult:

    session_id: UUID

    document_id: UUID

    revision: int

    sequence: int

    saved: bool = False

    snapshot_created: bool = False

    snapshots_pruned: int = 0

    finalized: bool = False


# ==========================================
# Persistence Worker Statistics
# ==========================================

@dataclass(slots=True)
class PersistenceStatistics:

    documents_processed: int = 0

    documents_saved: int = 0

    snapshots_created: int = 0

    snapshots_pruned: int = 0

    documents_finalized: int = 0

    cache_entries_removed: int = 0

    awareness_entries_removed: int = 0

    failed_operations: int = 0

    last_run_at: datetime | None = None

    started_at: datetime | None = None


# ==========================================
# Collaboration Persistence Service
# ==========================================

class CollaborationPersistenceService:

    def __init__(self) -> None:

        self._repository = collaboration_repository

        self._service = collaboration_service

        self._awareness = (
            collaboration_awareness_service
        )

        self._task: asyncio.Task | None = None

        self._stop_event: asyncio.Event | None = None

        self._lifecycle_lock = asyncio.Lock()

        self._maintenance_lock = asyncio.Lock()

        self._statistics = PersistenceStatistics()

        self._last_cache_cleanup = 0.0

        self._last_awareness_cleanup = 0.0

        self._scan_cursor: UUID | None = None

        self._expired_awareness_handler: (
            Callable[
                [ExpiredAwareness],
                Awaitable[None],
            ]
            | None
        ) = self.broadcast_expired_awareness

    # ======================================
    # Current UTC Time
    # ======================================

    @staticmethod
    def get_current_time() -> datetime:

        return datetime.now(timezone.utc)

    # ======================================
    # Worker Running Status
    # ======================================

    @property
    def is_running(self) -> bool:

        return (
            self._task is not None
            and not self._task.done()
        )

    # ======================================
    # Worker Stop Status
    # ======================================

    @property
    def should_stop(self) -> bool:

        return (
            self._stop_event is not None
            and self._stop_event.is_set()
        )

    # ======================================
    # Configure Awareness Cleanup Callback
    # ======================================

    def set_expired_awareness_handler(
        self,
        handler: (
            Callable[
                [ExpiredAwareness],
                Awaitable[None],
            ]
            | None
        ),
    ) -> None:

        self._expired_awareness_handler = handler

    # ======================================
    # Broadcast Fresh Presence After Expiry
    # ======================================

    async def broadcast_expired_awareness(
        self,
        entry: ExpiredAwareness,
    ) -> None:
        # Local imports avoid coupling worker initialization
        # to the WebSocket handler import graph.
        from app.collaboration.handlers import collaboration_event_handler
        from app.websocket.manager import websocket_manager

        handler = collaboration_event_handler

        async with handler.session_event_lock(entry.session_id):
            participants = await websocket_manager.get_room_connections(
                entry.session_id,
            )

            # Broadcast a fresh authoritative presence snapshot rather
            # than replaying the expired cursor. A newer cursor may
            # have been registered since the cleanup scan.
            for connection in participants:
                if not await websocket_manager.is_current_connection(connection):
                    continue

                await handler.broadcast_presence(
                    connection=connection,
                    document_id=entry.document_id,
                )
                break

    # ======================================
    # Retrieve Documents For Maintenance
    #
    # Keyset pagination prevents repeatedly
    # processing only the first 100 documents.
    # ======================================

    async def get_documents_for_maintenance(
        self,
    ) -> tuple[UUID, ...]:

        async with AsyncSessionLocal() as db:

            statement = (
                select(CodeDocument.session_id)
                .join(
                    Session,
                    Session.id == CodeDocument.session_id,
                )
                .where(
                    CodeDocument.status
                    != DocumentStatus.ARCHIVED.value
                )
                .order_by(
                    CodeDocument.session_id.asc()
                )
                .limit(
                    PERSISTENCE_WORKER_BATCH_SIZE
                )
            )

            if self._scan_cursor is not None:

                statement = statement.where(
                    CodeDocument.session_id
                    > self._scan_cursor
                )

            result = await db.execute(
                statement
            )

            session_ids = tuple(
                result.scalars().all()
            )

        if session_ids:

            self._scan_cursor = session_ids[-1]

        if (
            len(session_ids)
            < PERSISTENCE_WORKER_BATCH_SIZE
        ):

            self._scan_cursor = None

        return session_ids

    # ======================================
    # Check Automatic Save Requirement
    # ======================================

    @staticmethod
    def should_auto_save(
        document: CodeDocument,
        now: datetime,
    ) -> bool:

        if not COLLABORATION_AUTO_SAVE_ENABLED:

            return False

        if (
            document.status
            != DocumentStatus.ACTIVE.value
        ):

            return False

        if document.last_saved_at is None:

            return True

        # Every accepted CRDT update is already
        # persisted by collaboration_service.
        #
        # Do not rewrite an unchanged document
        # merely because the worker interval passed.

        if (
            document.updated_at
            <= document.last_saved_at
        ):

            return False

        seconds_since_update = (
            now - document.updated_at
        ).total_seconds()

        seconds_since_save = (
            now - document.last_saved_at
        ).total_seconds()

        return (
            seconds_since_update
            >= COLLABORATION_SAVE_DEBOUNCE_SECONDS
            and seconds_since_save
            >= COLLABORATION_AUTO_SAVE_INTERVAL_SECONDS
        )

    # ======================================
    # Check Automatic Snapshot Requirement
    # ======================================

    @staticmethod
    def should_create_snapshot(
        document: CodeDocument,
        now: datetime,
    ) -> bool:

        if (
            document.status
            != DocumentStatus.ACTIVE.value
        ):

            return False

        updates_since_snapshot = (
            document.last_update_sequence
            - document.snapshot_sequence
        )

        if updates_since_snapshot <= 0:

            return False

        if (
            updates_since_snapshot
            >= COLLABORATION_SNAPSHOT_UPDATE_THRESHOLD
        ):

            return True

        if document.last_snapshot_at is None:

            return True

        seconds_since_snapshot = (
            now - document.last_snapshot_at
        ).total_seconds()

        return (
            seconds_since_snapshot
            >= COLLABORATION_SNAPSHOT_INTERVAL_SECONDS
        )

    # ======================================
    # Process Individual Document
    # ======================================

    async def process_document(
        self,
        *,
        session_id: UUID,
    ) -> DocumentPersistenceResult | None:

        result = None

        finalized = False

        async with self._service.session_lock(
            session_id
        ):

            async with self._service.transaction() as db:

                # Maintain the same database lock
                # ordering as collaboration_service:
                #
                # 1. Parent session
                # 2. Collaborative document

                session_statement = (
                    select(Session)
                    .where(
                        Session.id == session_id
                    )
                    .with_for_update()
                )

                session_result = await db.execute(
                    session_statement
                )

                session = (
                    session_result.scalar_one_or_none()
                )

                if session is None:

                    return None

                document = (
                    await self._repository
                    .get_document_by_session_id(
                        db,
                        session_id,
                        lock=True,
                    )
                )

                if document is None:

                    return None

                if (
                    document.status
                    == DocumentStatus.ARCHIVED.value
                ):

                    return None

                now = self.get_current_time()

                current_status = SessionStatus(
                    session.status
                )

                saved = False

                snapshot_created = False

                snapshots_pruned = 0

                # ==============================
                # Finalize Terminal Sessions
                # ==============================

                if (
                    current_status.value
                    in TERMINAL_SESSION_STATUSES
                ):

                    existing_snapshot = (
                        await self._repository
                        .get_snapshot_by_sequence(
                            db,
                            document_id=document.id,
                            sequence=(
                                document.last_update_sequence
                            ),
                            snapshot_type=(
                                DocumentSnapshotType.FINAL
                            ),
                        )
                    )

                    if existing_snapshot is None:

                        await self._repository.create_snapshot(
                            db,
                            document_id=document.id,
                            snapshot_type=(
                                DocumentSnapshotType.FINAL
                            ),
                        )

                        snapshot_created = True

                    await self._repository.archive_document(
                        db,
                        document.id,
                    )

                    finalized = True

                # ==============================
                # Active Session Maintenance
                # ==============================

                elif (
                    current_status
                    == SessionStatus.IN_PROGRESS
                    and session.actual_start is not None
                    and session.scheduled_start
                    <= now
                    < session.scheduled_end
                ):

                    if self.should_auto_save(
                        document,
                        now,
                    ):

                        document = (
                            await self._repository
                            .mark_document_saved(
                                db,
                                document_id=document.id,
                                expected_revision=(
                                    document.revision
                                ),
                            )
                        )

                        saved = True

                    if self.should_create_snapshot(
                        document,
                        now,
                    ):

                        existing_snapshot = (
                            await self._repository
                            .get_snapshot_by_sequence(
                                db,
                                document_id=document.id,
                                sequence=(
                                    document.last_update_sequence
                                ),
                                snapshot_type=(
                                    DocumentSnapshotType.AUTOMATIC
                                ),
                            )
                        )

                        if existing_snapshot is None:

                            await self._repository.create_snapshot(
                                db,
                                document_id=document.id,
                                snapshot_type=(
                                    DocumentSnapshotType.AUTOMATIC
                                ),
                            )

                            snapshot_created = True

                    if snapshot_created:

                        snapshots_pruned = (
                            await self._repository
                            .prune_automatic_snapshots(
                                db,
                                document_id=document.id,
                                retain_count=(
                                    COLLABORATION_SNAPSHOT_RETENTION_COUNT
                                ),
                            )
                        )

                else:

                    # The session reconciliation worker
                    # owns session status transitions.
                    #
                    # Do not archive a session based
                    # only on its scheduled end time.

                    return None

                result = DocumentPersistenceResult(
                    session_id=session_id,
                    document_id=document.id,
                    revision=document.revision,
                    sequence=(
                        document.last_update_sequence
                    ),
                    saved=saved,
                    snapshot_created=snapshot_created,
                    snapshots_pruned=snapshots_pruned,
                    finalized=finalized,
                )

            # Database transaction committed.
            #
            # Clear temporary state only after
            # successful document finalization.

            if finalized:

                await self._service.invalidate_cache(
                    session_id
                )

                await self._awareness.clear_session(
                    session_id
                )

        return result

    # ======================================
    # Interruptible Worker Waiting
    # ======================================

    async def wait(
        self,
        seconds: float,
    ) -> None:

        if self._stop_event is None:

            await asyncio.sleep(seconds)

            return

        try:

            await asyncio.wait_for(
                self._stop_event.wait(),
                timeout=seconds,
            )

        except TimeoutError:

            pass

    # ======================================
    # Process Document With Retry
    # ======================================

    async def process_document_with_retry(
        self,
        *,
        session_id: UUID,
    ) -> DocumentPersistenceResult | None:

        retryable_errors = {
            CollaborationErrorCode.SERVICE_UNAVAILABLE,
            CollaborationErrorCode.SAVE_TIMEOUT,
        }

        for attempt in range(
            COLLABORATION_MAX_SAVE_RETRIES + 1
        ):

            if self.should_stop:

                return None

            try:

                async with asyncio.timeout(
                    COLLABORATION_SAVE_TIMEOUT_SECONDS
                ):

                    return await self.process_document(
                        session_id=session_id,
                    )

            except asyncio.CancelledError:

                raise

            except TimeoutError as exc:

                error = CollaborationDocumentError(
                    CollaborationErrorCode.SAVE_TIMEOUT,
                    "Document maintenance timed out.",
                )

                if (
                    attempt
                    >= COLLABORATION_MAX_SAVE_RETRIES
                ):

                    raise error from exc

            except CollaborationDocumentError as exc:

                if exc.code not in retryable_errors:

                    raise

                if (
                    attempt
                    >= COLLABORATION_MAX_SAVE_RETRIES
                ):

                    raise

            logger.warning(
                "Document maintenance retry: "
                "session=%s attempt=%s",
                session_id,
                attempt + 1,
            )

            await self.wait(
                COLLABORATION_SAVE_RETRY_INTERVAL_SECONDS
            )

        return None

    # ======================================
    # Update Persistence Statistics
    # ======================================

    def record_result(
        self,
        result: DocumentPersistenceResult,
    ) -> None:

        self._statistics.documents_processed += 1

        self._statistics.documents_saved += int(
            result.saved
        )

        self._statistics.snapshots_created += int(
            result.snapshot_created
        )

        self._statistics.snapshots_pruned += (
            result.snapshots_pruned
        )

        self._statistics.documents_finalized += int(
            result.finalized
        )

    # ======================================
    # Process Document Maintenance Batch
    # ======================================

    async def maintain_documents(self) -> int:

        async with asyncio.timeout(
            COLLABORATION_SAVE_TIMEOUT_SECONDS
        ):

            session_ids = (
                await self.get_documents_for_maintenance()
            )

        processed_count = 0

        for session_id in session_ids:

            if self.should_stop:

                break

            try:

                result = (
                    await self.process_document_with_retry(
                        session_id=session_id,
                    )
                )

                if result is None:

                    continue

                self.record_result(
                    result
                )

                processed_count += 1

            except asyncio.CancelledError:

                raise

            except Exception as exc:

                self._statistics.failed_operations += 1

                logger.warning(
                    "Document maintenance failed: "
                    "session=%s error=%s",
                    session_id,
                    type(exc).__name__,
                )

        return processed_count

    # ======================================
    # Cleanup Expired Document Cache
    # ======================================

    async def cleanup_document_cache(
        self,
        *,
        force: bool = False,
    ) -> int:

        now = time.monotonic()

        if (
            not force
            and now - self._last_cache_cleanup
            < COLLABORATION_CACHE_CLEANUP_INTERVAL_SECONDS
        ):

            return 0

        removed_count = (
            await self._service.cleanup_expired_cache()
        )

        self._last_cache_cleanup = (
            time.monotonic()
        )

        self._statistics.cache_entries_removed += (
            removed_count
        )

        return removed_count

    # ======================================
    # Cleanup Expired Participant Awareness
    # ======================================

    async def cleanup_awareness(
        self,
        *,
        force: bool = False,
    ) -> int:

        now = time.monotonic()

        if (
            not force
            and now - self._last_awareness_cleanup
            < COLLABORATION_AWARENESS_CLEANUP_INTERVAL_SECONDS
        ):

            return 0

        expired_entries = (
            await self._awareness
            .cleanup_expired_awareness()
        )

        self._last_awareness_cleanup = (
            time.monotonic()
        )

        self._statistics.awareness_entries_removed += (
            len(expired_entries)
        )

        # Notify remaining peers using the default fresh-presence
        # callback, or an explicitly configured replacement.

        handler = self._expired_awareness_handler

        if handler is not None:

            for entry in expired_entries:

                try:

                    async with asyncio.timeout(
                        COLLABORATION_SAVE_TIMEOUT_SECONDS
                    ):

                        await handler(
                            entry
                        )

                except asyncio.CancelledError:

                    raise

                except Exception as exc:

                    self._statistics.failed_operations += 1

                    logger.warning(
                        "Awareness cleanup notification failed: "
                        "session=%s error=%s",
                        entry.session_id,
                        type(exc).__name__,
                    )

        return len(expired_entries)

    # ======================================
    # Run One Maintenance Cycle
    # ======================================

    async def run_maintenance_cycle(self) -> dict:

        async with self._maintenance_lock:

            result = {
                "documents_processed": 0,
                "cache_entries_removed": 0,
                "awareness_entries_removed": 0,
            }

            operations = (
                (
                    "awareness_entries_removed",
                    self.cleanup_awareness,
                ),
                (
                    "cache_entries_removed",
                    self.cleanup_document_cache,
                ),
                (
                    "documents_processed",
                    self.maintain_documents,
                ),
            )

            for name, operation in operations:

                if self.should_stop:

                    break

                try:

                    result[name] = (
                        await operation()
                    )

                except asyncio.CancelledError:

                    raise

                except Exception as exc:

                    self._statistics.failed_operations += 1

                    logger.warning(
                        "Collaboration maintenance operation "
                        "failed: operation=%s error=%s",
                        name,
                        type(exc).__name__,
                    )

            self._statistics.last_run_at = (
                self.get_current_time()
            )

            return result

    # ======================================
    # Background Persistence Worker Loop
    # ======================================

    async def run(self) -> None:

        logger.info(
            "Collaboration persistence worker started."
        )

        try:

            while (
                self._stop_event is not None
                and not self.should_stop
            ):

                try:

                    result = (
                        await self.run_maintenance_cycle()
                    )

                    if (
                        result["cache_entries_removed"] > 0
                        or result["awareness_entries_removed"] > 0
                    ):

                        logger.debug(
                            "Collaboration maintenance: %s",
                            result,
                        )

                except asyncio.CancelledError:

                    raise

                except Exception as exc:

                    self._statistics.failed_operations += 1

                    logger.error(
                        "Unexpected persistence worker error: %s",
                        type(exc).__name__,
                    )

                await self.wait(
                    PERSISTENCE_WORKER_INTERVAL_SECONDS
                )

        except asyncio.CancelledError:

            logger.info(
                "Collaboration persistence worker cancelled."
            )

            raise

        finally:

            logger.info(
                "Collaboration persistence worker stopped."
            )

    # ======================================
    # Start Background Worker
    # ======================================

    async def start(self) -> None:

        async with self._lifecycle_lock:

            if self.is_running:

                return

            self._stop_event = asyncio.Event()

            self._last_cache_cleanup = 0.0

            self._last_awareness_cleanup = 0.0

            self._scan_cursor = None

            self._statistics.started_at = (
                self.get_current_time()
            )

            self._task = asyncio.create_task(
                self.run(),
                name="collaboration-persistence-worker",
            )

    # ======================================
    # Stop Background Worker
    # ======================================

    async def stop(self) -> None:

        async with self._lifecycle_lock:

            task = self._task

            if task is None:

                return

            if self._stop_event is not None:

                self._stop_event.set()

            try:

                await asyncio.wait_for(
                    asyncio.shield(task),
                    timeout=(
                        PERSISTENCE_WORKER_SHUTDOWN_TIMEOUT_SECONDS
                    ),
                )

            except TimeoutError:

                logger.warning(
                    "Persistence worker shutdown timed out. "
                    "Cancelling background task."
                )

                task.cancel()

                await asyncio.gather(
                    task,
                    return_exceptions=True,
                )

            except asyncio.CancelledError:

                task.cancel()

                await asyncio.gather(
                    task,
                    return_exceptions=True,
                )

                raise

            finally:

                self._task = None

                self._stop_event = None

    # ======================================
    # Retrieve Worker Statistics
    # ======================================

    async def get_statistics(self) -> dict:

        return {
            "is_running": self.is_running,
            "auto_save_enabled": (
                COLLABORATION_AUTO_SAVE_ENABLED
            ),
            "documents_processed": (
                self._statistics.documents_processed
            ),
            "documents_saved": (
                self._statistics.documents_saved
            ),
            "snapshots_created": (
                self._statistics.snapshots_created
            ),
            "snapshots_pruned": (
                self._statistics.snapshots_pruned
            ),
            "documents_finalized": (
                self._statistics.documents_finalized
            ),
            "cache_entries_removed": (
                self._statistics.cache_entries_removed
            ),
            "awareness_entries_removed": (
                self._statistics.awareness_entries_removed
            ),
            "failed_operations": (
                self._statistics.failed_operations
            ),
            "last_run_at": (
                self._statistics.last_run_at
            ),
            "started_at": (
                self._statistics.started_at
            ),
        }

    # ======================================
    # Retrieve Persistence Configuration
    # ======================================

    @staticmethod
    def get_configuration() -> dict:

        return {
            "worker_interval_seconds": (
                PERSISTENCE_WORKER_INTERVAL_SECONDS
            ),
            "batch_size": (
                PERSISTENCE_WORKER_BATCH_SIZE
            ),
            "auto_save_enabled": (
                COLLABORATION_AUTO_SAVE_ENABLED
            ),
            "auto_save_interval_seconds": (
                COLLABORATION_AUTO_SAVE_INTERVAL_SECONDS
            ),
            "save_debounce_seconds": (
                COLLABORATION_SAVE_DEBOUNCE_SECONDS
            ),
            "save_timeout_seconds": (
                COLLABORATION_SAVE_TIMEOUT_SECONDS
            ),
            "save_retry_interval_seconds": (
                COLLABORATION_SAVE_RETRY_INTERVAL_SECONDS
            ),
            "max_save_retries": (
                COLLABORATION_MAX_SAVE_RETRIES
            ),
            "snapshot_interval_seconds": (
                COLLABORATION_SNAPSHOT_INTERVAL_SECONDS
            ),
            "snapshot_update_threshold": (
                COLLABORATION_SNAPSHOT_UPDATE_THRESHOLD
            ),
            "snapshot_retention_count": (
                COLLABORATION_SNAPSHOT_RETENTION_COUNT
            ),
            "cache_cleanup_interval_seconds": (
                COLLABORATION_CACHE_CLEANUP_INTERVAL_SECONDS
            ),
            "awareness_cleanup_interval_seconds": (
                COLLABORATION_AWARENESS_CLEANUP_INTERVAL_SECONDS
            ),
        }


# ==========================================
# Global Collaboration Persistence Service
# ==========================================

collaboration_persistence_service = (
    CollaborationPersistenceService()
)