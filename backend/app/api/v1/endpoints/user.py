
import logging

from typing import Annotated

from fastapi import (
    APIRouter,
    File,
    HTTPException,
    Request,
    UploadFile,
    status,
)

from sqlalchemy import select

from app.api.dependencies import (
    DatabaseSession,
    AuthenticatedUser,
)

from app.core.rate_limiter import limiter

from app.models.user import User

from app.schemas.user import (
    UserProfileUpdate,
    UserProfileResponse,
    AvatarUploadResponse,
    AvatarDeleteResponse,
)

from app.services.user_service import user_service
from app.services.storage_service import storage_service


logger = logging.getLogger(__name__)


# ==========================================
# User Router
# ==========================================

router = APIRouter(
    prefix="/users",
    tags=["Users"],
)


# ==========================================
# User API Rate Limits
# ==========================================

class UserRateLimits:

    GET_PROFILE = "60/minute"

    UPDATE_PROFILE = "20/minute"

    UPLOAD_AVATAR = "5/minute"

    DELETE_AVATAR = "5/minute"


# ==========================================
# Get Own User Profile
# ==========================================

@router.get(
    "/me",
    response_model=UserProfileResponse,
    status_code=status.HTTP_200_OK,
    summary="Get own user profile",
    description=(
        "Retrieve the authenticated user's personal "
        "information, account role and profile details."
    ),
)
@limiter.limit(UserRateLimits.GET_PROFILE)
async def get_my_user_profile(
    request: Request,
    current_user: AuthenticatedUser,
):

    return current_user


# ==========================================
# Update Own User Profile
# ==========================================

@router.patch(
    "/me",
    response_model=UserProfileResponse,
    status_code=status.HTTP_200_OK,
    summary="Update own user profile",
    description=(
        "Partially update the authenticated user's "
        "full name and biography."
    ),
)
@limiter.limit(UserRateLimits.UPDATE_PROFILE)
async def update_my_user_profile(
    request: Request,
    payload: UserProfileUpdate,
    db: DatabaseSession,
    current_user: AuthenticatedUser,
):

    updated_user = await user_service.update_profile(
        db=db,
        current_user=current_user,
        payload=payload,
    )

    return updated_user


# ==========================================
# Upload or Replace Own Profile Picture
# ==========================================

@router.post(
    "/me/avatar",
    response_model=AvatarUploadResponse,
    status_code=status.HTTP_200_OK,
    summary="Upload profile picture",
    description=(
        "Upload or replace the authenticated user's "
        "profile picture. Supports JPEG, PNG and WebP "
        "images up to 5 MB. Images are automatically "
        "validated, cropped, resized and converted "
        "to optimized WebP format."
    ),
)
@limiter.limit(UserRateLimits.UPLOAD_AVATAR)
async def upload_my_avatar(
    request: Request,
    db: DatabaseSession,
    current_user: AuthenticatedUser,
    file: Annotated[
        UploadFile,
        File(
            description=(
                "Profile picture in JPEG, PNG or WebP "
                "format. Maximum file size: 5 MB."
            ),
        ),
    ],
):

    # ======================================
    # Validate User Permissions
    # ======================================

    user_service.validate_profile_access(
        current_user
    )

    # Store user ID before database operations

    user_id = current_user.id

    # Store previous avatar for later cleanup

    previous_avatar_url = current_user.avatar_url

    # ======================================
    # Upload New Avatar to Supabase Storage
    # ======================================

    new_avatar_url = await storage_service.upload_avatar(
        user_id=user_id,
        file=file,
    )

    # ======================================
    # Update User Profile in Database
    # ======================================

    try:

        await user_service.update_avatar(
            db=db,
            current_user=current_user,
            avatar_url=new_avatar_url,
        )

    except Exception:

        # The database commit may have succeeded even
        # if a subsequent refresh or connection failed.
        # Verify the stored URL before deleting the
        # newly uploaded image.

        try:

            await db.rollback()

            statement = select(
                User.avatar_url
            ).where(
                User.id == user_id
            )

            result = await db.execute(statement)

            saved_avatar_url = (
                result.scalar_one_or_none()
            )

        except Exception:

            logger.warning(
                "Unable to verify avatar database state. "
                "New avatar retained for later reconciliation."
            )

        else:

            if saved_avatar_url != new_avatar_url:

                try:

                    await storage_service.delete_avatar(
                        user_id=user_id,
                        avatar_url=new_avatar_url,
                    )

                except Exception:

                    logger.warning(
                        "Unable to clean up newly uploaded avatar."
                    )

        raise

    # ======================================
    # Remove Previous Avatar from Storage
    # ======================================

    if (
        previous_avatar_url
        and previous_avatar_url != new_avatar_url
    ):

        try:

            await storage_service.delete_avatar(
                user_id=user_id,
                avatar_url=previous_avatar_url,
            )

        except HTTPException:

            # The new avatar has already been saved.
            # Failure to delete the old avatar should
            # not cause the successful upload to fail.

            logger.warning(
                "New avatar saved, but previous avatar "
                "cleanup could not be completed."
            )

    # ======================================
    # Return Successful Upload Response
    # ======================================

    logger.info(
        "User avatar upload completed successfully."
    )

    return AvatarUploadResponse(
        message="Profile picture uploaded successfully.",
        avatar_url=new_avatar_url,
    )


# ==========================================
# Delete Own Profile Picture
# ==========================================

@router.delete(
    "/me/avatar",
    response_model=AvatarDeleteResponse,
    status_code=status.HTTP_200_OK,
    summary="Delete profile picture",
    description=(
        "Remove the authenticated user's profile "
        "picture and clean up the associated "
        "Supabase Storage object."
    ),
)
@limiter.limit(UserRateLimits.DELETE_AVATAR)
async def delete_my_avatar(
    request: Request,
    db: DatabaseSession,
    current_user: AuthenticatedUser,
):

    # ======================================
    # Validate User Permissions
    # ======================================

    user_service.validate_profile_access(
        current_user
    )

    # Store user ID before database operations

    user_id = current_user.id

    # Store existing avatar URL

    previous_avatar_url = current_user.avatar_url

    # ======================================
    # Handle Missing Avatar
    # ======================================

    if not previous_avatar_url:

        return AvatarDeleteResponse(
            message="No profile picture to remove.",
            avatar_url=None,
        )

    # ======================================
    # Remove Avatar URL from Database
    # ======================================

    await user_service.remove_avatar(
        db=db,
        current_user=current_user,
    )

    # ======================================
    # Delete Previous Avatar from Storage
    # ======================================

    try:

        await storage_service.delete_avatar(
            user_id=user_id,
            avatar_url=previous_avatar_url,
        )

    except HTTPException:

        # The avatar URL has already been removed.
        # Storage cleanup failure should not cause
        # the successful database update to fail.

        logger.warning(
            "Avatar removed from user profile, "
            "but storage cleanup could not be completed."
        )

    # ======================================
    # Return Successful Deletion Response
    # ======================================

    logger.info(
        "User avatar removed from profile."
    )

    return AvatarDeleteResponse(
        message="Profile picture removed successfully.",
        avatar_url=None,
    )