
from typing import Any
from uuid import UUID

import jwt

from jwt import PyJWKClient
from jwt.exceptions import (
    ExpiredSignatureError,
    InvalidTokenError,
    PyJWKClientError,
    PyJWKClientConnectionError,
)

from fastapi import Depends, HTTPException, status
from fastapi.security import (
    HTTPAuthorizationCredentials,
    HTTPBearer,
)

from starlette.concurrency import run_in_threadpool

from app.core.config import settings


# ==========================================
# Bearer Token Configuration
# ==========================================

bearer_scheme = HTTPBearer(
    auto_error=False,
    scheme_name="Supabase JWT",
    description="Enter your Supabase access token.",
)


# ==========================================
# Supabase JWKS Client
# ==========================================

jwks_client = PyJWKClient(
    uri=settings.SUPABASE_JWKS_URL,
    cache_jwk_set=True,
    lifespan=300,
    timeout=10,
)


# ==========================================
# Authentication Exception
# ==========================================

def authentication_error(
    message: str = "Invalid authentication credentials.",
) -> HTTPException:

    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=message,
        headers={
            "WWW-Authenticate": "Bearer",
        },
    )


# ==========================================
# JWT Verification
# ==========================================

def verify_access_token(
    access_token: str,
) -> dict[str, Any]:

    try:

        # Validate JWT header
        header = jwt.get_unverified_header(
            access_token,
        )

        if header.get("alg") != settings.SUPABASE_JWT_ALGORITHM:
            raise authentication_error(
                "Unsupported token signing algorithm.",
            )

        if not header.get("kid"):
            raise authentication_error(
                "Token signing key is missing.",
            )

        # Retrieve matching public signing key
        signing_key = (
            jwks_client.get_signing_key_from_jwt(
                access_token,
            )
        )

        # Verify token signature and claims
        payload = jwt.decode(
            jwt=access_token,
            key=signing_key.key,
            algorithms=[
                settings.SUPABASE_JWT_ALGORITHM,
            ],
            audience=settings.SUPABASE_JWT_AUDIENCE,
            issuer=settings.SUPABASE_JWT_ISSUER,
            options={
                "verify_signature": True,
                "verify_exp": True,
                "verify_aud": True,
                "verify_iss": True,
                "verify_iat": True,
                "verify_nbf": True,
                "require": [
                    "exp",
                    "iat",
                    "sub",
                    "aud",
                    "iss",
                ],
            },
            leeway=5,
        )

        # Verify Supabase authenticated role
        if payload.get("role") != "authenticated":
            raise authentication_error(
                "Invalid authentication role.",
            )

        # Reject anonymous Supabase users
        if payload.get("is_anonymous") is True:
            raise authentication_error(
                "Anonymous authentication is not allowed.",
            )

        # Validate user UUID
        try:
            UUID(str(payload["sub"]))

        except (ValueError, TypeError, KeyError):
            raise authentication_error(
                "Invalid user identifier.",
            )

        return payload

    except ExpiredSignatureError:

        raise authentication_error(
            "Access token has expired.",
        )

    except PyJWKClientConnectionError:

        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Token verification service is unavailable.",
        )

    except PyJWKClientError:

        raise authentication_error(
            "Unable to verify token signing key.",
        )

    except InvalidTokenError:

        raise authentication_error(
            "Invalid access token.",
        )


# ==========================================
# Extract Bearer Token
# ==========================================

async def get_access_token(
    credentials: HTTPAuthorizationCredentials | None = Depends(
        bearer_scheme,
    ),
) -> str:

    if credentials is None:
        raise authentication_error(
            "Authentication token is required.",
        )

    if credentials.scheme.lower() != "bearer":
        raise authentication_error(
            "Invalid authentication scheme.",
        )

    if not credentials.credentials:
        raise authentication_error(
            "Authentication token is required.",
        )

    return credentials.credentials


# ==========================================
# Get Verified Token Payload
# ==========================================

async def get_current_token_payload(
    access_token: str = Depends(
        get_access_token,
    ),
) -> dict[str, Any]:

    return await run_in_threadpool(
        verify_access_token,
        access_token,
    )


# ==========================================
# Get Authenticated User ID
# ==========================================

async def get_current_user_id(
    payload: dict[str, Any] = Depends(
        get_current_token_payload,
    ),
) -> UUID:

    return UUID(str(payload["sub"]))
