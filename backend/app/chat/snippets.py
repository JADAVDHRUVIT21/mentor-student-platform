
from dataclasses import dataclass
from uuid import UUID

from app.chat.constants import (
    ChatErrorCode,
    ChatMessageType,
    ChatProgrammingLanguage,
    CHAT_CODE_SNIPPETS_ENABLED,
    CHAT_MAX_CODE_LENGTH,
    CHAT_MAX_CODE_SIZE_BYTES,
    CHAT_MAX_CODE_LINES,
)

from app.chat.schemas import (
    ChatMessageSendRequest,
    ChatMessageResponse,
    validate_message_content,
)

from app.chat.service import ChatServiceError


# ==========================================
# Code Snippet Metadata
# ==========================================

@dataclass(frozen=True, slots=True)
class CodeSnippetMetadata:

    language: ChatProgrammingLanguage

    filename: str

    character_count: int

    byte_count: int

    line_count: int

    is_multiline: bool


# ==========================================
# Code Snippet Service
# ==========================================

class CodeSnippetService:

    # ======================================
    # Supported Language Configuration
    # ======================================

    LANGUAGE_CONFIG = {

        ChatProgrammingLanguage.PYTHON: {
            "name": "Python",
            "extension": ".py",
            "filename": "snippet.py",
            "monaco_language": "python",
        },

        ChatProgrammingLanguage.JAVASCRIPT: {
            "name": "JavaScript",
            "extension": ".js",
            "filename": "snippet.js",
            "monaco_language": "javascript",
        },
    }

    # ======================================
    # Check Feature Availability
    # ======================================

    @staticmethod
    def ensure_enabled() -> None:

        if not CHAT_CODE_SNIPPETS_ENABLED:

            raise ChatServiceError(
                code=ChatErrorCode.INVALID_CODE_SNIPPET,
                message="Code snippet messaging is disabled.",
            )

    # ======================================
    # Normalize Programming Language
    # ======================================

    @staticmethod
    def normalize_language(
        language: str | ChatProgrammingLanguage,
    ) -> ChatProgrammingLanguage:

        if isinstance(
            language,
            ChatProgrammingLanguage,
        ):

            return language

        if not isinstance(language, str):

            raise ChatServiceError(
                code=ChatErrorCode.UNSUPPORTED_LANGUAGE,
                message="Invalid programming language.",
            )

        try:

            return ChatProgrammingLanguage(
                language.strip().lower()
            )

        except ValueError as exc:

            raise ChatServiceError(
                code=ChatErrorCode.UNSUPPORTED_LANGUAGE,
                message=(
                    "Only Python and JavaScript "
                    "code snippets are supported."
                ),
            ) from exc

    # ======================================
    # Normalize Code Line Endings
    # ======================================

    @staticmethod
    def normalize_content(
        content: str,
    ) -> str:

        if not isinstance(content, str):

            raise ChatServiceError(
                code=ChatErrorCode.INVALID_CODE_SNIPPET,
                message="Code content must be a string.",
            )

        # Preserve indentation, tabs, spaces
        # and trailing newlines.

        return (
            content
            .replace("\r\n", "\n")
            .replace("\r", "\n")
        )

    # ======================================
    # Validate Code Snippet
    # ======================================

    def validate_snippet(
        self,
        *,
        content: str,
        language: str | ChatProgrammingLanguage,
    ) -> str:

        self.ensure_enabled()

        language = self.normalize_language(
            language
        )

        content = self.normalize_content(
            content
        )

        if not content.strip():

            raise ChatServiceError(
                code=ChatErrorCode.EMPTY_MESSAGE,
                message="Code snippet cannot be empty.",
            )

        try:

            byte_count = len(
                content.encode("utf-8")
            )

        except UnicodeEncodeError as exc:

            raise ChatServiceError(
                code=ChatErrorCode.INVALID_CODE_SNIPPET,
                message="Code contains invalid Unicode.",
            ) from exc

        if len(content) > CHAT_MAX_CODE_LENGTH:

            raise ChatServiceError(
                code=ChatErrorCode.CODE_SNIPPET_TOO_LARGE,
                message=(
                    f"Code cannot exceed "
                    f"{CHAT_MAX_CODE_LENGTH} characters."
                ),
            )

        if byte_count > CHAT_MAX_CODE_SIZE_BYTES:

            raise ChatServiceError(
                code=ChatErrorCode.CODE_SNIPPET_TOO_LARGE,
                message="Code exceeds the maximum byte size.",
            )

        if content.count("\n") + 1 > CHAT_MAX_CODE_LINES:

            raise ChatServiceError(
                code=ChatErrorCode.CODE_SNIPPET_TOO_LARGE,
                message=(
                    f"Code cannot exceed "
                    f"{CHAT_MAX_CODE_LINES} lines."
                ),
            )

        try:

            return validate_message_content(
                content=content,
                message_type=ChatMessageType.CODE,
                programming_language=language,
            )

        except ValueError as exc:

            raise ChatServiceError(
                code=ChatErrorCode.INVALID_CODE_SNIPPET,
                message="Invalid code snippet content.",
            ) from exc

    # ======================================
    # Create Code Message Request
    # ======================================

    def create_message_request(
        self,
        *,
        client_message_id: UUID,
        content: str,
        language: str | ChatProgrammingLanguage,
    ) -> ChatMessageSendRequest:

        language = self.normalize_language(
            language
        )

        content = self.validate_snippet(
            content=content,
            language=language,
        )

        return ChatMessageSendRequest(
            client_message_id=client_message_id,
            message_type=ChatMessageType.CODE,
            content=content,
            programming_language=language,
        )

    # ======================================
    # Get Language Configuration
    # ======================================

    def get_language_config(
        self,
        language: str | ChatProgrammingLanguage,
    ) -> dict[str, str]:

        language = self.normalize_language(
            language
        )

        return dict(
            self.LANGUAGE_CONFIG[language]
        )

    # ======================================
    # Get Snippet Metadata
    # ======================================

    def get_metadata(
        self,
        *,
        content: str,
        language: str | ChatProgrammingLanguage,
    ) -> CodeSnippetMetadata:

        language = self.normalize_language(
            language
        )

        content = self.validate_snippet(
            content=content,
            language=language,
        )

        config = self.get_language_config(
            language
        )

        line_count = content.count("\n") + 1

        return CodeSnippetMetadata(
            language=language,
            filename=config["filename"],
            character_count=len(content),
            byte_count=len(content.encode("utf-8")),
            line_count=line_count,
            is_multiline=line_count > 1,
        )

    # ======================================
    # Get Persisted Message Metadata
    # ======================================

    def get_message_metadata(
        self,
        message: ChatMessageResponse,
    ) -> CodeSnippetMetadata:

        if (
            message.message_type != ChatMessageType.CODE
            or message.programming_language is None
        ):

            raise ChatServiceError(
                code=ChatErrorCode.INVALID_CODE_SNIPPET,
                message="The message is not a code snippet.",
            )

        return self.get_metadata(
            content=message.content,
            language=message.programming_language,
        )

    # ======================================
    # Get Supported Languages
    # ======================================

    def get_supported_languages(
        self,
    ) -> list[dict[str, str]]:

        return [

            {
                "id": language.value,
                **config,
            }

            for language, config
            in self.LANGUAGE_CONFIG.items()
        ]

    # ======================================
    # Get Code Snippet Limits
    # ======================================

    @staticmethod
    def get_limits() -> dict[str, int | bool]:

        return {
            "enabled": CHAT_CODE_SNIPPETS_ENABLED,
            "max_characters": CHAT_MAX_CODE_LENGTH,
            "max_bytes": CHAT_MAX_CODE_SIZE_BYTES,
            "max_lines": CHAT_MAX_CODE_LINES,
        }


# ==========================================
# Code Snippet Service Singleton
# ==========================================

code_snippet_service = CodeSnippetService()