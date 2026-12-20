
import logging
import re
from typing import Any

import httpx
from fastapi import HTTPException, status

from app.core.config import settings

logger = logging.getLogger(__name__)


class SupabaseAuthService:

    def __init__(self) -> None:

        self.base_url = (
            f"{settings.SUPABASE_URL.rstrip('/')}/auth/v1"
        )

        self.api_key = settings.SUPABASE_PUBLISHABLE_KEY

        self.timeout = httpx.Timeout(
            timeout=30.0,
            connect=10.0,
        )

    # ==========================================
    # Common Request Handler
    # ==========================================

    async def _request(
        self,
        method: str,
        endpoint: str,
        *,
        data: dict[str, Any] | None = None,
        params: dict[str, Any] | None = None,
        access_token: str | None = None,
        admin: bool = False,
    ) -> dict[str, Any]:

        api_key = self.api_key
        headers = {
            "Content-Type": "application/json",
            "Accept": "application/json",
        }

        if admin:
            api_key = settings.SUPABASE_SECRET_KEY.get_secret_value()
            headers["Authorization"] = f"Bearer {api_key}"
        elif access_token:
            headers["Authorization"] = (
                f"Bearer {access_token}"
            )

        headers["apikey"] = api_key

        try:

            async with httpx.AsyncClient(
                timeout=self.timeout,
            ) as client:

                response = await client.request(
                    method=method,
                    url=f"{self.base_url}/{endpoint.lstrip('/')}",
                    headers=headers,
                    json=data,
                    params=params,
                )

        except httpx.TimeoutException:

            raise HTTPException(
                status_code=status.HTTP_504_GATEWAY_TIMEOUT,
                detail="Authentication service timed out.",
            )

        except httpx.RequestError:

            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Authentication service is unavailable.",
            )

        if response.is_error:
            self._handle_error(
                response,
                admin_request=admin,
            )

        if not response.content:
            return {}

        try:
            result = response.json()

        except ValueError:

            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Invalid authentication service response.",
            )

        if not isinstance(result, dict):

            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Unexpected authentication service response.",
            )

        return result

    # ==========================================
    # Error Handler
    # ==========================================

    @staticmethod
    def _handle_error(
        response: httpx.Response,
        *,
        admin_request: bool = False,
    ) -> None:

        try:
            payload = response.json()

            if not isinstance(payload, dict):
                payload = {}

        except ValueError:
            payload = {}

        error_code = (
            payload.get("error_code")
            or payload.get("code")
            or ""
        )

        if not isinstance(error_code, str):
            error_code = ""

        status_code = response.status_code

        if admin_request and status_code < 500:
            log_code = (
                error_code
                if re.fullmatch(
                    r"[A-Za-z0-9_.-]{1,80}",
                    error_code,
                )
                else "unknown"
            )
            logger.warning(
                "Supabase Auth admin request rejected with HTTP %s "
                "(code=%s).",
                status_code,
                log_code,
            )

            if error_code in {
                "email_exists",
                "user_already_exists",
            }:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        "An account with this email already exists "
                        "in the development project."
                    ),
                )

        error_messages = {
            "invalid_credentials":
                "Invalid email or password.",

            "email_not_confirmed":
                "Please verify your email before logging in.",

            "user_already_exists":
                "Unable to register with these details.",

            "email_exists":
                "Unable to register with these details.",

            "weak_password":
                "Password does not meet security requirements.",

            "refresh_token_not_found":
                "Invalid or expired refresh token.",

            "refresh_token_already_used":
                "Refresh token is no longer valid.",

            "over_email_send_rate_limit":
                "Too many email requests. Please try again later.",

            "over_request_rate_limit":
                "Too many requests. Please try again later.",

            "same_password":
                "New password must differ from the current password.",

            "otp_expired":
                "Invalid or expired verification code. Please request a new code.",

            "otp_disabled":
                "OTP verification is currently unavailable.",

            "session_not_found":
                "Authentication session is no longer valid.",

            "session_expired":
                "Authentication session has expired.",

            "bad_jwt":
                "Invalid authentication token.",

            "reauthentication_needed":
                "Reauthentication is required to continue.",

            "reauthentication_not_valid":
                "Reauthentication verification failed.",
        }

        if status_code >= 500:
            log_code = (
                error_code
                if re.fullmatch(
                    r"[A-Za-z0-9_.-]{1,80}",
                    error_code,
                )
                else "unknown"
            )

            logger.error(
                "Supabase Auth provider returned HTTP %s "
                "(code=%s).",
                status_code,
                log_code,
            )

            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Authentication provider encountered an error.",
            )

        if status_code == 429 or error_code in {
            "over_email_send_rate_limit",
            "over_request_rate_limit",
        }:

            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many requests. Please try again later.",
            )

        message = error_messages.get(
            error_code,
            "Authentication request failed.",
        )

        if error_code in {
            "invalid_credentials",
            "refresh_token_not_found",
            "refresh_token_already_used",
            "otp_expired",
            "session_not_found",
            "session_expired",
            "bad_jwt",
        }:

            status_code = status.HTTP_401_UNAUTHORIZED

        elif error_code in {
            "email_not_confirmed",
            "otp_disabled",
            "reauthentication_needed",
            "reauthentication_not_valid",
        }:

            status_code = status.HTTP_403_FORBIDDEN

        elif status_code not in {
            400,
            401,
            403,
            409,
            422,
        }:

            status_code = status.HTTP_400_BAD_REQUEST

        raise HTTPException(
            status_code=status_code,
            detail=message,
        )

    # ==========================================
    # Register User
    # ==========================================

    async def register(
        self,
        email: str,
        password: str,
        full_name: str,
        role: str = "student",
    ) -> dict[str, Any]:

        return await self._request(
            method="POST",
            endpoint="/signup",
            data={
                "email": email,
                "password": password,
                "data": {
                    "full_name": full_name,
                    "requested_role": role,
                },
            },
        )

    async def register_development_account(
        self,
        email: str,
        password: str,
        full_name: str,
        role: str,
    ) -> dict[str, Any]:

        if (
            settings.APP_ENV != "development"
            or not settings.DEV_AUTO_CONFIRM_SIGNUP
        ):
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=(
                    "Direct account creation is only enabled "
                    "for configured development environments."
                ),
            )

        return await self._request(
            method="POST",
            endpoint="/admin/users",
            admin=True,
            data={
                "email": email,
                "password": password,
                "email_confirm": True,
                "user_metadata": {
                    "full_name": full_name,
                    "requested_role": role,
                },
            },
        )

    @staticmethod
    def signup_has_session(
        auth_result: dict[str, Any],
    ) -> bool:
        session = auth_result.get("session")

        if not isinstance(session, dict):
            session = auth_result

        access_token = session.get("access_token")
        refresh_token = session.get("refresh_token")
        user = session.get("user") or auth_result.get("user")

        return (
            isinstance(access_token, str)
            and bool(access_token)
            and isinstance(refresh_token, str)
            and bool(refresh_token)
            and isinstance(user, dict)
        )

    @staticmethod
    def signup_has_new_identity(
        auth_result: dict[str, Any],
    ) -> bool:
        user = auth_result.get("user")

        if not isinstance(user, dict):
            session = auth_result.get("session")
            user = (
                session.get("user")
                if isinstance(session, dict)
                else None
            )

        if not isinstance(user, dict):
            return False

        identities = user.get("identities")

        return (
            isinstance(identities, list)
            and bool(identities)
        ) or SupabaseAuthService.signup_has_session(
            auth_result,
        )

    # ==========================================
    # Login User
    # ==========================================

    async def login(
        self,
        email: str,
        password: str,
    ) -> dict[str, Any]:

        return await self._request(
            method="POST",
            endpoint="/token",
            params={
                "grant_type": "password",
            },
            data={
                "email": email,
                "password": password,
            },
        )

    # ==========================================
    # Refresh Access Token
    # ==========================================

    async def refresh_token(
        self,
        refresh_token: str,
    ) -> dict[str, Any]:

        return await self._request(
            method="POST",
            endpoint="/token",
            params={
                "grant_type": "refresh_token",
            },
            data={
                "refresh_token": refresh_token,
            },
        )

    # ==========================================
    # Get Authenticated User
    # ==========================================

    async def get_user(
        self,
        access_token: str,
    ) -> dict[str, Any]:

        return await self._request(
            method="GET",
            endpoint="/user",
            access_token=access_token,
        )

    # ==========================================
    # Logout User
    # ==========================================

    async def logout(
        self,
        access_token: str,
    ) -> None:

        await self._request(
            method="POST",
            endpoint="/logout",
            params={
                "scope": "local",
            },
            access_token=access_token,
        )

    # ==========================================
    # Forgot Password
    # ==========================================

    async def forgot_password(
        self,
        email: str,
        redirect_to: str,
    ) -> dict[str, Any]:

        return await self._request(
            method="POST",
            endpoint="/recover",
            params={
                "redirect_to": redirect_to,
            },
            data={
                "email": email,
            },
        )

    # ==========================================
    # Verify Password Recovery OTP
    # ==========================================

    async def verify_recovery_otp(
        self,
        email: str,
        otp: str,
    ) -> dict[str, Any]:

        result = await self._request(
            method="POST",
            endpoint="/verify",
            data={
                "email": email.strip().lower(),
                "token": otp,
                "type": "recovery",
            },
        )

        access_token = result.get("access_token")

        if (
            not isinstance(access_token, str)
            or not access_token
        ):

            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Invalid recovery session response.",
            )

        return result

    # ==========================================
    # Reset Password
    # ==========================================

    async def reset_password(
        self,
        access_token: str,
        new_password: str,
    ) -> dict[str, Any]:

        return await self._request(
            method="PUT",
            endpoint="/user",
            access_token=access_token,
            data={
                "password": new_password,
            },
        )

    # ==========================================
    # Secure Change Password
    # ==========================================

    async def change_password(
        self,
        access_token: str,
        current_password: str,
        new_password: str,
    ) -> dict[str, Any]:

        if current_password == new_password:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="New password must differ from the current password.",
            )

        return await self._request(
            method="PUT",
            endpoint="/user",
            access_token=access_token,
            data={
                "current_password": current_password,
                "password": new_password,
            },
        )

    # ==========================================
    # Resend Confirmation Email
    # ==========================================

    async def resend_confirmation(
        self,
        email: str,
    ) -> dict[str, Any]:

        return await self._request(
            method="POST",
            endpoint="/resend",
            data={
                "type": "signup",
                "email": email,
            },
        )


# ==========================================
# Service Instance
# ==========================================

supabase_auth_service = SupabaseAuthService()