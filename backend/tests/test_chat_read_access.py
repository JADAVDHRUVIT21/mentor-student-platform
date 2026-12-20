from unittest.mock import AsyncMock, Mock
from uuid import uuid4

import pytest

from app.chat.history import ChatHistoryService
from app.chat.repository import chat_repository
from app.chat.service import (
    AuthorizedChatSession,
    chat_service,
)


@pytest.mark.asyncio
async def test_chat_history_authorization_does_not_lock_session_row(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    db = Mock()
    session_id = uuid4()
    user_id = uuid4()
    access = AuthorizedChatSession(
        session=Mock(),
        user=Mock(),
        role="mentor",
    )
    authorize = AsyncMock(return_value=access)
    validate = Mock()
    monkeypatch.setattr(
        chat_service,
        "get_authorized_session",
        authorize,
    )
    monkeypatch.setattr(
        chat_service,
        "ensure_history_access",
        validate,
    )

    result = await ChatHistoryService().get_authorized_access(
        db=db,
        session_id=session_id,
        user_id=user_id,
    )

    assert result is access
    authorize.assert_awaited_once_with(
        db=db,
        session_id=session_id,
        user_id=user_id,
        lock=False,
        load_relationships=False,
    )
    validate.assert_called_once_with(access)


@pytest.mark.asyncio
async def test_chat_status_loads_session_relationships(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    history = ChatHistoryService()
    session_id = uuid4()
    user_id = uuid4()
    db = Mock()
    access = AuthorizedChatSession(
        session=Mock(),
        user=Mock(),
        role="mentor",
    )
    authorize = AsyncMock(return_value=access)
    statistics = AsyncMock(
        return_value={
            "total_messages": 0,
            "last_sequence": 0,
            "last_message_at": None,
        }
    )

    async def execute(operation):
        return await operation(db)

    monkeypatch.setattr(
        history,
        "execute_operation",
        execute,
    )
    monkeypatch.setattr(
        chat_service,
        "get_authorized_session",
        authorize,
    )
    monkeypatch.setattr(
        chat_service,
        "ensure_history_access",
        Mock(),
    )
    monkeypatch.setattr(
        chat_service,
        "ensure_send_access",
        Mock(),
    )
    monkeypatch.setattr(
        chat_repository,
        "get_statistics",
        statistics,
    )

    result = await history.get_status(
        session_id=session_id,
        user_id=user_id,
    )

    assert result.session_id == session_id
    authorize.assert_awaited_once_with(
        db=db,
        session_id=session_id,
        user_id=user_id,
        lock=False,
        load_relationships=True,
    )
    statistics.assert_awaited_once_with(
        db=db,
        session_id=session_id,
    )
