
import asyncio
import logging
import time

from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import AsyncSessionLocal

from app.models.user import User
from app.models.session import (
    Session,
    SessionStatus,
    ProgrammingLanguage,
)

from app.models.code_document import CodeDocument

from app.services.user_service import user_service
from app.services.session_service import session_service

from app.services.session_access_service import (
    session_access_service,
)

from app.collaboration.constants import (
    CollaborationErrorCode,
    DocumentStatus,
    DocumentSyncStatus,
    DocumentSaveStatus,
    DocumentSnapshotType,
    DocumentUpdateSource,
    COLLABORATION_MAX_CACHED_DOCUMENTS,
    COLLABORATION_DOCUMENT_CACHE_TTL_SECONDS,
)

from app.collaboration.document import (
    CRDTDocument,
    CRDTSynchronizationData,
    CollaborationDocumentError,
    crdt_document_factory,
)

from app.collaboration.repository import (
    collaboration_repository,
)

from app.collaboration.schemas import (
    CodeDocumentResponse,
    CodeDocumentPermissions,
    CodeDocumentDetailResponse,
    CodeUpdateRequest,
    CodeUpdateResponse,
    CodeUpdateAcknowledgement,
    CodeSyncRequest,
    CodeDocumentSaveRequest,
    CodeDocumentSaveResponse,
    CodeSnapshotResponse,
    CodeSnapshotDetailResponse,
    CodeSnapshotQueryParams,
    CodeSnapshotListResponse,
    CodeDownloadResponse,
    CodeDocumentStatusResponse,
    encode_binary_payload,
)


logger = logging.getLogger(__name__)


# ==========================================
# Cached Document
# ==========================================

@dataclass(slots=True)
class CachedDocument:

    document_id: UUID

    session_id: UUID

    revision: int

    sequence: int

    engine: CRDTDocument

    last_accessed_at: float


# ==========================================
# Document Lock Entry
# ==========================================

@dataclass(slots=True)
class DocumentLockEntry:

    lock: asyncio.Lock

    users: int = 0


# ==========================================
# Persisted Update Result
# ==========================================

@dataclass(frozen=True, slots=True)
class PersistedCodeUpdate:

    acknowledgement: CodeUpdateAcknowledgement

    update: CodeUpdateResponse

    duplicate: bool


# ==========================================
# Synchronization Result
# ==========================================

@dataclass(frozen=True, slots=True)
class CollaborationSyncResult:

    document_id: UUID

    session_id: UUID

    programming_language: ProgrammingLanguage

    file_name: str

    version: int

    revision: int

    sequence: int

    synchronization: CRDTSynchronizationData


# ==========================================
# Collaboration Service
# ==========================================

