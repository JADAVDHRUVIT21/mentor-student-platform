import hashlib
import hmac

from dataclasses import dataclass
from typing import Iterable

from pycrdt import (
    Doc,
    Text,
    merge_updates,
)

from app.models.session import ProgrammingLanguage

from app.collaboration.constants import (
    CollaborationErrorCode,
    DEFAULT_CODE_TEMPLATES,
    LANGUAGE_FILE_NAMES,
    SUPPORTED_PROGRAMMING_LANGUAGES,
    COLLABORATION_DOCUMENT_ROOT,
    COLLABORATION_DOCUMENT_VERSION,
    COLLABORATION_UPDATE_FORMAT,
    COLLABORATION_MAX_UPDATE_SIZE_BYTES,
    COLLABORATION_MAX_STATE_VECTOR_SIZE_BYTES,
    COLLABORATION_MAX_DOCUMENT_STATE_SIZE_BYTES,
    COLLABORATION_MAX_SYNC_CHUNK_SIZE_BYTES,
    COLLABORATION_MAX_PENDING_UPDATES,
    COLLABORATION_MAX_PENDING_UPDATE_BYTES,
)

from app.collaboration.schemas import (
    validate_source_code,
    encode_binary_payload,
    decode_binary_payload,
)


# ==========================================
# Collaborative Document Exception
# ==========================================

class CollaborationDocumentError(Exception):

    def __init__(
        self,
        code: CollaborationErrorCode,
        message: str,
    ) -> None:

        self.code = code
        self.message = message

        super().__init__(message)


# ==========================================
# Immutable Document State
# ==========================================

@dataclass(frozen=True, slots=True)
class CRDTDocumentState:

    content: str

    crdt_state: bytes

    state_vector: bytes

    checksum: str

    programming_language: ProgrammingLanguage

    file_name: str

    version: int = COLLABORATION_DOCUMENT_VERSION

    update_format: str = COLLABORATION_UPDATE_FORMAT

    @property
    def character_count(self) -> int:

        return len(self.content)

    @property
    def line_count(self) -> int:

        normalized = (
            self.content.replace("\r\n", "\n")
            .replace("\r", "\n")
        )

        return normalized.count("\n") + 1

    @property
    def content_size_bytes(self) -> int:

        return len(
            self.content.encode("utf-8")
        )

    @property
    def crdt_state_size_bytes(self) -> int:

        return len(self.crdt_state)

    @property
    def state_vector_size_bytes(self) -> int:

        return len(self.state_vector)

    @property
    def encoded_state(self) -> str:

        return encode_binary_payload(
            self.crdt_state
        )

    @property
    def encoded_state_vector(self) -> str:

        return encode_binary_payload(
            self.state_vector
        )


# ==========================================
# CRDT Update Result
# ==========================================

@dataclass(frozen=True, slots=True)
class CRDTUpdateResult:

    update: bytes

    checksum: str

    previous_state: CRDTDocumentState

    current_state: CRDTDocumentState

    content_changed: bool

    state_changed: bool

    @property
    def update_size_bytes(self) -> int:

        return len(self.update)

    @property
    def encoded_update(self) -> str:

        return encode_binary_payload(
            self.update
        )


# ==========================================
# CRDT Synchronization Data
# ==========================================

@dataclass(frozen=True, slots=True)
class CRDTSynchronizationData:

    update: bytes

    state_vector: bytes

    checksum: str

    full_sync: bool

    @property
    def total_size_bytes(self) -> int:

        return len(self.update)

    @property
    def encoded_state_vector(self) -> str:

        return encode_binary_payload(
            self.state_vector
        )

    @property
    def chunks(self) -> tuple[bytes, ...]:

        chunk_size = (
            COLLABORATION_MAX_SYNC_CHUNK_SIZE_BYTES
        )

        return tuple(
            self.update[index:index + chunk_size]
            for index in range(
                0,
                len(self.update),
                chunk_size,
            )
        )

    @property
    def total_chunks(self) -> int:

        return len(self.chunks)

    @property
    def encoded_chunks(self) -> tuple[str, ...]:

        return tuple(
            encode_binary_payload(chunk)
            for chunk in self.chunks
        )


# ==========================================
# CRDT Document Engine
# ==========================================

