from uuid import UUID

from starlette.requests import Request
from app.core.rate_limiter import limiter, AuthRateLimits

from fastapi import APIRouter, Depends, HTTPException, status

from sqlalchemy.ext.asyncio import AsyncSession
from starlette.concurrency import run_in_threadpool

from app.core.config import settings

from app.core.security import (
    verify_access_token,
    get_access_token,
    get_current_token_payload,
)

from app.db.database import get_db

from app.schemas.auth import (
    RegisterRequest,
    RegisterResponse,
    LoginRequest,
    AuthResponse,
    UserResponse,
    MessageResponse,
    RefreshTokenRequest,
    ForgotPasswordRequest,
    ResetPasswordRequest,
    ChangePasswordRequest,
)

from app.services.supabase_auth import supabase_auth_service
from app.services.user_service import user_service


# ==========================================
# Authentication Router
# ==========================================

router = APIRouter(
    prefix="/auth",
    tags=["Authentication"],
)


# ==========================================
# 1. Register Student or Mentor
# ==========================================

@router.post(
    "/register",
    response_model=RegisterResponse,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Register a new student or mentor",
)
@limiter.limit(AuthRateLimits.REGISTER)
async def register(
    request: Request,
    payload_request: RegisterRequest,
) -> RegisterResponse:

    full_name = payload_request.full_name.strip()
    email = str(payload_request.email).strip().lower()

    # Validate full name
    if len(full_name) < 2:

        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Full name must contain at least 2 characters.",
        )

    # Validate password byte length
    if len(payload_request.password.encode("utf-8")) > 72:

        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Password must not exceed 72 bytes.",
        )

    # Register user with Supabase
    try:

        await supabase_auth_service.register(
            email=email,
            password=payload_request.password,
            full_name=full_name,
            role=payload_request.role.value,
        )

    except HTTPException as exc:

        if exc.detail != "Unable to register with these details.":
            raise

    # Return generic registration response
    return RegisterResponse(
        message=(
            "If registration is available for this email, "
            "you will receive a confirmation link. "
            "Please verify your email before logging in."
        ),
        email=email,
        email_confirmation_required=True,
    )


# ==========================================
# 2. Login Student or Mentor
# ==========================================

@router.post(
    "/login",
    response_model=AuthResponse,
    status_code=status.HTTP_200_OK,
    summary="Login with email and password",
)
@limiter.limit(AuthRateLimits.LOGIN)
async def login(
    request: Request,
    payload_request: LoginRequest,
    db: AsyncSession = Depends(get_db),
) -> AuthResponse:

    # Normalize email
    email = str(payload_request.email).strip().lower()

    # Validate password byte length
    if len(payload_request.password.encode("utf-8")) > 72:

        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    # Authenticate with Supabase
    auth_result = await supabase_auth_service.login(
        email=email,
        password=payload_request.password,
    )

    # Extract authentication tokens
    access_token = auth_result.get("access_token")
    refresh_token = auth_result.get("refresh_token")
    expires_in = auth_result.get("expires_in")

    # Validate authentication response
    if (
        not isinstance(access_token, str)
        or not access_token
        or not isinstance(refresh_token, str)
        or not refresh_token
        or not isinstance(expires_in, int)
        or expires_in <= 0
    ):

        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Invalid authentication provider response.",
        )

    # Verify ES256 JWT signature and claims
    payload = await run_in_threadpool(
        verify_access_token,
        access_token,
    )

    # Retrieve authenticated Supabase user
    auth_user = await supabase_auth_service.get_user(
        access_token=access_token,
    )

    # Ensure JWT belongs to authenticated user
    if str(auth_user.get("id")) != str(payload.get("sub")):

        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authenticated user identity mismatch.",
        )

    # Synchronize PostgreSQL user profile
    user = await user_service.sync_user(
        db=db,
        auth_user=auth_user,
    )

    # Return authentication tokens and user profile
    return AuthResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        token_type="bearer",
        expires_in=expires_in,
        user=UserResponse.model_validate(user),
    )


# ==========================================
# 3. Logout Student or Mentor
# ==========================================

@router.post(
    "/logout",
    response_model=MessageResponse,
    status_code=status.HTTP_200_OK,
    summary="Logout from current session",
)
@limiter.limit(AuthRateLimits.LOGOUT)
async def logout(
    request: Request,
    access_token: str = Depends(get_access_token),
    token_payload: dict = Depends(get_current_token_payload),
) -> MessageResponse:

    # JWT is verified by get_current_token_payload

    # Revoke the current Supabase session
    await supabase_auth_service.logout(
        access_token=access_token,
    )

    # Return logout response
    return MessageResponse(
        message="Logged out successfully.",
    )


# ==========================================
# 4. Refresh Authentication Token
# ==========================================

