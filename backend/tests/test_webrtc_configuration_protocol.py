from types import SimpleNamespace
from uuid import uuid4
from unittest.mock import AsyncMock

import pytest

from app.webrtc.handlers import WebRTCEventHandler
from app.webrtc.service import webrtc_service
from app.websocket.constants import (
    CLIENT_ALLOWED_EVENTS,
    WebSocketEventType,
)
from app.websocket.schemas import (
    INCOMING_PAYLOAD_SCHEMAS,
    OUTGOING_WEBRTC_PAYLOAD_SCHEMAS,
)
from app.webrtc.schemas import (
    WebRTCConfigurationRequest,
    WebRTCConfigurationResponse,
)


def test_configuration_protocol_is_registered() -> None:
    request_event = WebSocketEventType.WEBRTC_CONFIGURATION_REQUEST
    response_event = WebSocketEventType.WEBRTC_CONFIGURATION

    assert request_event in CLIENT_ALLOWED_EVENTS
    assert INCOMING_PAYLOAD_SCHEMAS[request_event] is WebRTCConfigurationRequest
    assert OUTGOING_WEBRTC_PAYLOAD_SCHEMAS[response_event] is WebRTCConfigurationResponse
    assert WebRTCConfigurationRequest.model_validate({}) == WebRTCConfigurationRequest()
    with pytest.raises(ValueError):
        WebRTCConfigurationRequest.model_validate({"unexpected": True})


@pytest.mark.asyncio
async def test_configuration_request_returns_authorized_server_configuration(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    connection = SimpleNamespace(session_id=uuid4())
    request_id = uuid4()
    configuration = object()
    get_configuration = AsyncMock(return_value=configuration)
    send = AsyncMock(return_value=True)
    monkeypatch.setattr(webrtc_service, "get_configuration", get_configuration)

    handler = WebRTCEventHandler()
    monkeypatch.setattr(handler, "_send", send)

    await handler.handle_event(
        connection=connection,
        event_type=WebSocketEventType.WEBRTC_CONFIGURATION_REQUEST,
        payload={},
        request_id=request_id,
    )

    get_configuration.assert_awaited_once_with(connection)
    send.assert_awaited_once_with(
        connection,
        WebSocketEventType.WEBRTC_CONFIGURATION,
        configuration,
        request_id=request_id,
    )
