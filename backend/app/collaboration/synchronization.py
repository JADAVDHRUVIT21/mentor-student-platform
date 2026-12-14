
import asyncio
import hmac
import logging

from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Awaitable, Callable, Iterable
from uuid import UUID, uuid4

from app.collaboration.constants import (
    CollaborationErrorCode,
    COLLABORATION_UPDATE_FORMAT,
    COLLABORATION_MAX_DOCUMENT_STATE_SIZE_BYTES,
    COLLABORATION_MAX_SYNC_CHUNK_SIZE_BYTES,
    COLLABORATION_SYNC_TIMEOUT_SECONDS,
    COLLABORATION_SYNC_RETRY_INTERVAL_SECONDS,
    COLLABORATION_MAX_SYNC_RETRIES,
)

from app.collaboration.document import (
    CRDTDocument,
    CollaborationDocumentError,
)

from app.collaboration.schemas import (
    CodeSyncRequest,
    CodeSyncResponse,
    CodeSyncChunk,
    encode_binary_payload,
)

from app.collaboration.service import (
    CollaborationSyncResult,
    collaboration_service,
)


logger = logging.getLogger(__name__)


# ==========================================
# Synchronization Package
# ==========================================

@dataclass(frozen=True, slots=True)
class SynchronizationPackage:

    response: CodeSyncResponse

    chunks: tuple[CodeSyncChunk, ...]

    @property
    def sync_id(self) -> UUID:

        return self.response.sync_id

    @property
    def document_id(self) -> UUID:

        return self.response.document_id

    @property
    def session_id(self) -> UUID:

        return self.response.session_id

    @property
    def revision(self) -> int:

        return self.response.revision

    @property
    def sequence(self) -> int:

        return self.response.sequence

    @property
    def total_chunks(self) -> int:

        return len(self.chunks)

    @property
    def total_size_bytes(self) -> int:

        return self.response.total_size_bytes

    @property
    def full_sync(self) -> bool:

        return self.response.full_sync

    def get_response_payload(self) -> dict:

        return self.response.model_dump(
            mode="json"
        )

    def get_chunk_payloads(self) -> tuple[dict, ...]:

        return tuple(
            chunk.model_dump(mode="json")
            for chunk in self.chunks
        )


# ==========================================
# Synchronization Delivery Result
# ==========================================

@dataclass(frozen=True, slots=True)
class SynchronizationDeliveryResult:

    sync_id: UUID

    document_id: UUID

    revision: int

    sequence: int

    total_chunks: int

    queued_chunks: int

    total_size_bytes: int

    queued_at: datetime


# ==========================================
# Synchronization Service
# ==========================================