@router.post(
    "/refresh",
    response_model=AuthResponse,
    status_code=status.HTTP_200_OK,
    summary="Refresh authentication tokens",
)
@limiter.limit(AuthRateLimits.REFRESH_TOKEN)
async def refresh_token(
    request: Request,
    payload_request: RefreshTokenRequest,
    db: AsyncSession = Depends(get_db),
) -> AuthResponse:

    # Request new tokens from Supabase
    auth_result = await supabase_auth_service.refresh_token(
        refresh_token=payload_request.refresh_token,
    )

    # Extract new authentication tokens
    access_token = auth_result.get("access_token")
    refresh_token = auth_result.get("refresh_token")
    expires_in = auth_result.get("expires_in")

    # Validate authentication response
    if (
        not isinstance(access_token, str)
        or not access_token
        or not isinstance(refresh_token, str)
        or not refresh_token
        or not isinstance(expires_in, int)
        or expires_in <= 0
    ):

        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Invalid authentication provider response.",
        )

    # Verify the newly issued access token
    payload = await run_in_threadpool(
        verify_access_token,
        access_token,
    )

    # Retrieve authenticated Supabase user
    auth_user = await supabase_auth_service.get_user(
        access_token=access_token,
    )

    # Validate authenticated user identity
    if str(auth_user.get("id")) != str(payload.get("sub")):

        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authenticated user identity mismatch.",
        )

    # Synchronize PostgreSQL user profile
    user = await user_service.sync_user(
        db=db,
        auth_user=auth_user,
    )

    # Return new tokens and updated user profile
    return AuthResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        token_type="bearer",
        expires_in=expires_in,
        user=UserResponse.model_validate(user),
    )


# ==========================================
# 5. Forgot Password
# ==========================================

@router.post(
    "/forgot-password",
    response_model=MessageResponse,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Request password reset email",
)
@limiter.limit(AuthRateLimits.FORGOT_PASSWORD)
async def forgot_password(
    request: Request,
    payload_request: ForgotPasswordRequest,
) -> MessageResponse:

    # Normalize email
    email = str(payload_request.email).strip().lower()

    # Validate frontend configuration
    if not settings.CORS_ORIGINS:

        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Password recovery is not configured.",
        )

    # Build trusted frontend redirect URL
    redirect_to = (
        settings.CORS_ORIGINS[0].rstrip("/")
        + "/reset-password"
    )

    # Request password reset email from Supabase
    await supabase_auth_service.forgot_password(
        email=email,
        redirect_to=redirect_to,
    )

    # Return generic response
    return MessageResponse(
        message=(
            "If an account exists with this email, "
            "you will receive a password recovery verification code."
        ),
    )


# ==========================================
# 6. Secure OTP Password Reset
# ==========================================

@router.post(
    "/reset-password",
    response_model=MessageResponse,
    status_code=status.HTTP_200_OK,
    summary="Reset password using email recovery OTP",
)
@limiter.limit(AuthRateLimits.RESET_PASSWORD)
async def reset_password(
    request: Request,
    payload_request: ResetPasswordRequest,
) -> MessageResponse:

    email = str(payload_request.email).strip().lower()

    recovery_result = await supabase_auth_service.verify_recovery_otp(
        email=email,
        otp=payload_request.otp,
    )

    access_token = recovery_result.get("access_token")

    if not isinstance(access_token, str) or not access_token:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Invalid password recovery session.",
        )

    try:
        payload = await run_in_threadpool(
            verify_access_token,
            access_token,
        )

        auth_user = await supabase_auth_service.get_user(
            access_token=access_token,
        )

        verified_email = str(
            auth_user.get("email") or ""
        ).strip().lower()

        if (
            verified_email != email
            or str(auth_user.get("id")) != str(payload.get("sub"))
        ):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Password recovery identity mismatch.",
            )

        await supabase_auth_service.reset_password(
            access_token=access_token,
            new_password=payload_request.new_password,
        )

    finally:
        # Best-effort cleanup of the temporary recovery session.
        try:
            await supabase_auth_service.logout(
                access_token=access_token,
            )
        except HTTPException:
            pass

    return MessageResponse(
        message=(
            "Password updated successfully. "
            "Please log in with your new password."
        ),
    )


# ==========================================
# 7. Get Current Authenticated User
# ==========================================

@router.get(
    "/me",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
    summary="Get current authenticated user profile",
)
@limiter.limit(AuthRateLimits.CURRENT_USER)
async def get_current_user(
    request: Request,
    token_payload: dict = Depends(get_current_token_payload),
    db: AsyncSession = Depends(get_db),
) -> UserResponse:
    try:
        user_id = UUID(str(token_payload["sub"]))
    except (KeyError, ValueError, TypeError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authenticated user.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = await user_service.get_active_user(
        db=db,
        user_id=user_id,
    )

    return UserResponse.model_validate(user)


# ==========================================
# 8. Secure Change Password
# ==========================================

@router.post(
    "/change-password",
    response_model=MessageResponse,
    status_code=status.HTTP_200_OK,
    summary="Change password for authenticated user",
)
@limiter.limit(AuthRateLimits.CHANGE_PASSWORD)
async def change_password(
    request: Request,
    payload_request: ChangePasswordRequest,
    access_token: str = Depends(get_access_token),
    token_payload: dict = Depends(get_current_token_payload),
    db: AsyncSession = Depends(get_db),
) -> MessageResponse:

    user_id = UUID(str(token_payload["sub"]))
    await user_service.get_active_user(db=db, user_id=user_id)

    if payload_request.current_password == payload_request.new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must differ from the current password.",
        )

    await supabase_auth_service.change_password(
        access_token=access_token,
        current_password=payload_request.current_password,
        new_password=payload_request.new_password,
    )

    return MessageResponse(
        message="Password changed successfully.",
    )