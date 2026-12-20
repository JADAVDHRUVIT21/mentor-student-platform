import logging

import pytest
from fastapi import HTTPException
from httpx import Response

from app.services.supabase_auth import SupabaseAuthService


def test_provider_5xx_logs_only_safe_error_code(
    caplog: pytest.LogCaptureFixture,
) -> None:
    response = Response(
        500,
        json={
            "error_code": "unexpected_failure",
            "message": "Database error for user@example.invalid",
        },
    )

    with caplog.at_level(
        logging.ERROR,
        logger="app.services.supabase_auth",
    ):
        with pytest.raises(HTTPException) as error:
            SupabaseAuthService._handle_error(response)

    assert error.value.status_code == 502
    assert "code=unexpected_failure" in caplog.text
    assert "user@example.invalid" not in caplog.text


def test_provider_5xx_logs_unknown_for_unsafe_error_code(
    caplog: pytest.LogCaptureFixture,
) -> None:
    response = Response(
        500,
        json={
            "code": "unexpected_failure\nsecret",
        },
    )

    with caplog.at_level(
        logging.ERROR,
        logger="app.services.supabase_auth",
    ):
        with pytest.raises(HTTPException):
            SupabaseAuthService._handle_error(response)

    assert "code=unknown" in caplog.text
    assert "secret" not in caplog.text


def test_admin_duplicate_email_returns_conflict_without_logging_email(
    caplog: pytest.LogCaptureFixture,
) -> None:
    response = Response(
        422,
        json={
            "error_code": "email_exists",
            "message": "Account already exists for user@example.invalid",
        },
    )

    with caplog.at_level(
        logging.WARNING,
        logger="app.services.supabase_auth",
    ):
        with pytest.raises(HTTPException) as error:
            SupabaseAuthService._handle_error(
                response,
                admin_request=True,
            )

    assert error.value.status_code == 409
    assert "already exists" in error.value.detail
    assert "code=email_exists" in caplog.text
    assert "user@example.invalid" not in caplog.text