class CollaborationSynchronizationService:

    def __init__(self) -> None:

        self._service = collaboration_service

    # ======================================
    # Current UTC Time
    # ======================================

    @staticmethod
    def get_current_time() -> datetime:

        return datetime.now(timezone.utc)

    # ======================================
    # Calculate Chunk Count
    # ======================================

    @staticmethod
    def calculate_chunk_count(
        total_size_bytes: int,
    ) -> int:

        if (
            total_size_bytes < 1
            or total_size_bytes
            > COLLABORATION_MAX_DOCUMENT_STATE_SIZE_BYTES
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.INVALID_DOCUMENT,
                "Invalid synchronization payload size.",
            )

        chunk_size = (
            COLLABORATION_MAX_SYNC_CHUNK_SIZE_BYTES
        )

        return (
            total_size_bytes + chunk_size - 1
        ) // chunk_size

    # ======================================
    # Split Binary Synchronization Payload
    # ======================================

    @classmethod
    def split_update(
        cls,
        update: bytes,
    ) -> tuple[bytes, ...]:

        CRDTDocument.validate_binary_data(
            update,
            max_size=(
                COLLABORATION_MAX_DOCUMENT_STATE_SIZE_BYTES
            ),
            error_code=(
                CollaborationErrorCode.UPDATE_TOO_LARGE
            ),
            field_name="Synchronization update",
        )

        chunk_size = (
            COLLABORATION_MAX_SYNC_CHUNK_SIZE_BYTES
        )

        chunks = tuple(
            update[index:index + chunk_size]
            for index in range(
                0,
                len(update),
                chunk_size,
            )
        )

        expected_count = (
            cls.calculate_chunk_count(
                len(update)
            )
        )

        if len(chunks) != expected_count:

            raise CollaborationDocumentError(
                CollaborationErrorCode.SYNC_FAILED,
                "Synchronization chunk generation failed.",
            )

        return chunks

    # ======================================
    # Build Synchronization Response
    # ======================================

    def build_sync_response(
        self,
        *,
        sync_id: UUID,
        result: CollaborationSyncResult,
    ) -> CodeSyncResponse:

        synchronization = (
            result.synchronization
        )

        update = synchronization.update

        total_size_bytes = len(update)

        total_chunks = (
            self.calculate_chunk_count(
                total_size_bytes
            )
        )

        checksum = (
            CRDTDocument.generate_checksum(
                update
            )
        )

        if not hmac.compare_digest(
            checksum,
            synchronization.checksum,
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.SYNC_FAILED,
                "Synchronization checksum validation failed.",
            )

        return CodeSyncResponse(
            sync_id=sync_id,
            document_id=result.document_id,
            session_id=result.session_id,
            programming_language=(
                result.programming_language
            ),
            file_name=result.file_name,
            version=result.version,
            revision=result.revision,
            sequence=result.sequence,
            update_format=(
                COLLABORATION_UPDATE_FORMAT
            ),
            state_vector=encode_binary_payload(
                synchronization.state_vector
            ),
            full_sync=synchronization.full_sync,
            total_chunks=total_chunks,
            total_size_bytes=total_size_bytes,
            checksum=checksum,
            server_time=self.get_current_time(),
        )

    # ======================================
    # Build Synchronization Chunks
    # ======================================

    def build_sync_chunks(
        self,
        *,
        response: CodeSyncResponse,
        update: bytes,
    ) -> tuple[CodeSyncChunk, ...]:

        binary_chunks = self.split_update(
            update
        )

        if (
            len(binary_chunks)
            != response.total_chunks
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.SYNC_FAILED,
                "Synchronization chunk count mismatch.",
            )

        return tuple(
            CodeSyncChunk(
                sync_id=response.sync_id,
                document_id=response.document_id,
                chunk_index=index,
                total_chunks=response.total_chunks,
                data=encode_binary_payload(
                    chunk
                ),
            )
            for index, chunk
            in enumerate(binary_chunks)
        )

    # ======================================
    # Reassemble Synchronization Chunks
    # ======================================

    def reassemble_chunks(
        self,
        *,
        response: CodeSyncResponse,
        chunks: Iterable[CodeSyncChunk],
    ) -> bytes:

        received_chunks: dict[int, bytes] = {}

        received_size = 0

        for chunk in chunks:

            if (
                chunk.sync_id
                != response.sync_id
                or chunk.document_id
                != response.document_id
                or chunk.total_chunks
                != response.total_chunks
            ):

                raise CollaborationDocumentError(
                    CollaborationErrorCode.SYNC_FAILED,
                    "Synchronization chunk metadata mismatch.",
                )

            if not (
                0 <= chunk.chunk_index
                < response.total_chunks
            ):

                raise CollaborationDocumentError(
                    CollaborationErrorCode.SYNC_FAILED,
                    "Invalid synchronization chunk index.",
                )

            if chunk.chunk_index in received_chunks:

                raise CollaborationDocumentError(
                    CollaborationErrorCode.SYNC_FAILED,
                    "Duplicate synchronization chunk.",
                )

            try:

                chunk_data = chunk.get_chunk_bytes()

            except ValueError as exc:

                raise CollaborationDocumentError(
                    CollaborationErrorCode.SYNC_FAILED,
                    "Invalid synchronization chunk data.",
                ) from exc

            expected_size = (
                COLLABORATION_MAX_SYNC_CHUNK_SIZE_BYTES
            )

            if (
                chunk.chunk_index
                == response.total_chunks - 1
            ):

                expected_size = (
                    response.total_size_bytes
                    - (
                        response.total_chunks - 1
                    )
                    * COLLABORATION_MAX_SYNC_CHUNK_SIZE_BYTES
                )

            if len(chunk_data) != expected_size:

                raise CollaborationDocumentError(
                    CollaborationErrorCode.SYNC_FAILED,
                    "Synchronization chunk size mismatch.",
                )

            received_size += len(chunk_data)

            if (
                received_size
                > response.total_size_bytes
                or received_size
                > COLLABORATION_MAX_DOCUMENT_STATE_SIZE_BYTES
            ):

                raise CollaborationDocumentError(
                    CollaborationErrorCode.UPDATE_TOO_LARGE,
                    "Synchronization payload exceeds its declared size.",
                )

            received_chunks[
                chunk.chunk_index
            ] = chunk_data

        if (
            len(received_chunks)
            != response.total_chunks
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.SYNC_FAILED,
                "One or more synchronization chunks are missing.",
            )

        if (
            received_size
            != response.total_size_bytes
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.SYNC_FAILED,
                "Synchronization payload size mismatch.",
            )

        update = b"".join(
            received_chunks[index]
            for index in range(
                response.total_chunks
            )
        )

        if not CRDTDocument.verify_checksum(
            update,
            response.checksum,
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.SYNC_FAILED,
                "Synchronization payload checksum mismatch.",
            )

        return update

    # ======================================
    # Validate Synchronization Package
    # ======================================

    def validate_package(
        self,
        package: SynchronizationPackage,
    ) -> None:

        self.reassemble_chunks(
            response=package.response,
            chunks=package.chunks,
        )

    # ======================================
    # Create Synchronization Package
    # ======================================

    def create_package(
        self,
        result: CollaborationSyncResult,
    ) -> SynchronizationPackage:

        sync_id = uuid4()

        response = self.build_sync_response(
            sync_id=sync_id,
            result=result,
        )

        chunks = self.build_sync_chunks(
            response=response,
            update=result.synchronization.update,
        )

        package = SynchronizationPackage(
            response=response,
            chunks=chunks,
        )

        self.validate_package(
            package
        )

        return package

    # ======================================
    # Request Document Synchronization
    # ======================================

    async def synchronize(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        request: CodeSyncRequest,
    ) -> SynchronizationPackage:

        try:

            async with asyncio.timeout(
                COLLABORATION_SYNC_TIMEOUT_SECONDS
            ):

                result = (
                    await self._service.synchronize_document(
                        session_id=session_id,
                        user_id=user_id,
                        request=request,
                    )
                )

                package = self.create_package(
                    result
                )

                return package

        except asyncio.CancelledError:

            raise

        except TimeoutError as exc:

            raise CollaborationDocumentError(
                CollaborationErrorCode.SYNC_TIMEOUT,
                "Document synchronization timed out.",
            ) from exc

    # ======================================
    # Full Document Synchronization
    # ======================================

    async def synchronize_full(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        document_id: UUID | None = None,
    ) -> SynchronizationPackage:

        request = CodeSyncRequest(
            document_id=document_id,
            state_vector=None,
            last_known_sequence=0,
            last_known_revision=0,
            update_format=(
                COLLABORATION_UPDATE_FORMAT
            ),
        )

        return await self.synchronize(
            session_id=session_id,
            user_id=user_id,
            request=request,
        )

    # ======================================
    # Differential Synchronization
    # ======================================

    async def synchronize_differential(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        document_id: UUID,
        state_vector: bytes,
        last_known_sequence: int = 0,
        last_known_revision: int = 0,
    ) -> SynchronizationPackage:

        request = CodeSyncRequest(
            document_id=document_id,
            state_vector=encode_binary_payload(
                state_vector
            ),
            last_known_sequence=(
                last_known_sequence
            ),
            last_known_revision=(
                last_known_revision
            ),
            update_format=(
                COLLABORATION_UPDATE_FORMAT
            ),
        )

        return await self.synchronize(
            session_id=session_id,
            user_id=user_id,
            request=request,
        )

    # ======================================
    # Synchronization With Retry
    # ======================================

    async def synchronize_with_retry(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        request: CodeSyncRequest,
    ) -> SynchronizationPackage:

        retryable_errors = {
            CollaborationErrorCode.SYNC_TIMEOUT,
            CollaborationErrorCode.SERVICE_UNAVAILABLE,
        }

        for attempt in range(
            COLLABORATION_MAX_SYNC_RETRIES + 1
        ):

            try:

                return await self.synchronize(
                    session_id=session_id,
                    user_id=user_id,
                    request=request,
                )

            except asyncio.CancelledError:

                raise

            except CollaborationDocumentError as exc:

                if exc.code not in retryable_errors:

                    raise

                if (
                    attempt
                    >= COLLABORATION_MAX_SYNC_RETRIES
                ):

                    raise

                logger.warning(
                    "Synchronization retry %s for session %s",
                    attempt + 1,
                    session_id,
                )

                await asyncio.sleep(
                    COLLABORATION_SYNC_RETRY_INTERVAL_SECONDS
                )

        raise CollaborationDocumentError(
            CollaborationErrorCode.SYNC_FAILED,
            "Document synchronization failed.",
        )

    # ======================================
    # Initialize and Synchronize Document
    # ======================================

    async def initialize_and_synchronize(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
    ) -> SynchronizationPackage:

        response = (
            await self._service.initialize_document(
                session_id=session_id,
                user_id=user_id,
            )
        )

        return await self.synchronize_full(
            session_id=session_id,
            user_id=user_id,
            document_id=response.document.id,
        )

    # ======================================
    # Deliver Synchronization Package
    # ======================================

    async def deliver_package(
        self,
        *,
        package: SynchronizationPackage,
        send_response: Callable[
            [CodeSyncResponse],
            Awaitable[bool],
        ],
        send_chunk: Callable[
            [CodeSyncChunk],
            Awaitable[bool],
        ],
        validate_access: Callable[
            [],
            Awaitable[None],
        ],
    ) -> SynchronizationDeliveryResult:

        self.validate_package(
            package
        )

        queued_chunks = 0

        try:

            async with asyncio.timeout(
                COLLABORATION_SYNC_TIMEOUT_SECONDS
            ):

                # Revalidate connection permissions
                # before sending synchronization data.

                await validate_access()

                response_queued = (
                    await send_response(
                        package.response
                    )
                )

                if not response_queued:

                    raise CollaborationDocumentError(
                        CollaborationErrorCode.SYNC_FAILED,
                        "Unable to queue synchronization response.",
                    )

                # Send chunks in ascending order.

                for chunk in package.chunks:

                    await validate_access()

                    chunk_queued = (
                        await send_chunk(
                            chunk
                        )
                    )

                    if not chunk_queued:

                        raise CollaborationDocumentError(
                            CollaborationErrorCode.SYNC_FAILED,
                            "Unable to queue synchronization chunk.",
                        )

                    queued_chunks += 1

        except asyncio.CancelledError:

            raise

        except TimeoutError as exc:

            raise CollaborationDocumentError(
                CollaborationErrorCode.SYNC_TIMEOUT,
                "Synchronization delivery timed out.",
            ) from exc

        return SynchronizationDeliveryResult(
            sync_id=package.sync_id,
            document_id=package.document_id,
            revision=package.revision,
            sequence=package.sequence,
            total_chunks=package.total_chunks,
            queued_chunks=queued_chunks,
            total_size_bytes=package.total_size_bytes,
            queued_at=self.get_current_time(),
        )

    # ======================================
    # Synchronization Configuration
    # ======================================

    @staticmethod
    def get_configuration() -> dict:

        return {
            "update_format": (
                COLLABORATION_UPDATE_FORMAT
            ),
            "max_document_state_size_bytes": (
                COLLABORATION_MAX_DOCUMENT_STATE_SIZE_BYTES
            ),
            "max_chunk_size_bytes": (
                COLLABORATION_MAX_SYNC_CHUNK_SIZE_BYTES
            ),
            "sync_timeout_seconds": (
                COLLABORATION_SYNC_TIMEOUT_SECONDS
            ),
            "retry_interval_seconds": (
                COLLABORATION_SYNC_RETRY_INTERVAL_SECONDS
            ),
            "max_retries": (
                COLLABORATION_MAX_SYNC_RETRIES
            ),
        }


# ==========================================
# Global Synchronization Service
# ==========================================

collaboration_synchronization_service = (
    CollaborationSynchronizationService()
)