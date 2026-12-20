import logging
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest

from app.models.session import SessionStatus
from app.websocket.lifecycle import (
    WebSocketRoomLifecycleService,
)


@pytest.mark.asyncio
async def test_database_timeout_does_not_terminate_active_room(
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    service = WebSocketRoomLifecycleService()
    session_id = uuid4()

    async def timeout_status(
        _: object,
    ) -> SessionStatus | None:
        raise TimeoutError

    close_room = AsyncMock()
    monkeypatch.setattr(
        service,
        "get_session_status",
        timeout_status,
    )
    monkeypatch.setattr(
        service,
        "close_session_room",
        close_room,
    )

    with caplog.at_level(
        logging.WARNING,
        logger="app.websocket.lifecycle",
    ):
        was_closed = await service.check_room_status(
            session_id,
        )

    assert was_closed is False
    close_room.assert_not_awaited()
    assert "keeping the room open" in caplog.text


@pytest.mark.asyncio
async def test_terminal_session_status_still_closes_room(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    service = WebSocketRoomLifecycleService()
    session_id = uuid4()
    close_room = AsyncMock(return_value=2)
    monkeypatch.setattr(
        service,
        "get_session_status",
        AsyncMock(
            return_value=SessionStatus.CANCELLED,
        ),
    )
    monkeypatch.setattr(
        service,
        "close_session_room",
        close_room,
    )

    was_closed = await service.check_room_status(
        session_id,
    )

    assert was_closed is True
    close_room.assert_awaited_once_with(
        session_id=session_id,
        status=SessionStatus.CANCELLED,
    )
