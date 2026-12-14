
from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy import (
    select,
    func,
    delete,
)

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.session import ProgrammingLanguage

from app.models.code_document import CodeDocument
from app.models.code_update import CodeUpdate
from app.models.code_snapshot import CodeSnapshot

from app.collaboration.constants import (
    DocumentStatus,
    DocumentSnapshotType,
    DocumentUpdateSource,
    CollaborationErrorCode,
    COLLABORATION_DOCUMENT_VERSION,
    COLLABORATION_UPDATE_FORMAT,
    COLLABORATION_SNAPSHOT_RETENTION_COUNT,
    COLLABORATION_COMPACTION_BATCH_SIZE,
    COLLABORATION_UPDATE_BATCH_SIZE,
    COLLABORATION_MAX_UPDATE_SIZE_BYTES,
    COLLABORATION_MAX_DOCUMENT_STATE_SIZE_BYTES,
    LANGUAGE_FILE_NAMES,
)

from app.collaboration.document import (
    CRDTDocument,
    CRDTDocumentState,
    CRDTUpdateResult,
    CollaborationDocumentError,
)


# ==========================================
# Collaborative Document Repository
# ==========================================

class CollaborationRepository:

    # ======================================
    # Date and Time Utility
    # ======================================

    @staticmethod
    def get_current_time() -> datetime:

        return datetime.now(timezone.utc)

    # ======================================
    # Validate Pagination
    # ======================================

    @staticmethod
    def validate_pagination(
        *,
        offset: int,
        limit: int,
        max_limit: int = 500,
    ) -> None:

        if offset < 0:

            raise ValueError(
                "Offset cannot be negative."
            )

        if limit < 1 or limit > max_limit:

            raise ValueError(
                f"Limit must be between 1 and {max_limit}."
            )

    # ======================================
    # Validate Document State
    # ======================================

    @staticmethod
    def validate_document_state(
        state: CRDTDocumentState,
    ) -> None:

        CRDTDocument.validate_content(
            state.content
        )

        CRDTDocument.validate_binary_data(
            state.crdt_state,
            max_size=(
                COLLABORATION_MAX_DOCUMENT_STATE_SIZE_BYTES
            ),
            error_code=(
                CollaborationErrorCode.DOCUMENT_TOO_LARGE
            ),
            field_name="CRDT document state",
        )

        CRDTDocument.validate_state_vector(state.state_vector)

        if not CRDTDocument.verify_checksum(
            state.crdt_state,
            state.checksum,
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.INVALID_DOCUMENT,
                "Document state checksum is invalid.",
            )

        if (
            state.version
            != COLLABORATION_DOCUMENT_VERSION
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.INVALID_DOCUMENT,
                "Unsupported document version.",
            )

        if (
            state.update_format
            != COLLABORATION_UPDATE_FORMAT
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.UNSUPPORTED_UPDATE_FORMAT,
                "Unsupported CRDT update format.",
            )

        language = CRDTDocument.validate_programming_language(
            state.programming_language
        )

        if state.file_name != LANGUAGE_FILE_NAMES[language]:

            raise CollaborationDocumentError(
                CollaborationErrorCode.INVALID_DOCUMENT,
                "Invalid document file name.",
            )

    # ======================================
    # Get Document by ID
    # ======================================

    async def get_document_by_id(
        self,
        db: AsyncSession,
        document_id: UUID,
        *,
        lock: bool = False,
    ) -> CodeDocument | None:

        statement = select(
            CodeDocument
        ).where(
            CodeDocument.id == document_id
        )

        if lock:

            statement = (
                statement
                .with_for_update()
                .execution_options(
                    populate_existing=True
                )
            )

        result = await db.execute(
            statement
        )

        return result.scalar_one_or_none()

    # ======================================
    # Get Document by Session ID
    # ======================================

    async def get_document_by_session_id(
        self,
        db: AsyncSession,
        session_id: UUID,
        *,
        lock: bool = False,
    ) -> CodeDocument | None:

        statement = select(
            CodeDocument
        ).where(
            CodeDocument.session_id == session_id
        )

        if lock:

            statement = (
                statement
                .with_for_update()
                .execution_options(
                    populate_existing=True
                )
            )

        result = await db.execute(
            statement
        )

        return result.scalar_one_or_none()

    # ======================================
    # Require Existing Document
    # ======================================

    async def require_document(
        self,
        db: AsyncSession,
        document_id: UUID,
        *,
        lock: bool = False,
    ) -> CodeDocument:

        document = await self.get_document_by_id(
            db,
            document_id,
            lock=lock,
        )

        if document is None:

            raise CollaborationDocumentError(
                CollaborationErrorCode.DOCUMENT_NOT_FOUND,
                "Collaborative document was not found.",
            )

        return document

    # ======================================
    # Check Document Existence
    # ======================================

    async def document_exists(
        self,
        db: AsyncSession,
        session_id: UUID,
    ) -> bool:

        statement = select(
            CodeDocument.id
        ).where(
            CodeDocument.session_id == session_id
        )

        result = await db.execute(
            statement
        )

        return result.scalar_one_or_none() is not None

    # ======================================
    # Create Collaborative Document
    # ======================================

    async def create_document(
        self,
        db: AsyncSession,
        *,
        session_id: UUID,
        state: CRDTDocumentState,
        created_by: UUID | None = None,
    ) -> CodeDocument:

        self.validate_document_state(
            state
        )

        existing_document = (
            await self.get_document_by_session_id(
                db,
                session_id,
            )
        )

        if existing_document is not None:

            raise CollaborationDocumentError(
                CollaborationErrorCode.DOCUMENT_ALREADY_EXISTS,
                "A collaborative document already exists.",
            )

        now = self.get_current_time()

        document = CodeDocument(
            session_id=session_id,
            file_name=state.file_name,
            programming_language=(
                state.programming_language.value
            ),
            status=DocumentStatus.ACTIVE.value,
            content=state.content,
            crdt_state=state.crdt_state,
            state_vector=state.state_vector,
            update_format=state.update_format,
            version=state.version,
            revision=0,
            last_update_sequence=0,
            snapshot_sequence=0,
            created_by=created_by,
            last_edited_by=created_by,
            created_at=now,
            updated_at=now,
            last_saved_at=now,
        )

        db.add(document)

        await db.flush()

        return document

    # ======================================
    # Get Update by Client Update ID
    # ======================================

    async def get_update_by_client_id(
        self,
        db: AsyncSession,
        *,
        document_id: UUID,
        client_update_id: UUID,
    ) -> CodeUpdate | None:

        statement = select(
            CodeUpdate
        ).where(
            CodeUpdate.document_id == document_id,
            CodeUpdate.client_update_id == client_update_id,
        )

        result = await db.execute(
            statement
        )

        return result.scalar_one_or_none()

    # ======================================
    # Get Update by Sequence
    # ======================================

    async def get_update_by_sequence(
        self,
        db: AsyncSession,
        *,
        document_id: UUID,
        sequence: int,
    ) -> CodeUpdate | None:

        statement = select(
            CodeUpdate
        ).where(
            CodeUpdate.document_id == document_id,
            CodeUpdate.sequence == sequence,
        )

        result = await db.execute(
            statement
        )

        return result.scalar_one_or_none()

    # ======================================
    # Get Updates After Sequence
    # ======================================

    async def get_updates_after_sequence(
        self,
        db: AsyncSession,
        *,
        document_id: UUID,
        after_sequence: int = 0,
        limit: int = COLLABORATION_UPDATE_BATCH_SIZE,
    ) -> list[CodeUpdate]:

        if after_sequence < 0:

            raise ValueError(
                "Sequence cannot be negative."
            )

        self.validate_pagination(
            offset=0,
            limit=limit,
        )

        statement = (
            select(CodeUpdate)
            .where(
                CodeUpdate.document_id == document_id,
                CodeUpdate.sequence > after_sequence,
            )
            .order_by(
                CodeUpdate.sequence.asc()
            )
            .limit(limit)
        )

        result = await db.execute(
            statement
        )

        return list(
            result.scalars().all()
        )

    # ======================================
    # Get Latest Document Update
    # ======================================

    async def get_latest_update(
        self,
        db: AsyncSession,
        document_id: UUID,
    ) -> CodeUpdate | None:

        statement = (
            select(CodeUpdate)
            .where(
                CodeUpdate.document_id == document_id
            )
            .order_by(
                CodeUpdate.sequence.desc()
            )
            .limit(1)
        )

        result = await db.execute(
            statement
        )

        return result.scalar_one_or_none()

    # ======================================
    # Count Document Updates
    # ======================================

    async def count_updates(
        self,
        db: AsyncSession,
        *,
        document_id: UUID,
        after_sequence: int | None = None,
    ) -> int:

        statement = (
            select(func.count())
            .select_from(CodeUpdate)
            .where(
                CodeUpdate.document_id == document_id
            )
        )

        if after_sequence is not None:

            if after_sequence < 0:

                raise ValueError(
                    "Sequence cannot be negative."
                )

            statement = statement.where(
                CodeUpdate.sequence > after_sequence
            )

        result = await db.execute(
            statement
        )

        return int(
            result.scalar_one()
        )

    # ======================================
    # Persist CRDT Update
    # ======================================

    async def persist_update(
        self,
        db: AsyncSession,
        *,
        document_id: UUID,
        client_update_id: UUID,
        update_result: CRDTUpdateResult,
        expected_revision: int,
        actor_id: UUID | None = None,
        connection_id: UUID | None = None,
        source: DocumentUpdateSource = (
            DocumentUpdateSource.CLIENT
        ),
    ) -> tuple[CodeDocument, CodeUpdate, bool]:

        # Serialize database updates for this document.

        document = await self.require_document(
            db,
            document_id,
            lock=True,
        )

        CRDTDocument.validate_binary_data(
            update_result.update,
            max_size=(
                COLLABORATION_MAX_UPDATE_SIZE_BYTES
            ),
            error_code=(
                CollaborationErrorCode.INVALID_UPDATE
            ),
            field_name="CRDT update",
        )

        if not CRDTDocument.verify_checksum(
            update_result.update,
            update_result.checksum,
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.INVALID_UPDATE,
                "CRDT update checksum is invalid.",
            )

        # ==================================
        # Duplicate Update Detection
        # ==================================

        existing_update = (
            await self.get_update_by_client_id(
                db,
                document_id=document_id,
                client_update_id=client_update_id,
            )
        )

        if existing_update is not None:

            if (
                existing_update.checksum
                != update_result.checksum
                or existing_update.update_data
                != update_result.update
                or existing_update.actor_id
                != actor_id
                or existing_update.source
                != source.value
            ):

                raise CollaborationDocumentError(
                    CollaborationErrorCode.INVALID_UPDATE,
                    "Client update ID was reused with different data.",
                )

            return (
                document,
                existing_update,
                True,
            )

        # ==================================
        # Validate Document Status
        # ==================================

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
                CollaborationErrorCode.INVALID_DOCUMENT,
                "Invalid document status.",
            )

        # ==================================
        # Optimistic Revision Validation
        # ==================================

        if document.revision != expected_revision:

            raise CollaborationDocumentError(
                CollaborationErrorCode.SYNC_FAILED,
                "Document revision changed. Synchronization is required.",
            )

        previous_state = update_result.previous_state

        current_state = update_result.current_state

        self.validate_document_state(
            current_state
        )

        if (
            previous_state.crdt_state
            != document.crdt_state
            or not CRDTDocument.state_vectors_equal(
                previous_state.state_vector,
                document.state_vector,
            )
            or previous_state.content
            != document.content
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.SYNC_FAILED,
                "CRDT update was prepared from an outdated document.",
            )

        if (
            current_state.programming_language.value
            != document.programming_language
            or current_state.file_name
            != document.file_name
            or current_state.version
            != document.version
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.INVALID_DOCUMENT,
                "Document metadata cannot be changed by a CRDT update.",
            )

        # ==================================
        # Allocate Update Sequence
        # ==================================

        next_sequence = (
            document.last_update_sequence + 1
        )

        next_revision = (
            document.revision + 1
        )

        now = self.get_current_time()

        # ==================================
        # Create Persistent Update
        # ==================================

        code_update = CodeUpdate(
            document_id=document.id,
            sequence=next_sequence,
            client_update_id=client_update_id,
            actor_id=actor_id,
            connection_id=connection_id,
            source=source.value,
            update_data=update_result.update,
            update_format=(
                COLLABORATION_UPDATE_FORMAT
            ),
            checksum=update_result.checksum,
            created_at=now,
        )

        db.add(code_update)

        # ==================================
        # Update Authoritative Document
        # ==================================

        document.content = (
            current_state.content
        )

        document.crdt_state = (
            current_state.crdt_state
        )

        document.state_vector = (
            current_state.state_vector
        )

        document.revision = next_revision

        document.last_update_sequence = (
            next_sequence
        )

        document.last_edited_by = actor_id

        document.updated_at = now

        document.last_saved_at = now

        # Both changes are part of the
        # same database transaction.

        await db.flush()

        return (
            document,
            code_update,
            False,
        )

    # ======================================
    # Get Snapshot by ID
    # ======================================

    async def get_snapshot_by_id(
        self,
        db: AsyncSession,
        *,
        document_id: UUID,
        snapshot_id: UUID,
    ) -> CodeSnapshot | None:

        statement = select(
            CodeSnapshot
        ).where(
            CodeSnapshot.id == snapshot_id,
            CodeSnapshot.document_id == document_id,
        )

        result = await db.execute(
            statement
        )

        return result.scalar_one_or_none()

    # ======================================
    # Get Latest Snapshot
    # ======================================

    async def get_latest_snapshot(
        self,
        db: AsyncSession,
        document_id: UUID,
    ) -> CodeSnapshot | None:

        statement = (
            select(CodeSnapshot)
            .where(
                CodeSnapshot.document_id == document_id
            )
            .order_by(
                CodeSnapshot.sequence.desc(),
                CodeSnapshot.created_at.desc(),
                CodeSnapshot.id.desc(),
            )
            .limit(1)
        )

        result = await db.execute(
            statement
        )

        return result.scalar_one_or_none()

    # ======================================
    # Get Snapshot by Sequence and Type
    # ======================================

    async def get_snapshot_by_sequence(
        self,
        db: AsyncSession,
        *,
        document_id: UUID,
        sequence: int,
        snapshot_type: DocumentSnapshotType,
    ) -> CodeSnapshot | None:

        statement = select(
            CodeSnapshot
        ).where(
            CodeSnapshot.document_id == document_id,
            CodeSnapshot.sequence == sequence,
            CodeSnapshot.snapshot_type == snapshot_type.value,
        )

        result = await db.execute(
            statement
        )

        return result.scalar_one_or_none()

    # ======================================
    # Create Document Snapshot
    # ======================================

    async def create_snapshot(
        self,
        db: AsyncSession,
        *,
        document_id: UUID,
        snapshot_type: DocumentSnapshotType = (
            DocumentSnapshotType.AUTOMATIC
        ),
        created_by: UUID | None = None,
    ) -> CodeSnapshot:

        document = await self.require_document(
            db,
            document_id,
            lock=True,
        )

        if (
            document.crdt_state is None
            or document.state_vector is None
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.INVALID_DOCUMENT,
                "Document does not contain a valid CRDT state.",
            )

        CRDTDocument.validate_content(document.content)
        CRDTDocument.validate_binary_data(
            document.crdt_state,
            max_size=COLLABORATION_MAX_DOCUMENT_STATE_SIZE_BYTES,
            error_code=CollaborationErrorCode.DOCUMENT_TOO_LARGE,
            field_name="Snapshot CRDT state",
        )
        CRDTDocument.validate_state_vector(document.state_vector)

        if (
            document.version != COLLABORATION_DOCUMENT_VERSION
            or document.update_format != COLLABORATION_UPDATE_FORMAT
        ):
            raise CollaborationDocumentError(
                CollaborationErrorCode.INVALID_DOCUMENT,
                "Unsupported snapshot version or update format.",
            )

        existing_snapshot = (
            await self.get_snapshot_by_sequence(
                db,
                document_id=document.id,
                sequence=document.last_update_sequence,
                snapshot_type=snapshot_type,
            )
        )

        if existing_snapshot is not None:
            if (
                existing_snapshot.crdt_state != document.crdt_state
                or existing_snapshot.content != document.content
                or existing_snapshot.revision != document.revision
                or existing_snapshot.version != document.version
                or existing_snapshot.update_format != document.update_format
                or not CRDTDocument.verify_checksum(
                    existing_snapshot.crdt_state,
                    existing_snapshot.checksum,
                )
                or not CRDTDocument.state_vectors_equal(
                    existing_snapshot.state_vector,
                    document.state_vector,
                )
            ):
                raise CollaborationDocumentError(
                    CollaborationErrorCode.INVALID_DOCUMENT,
                    "Existing snapshot does not match the document state.",
                )

            return existing_snapshot

        now = self.get_current_time()

        snapshot = CodeSnapshot(
            document_id=document.id,
            snapshot_type=snapshot_type.value,
            version=document.version,
            revision=document.revision,
            sequence=document.last_update_sequence,
            content=document.content,
            crdt_state=document.crdt_state,
            state_vector=document.state_vector,
            update_format=document.update_format,
            checksum=CRDTDocument.generate_checksum(
                document.crdt_state
            ),
            created_by=created_by,
            created_at=now,
        )

        db.add(snapshot)

        document.snapshot_sequence = (
            document.last_update_sequence
        )

        document.last_snapshot_at = now

        document.updated_at = now

        await db.flush()

        return snapshot

    # ======================================
    # List Document Snapshots
    # ======================================

    async def list_snapshots(
        self,
        db: AsyncSession,
        *,
        document_id: UUID,
        offset: int = 0,
        limit: int = 20,
        snapshot_type: DocumentSnapshotType | None = None,
    ) -> list[CodeSnapshot]:

        self.validate_pagination(
            offset=offset,
            limit=limit,
            max_limit=100,
        )

        statement = select(
            CodeSnapshot
        ).where(
            CodeSnapshot.document_id == document_id
        )

        if snapshot_type is not None:

            statement = statement.where(
                CodeSnapshot.snapshot_type
                == snapshot_type.value
            )

        statement = (
            statement
            .order_by(
                CodeSnapshot.sequence.desc(),
                CodeSnapshot.created_at.desc(),
                CodeSnapshot.id.desc(),
            )
            .offset(offset)
            .limit(limit)
        )

        result = await db.execute(
            statement
        )

        return list(
            result.scalars().all()
        )

    # ======================================
    # Count Document Snapshots
    # ======================================

    async def count_snapshots(
        self,
        db: AsyncSession,
        *,
        document_id: UUID,
        snapshot_type: DocumentSnapshotType | None = None,
    ) -> int:

        statement = (
            select(func.count())
            .select_from(CodeSnapshot)
            .where(
                CodeSnapshot.document_id == document_id
            )
        )

        if snapshot_type is not None:

            statement = statement.where(
                CodeSnapshot.snapshot_type
                == snapshot_type.value
            )

        result = await db.execute(
            statement
        )

        return int(
            result.scalar_one()
        )

    # ======================================
    # Remove Old Automatic Snapshots
    # ======================================

    async def prune_automatic_snapshots(
        self,
        db: AsyncSession,
        *,
        document_id: UUID,
        retain_count: int = (
            COLLABORATION_SNAPSHOT_RETENTION_COUNT
        ),
    ) -> int:

        if retain_count < 1:

            raise ValueError(
                "At least one automatic snapshot must be retained."
            )

        await self.require_document(
            db,
            document_id,
            lock=True,
        )

        statement = (
            select(CodeSnapshot.id)
            .where(
                CodeSnapshot.document_id == document_id,
                CodeSnapshot.snapshot_type
                == DocumentSnapshotType.AUTOMATIC.value,
            )
            .order_by(
                CodeSnapshot.sequence.desc(),
                CodeSnapshot.created_at.desc(),
                CodeSnapshot.id.desc(),
            )
            .offset(retain_count)
            .limit(
                COLLABORATION_COMPACTION_BATCH_SIZE
            )
        )

        result = await db.execute(
            statement
        )

        snapshot_ids = list(
            result.scalars().all()
        )

        if not snapshot_ids:

            return 0

        delete_statement = (
            delete(CodeSnapshot)
            .where(
                CodeSnapshot.document_id == document_id,
                CodeSnapshot.id.in_(snapshot_ids),
                CodeSnapshot.snapshot_type
                == DocumentSnapshotType.AUTOMATIC.value,
            )
            .returning(CodeSnapshot.id)
        )

        deleted_result = await db.execute(
            delete_statement
        )

        deleted_ids = list(
            deleted_result.scalars().all()
        )

        await db.flush()

        return len(deleted_ids)

    # ======================================
    # Lock Collaborative Document
    # ======================================

    async def lock_document(
        self,
        db: AsyncSession,
        document_id: UUID,
    ) -> CodeDocument:

        document = await self.require_document(
            db,
            document_id,
            lock=True,
        )

        if document.status == DocumentStatus.ARCHIVED.value:

            raise CollaborationDocumentError(
                CollaborationErrorCode.DOCUMENT_ARCHIVED,
                "An archived document cannot be locked.",
            )

        if document.status == DocumentStatus.LOCKED.value:

            return document

        now = self.get_current_time()

        document.status = (
            DocumentStatus.LOCKED.value
        )

        document.locked_at = now

        document.updated_at = now

        await db.flush()

        return document

    # ======================================
    # Unlock Collaborative Document
    # ======================================

    async def unlock_document(
        self,
        db: AsyncSession,
        document_id: UUID,
    ) -> CodeDocument:

        document = await self.require_document(
            db,
            document_id,
            lock=True,
        )

        if document.status == DocumentStatus.ARCHIVED.value:

            raise CollaborationDocumentError(
                CollaborationErrorCode.DOCUMENT_ARCHIVED,
                "An archived document cannot be unlocked.",
            )

        if document.status == DocumentStatus.ACTIVE.value:

            return document

        document.status = (
            DocumentStatus.ACTIVE.value
        )

        document.locked_at = None

        document.updated_at = (
            self.get_current_time()
        )

        await db.flush()

        return document

    # ======================================
    # Archive Collaborative Document
    # ======================================

    async def archive_document(
        self,
        db: AsyncSession,
        document_id: UUID,
    ) -> CodeDocument:

        document = await self.require_document(
            db,
            document_id,
            lock=True,
        )

        if document.status == DocumentStatus.ARCHIVED.value:

            return document

        now = self.get_current_time()

        document.status = (
            DocumentStatus.ARCHIVED.value
        )

        document.archived_at = now

        document.locked_at = (
            document.locked_at or now
        )

        document.updated_at = now

        await db.flush()

        return document

    # ======================================
    # Mark Document as Saved
    # ======================================

    async def mark_document_saved(
        self,
        db: AsyncSession,
        *,
        document_id: UUID,
        expected_revision: int | None = None,
    ) -> CodeDocument:

        document = await self.require_document(
            db,
            document_id,
            lock=True,
        )

        if (
            expected_revision is not None
            and document.revision != expected_revision
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.SYNC_FAILED,
                "Document revision changed before saving.",
            )

        now = self.get_current_time()

        document.last_saved_at = now

        document.updated_at = now

        await db.flush()

        return document


# ==========================================
# Global Repository Instance
# ==========================================

collaboration_repository = CollaborationRepository()