from unittest.mock import AsyncMock, Mock
from uuid import uuid4

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from app.core.config import Settings, settings
from app.models.user import User, UserRole
from app.services.supabase_auth import (
    SupabaseAuthService,
)
from app.services.user_service import UserService


def test_direct_signup_setting_requires_development_and_secret_key() -> None:
    config = {
        "DATABASE_URL": (
            "postgresql+asyncpg://user:password@localhost:5432/app"
        ),
        "SUPABASE_URL": "https://example.supabase.co",
        "SUPABASE_SECRET_KEY": "sb_secret_test",
        "DEV_AUTO_CONFIRM_SIGNUP": True,
    }

    with pytest.raises(ValidationError):
        Settings(**config, APP_ENV="production")

    with pytest.raises(ValidationError):
        Settings(
            **{
                **config,
                "SUPABASE_SECRET_KEY": "",
            },
            APP_ENV="development",
        )


def test_signup_session_is_detected_in_root_response() -> None:
    assert SupabaseAuthService.signup_has_session(
        {
            "access_token": "access-token",
            "refresh_token": "refresh-token",
            "user": {"id": str(uuid4())},
        },
    )


def test_signup_session_is_detected_in_nested_response() -> None:
    assert SupabaseAuthService.signup_has_session(
        {
            "session": {
                "access_token": "access-token",
                "refresh_token": "refresh-token",
                "user": {"id": str(uuid4())},
            },
        },
    )


def test_signup_without_session_requires_email_confirmation() -> None:
    assert not SupabaseAuthService.signup_has_session(
        {
            "user": {
                "id": str(uuid4()),
                "identities": [{"provider": "email"}],
            },
        },
    )


def test_signup_with_identity_is_not_mistaken_for_duplicate() -> None:
    assert SupabaseAuthService.signup_has_new_identity(
        {
            "user": {
                "id": str(uuid4()),
                "identities": [{"provider": "email"}],
            },
        },
    )


def test_signup_without_identity_or_session_is_not_persisted() -> None:
    assert not SupabaseAuthService.signup_has_new_identity(
        {
            "user": {
                "id": str(uuid4()),
                "identities": [],
            },
        },
    )


@pytest.mark.asyncio
async def test_development_signup_uses_confirmed_admin_creation(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "APP_ENV", "development")
    monkeypatch.setattr(
        settings,
        "DEV_AUTO_CONFIRM_SIGNUP",
        True,
    )
    service = SupabaseAuthService()
    request = AsyncMock(
        return_value={"id": str(uuid4())},
    )
    monkeypatch.setattr(service, "_request", request)

    await service.register_development_account(
        email="mentor@example.test",
        password="MentorPass123!",
        full_name="Mentor Example",
        role="mentor",
    )

    request.assert_awaited_once_with(
        method="POST",
        endpoint="/admin/users",
        admin=True,
        data={
            "email": "mentor@example.test",
            "password": "MentorPass123!",
            "email_confirm": True,
            "user_metadata": {
                "full_name": "Mentor Example",
                "requested_role": "mentor",
            },
        },
    )


@pytest.mark.asyncio
async def test_development_signup_is_rejected_outside_development(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "APP_ENV", "production")
    monkeypatch.setattr(
        settings,
        "DEV_AUTO_CONFIRM_SIGNUP",
        True,
    )
    service = SupabaseAuthService()

    with pytest.raises(HTTPException) as error:
        await service.register_development_account(
            email="mentor@example.test",
            password="MentorPass123!",
            full_name="Mentor Example",
            role="mentor",
        )

    assert error.value.status_code == 503


@pytest.mark.asyncio
async def test_registered_user_keeps_selected_mentor_role() -> None:
    db = AsyncMock()
    db.get.return_value = None
    db.add = Mock()
    service = UserService()

    user = await service.create_registered_user(
        db=db,
        user_id=uuid4(),
        full_name="Mentor Example",
        email="mentor@example.test",
        role="mentor",
    )

    db.add.assert_called_once()
    db.commit.assert_awaited_once()
    assert isinstance(user, User)
    assert user.role == UserRole.MENTOR.value
    assert user.email == "mentor@example.test"


@pytest.mark.asyncio
async def test_existing_user_role_is_not_overwritten() -> None:
    user_id = uuid4()
    existing_user = User(
        id=user_id,
        full_name="Student Example",
        email="student@example.test",
        role=UserRole.STUDENT.value,
    )
    db = AsyncMock()
    db.get.return_value = existing_user

    result = await UserService().create_registered_user(
        db=db,
        user_id=user_id,
        full_name="Mentor Example",
        email="student@example.test",
        role=UserRole.MENTOR.value,
    )

    assert result is existing_user
    db.add.assert_not_called()
    db.commit.assert_not_awaited()