class CRDTDocument:

    def __init__(
        self,
        *,
        programming_language: ProgrammingLanguage | str,
        initial_content: str | None = None,
        crdt_state: bytes | None = None,
    ) -> None:

        self._programming_language = (
            self.validate_programming_language(
                programming_language
            )
        )

        if (
            initial_content is not None
            and crdt_state is not None
        ):

            raise CollaborationDocumentError(
                CollaborationErrorCode.INVALID_DOCUMENT,
                "Provide initial content or CRDT state, not both.",
            )

        if crdt_state is not None:

            self._document = self.load_document(
                crdt_state
            )

        else:

            content = initial_content

            if content is None:

                content = DEFAULT_CODE_TEMPLATES[
                    self._programming_language
                ]

            self.validate_content(content)

            self._document = Doc()

            self._document[
                COLLABORATION_DOCUMENT_ROOT
            ] = Text(content)

        self.validate_document(
            self._document
        )

    # ======================================
    # Programming Language Validation
    # ======================================

    @staticmethod
    def validate_programming_language(
        language: ProgrammingLanguage | str,
    ) -> ProgrammingLanguage:

        try:

            normalized = ProgrammingLanguage(
                language
            )

        except (ValueError, TypeError) as exc:

            raise CollaborationDocumentError(
                CollaborationErrorCode.UNSUPPORTED_LANGUAGE,
                "Unsupported programming language.",
            ) from exc

        if normalized not in SUPPORTED_PROGRAMMING_LANGUAGES:

            raise CollaborationDocumentError(
                CollaborationErrorCode.UNSUPPORTED_LANGUAGE,
                "Unsupported programming language.",
            )

        return normalized

    # ======================================
    # Checksum Utilities
    # ======================================

    @staticmethod
    def generate_checksum(
        data: bytes,
    ) -> str:

        return hashlib.sha256(
            data
        ).hexdigest()

    @classmethod
    def verify_checksum(
        cls,
        data: bytes,
        expected_checksum: str,
    ) -> bool:

        if not isinstance(
            expected_checksum,
            str,
        ):

            return False

        if (
            len(expected_checksum) != 64
            or any(
                char not in "0123456789abcdef"
                for char in expected_checksum
            )
        ):

            return False

        actual_checksum = cls.generate_checksum(
            data
        )

        return hmac.compare_digest(
            actual_checksum,
            expected_checksum,
        )

    # ======================================
    # Binary Payload Validation
    # ======================================

    @staticmethod
    def validate_binary_data(
        data: bytes,
        *,
        max_size: int,
        error_code: CollaborationErrorCode,
        field_name: str,
    ) -> None:

        if not isinstance(data, bytes):

            raise CollaborationDocumentError(
                error_code,
                f"{field_name} must contain binary data.",
            )

        if not data:

            raise CollaborationDocumentError(
                error_code,
                f"{field_name} cannot be empty.",
            )

        if len(data) > max_size:

            raise CollaborationDocumentError(
                error_code,
                f"{field_name} exceeds the maximum allowed size.",
            )

    @classmethod
    def validate_state_vector(cls, state_vector: bytes) -> dict[int, int]:
        """Decode the Yjs-v1 state vector without trusting its entry count."""
        cls.validate_binary_data(
            state_vector,
            max_size=COLLABORATION_MAX_STATE_VECTOR_SIZE_BYTES,
            error_code=CollaborationErrorCode.INVALID_STATE_VECTOR,
            field_name="CRDT state vector",
        )
        offset = 0

        def invalid() -> CollaborationDocumentError:
            return CollaborationDocumentError(
                CollaborationErrorCode.INVALID_STATE_VECTOR,
                "Malformed CRDT state vector.",
            )

        def read_varuint() -> int:
            nonlocal offset
            value = 0
            for shift in range(0, 56, 7):
                if offset >= len(state_vector):
                    raise invalid()
                byte = state_vector[offset]
                offset += 1
                value |= (byte & 127) << shift
                if value > (1 << 53) - 1:
                    raise invalid()
                if not byte & 128:
                    return value
            raise invalid()

        count = read_varuint()
        if count > (len(state_vector) - offset) // 2:
            raise invalid()
        clients: dict[int, int] = {}
        for _ in range(count):
            client_id = read_varuint()
            clock = read_varuint()
            if client_id in clients or clock > (1 << 32) - 1:
                raise invalid()
            clients[client_id] = clock
        if offset != len(state_vector):
            raise invalid()
        return clients

    @classmethod
    def state_vectors_equal(
        cls,
        first: bytes,
        second: bytes,
    ) -> bool:
        """Compare decoded client clocks rather than serialization order."""
        return cls.validate_state_vector(first) == cls.validate_state_vector(second)

    # ======================================
    # Source Code Validation
    # ======================================

    @staticmethod
    def validate_content(
        content: str,
    ) -> str:

        if not isinstance(content, str):

            raise CollaborationDocumentError(
                CollaborationErrorCode.INVALID_DOCUMENT,
                "Document content must be a string.",
            )

        try:

            return validate_source_code(
                content
            )

        except ValueError as exc:

            raise CollaborationDocumentError(
                CollaborationErrorCode.INVALID_DOCUMENT,
                str(exc),
            ) from exc

    # ======================================
    # Shared Text Access
    # ======================================

    @staticmethod
    def get_shared_text(
        document: Doc,
    ) -> Text:

        try:

            return document.get(
                COLLABORATION_DOCUMENT_ROOT,
                type=Text,
            )

        except Exception as exc:

            raise CollaborationDocumentError(
                CollaborationErrorCode.INVALID_DOCUMENT,
                "Unable to access the shared code document.",
            ) from exc

    # ======================================
    # Extract Plain Text
    # ======================================

    @classmethod
    def extract_content(
        cls,
        document: Doc,
    ) -> str:

        shared_text = cls.get_shared_text(
            document
        )

        try:

            content = str(shared_text)

        except Exception as exc:

            raise CollaborationDocumentError(
                CollaborationErrorCode.INVALID_DOCUMENT,
                "Unable to read document content.",
            ) from exc

        return cls.validate_content(
            content
        )

    # ======================================
    # Validate Shared Document
    # ======================================

    @classmethod
    def validate_document(
        cls,
        document: Doc,
    ) -> None:

        try:

            root_names = set(
                document.keys()
            )

            unexpected_roots = (
                root_names
                - {COLLABORATION_DOCUMENT_ROOT}
            )

            if unexpected_roots:

                raise CollaborationDocumentError(
                    CollaborationErrorCode.INVALID_DOCUMENT,
                    "Unexpected shared document roots.",
                )

            shared_text = cls.get_shared_text(
                document
            )

            # Only plain-text code is supported.
            # Reject visible embedded objects and
            # rich-text formatting.

            for value, attributes in shared_text.diff():

                if not isinstance(value, str):

                    raise CollaborationDocumentError(
                        CollaborationErrorCode.INVALID_DOCUMENT,
                        "Embedded objects are not supported.",
                    )

                if attributes:

                    raise CollaborationDocumentError(
                        CollaborationErrorCode.INVALID_DOCUMENT,
                        "Rich-text formatting is not supported.",
                    )

            cls.extract_content(
                document
            )

            state = document.get_update()

            state_vector = document.get_state()

            cls.validate_binary_data(
                state,
                max_size=(
                    COLLABORATION_MAX_DOCUMENT_STATE_SIZE_BYTES
                ),
                error_code=(
                    CollaborationErrorCode.DOCUMENT_TOO_LARGE
                ),
                field_name="CRDT document state",
            )

            cls.validate_state_vector(state_vector)

        except CollaborationDocumentError:

            raise

        except Exception as exc:

            raise CollaborationDocumentError(
                CollaborationErrorCode.INVALID_DOCUMENT,
                "CRDT document validation failed.",
            ) from exc

    # ======================================
    # Load Existing CRDT State
    # ======================================

    @classmethod
    def load_document(
        cls,
        crdt_state: bytes,
    ) -> Doc:

        cls.validate_binary_data(
            crdt_state,
            max_size=(
                COLLABORATION_MAX_DOCUMENT_STATE_SIZE_BYTES
            ),
            error_code=(
                CollaborationErrorCode.INVALID_DOCUMENT
            ),
            field_name="CRDT document state",
        )

        try:

            document = Doc()

            document[
                COLLABORATION_DOCUMENT_ROOT
            ] = Text()

            document.apply_update(
                crdt_state
            )

            cls.validate_document(
                document
            )

            return document

        except CollaborationDocumentError:

            raise

        except Exception as exc:

            raise CollaborationDocumentError(
                CollaborationErrorCode.INVALID_DOCUMENT,
                "Unable to load the CRDT document state.",
            ) from exc

    # ======================================
    # Create New Document
    # ======================================

    @classmethod
    def create(
        cls,
        programming_language: ProgrammingLanguage | str,
        *,
        content: str | None = None,
    ) -> "CRDTDocument":

        return cls(
            programming_language=programming_language,
            initial_content=content,
        )

    # ======================================
    # Restore Existing Document
    # ======================================

    @classmethod
    def restore(
        cls,
        *,
        programming_language: ProgrammingLanguage | str,
        crdt_state: bytes,
        expected_checksum: str | None = None,
    ) -> "CRDTDocument":

        if expected_checksum is not None:

            if not cls.verify_checksum(
                crdt_state,
                expected_checksum,
            ):

                raise CollaborationDocumentError(
                    CollaborationErrorCode.RECOVERY_FAILED,
                    "Document state checksum verification failed.",
                )

        return cls(
            programming_language=programming_language,
            crdt_state=crdt_state,
        )

    # ======================================
    # Document Properties
    # ======================================

    @property
    def programming_language(
        self,
    ) -> ProgrammingLanguage:

        return self._programming_language

    @property
    def file_name(self) -> str:

        return LANGUAGE_FILE_NAMES[
            self._programming_language
        ]

    @property
    def content(self) -> str:

        return self.extract_content(
            self._document
        )

    @property
    def character_count(self) -> int:

        return len(self.content)

    @property
    def line_count(self) -> int:

        normalized = (
            self.content.replace("\r\n", "\n")
            .replace("\r", "\n")
        )

        return normalized.count("\n") + 1

    @property
    def content_size_bytes(self) -> int:

        return len(
            self.content.encode("utf-8")
        )

    # ======================================
    # Get Complete CRDT State
    # ======================================

    def get_full_state(self) -> bytes:

        try:

            state = self._document.get_update()

        except Exception as exc:

            raise CollaborationDocumentError(
                CollaborationErrorCode.INVALID_DOCUMENT,
                "Unable to generate the CRDT document state.",
            ) from exc

        self.validate_binary_data(
            state,
            max_size=(
                COLLABORATION_MAX_DOCUMENT_STATE_SIZE_BYTES
            ),
            error_code=(
                CollaborationErrorCode.DOCUMENT_TOO_LARGE
            ),
            field_name="CRDT document state",
        )

        return state

    # ======================================
    # Get CRDT State Vector
    # ======================================

    def get_state_vector(self) -> bytes:

        try:

            state_vector = (
                self._document.get_state()
            )

        except Exception as exc:

            raise CollaborationDocumentError(
                CollaborationErrorCode.INVALID_STATE_VECTOR,
                "Unable to generate the state vector.",
            ) from exc

        self.validate_state_vector(state_vector)

        return state_vector

    # ======================================
    # Export Immutable Document State
    # ======================================

    def export_state(
        self,
    ) -> CRDTDocumentState:

        crdt_state = self.get_full_state()

        return CRDTDocumentState(
            content=self.content,
            crdt_state=crdt_state,
            state_vector=self.get_state_vector(),
            checksum=self.generate_checksum(
                crdt_state
            ),
            programming_language=(
                self.programming_language
            ),
            file_name=self.file_name,
        )

    # ======================================
    # Clone Document
    # ======================================

    def clone(self) -> "CRDTDocument":

        return self.restore(
            programming_language=(
                self.programming_language
            ),
            crdt_state=self.get_full_state(),
        )

    # ======================================
    # Apply Binary CRDT Update
    # ======================================

    def apply_update(
        self,
        update: bytes,
    ) -> CRDTUpdateResult:

        self.validate_binary_data(
            update,
            max_size=(
                COLLABORATION_MAX_UPDATE_SIZE_BYTES
            ),
            error_code=(
                CollaborationErrorCode.INVALID_UPDATE
            ),
            field_name="CRDT update",
        )

        previous_state = self.export_state()

        # Apply updates to a temporary document.
        # Do not mutate the original document
        # until validation succeeds.

        candidate = self.clone()

        try:

            candidate._document.apply_update(
                update
            )

            self.validate_document(
                candidate._document
            )

            current_state = (
                candidate.export_state()
            )

        except CollaborationDocumentError:

            raise

        except Exception as exc:

            raise CollaborationDocumentError(
                CollaborationErrorCode.INVALID_UPDATE,
                "Unable to apply the CRDT update.",
            ) from exc

        # Replace the current in-memory document
        # only after candidate validation.

        self._document = candidate._document

        return CRDTUpdateResult(
            update=update,
            checksum=self.generate_checksum(
                update
            ),
            previous_state=previous_state,
            current_state=current_state,
            content_changed=(
                previous_state.content
                != current_state.content
            ),
            state_changed=(
                previous_state.crdt_state
                != current_state.crdt_state
            ),
        )

    # ======================================
    # Apply Base64 Encoded Update
    # ======================================

    def apply_encoded_update(
        self,
        encoded_update: str,
    ) -> CRDTUpdateResult:

        try:

            update = decode_binary_payload(
                encoded_update,
                max_bytes=(
                    COLLABORATION_MAX_UPDATE_SIZE_BYTES
                ),
            )

        except ValueError as exc:

            raise CollaborationDocumentError(
                CollaborationErrorCode.INVALID_UPDATE,
                "Invalid encoded CRDT update.",
            ) from exc

        return self.apply_update(
            update
        )

    # ======================================
    # Merge Multiple Binary Updates
    # ======================================

    @classmethod
    def merge_binary_updates(
        cls,
        updates: Iterable[bytes],
    ) -> bytes:

        validated_updates: list[bytes] = []

        total_size = 0

        for update in updates:

            cls.validate_binary_data(
                update,
                max_size=(
                    COLLABORATION_MAX_UPDATE_SIZE_BYTES
                ),
                error_code=(
                    CollaborationErrorCode.INVALID_UPDATE
                ),
                field_name="CRDT update",
            )

            total_size += len(update)

            if (
                len(validated_updates)
                >= COLLABORATION_MAX_PENDING_UPDATES
                or total_size
                > COLLABORATION_MAX_PENDING_UPDATE_BYTES
            ):

                raise CollaborationDocumentError(
                    CollaborationErrorCode.UPDATE_TOO_LARGE,
                    "CRDT update batch exceeds the allowed limits.",
                )

            validated_updates.append(
                update
            )

        if not validated_updates:

            raise CollaborationDocumentError(
                CollaborationErrorCode.INVALID_UPDATE,
                "No CRDT updates were provided.",
            )

        try:

            merged_update = merge_updates(
                *validated_updates
            )

        except Exception as exc:

            raise CollaborationDocumentError(
                CollaborationErrorCode.INVALID_UPDATE,
                "Unable to merge CRDT updates.",
            ) from exc

        cls.validate_binary_data(
            merged_update,
            max_size=(
                COLLABORATION_MAX_DOCUMENT_STATE_SIZE_BYTES
            ),
            error_code=(
                CollaborationErrorCode.UPDATE_TOO_LARGE
            ),
            field_name="Merged CRDT update",
        )

        return merged_update

    # ======================================
    # Replay Persisted Updates
    # ======================================

    def replay_updates(
        self,
        updates: Iterable[bytes],
    ) -> CRDTDocumentState:

        candidate = self.clone()

        total_size = 0

        update_count = 0

        try:

            for update in updates:

                self.validate_binary_data(
                    update,
                    max_size=(
                        COLLABORATION_MAX_UPDATE_SIZE_BYTES
                    ),
                    error_code=(
                        CollaborationErrorCode.INVALID_UPDATE
                    ),
                    field_name="Persisted CRDT update",
                )

                update_count += 1

                total_size += len(update)

                if (
                    update_count
                    > COLLABORATION_MAX_PENDING_UPDATES
                    or total_size
                    > COLLABORATION_MAX_PENDING_UPDATE_BYTES
                ):

                    raise CollaborationDocumentError(
                        CollaborationErrorCode.RECOVERY_FAILED,
                        "Recovery batch exceeds the allowed limits.",
                    )

                candidate._document.apply_update(
                    update
                )

                self.validate_document(
                    candidate._document
                )

            recovered_state = (
                candidate.export_state()
            )

        except CollaborationDocumentError:

            raise

        except Exception as exc:

            raise CollaborationDocumentError(
                CollaborationErrorCode.RECOVERY_FAILED,
                "Unable to replay persisted CRDT updates.",
            ) from exc

        self._document = candidate._document

        return recovered_state

    # ======================================
    # Generate Differential Update
    # ======================================

    def get_differential_update(
        self,
        state_vector: bytes,
    ) -> bytes:

        self.validate_state_vector(state_vector)

        try:

            update = self._document.get_update(
                state_vector
            )

        except Exception as exc:

            raise CollaborationDocumentError(
                CollaborationErrorCode.INVALID_STATE_VECTOR,
                "Unable to process the client state vector.",
            ) from exc

        self.validate_binary_data(
            update,
            max_size=(
                COLLABORATION_MAX_DOCUMENT_STATE_SIZE_BYTES
            ),
            error_code=(
                CollaborationErrorCode.UPDATE_TOO_LARGE
            ),
            field_name="Differential CRDT update",
        )

        return update

    # ======================================
    # Generate Synchronization Data
    # ======================================

    def synchronize(
        self,
        state_vector: bytes | None = None,
    ) -> CRDTSynchronizationData:

        full_sync = state_vector is None

        if full_sync:

            update = self.get_full_state()

        else:

            update = self.get_differential_update(
                state_vector
            )

        return CRDTSynchronizationData(
            update=update,
            state_vector=self.get_state_vector(),
            checksum=self.generate_checksum(
                update
            ),
            full_sync=full_sync,
        )

    # ======================================
    # Synchronize Encoded State Vector
    # ======================================

    def synchronize_encoded(
        self,
        encoded_state_vector: str | None = None,
    ) -> CRDTSynchronizationData:

        if encoded_state_vector is None:

            return self.synchronize()

        try:

            state_vector = decode_binary_payload(
                encoded_state_vector,
                max_bytes=(
                    COLLABORATION_MAX_STATE_VECTOR_SIZE_BYTES
                ),
            )

        except ValueError as exc:

            raise CollaborationDocumentError(
                CollaborationErrorCode.INVALID_STATE_VECTOR,
                "Invalid encoded client state vector.",
            ) from exc

        return self.synchronize(
            state_vector
        )

    # ======================================
    # Create Document Snapshot
    # ======================================

    def create_snapshot(
        self,
    ) -> CRDTDocumentState:

        self.validate_document(
            self._document
        )

        return self.export_state()

    # ======================================
    # Document Representation
    # ======================================

    def __repr__(self) -> str:

        return (
            f"<CRDTDocument("
            f"language={self.programming_language.value}, "
            f"file_name={self.file_name}, "
            f"characters={self.character_count}"
            f")>"
        )


# ==========================================
# CRDT Document Factory
# ==========================================

class CRDTDocumentFactory:

    @staticmethod
    def create_document(
        programming_language: ProgrammingLanguage | str,
        *,
        content: str | None = None,
    ) -> CRDTDocument:

        return CRDTDocument.create(
            programming_language,
            content=content,
        )

    @staticmethod
    def restore_document(
        *,
        programming_language: ProgrammingLanguage | str,
        crdt_state: bytes,
        expected_checksum: str | None = None,
    ) -> CRDTDocument:

        return CRDTDocument.restore(
            programming_language=programming_language,
            crdt_state=crdt_state,
            expected_checksum=expected_checksum,
        )

    @staticmethod
    def recover_document(
        *,
        programming_language: ProgrammingLanguage | str,
        crdt_state: bytes,
        updates: Iterable[bytes],
        expected_checksum: str | None = None,
    ) -> CRDTDocument:

        document = CRDTDocument.restore(
            programming_language=programming_language,
            crdt_state=crdt_state,
            expected_checksum=expected_checksum,
        )

        document.replay_updates(
            updates
        )

        return document


# ==========================================
# Global CRDT Document Factory
# ==========================================

crdt_document_factory = CRDTDocumentFactory()