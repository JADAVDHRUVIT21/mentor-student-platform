
import pytest

from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials

from app.core.security import (
    verify_access_token,
    get_access_token,
    get_current_user_id,
)

from uuid import UUID, uuid4


# ==========================================
# 1. Reject Invalid JWT Token
# ==========================================

def test_invalid_jwt_token():

    with pytest.raises(HTTPException) as exc:

        verify_access_token("invalid-token")

    assert exc.value.status_code == 401


# ==========================================
# 2. Reject Empty JWT Token
# ==========================================

def test_empty_jwt_token():

    with pytest.raises(HTTPException) as exc:

        verify_access_token("")

    assert exc.value.status_code == 401


# ==========================================
# 3. Reject Malformed JWT Token
# ==========================================

def test_malformed_jwt_token():

    with pytest.raises(HTTPException) as exc:

        verify_access_token("invalid.header.signature")

    assert exc.value.status_code == 401


# ==========================================
# 4. Reject Missing Authorization Header
# ==========================================

@pytest.mark.asyncio
async def test_missing_authorization_header():

    with pytest.raises(HTTPException) as exc:

        await get_access_token(None)

    assert exc.value.status_code == 401


# ==========================================
# 5. Extract Bearer Access Token
# ==========================================

@pytest.mark.asyncio
async def test_extract_bearer_token():

    credentials = HTTPAuthorizationCredentials(
        scheme="Bearer",
        credentials="test-access-token",
    )

    token = await get_access_token(credentials)

    assert token == "test-access-token"


# ==========================================
# 6. Extract Authenticated User UUID
# ==========================================

@pytest.mark.asyncio
async def test_extract_current_user_id():

    user_id = uuid4()

    payload = {
        "sub": str(user_id),
        "role": "authenticated",
    }

    result = await get_current_user_id(payload)

    assert isinstance(result, UUID)
    assert result == user_id