class CollaborationService:

    def __init__(self) -> None:

        self._cache: dict[
            UUID,
            CachedDocument,
        ] = {}

        self._locks: dict[
            UUID,
            DocumentLockEntry,
        ] = {}

        self._registry_lock = asyncio.Lock()

        self._repository = (
            collaboration_repository
        )

    # ======================================
    # Current UTC Time
    # ======================================

    @staticmethod
    def get_current_time() -> datetime:

        return datetime.now(timezone.utc)

    # ======================================
    # Cache Statistics
    # ======================================

    @property
    def cached_document_count(self) -> int:

        return len(self._cache)

    @property
    def active_lock_count(self) -> int:

        return len(self._locks)

    # ======================================
    # Per-Session Concurrency Lock
    # ======================================

    @asynccontextmanager
    async def session_lock(
        self,
        session_id: UUID,
    ):

        async with self._registry_lock:

            entry = self._locks.get(
                session_id
            )

            if entry is None:

                entry = DocumentLockEntry(
                    lock=asyncio.Lock(),
                )

                self._locks[session_id] = entry

            entry.users += 1

        try:

            async with entry.lock:

                yield

        finally:

            async with self._registry_lock:

                entry.users -= 1

                if entry.users == 0:

                    if self._locks.get(
                        session_id
                    ) is entry:

                        self._locks.pop(
                            session_id,
                            None,
                        )

    # ======================================
    # Database Transaction Management
    # ======================================

    @asynccontextmanager
    async def transaction(self):

        async with AsyncSessionLocal() as db:

            try:

                yield db

                await db.commit()

            except asyncio.CancelledError:

                await db.rollback()

                raise

            except SQLAlchemyError as exc:

                await db.rollback()

                logger.error(
                    "Collaboration database operation failed: %s",
                    type(exc).__name__,
                )

                raise CollaborationDocumentError(
                    CollaborationErrorCode.SERVICE_UNAVAILABLE,
                    "Collaborative document storage is unavailable.",
                ) from exc

            except Exception:

                await db.rollback()

                raise

    # ======================================
    # Session Authorization
    # ======================================

    async def get_authorized_session(
        self,
        db: AsyncSession,
        *,
        session_id: UUID,
        user_id: UUID,
        require_edit: bool = False,
    ) -> tuple[Session, User]:

        try:

            current_user = (
                await user_service.get_active_user(
                    db,
                    user_id,
                )
            )

            session = (
                await session_service.get_authorized_session(
                    db=db,
                    session_id=session_id,
                    current_user=current_user,
                    lock=True,
                    load_relationships=True,
                )
            )

            session_service.validate_user(
                current_user
            )

            session_access_service.get_participant_role(
                session,
                current_user,
            )

        except HTTPException as exc:

            raise CollaborationDocumentError(
                CollaborationErrorCode.PERMISSION_DENIED,
                "You do not have access to this collaborative session.",
            ) from exc

        if not session_access_service.has_active_participants(
            session
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.PERMISSION_DENIED,
                "One or more participants are no longer eligible.",
            )

        if require_edit:

            self.require_edit_permission(
                session,
                current_user,
            )

        return session, current_user

    # ======================================
    # Validate Editing Permissions
    # ======================================

    def require_edit_permission(
        self,
        session: Session,
        current_user: User,
    ) -> None:

        now = self.get_current_time()

        if now >= session.scheduled_end:

            raise CollaborationDocumentError(
                CollaborationErrorCode.SESSION_ENDED,
                "The scheduled session time has ended.",
            )

        current_status = SessionStatus(
            session.status
        )

        if current_status in {
            SessionStatus.COMPLETED,
            SessionStatus.CANCELLED,
            SessionStatus.EXPIRED,
            SessionStatus.REJECTED,
        }:

            raise CollaborationDocumentError(
                CollaborationErrorCode.SESSION_ENDED,
                "The collaborative session has ended.",
            )

        permissions = (
            session_access_service.calculate_permissions(
                session=session,
                current_user=current_user,
                now=now,
            )
        )

        if not permissions.can_edit_code:

            raise CollaborationDocumentError(
                CollaborationErrorCode.SESSION_NOT_ACTIVE,
                "Collaborative editing is not currently available.",
            )

    # ======================================
    # Document Read Permissions
    # ======================================

    def require_view_permission(
        self,
        session: Session,
        current_user: User,
    ) -> None:

        session_access_service.get_participant_role(
            session,
            current_user,
        )

        current_status = SessionStatus(
            session.status
        )

        if current_status in {
            SessionStatus.PENDING,
            SessionStatus.REJECTED,
        }:

            raise CollaborationDocumentError(
                CollaborationErrorCode.PERMISSION_DENIED,
                "The collaborative document is unavailable.",
            )

    # ======================================
    # Build Document Permissions
    # ======================================

    def build_permissions(
        self,
        *,
        session: Session,
        current_user: User,
        document: CodeDocument,
    ) -> CodeDocumentPermissions:

        permissions = (
            session_access_service.calculate_permissions(
                session=session,
                current_user=current_user,
                now=self.get_current_time(),
            )
        )

        can_view = SessionStatus(
            session.status
        ) not in {
            SessionStatus.PENDING,
            SessionStatus.REJECTED,
        }

        can_edit = (
            can_view
            and permissions.can_edit_code
            and document.status
            == DocumentStatus.ACTIVE.value
        )

        return CodeDocumentPermissions(
            can_view=can_view,
            can_edit=can_edit,
            can_sync=can_edit,
            can_save=can_edit,
            can_download=can_view,
            can_view_snapshots=can_view,
        )

    # ======================================
    # Validate Document Session Ownership
    # ======================================

    @staticmethod
    def validate_document_session(
        document: CodeDocument,
        session_id: UUID,
    ) -> None:

        if document.session_id != session_id:

            raise CollaborationDocumentError(
                CollaborationErrorCode.DOCUMENT_NOT_FOUND,
                "Collaborative document was not found.",
            )

    # ======================================
    # Get Existing Session Document
    # ======================================

    async def require_session_document(
        self,
        db: AsyncSession,
        *,
        session_id: UUID,
        document_id: UUID | None = None,
        lock: bool = False,
    ) -> CodeDocument:

        document = (
            await self._repository.get_document_by_session_id(
                db,
                session_id,
                lock=lock,
            )
        )

        if document is None:

            raise CollaborationDocumentError(
                CollaborationErrorCode.DOCUMENT_NOT_FOUND,
                "Collaborative document was not found.",
            )

        if (
            document_id is not None
            and document.id != document_id
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.DOCUMENT_NOT_FOUND,
                "Collaborative document was not found.",
            )

        return document

    # ======================================
    # Remove Expired Cached Documents
    # ======================================

    async def cleanup_expired_cache(
        self,
    ) -> int:

        now = time.monotonic()

        async with self._registry_lock:

            expired_ids = [
                session_id
                for session_id, entry
                in self._cache.items()
                if (
                    now - entry.last_accessed_at
                    >= COLLABORATION_DOCUMENT_CACHE_TTL_SECONDS
                )
                and session_id not in self._locks
            ]

            for session_id in expired_ids:

                self._cache.pop(
                    session_id,
                    None,
                )

        return len(expired_ids)

    # ======================================
    # Cache Document
    # ======================================

    async def cache_document(
        self,
        *,
        document_id: UUID,
        session_id: UUID,
        revision: int,
        sequence: int,
        engine: CRDTDocument,
    ) -> None:

        async with self._registry_lock:

            if (
                session_id not in self._cache
                and len(self._cache)
                >= COLLABORATION_MAX_CACHED_DOCUMENTS
            ):

                candidates = [
                    entry
                    for key, entry
                    in self._cache.items()
                    if key not in self._locks
                ]

                if not candidates:

                    # The cache is an optimization.
                    # Database operations can continue
                    # without adding a cache entry.

                    return

                oldest = min(
                    candidates,
                    key=lambda item: (
                        item.last_accessed_at
                    ),
                )

                self._cache.pop(
                    oldest.session_id,
                    None,
                )

            self._cache[session_id] = (
                CachedDocument(
                    document_id=document_id,
                    session_id=session_id,
                    revision=revision,
                    sequence=sequence,
                    engine=engine,
                    last_accessed_at=time.monotonic(),
                )
            )

    # ======================================
    # Invalidate Cached Document
    # ======================================

    async def invalidate_cache(
        self,
        session_id: UUID,
    ) -> None:

        async with self._registry_lock:

            self._cache.pop(
                session_id,
                None,
            )

    # ======================================
    # Clear Document Cache
    # ======================================

    async def clear_cache(self) -> None:

        async with self._registry_lock:

            self._cache.clear()

    # ======================================
    # Restore Authoritative CRDT Engine
    # ======================================

    async def get_document_engine(
        self,
        document: CodeDocument,
    ) -> CRDTDocument:

        if (
            document.crdt_state is None
            or document.state_vector is None
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.RECOVERY_FAILED,
                "The document does not contain a recoverable CRDT state.",
            )

        async with self._registry_lock:

            cached = self._cache.get(
                document.session_id
            )

            if cached is not None:

                cache_valid = (
                    cached.document_id == document.id
                    and cached.revision == document.revision
                    and cached.sequence
                    == document.last_update_sequence
                    and (
                        time.monotonic()
                        - cached.last_accessed_at
                        < COLLABORATION_DOCUMENT_CACHE_TTL_SECONDS
                    )
                )

                if cache_valid:

                    cached.last_accessed_at = (
                        time.monotonic()
                    )

                    return cached.engine

                self._cache.pop(
                    document.session_id,
                    None,
                )

        engine = crdt_document_factory.restore_document(
            programming_language=(
                document.programming_language
            ),
            crdt_state=document.crdt_state,
        )

        try:
            vectors_match = CRDTDocument.state_vectors_equal(
                engine.get_state_vector(),
                document.state_vector,
            )
        except CollaborationDocumentError as exc:
            raise CollaborationDocumentError(
                CollaborationErrorCode.RECOVERY_FAILED,
                "Stored document state vector is invalid.",
            ) from exc

        if (
            engine.content != document.content
            or not vectors_match
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.RECOVERY_FAILED,
                "Stored document state is inconsistent.",
            )

        return engine

    # ======================================
    # Build Document Response
    # ======================================

    def build_document_response(
        self,
        *,
        session: Session,
        current_user: User,
        document: CodeDocument,
    ) -> CodeDocumentDetailResponse:

        permissions = self.build_permissions(
            session=session,
            current_user=current_user,
            document=document,
        )

        return CodeDocumentDetailResponse(
            document=CodeDocumentResponse.model_validate(
                document
            ),
            permissions=permissions,
            sync_status=DocumentSyncStatus.IDLE,
            save_status=DocumentSaveStatus.SAVED,
            server_time=self.get_current_time(),
        )

    # ======================================
    # Initialize Collaborative Document
    # ======================================

    async def initialize_document(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
    ) -> CodeDocumentDetailResponse:

        async with self.session_lock(
            session_id
        ):

            async with self.transaction() as db:

                session, current_user = (
                    await self.get_authorized_session(
                        db,
                        session_id=session_id,
                        user_id=user_id,
                        require_edit=True,
                    )
                )

                document = (
                    await self._repository.get_document_by_session_id(
                        db,
                        session_id,
                        lock=True,
                    )
                )

                if document is None:

                    engine = (
                        crdt_document_factory.create_document(
                            session.programming_language
                        )
                    )

                    document = (
                        await self._repository.create_document(
                            db,
                            session_id=session_id,
                            state=engine.export_state(),
                            created_by=user_id,
                        )
                    )

                    await self._repository.create_snapshot(
                        db,
                        document_id=document.id,
                        snapshot_type=(
                            DocumentSnapshotType.INITIAL
                        ),
                        created_by=user_id,
                    )

                else:

                    if document.status == DocumentStatus.LOCKED.value:
                        raise CollaborationDocumentError(
                            CollaborationErrorCode.DOCUMENT_LOCKED,
                            "The collaborative document is locked.",
                        )

                    if document.status == DocumentStatus.ARCHIVED.value:
                        raise CollaborationDocumentError(
                            CollaborationErrorCode.DOCUMENT_ARCHIVED,
                            "The collaborative document is archived.",
                        )

                    if document.status != DocumentStatus.ACTIVE.value:
                        raise CollaborationDocumentError(
                            CollaborationErrorCode.PERMISSION_DENIED,
                            "The collaborative document is not active.",
                        )

                    engine = (
                        await self.get_document_engine(
                            document
                        )
                    )

                self.require_edit_permission(
                    session,
                    current_user,
                )

                response = (
                    self.build_document_response(
                        session=session,
                        current_user=current_user,
                        document=document,
                    )
                )

                document_id = document.id

                revision = document.revision

                sequence = (
                    document.last_update_sequence
                )

            # Database commit completed.

            await self.cache_document(
                document_id=document_id,
                session_id=session_id,
                revision=revision,
                sequence=sequence,
                engine=engine,
            )

            return response

    # ======================================
    # Retrieve Collaborative Document
    # ======================================

    async def get_document(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
    ) -> CodeDocumentDetailResponse:

        async with self.session_lock(
            session_id
        ):

            async with self.transaction() as db:

                session, current_user = (
                    await self.get_authorized_session(
                        db,
                        session_id=session_id,
                        user_id=user_id,
                    )
                )

                self.require_view_permission(
                    session,
                    current_user,
                )

                document = (
                    await self.require_session_document(
                        db,
                        session_id=session_id,
                    )
                )

                return self.build_document_response(
                    session=session,
                    current_user=current_user,
                    document=document,
                )

    # ======================================
    # Apply and Persist CRDT Update
    # ======================================

    async def apply_update(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        request: CodeUpdateRequest,
        connection_id: UUID | None = None,
    ) -> PersistedCodeUpdate:

        update_bytes = request.get_update_bytes()

        update_checksum = (
            CRDTDocument.generate_checksum(
                update_bytes
            )
        )

        async with self.session_lock(
            session_id
        ):

            candidate = None

            async with self.transaction() as db:

                session, current_user = (
                    await self.get_authorized_session(
                        db,
                        session_id=session_id,
                        user_id=user_id,
                        require_edit=True,
                    )
                )

                document = (
                    await self.require_session_document(
                        db,
                        session_id=session_id,
                        document_id=request.document_id,
                        lock=True,
                    )
                )

                existing_update = (
                    await self._repository.get_update_by_client_id(
                        db,
                        document_id=document.id,
                        client_update_id=(
                            request.client_update_id
                        ),
                    )
                )

                # ==================================
                # Handle Retried Updates
                # ==================================

                if existing_update is not None:

                    if (
                        existing_update.actor_id
                        != user_id
                        or existing_update.checksum
                        != update_checksum
                        or existing_update.update_data
                        != update_bytes
                        or existing_update.source
                        != DocumentUpdateSource.CLIENT.value
                    ):

                        raise CollaborationDocumentError(
                            CollaborationErrorCode.INVALID_UPDATE,
                            "Client update ID was reused with different data.",
                        )

                    code_update = existing_update

                    duplicate = True

                else:

                    # ==============================
                    # Validate Document Status
                    # ==============================

                    if (
                        document.status
                        == DocumentStatus.LOCKED.value
                    ):

                        raise CollaborationDocumentError(
                            CollaborationErrorCode.DOCUMENT_LOCKED,
                            "The collaborative document is locked.",
                        )

                    if (
                        document.status
                        == DocumentStatus.ARCHIVED.value
                    ):

                        raise CollaborationDocumentError(
                            CollaborationErrorCode.DOCUMENT_ARCHIVED,
                            "The collaborative document is archived.",
                        )

                    if request.base_revision > document.revision:

                        raise CollaborationDocumentError(
                            CollaborationErrorCode.SYNC_FAILED,
                            "Client revision is ahead of the server.",
                        )

                    # ==============================
                    # Prepare Candidate Document
                    # ==============================

                    engine = (
                        await self.get_document_engine(
                            document
                        )
                    )

                    candidate = engine.clone()

                    update_result = (
                        candidate.apply_update(
                            update_bytes
                        )
                    )

                    self.require_edit_permission(
                        session,
                        current_user,
                    )

                    # ==============================
                    # Persist Update Transactionally
                    # ==============================

                    (
                        document,
                        code_update,
                        duplicate,
                    ) = (
                        await self._repository.persist_update(
                            db,
                            document_id=document.id,
                            client_update_id=(
                                request.client_update_id
                            ),
                            update_result=update_result,
                            expected_revision=(
                                document.revision
                            ),
                            actor_id=user_id,
                            connection_id=connection_id,
                            source=(
                                DocumentUpdateSource.CLIENT
                            ),
                        )
                    )

                # Revisions and update sequences
                # currently advance together.

                original_revision = (
                    code_update.sequence
                )

                acknowledgement = (
                    CodeUpdateAcknowledgement(
                        document_id=document.id,
                        client_update_id=(
                            code_update.client_update_id
                        ),
                        sequence=code_update.sequence,
                        revision=original_revision,
                        accepted=True,
                        duplicate=duplicate,
                        persisted=True,
                        saved_at=code_update.created_at,
                    )
                )

                update_response = CodeUpdateResponse(
                    document_id=document.id,
                    session_id=session_id,
                    client_update_id=(
                        code_update.client_update_id
                    ),
                    actor_id=code_update.actor_id,
                    sequence=code_update.sequence,
                    revision=original_revision,
                    update=encode_binary_payload(
                        code_update.update_data
                    ),
                    update_format=(
                        code_update.update_format
                    ),
                    source=DocumentUpdateSource(
                        code_update.source
                    ),
                    checksum=code_update.checksum,
                    created_at=code_update.created_at,
                )

                document_id = document.id

                revision = document.revision

                sequence = (
                    document.last_update_sequence
                )

                if not duplicate:

                    self.require_edit_permission(
                        session,
                        current_user,
                    )

            # The database transaction has committed.
            # Only now publish the new cached state.

            if (
                candidate is not None
                and not duplicate
            ):

                await self.cache_document(
                    document_id=document_id,
                    session_id=session_id,
                    revision=revision,
                    sequence=sequence,
                    engine=candidate,
                )

            return PersistedCodeUpdate(
                acknowledgement=acknowledgement,
                update=update_response,
                duplicate=duplicate,
            )

    # ======================================
    # Synchronize Collaborative Document
    # ======================================

    async def synchronize_document(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        request: CodeSyncRequest,
    ) -> CollaborationSyncResult:

        async with self.session_lock(
            session_id
        ):

            async with self.transaction() as db:

                session, current_user = (
                    await self.get_authorized_session(
                        db,
                        session_id=session_id,
                        user_id=user_id,
                        require_edit=True,
                    )
                )

                document = (
                    await self.require_session_document(
                        db,
                        session_id=session_id,
                        document_id=request.document_id,
                    )
                )

                if (
                    document.status
                    != DocumentStatus.ACTIVE.value
                ):

                    raise CollaborationDocumentError(
                        CollaborationErrorCode.PERMISSION_DENIED,
                        "The document is not available for synchronization.",
                    )

                if (
                    request.last_known_revision
                    > document.revision
                    or request.last_known_sequence
                    > document.last_update_sequence
                ):

                    raise CollaborationDocumentError(
                        CollaborationErrorCode.SYNC_FAILED,
                        "Client document history is ahead of the server.",
                    )

                engine = (
                    await self.get_document_engine(
                        document
                    )
                )

                synchronization = engine.synchronize(
                    request.get_state_vector_bytes()
                )

                self.require_edit_permission(
                    session,
                    current_user,
                )

                result = CollaborationSyncResult(
                    document_id=document.id,
                    session_id=session_id,
                    programming_language=(
                        ProgrammingLanguage(
                            document.programming_language
                        )
                    ),
                    file_name=document.file_name,
                    version=document.version,
                    revision=document.revision,
                    sequence=(
                        document.last_update_sequence
                    ),
                    synchronization=synchronization,
                )

            await self.cache_document(
                document_id=result.document_id,
                session_id=session_id,
                revision=result.revision,
                sequence=result.sequence,
                engine=engine,
            )

            return result

    # ======================================
    # Save Collaborative Document
    # ======================================

    async def save_document(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        request: CodeDocumentSaveRequest,
    ) -> CodeDocumentSaveResponse:

        async with self.session_lock(
            session_id
        ):

            async with self.transaction() as db:

                session, current_user = (
                    await self.get_authorized_session(
                        db,
                        session_id=session_id,
                        user_id=user_id,
                        require_edit=True,
                    )
                )

                document = (
                    await self.require_session_document(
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
                        "This document cannot be saved.",
                    )

                document = (
                    await self._repository.mark_document_saved(
                        db,
                        document_id=document.id,
                        expected_revision=(
                            request.expected_revision
                        ),
                    )
                )

                snapshot_id = None

                if request.create_snapshot:

                    snapshot = (
                        await self._repository.create_snapshot(
                            db,
                            document_id=document.id,
                            snapshot_type=(
                                DocumentSnapshotType.MANUAL
                            ),
                            created_by=user_id,
                        )
                    )

                    snapshot_id = snapshot.id

                self.require_edit_permission(
                    session,
                    current_user,
                )

                return CodeDocumentSaveResponse(
                    document_id=document.id,
                    session_id=session_id,
                    revision=document.revision,
                    sequence=(
                        document.last_update_sequence
                    ),
                    save_status=DocumentSaveStatus.SAVED,
                    saved_at=document.last_saved_at,
                    snapshot_id=snapshot_id,
                    message="Document saved successfully.",
                )

    # ======================================
    # List Document Snapshots
    # ======================================

    async def list_snapshots(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        query: CodeSnapshotQueryParams,
    ) -> CodeSnapshotListResponse:

        async with self.session_lock(
            session_id
        ):

            async with self.transaction() as db:

                session, current_user = (
                    await self.get_authorized_session(
                        db,
                        session_id=session_id,
                        user_id=user_id,
                    )
                )

                self.require_view_permission(
                    session,
                    current_user,
                )

                document = (
                    await self.require_session_document(
                        db,
                        session_id=session_id,
                    )
                )

                offset = (
                    query.page - 1
                ) * query.page_size

                snapshots = (
                    await self._repository.list_snapshots(
                        db,
                        document_id=document.id,
                        offset=offset,
                        limit=query.page_size,
                        snapshot_type=query.snapshot_type,
                    )
                )

                total = (
                    await self._repository.count_snapshots(
                        db,
                        document_id=document.id,
                        snapshot_type=query.snapshot_type,
                    )
                )

                return CodeSnapshotListResponse(
                    document_id=document.id,
                    items=[
                        CodeSnapshotResponse.model_validate(
                            snapshot
                        )
                        for snapshot in snapshots
                    ],
                    total=total,
                    page=query.page,
                    page_size=query.page_size,
                    total_pages=(
                        total + query.page_size - 1
                    ) // query.page_size,
                )

    # ======================================
    # Retrieve Snapshot Details
    # ======================================

    async def get_snapshot(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        snapshot_id: UUID,
    ) -> CodeSnapshotDetailResponse:

        async with self.session_lock(
            session_id
        ):

            async with self.transaction() as db:

                session, current_user = (
                    await self.get_authorized_session(
                        db,
                        session_id=session_id,
                        user_id=user_id,
                    )
                )

                self.require_view_permission(
                    session,
                    current_user,
                )

                document = (
                    await self.require_session_document(
                        db,
                        session_id=session_id,
                    )
                )

                snapshot = (
                    await self._repository.get_snapshot_by_id(
                        db,
                        document_id=document.id,
                        snapshot_id=snapshot_id,
                    )
                )

                if snapshot is None:

                    raise CollaborationDocumentError(
                        CollaborationErrorCode.DOCUMENT_NOT_FOUND,
                        "Document snapshot was not found.",
                    )

                return (
                    CodeSnapshotDetailResponse.model_validate(
                        snapshot
                    )
                )

    # ======================================
    # Download Source Code
    # ======================================

    async def download_document(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
    ) -> CodeDownloadResponse:

        async with self.session_lock(
            session_id
        ):

            async with self.transaction() as db:

                session, current_user = (
                    await self.get_authorized_session(
                        db,
                        session_id=session_id,
                        user_id=user_id,
                    )
                )

                self.require_view_permission(
                    session,
                    current_user,
                )

                document = (
                    await self.require_session_document(
                        db,
                        session_id=session_id,
                    )
                )

                return CodeDownloadResponse(
                    document_id=document.id,
                    file_name=document.file_name,
                    programming_language=(
                        ProgrammingLanguage(
                            document.programming_language
                        )
                    ),
                    content=document.content,
                    revision=document.revision,
                    downloaded_at=self.get_current_time(),
                )

    # ======================================
    # Get Document Status
    # ======================================

    async def get_document_status(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
    ) -> CodeDocumentStatusResponse:

        response = await self.get_document(
            session_id=session_id,
            user_id=user_id,
        )

        document = response.document

        return CodeDocumentStatusResponse(
            document_id=document.id,
            session_id=session_id,
            status=document.status,
            sync_status=response.sync_status,
            save_status=response.save_status,
            revision=document.revision,
            sequence=document.last_update_sequence,
            last_saved_at=document.last_saved_at,
            server_time=self.get_current_time(),
        )

    # ======================================
    # Finalize Ended Session Document
    # Internal lifecycle operation only.
    # ======================================

    async def finalize_session_document(
        self,
        *,
        session_id: UUID,
    ) -> bool:

        async with self.session_lock(
            session_id
        ):

            async with self.transaction() as db:

                session = (
                    await session_service.get_session_by_id(
                        db,
                        session_id,
                        lock=True,
                        load_relationships=False,
                    )
                )

                if session is None:

                    return False

                current_status = SessionStatus(
                    session.status
                )

                terminal_statuses = {
                    SessionStatus.COMPLETED,
                    SessionStatus.CANCELLED,
                    SessionStatus.EXPIRED,
                    SessionStatus.REJECTED,
                }

                if current_status not in terminal_statuses:

                    return False

                document = (
                    await self._repository.get_document_by_session_id(
                        db,
                        session_id,
                        lock=True,
                    )
                )

                if document is None:

                    return False

                if document.status != DocumentStatus.ARCHIVED.value:

                    await self._repository.create_snapshot(
                        db,
                        document_id=document.id,
                        snapshot_type=(
                            DocumentSnapshotType.FINAL
                        ),
                    )

                    await self._repository.archive_document(
                        db,
                        document.id,
                    )

            await self.invalidate_cache(
                session_id
            )

            return True

    # ======================================
    # Service Statistics
    # ======================================

    async def get_statistics(self) -> dict:

        async with self._registry_lock:

            return {
                "cached_documents": len(
                    self._cache
                ),
                "maximum_cached_documents": (
                    COLLABORATION_MAX_CACHED_DOCUMENTS
                ),
                "active_session_locks": len(
                    self._locks
                ),
                "cache_ttl_seconds": (
                    COLLABORATION_DOCUMENT_CACHE_TTL_SECONDS
                ),
            }


# ==========================================
# Global Collaboration Service
# ==========================================

collaboration_service = CollaborationService()