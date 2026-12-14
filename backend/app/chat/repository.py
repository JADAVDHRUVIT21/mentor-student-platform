
from datetime import datetime
from uuid import UUID

from sqlalchemy import (
    select,
    func,
)

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.chat_message import ChatMessage
from app.models.session import Session

from app.chat.constants import (
    ChatMessageType,
    ChatMessageSource,
    ChatProgrammingLanguage,
    ChatSystemEventType,
    CHAT_DEFAULT_PAGE_SIZE,
    CHAT_MAX_PAGE_SIZE,
)


# ==========================================
# Chat Repository
# ==========================================

class ChatRepository:

    # ======================================
    # Lock Parent Session
    # ======================================

    async def lock_session(
        self,
        db: AsyncSession,
        session_id: UUID,
    ) -> Session | None:

        statement = (
            select(Session)
            .where(Session.id == session_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )

        result = await db.execute(statement)

        return result.scalar_one_or_none()

    # ======================================
    # Get Message by ID
    # ======================================

    async def get_message_by_id(
        self,
        db: AsyncSession,
        session_id: UUID,
        message_id: UUID,
    ) -> ChatMessage | None:

        statement = select(ChatMessage).where(
            ChatMessage.id == message_id,
            ChatMessage.session_id == session_id,
        )

        result = await db.execute(statement)

        return result.scalar_one_or_none()

    # ======================================
    # Get Message by Sequence
    # ======================================

    async def get_message_by_sequence(
        self,
        db: AsyncSession,
        session_id: UUID,
        sequence: int,
    ) -> ChatMessage | None:

        statement = select(ChatMessage).where(
            ChatMessage.session_id == session_id,
            ChatMessage.sequence == sequence,
        )

        result = await db.execute(statement)

        return result.scalar_one_or_none()

    # ======================================
    # Find Existing Client Message
    # ======================================

    async def get_client_message(
        self,
        db: AsyncSession,
        session_id: UUID,
        sender_id: UUID,
        client_message_id: UUID,
    ) -> ChatMessage | None:

        statement = select(ChatMessage).where(
            ChatMessage.session_id == session_id,
            ChatMessage.sender_id == sender_id,
            ChatMessage.client_message_id == client_message_id,
            ChatMessage.source == ChatMessageSource.CLIENT.value,
        )

        result = await db.execute(statement)

        return result.scalar_one_or_none()

    # ======================================
    # Find Existing System Message
    # ======================================

    async def get_system_message(
        self,
        db: AsyncSession,
        session_id: UUID,
        system_event_key: str,
    ) -> ChatMessage | None:

        statement = select(ChatMessage).where(
            ChatMessage.session_id == session_id,
            ChatMessage.system_event_key == system_event_key,
            ChatMessage.source == ChatMessageSource.SERVER.value,
        )

        result = await db.execute(statement)

        return result.scalar_one_or_none()

    # ======================================
    # Get Last Message Sequence
    # ======================================

    async def get_last_sequence(
        self,
        db: AsyncSession,
        session_id: UUID,
    ) -> int:

        statement = select(
            func.coalesce(
                func.max(ChatMessage.sequence),
                0,
            )
        ).where(
            ChatMessage.session_id == session_id
        )

        result = await db.execute(statement)

        return int(result.scalar_one())

    # ======================================
    # Allocate Next Message Sequence
    # ======================================

    async def get_next_sequence(
        self,
        db: AsyncSession,
        session_id: UUID,
    ) -> int:

        # Caller must hold the parent session row lock
        # in the same database transaction.

        last_sequence = await self.get_last_sequence(
            db=db,
            session_id=session_id,
        )

        return last_sequence + 1

    # ======================================
    # Create Client Message
    # ======================================

    async def create_client_message(
        self,
        db: AsyncSession,
        *,
        session_id: UUID,
        sender_id: UUID,
        sender_name: str,
        sender_role: str,
        client_message_id: UUID,
        message_type: ChatMessageType,
        content: str,
        programming_language: (
            ChatProgrammingLanguage | None
        ) = None,
    ) -> ChatMessage:

        # Caller must validate permissions, acquire the
        # session row lock and check for duplicates.

        if message_type not in (
            ChatMessageType.TEXT,
            ChatMessageType.CODE,
        ):

            raise ValueError(
                "Invalid client message type."
            )

        sequence = await self.get_next_sequence(
            db=db,
            session_id=session_id,
        )

        message = ChatMessage(

            session_id=session_id,

            sender_id=sender_id,

            sender_name=sender_name,

            sender_role=sender_role,

            client_message_id=client_message_id,

            sequence=sequence,

            message_type=message_type.value,

            source=ChatMessageSource.CLIENT.value,

            content=content,

            programming_language=(
                programming_language.value
                if programming_language is not None
                else None
            ),

            system_event_type=None,

            system_event_key=None,
        )

        db.add(message)

        await db.flush()

        await db.refresh(message)

        return message

    # ======================================
    # Create System Message
    # ======================================

    async def create_system_message(
        self,
        db: AsyncSession,
        *,
        session_id: UUID,
        system_event_type: ChatSystemEventType,
        system_event_key: str,
        content: str,
    ) -> ChatMessage:

        # Caller must hold the session row lock and
        # check the system event key for duplicates.

        sequence = await self.get_next_sequence(
            db=db,
            session_id=session_id,
        )

        message = ChatMessage(

            session_id=session_id,

            sender_id=None,

            sender_name=None,

            sender_role=None,

            client_message_id=None,

            sequence=sequence,

            message_type=ChatMessageType.SYSTEM.value,

            source=ChatMessageSource.SERVER.value,

            content=content,

            programming_language=None,

            system_event_type=system_event_type.value,

            system_event_key=system_event_key,
        )

        db.add(message)

        await db.flush()

        await db.refresh(message)

        return message

    # ======================================
    # Get Latest Message
    # ======================================

    async def get_latest_message(
        self,
        db: AsyncSession,
        session_id: UUID,
    ) -> ChatMessage | None:

        statement = (
            select(ChatMessage)
            .where(
                ChatMessage.session_id == session_id
            )
            .order_by(
                ChatMessage.sequence.desc()
            )
            .limit(1)
        )

        result = await db.execute(statement)

        return result.scalar_one_or_none()

    # ======================================
    # Get First Message
    # ======================================

    async def get_first_message(
        self,
        db: AsyncSession,
        session_id: UUID,
    ) -> ChatMessage | None:

        statement = (
            select(ChatMessage)
            .where(
                ChatMessage.session_id == session_id
            )
            .order_by(
                ChatMessage.sequence.asc()
            )
            .limit(1)
        )

        result = await db.execute(statement)

        return result.scalar_one_or_none()

    # ======================================
    # Validate Pagination Limit
    # ======================================

    @staticmethod
    def validate_limit(
        limit: int,
    ) -> int:

        if not 1 <= limit <= CHAT_MAX_PAGE_SIZE:

            raise ValueError(
                f"Message limit must be between "
                f"1 and {CHAT_MAX_PAGE_SIZE}."
            )

        return limit

    # ======================================
    # Get Latest Messages
    # ======================================

    async def get_latest_messages(
        self,
        db: AsyncSession,
        session_id: UUID,
        *,
        limit: int = CHAT_DEFAULT_PAGE_SIZE,
        message_type: ChatMessageType | None = None,
    ) -> tuple[list[ChatMessage], bool]:

        limit = self.validate_limit(limit)

        statement = select(ChatMessage).where(
            ChatMessage.session_id == session_id
        )

        if message_type is not None:

            statement = statement.where(
                ChatMessage.message_type == message_type.value
            )

        statement = (
            statement
            .order_by(ChatMessage.sequence.desc())
            .limit(limit + 1)
        )

        result = await db.execute(statement)

        messages = list(
            result.scalars().all()
        )

        has_more = len(messages) > limit

        messages = messages[:limit]

        # Return messages in chronological sequence.

        messages.reverse()

        return messages, has_more

    # ======================================
    # Get Older Messages
    # ======================================

    async def get_messages_before(
        self,
        db: AsyncSession,
        session_id: UUID,
        before_sequence: int,
        *,
        limit: int = CHAT_DEFAULT_PAGE_SIZE,
        message_type: ChatMessageType | None = None,
    ) -> tuple[list[ChatMessage], bool]:

        limit = self.validate_limit(limit)

        if before_sequence < 1:

            raise ValueError(
                "Before sequence must be greater than zero."
            )

        statement = select(ChatMessage).where(

            ChatMessage.session_id == session_id,

            ChatMessage.sequence < before_sequence,
        )

        if message_type is not None:

            statement = statement.where(
                ChatMessage.message_type == message_type.value
            )

        statement = (
            statement
            .order_by(ChatMessage.sequence.desc())
            .limit(limit + 1)
        )

        result = await db.execute(statement)

        messages = list(
            result.scalars().all()
        )

        has_more = len(messages) > limit

        messages = messages[:limit]

        messages.reverse()

        return messages, has_more

    # ======================================
    # Get Newer or Missed Messages
    # ======================================

    async def get_messages_after(
        self,
        db: AsyncSession,
        session_id: UUID,
        after_sequence: int,
        *,
        limit: int = CHAT_DEFAULT_PAGE_SIZE,
        message_type: ChatMessageType | None = None,
    ) -> tuple[list[ChatMessage], bool]:

        limit = self.validate_limit(limit)

        if after_sequence < 0:

            raise ValueError(
                "After sequence cannot be negative."
            )

        statement = select(ChatMessage).where(

            ChatMessage.session_id == session_id,

            ChatMessage.sequence > after_sequence,
        )

        if message_type is not None:

            statement = statement.where(
                ChatMessage.message_type == message_type.value
            )

        statement = (
            statement
            .order_by(ChatMessage.sequence.asc())
            .limit(limit + 1)
        )

        result = await db.execute(statement)

        messages = list(
            result.scalars().all()
        )

        has_more = len(messages) > limit

        messages = messages[:limit]

        return messages, has_more

    # ======================================
    # Get Paginated Chat History
    # ======================================

    async def get_history(
        self,
        db: AsyncSession,
        session_id: UUID,
        *,
        limit: int = CHAT_DEFAULT_PAGE_SIZE,
        before_sequence: int | None = None,
        after_sequence: int | None = None,
        message_type: ChatMessageType | None = None,
    ) -> tuple[list[ChatMessage], bool]:

        if (
            before_sequence is not None
            and after_sequence is not None
        ):

            raise ValueError(
                "Cannot use both pagination cursors."
            )

        if before_sequence is not None:

            return await self.get_messages_before(

                db=db,

                session_id=session_id,

                before_sequence=before_sequence,

                limit=limit,

                message_type=message_type,
            )

        if after_sequence is not None:

            return await self.get_messages_after(

                db=db,

                session_id=session_id,

                after_sequence=after_sequence,

                limit=limit,

                message_type=message_type,
            )

        return await self.get_latest_messages(

            db=db,

            session_id=session_id,

            limit=limit,

            message_type=message_type,
        )

    # ======================================
    # Count Messages
    # ======================================

    async def count_messages(
        self,
        db: AsyncSession,
        session_id: UUID,
        *,
        message_type: ChatMessageType | None = None,
        sender_id: UUID | None = None,
    ) -> int:

        statement = select(
            func.count(ChatMessage.id)
        ).where(
            ChatMessage.session_id == session_id
        )

        if message_type is not None:

            statement = statement.where(
                ChatMessage.message_type == message_type.value
            )

        if sender_id is not None:

            statement = statement.where(
                ChatMessage.sender_id == sender_id
            )

        result = await db.execute(statement)

        return int(result.scalar_one())

    # ======================================
    # Count Messages After Sequence
    # ======================================

    async def count_messages_after(
        self,
        db: AsyncSession,
        session_id: UUID,
        after_sequence: int,
    ) -> int:

        if after_sequence < 0:

            raise ValueError(
                "After sequence cannot be negative."
            )

        statement = select(
            func.count(ChatMessage.id)
        ).where(

            ChatMessage.session_id == session_id,

            ChatMessage.sequence > after_sequence,
        )

        result = await db.execute(statement)

        return int(result.scalar_one())

    # ======================================
    # Check Whether Session Has Messages
    # ======================================

    async def has_messages(
        self,
        db: AsyncSession,
        session_id: UUID,
    ) -> bool:

        statement = select(

            select(ChatMessage.id)
            .where(
                ChatMessage.session_id == session_id
            )
            .exists()
        )

        result = await db.execute(statement)

        return bool(result.scalar_one())

    # ======================================
    # Get Chat Statistics
    # ======================================

    async def get_statistics(
        self,
        db: AsyncSession,
        session_id: UUID,
    ) -> dict[str, int | datetime | None]:

        statement = select(

            func.count(
                ChatMessage.id
            ).label("total_messages"),

            func.count(
                ChatMessage.id
            ).filter(
                ChatMessage.message_type
                == ChatMessageType.TEXT.value
            ).label("text_messages"),

            func.count(
                ChatMessage.id
            ).filter(
                ChatMessage.message_type
                == ChatMessageType.CODE.value
            ).label("code_messages"),

            func.count(
                ChatMessage.id
            ).filter(
                ChatMessage.message_type
                == ChatMessageType.SYSTEM.value
            ).label("system_messages"),

            func.count(
                ChatMessage.id
            ).filter(
                ChatMessage.sender_role == "mentor"
            ).label("mentor_messages"),

            func.count(
                ChatMessage.id
            ).filter(
                ChatMessage.sender_role == "student"
            ).label("student_messages"),

            func.min(
                ChatMessage.created_at
            ).label("first_message_at"),

            func.max(
                ChatMessage.created_at
            ).label("last_message_at"),

            func.coalesce(
                func.max(ChatMessage.sequence),
                0,
            ).label("last_sequence"),

        ).where(
            ChatMessage.session_id == session_id
        )

        result = await db.execute(statement)

        row = result.mappings().one()

        return {

            "total_messages": int(
                row["total_messages"]
            ),

            "text_messages": int(
                row["text_messages"]
            ),

            "code_messages": int(
                row["code_messages"]
            ),

            "system_messages": int(
                row["system_messages"]
            ),

            "mentor_messages": int(
                row["mentor_messages"]
            ),

            "student_messages": int(
                row["student_messages"]
            ),

            "first_message_at": (
                row["first_message_at"]
            ),

            "last_message_at": (
                row["last_message_at"]
            ),

            "last_sequence": int(
                row["last_sequence"]
            ),
        }


# ==========================================
# Chat Repository Singleton
# ==========================================

chat_repository = ChatRepository()