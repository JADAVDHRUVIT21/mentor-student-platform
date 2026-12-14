
from types import SimpleNamespace
from uuid import uuid4
from unittest.mock import AsyncMock

import pytest

from fastapi import HTTPException

from app.api.dependencies import (
    require_mentor,
    require_student,
    require_mentor_or_student,
    get_current_active_user,
)


# ==========================================
# Test User Factory
# ==========================================

def create_test_user(role: str):

    return SimpleNamespace(
        id=uuid4(),
        full_name="Test User",
        email="test@example.com",
        role=role,
        is_active=True,
    )


# ==========================================
# 1. Mentor Can Access Mentor Resources
# ==========================================

@pytest.mark.asyncio
async def test_mentor_access_allowed():

    user = create_test_user("mentor")

    result = await require_mentor(user)

    assert result.role == "mentor"


# ==========================================
# 2. Student Cannot Access Mentor Resources
# ==========================================

@pytest.mark.asyncio
async def test_student_mentor_access_denied():

    user = create_test_user("student")

    with pytest.raises(HTTPException) as exc:

        await require_mentor(user)

    assert exc.value.status_code == 403


# ==========================================
# 3. Student Can Access Student Resources
# ==========================================

@pytest.mark.asyncio
async def test_student_access_allowed():

    user = create_test_user("student")

    result = await require_student(user)

    assert result.role == "student"


# ==========================================
# 4. Mentor Cannot Access Student Resources
# ==========================================

@pytest.mark.asyncio
async def test_mentor_student_access_denied():

    user = create_test_user("mentor")

    with pytest.raises(HTTPException) as exc:

        await require_student(user)

    assert exc.value.status_code == 403


# ==========================================
# 5. Both Roles Can Access Shared Resources
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize(
    "role",
    ["mentor", "student"],
)
async def test_shared_resource_access(role):

    user = create_test_user(role)

    result = await require_mentor_or_student(user)

    assert result.role == role


# ==========================================
# 6. Invalid Role Cannot Access Resources
# ==========================================

@pytest.mark.asyncio
async def test_invalid_role_denied():

    user = create_test_user("admin")

    with pytest.raises(HTTPException) as exc:

        await require_mentor_or_student(user)

    assert exc.value.status_code == 403


# ==========================================
# 7. Active User Dependency
# ==========================================

@pytest.mark.asyncio
async def test_active_user_dependency(monkeypatch):

    user = create_test_user("mentor")

    mock_db = AsyncMock()

    mock_get_user = AsyncMock(
        return_value=user,
    )

    monkeypatch.setattr(
        "app.api.dependencies.user_service.get_active_user",
        mock_get_user,
    )

    result = await get_current_active_user(
        db=mock_db,
        user_id=user.id,
    )

    assert result.id == user.id
    assert result.is_active is True

    mock_get_user.assert_awaited_once_with(
        db=mock_db,
        user_id=user.id,
    )


# ==========================================
# 8. Inactive User Access Denied
# ==========================================

@pytest.mark.asyncio
async def test_inactive_user_access_denied(monkeypatch):

    user_id = uuid4()

    mock_db = AsyncMock()

    mock_get_user = AsyncMock(
        side_effect=HTTPException(
            status_code=403,
            detail="User account is inactive.",
        ),
    )

    monkeypatch.setattr(
        "app.api.dependencies.user_service.get_active_user",
        mock_get_user,
    )

    with pytest.raises(HTTPException) as exc:

        await get_current_active_user(
            db=mock_db,
            user_id=user_id,
        )

    assert exc.value.status_code == 403
