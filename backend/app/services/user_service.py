
import logging

from typing import Any
from uuid import UUID

from fastapi import HTTPException, status

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.dialects.postgresql import insert

from app.models.user import User, UserRole
from app.schemas.user import UserProfileUpdate


logger = logging.getLogger(__name__)


# ==========================================
# User Service
# ==========================================

class UserService:

    # ==========================================
    # Create Account Profile at Registration
    # ==========================================

    async def create_registered_user(
        self,
        db: AsyncSession,
        user_id: UUID,
        full_name: str,
        email: str,
        role: str,
    ) -> User:

        existing_user = await self.get_user_by_id(
            db=db,
            user_id=user_id,
        )

        if existing_user is not None:
            return existing_user

        user = User(
            id=user_id,
            full_name=full_name,
            email=email.strip().lower(),
            role=UserRole(role).value,
            is_active=True,
        )

        db.add(user)

        try:
            await db.commit()
        except IntegrityError:
            await db.rollback()

            existing_user = await self.get_user_by_id(
                db=db,
                user_id=user_id,
            )

            if existing_user is not None:
                return existing_user

            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Unable to create the account profile.",
            )

        return user

    # ==========================================
    # Get User by ID
    # ==========================================

    async def get_user_by_id(
        self,
        db: AsyncSession,
        user_id: UUID,
    ) -> User | None:

        return await db.get(User, user_id)

    # ==========================================
    # Get User by Email
    # ==========================================

    async def get_user_by_email(
        self,
        db: AsyncSession,
        email: str,
    ) -> User | None:

        statement = select(User).where(
            User.email == email.strip().lower()
        )

        result = await db.execute(statement)

        return result.scalar_one_or_none()

    # ==========================================
    # Synchronize Supabase User
    # ==========================================

    async def sync_user(
        self,
        db: AsyncSession,
        auth_user: dict[str, Any],
    ) -> User:

        # Validate Supabase user ID

        try:

            user_id = UUID(str(auth_user["id"]))

        except (KeyError, ValueError, TypeError):

            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid authenticated user.",
            )

        # Require verified email

        if not auth_user.get("email_confirmed_at"):

            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Please verify your email address.",
            )

        # Validate email

        raw_email = auth_user.get("email")

        if (
            not isinstance(raw_email, str)
            or not raw_email.strip()
        ):

            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Authenticated user email is missing.",
            )

        email = raw_email.strip().lower()

        if len(email) > 255:

            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid authenticated user email.",
            )

        # Extract user metadata

        metadata = auth_user.get("user_metadata") or {}

        if not isinstance(metadata, dict):

            metadata = {}

        raw_name = metadata.get("full_name")

        if isinstance(raw_name, str):

            full_name = raw_name.strip()[:120]

        else:

            full_name = ""

        if len(full_name) < 2:

            full_name = email.split("@")[0][:120]

        if len(full_name) < 2:

            full_name = "New User"

        try:

            # Check existing application profile

            user = await self.get_user_by_id(
                db=db,
                user_id=user_id,
            )

            if user is not None:

                if not user.is_active:

                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail="Your account is inactive.",
                    )

                # Synchronize verified email

                if user.email != email:

                    user.email = email

            else:

                # Create profile safely.
                # Prevent duplicate profiles during
                # simultaneous login requests.

                statement = insert(User).values(
                    id=user_id,
                    full_name=full_name,
                    email=email,
                    role=UserRole.STUDENT.value,
                    is_active=True,
                )

                statement = statement.on_conflict_do_nothing(
                    index_elements=[User.id],
                )

                await db.execute(statement)

            await db.commit()

            # Retrieve latest profile

            statement = (
                select(User)
                .where(User.id == user_id)
                .execution_options(
                    populate_existing=True
                )
            )

            result = await db.execute(statement)

            user = result.scalar_one_or_none()

            if user is None:

                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail="Unable to synchronize user profile.",
                )

            if not user.is_active:

                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Your account is inactive.",
                )

            return user

        except IntegrityError:

            await db.rollback()

            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    "User profile conflicts with "
                    "an existing account."
                ),
            )

        except SQLAlchemyError:

            await db.rollback()

            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="User profile service is unavailable.",
            )

    # ==========================================
    # Get Active User
    # ==========================================

    async def get_active_user(
        self,
        db: AsyncSession,
        user_id: UUID,
    ) -> User:

        user = await self.get_user_by_id(
            db=db,
            user_id=user_id,
        )

        if user is None:

            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User profile not found.",
            )

        if not user.is_active:

            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your account is inactive.",
            )

        return user

    # ==========================================
    # Validate Profile Permissions
    # ==========================================

    @staticmethod
    def validate_profile_access(
        current_user: User,
    ) -> None:

        if not current_user.is_active:

            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your account is inactive.",
            )

        allowed_roles = {
            UserRole.MENTOR.value,
            UserRole.STUDENT.value,
        }

        if current_user.role not in allowed_roles:

            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=(
                    "You do not have permission "
                    "to manage this profile."
                ),
            )

    # ==========================================
    # Save User Profile Changes
    # ==========================================

    async def _save_profile_changes(
        self,
        db: AsyncSession,
        user: User,
    ) -> User:

        try:

            await db.commit()

            await db.refresh(user)

            return user

        except IntegrityError as exc:

            await db.rollback()

            logger.warning(
                "User profile update conflict."
            )

            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Unable to save profile changes.",
            ) from exc

        except SQLAlchemyError as exc:

            await db.rollback()

            logger.error(
                "Failed to save user profile changes."
            )

            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="User profile service is unavailable.",
            ) from exc

    # ==========================================
    # Update Common User Profile
    # ==========================================

    async def update_profile(
        self,
        db: AsyncSession,
        current_user: User,
        payload: UserProfileUpdate,
    ) -> User:

        self.validate_profile_access(
            current_user
        )

        user_id = current_user.id

        user = await self.get_active_user(
            db=db,
            user_id=user_id,
        )

        self.validate_profile_access(user)

        # Extract only explicitly provided fields

        update_data = payload.model_dump(
            mode="json",
            exclude_unset=True,
        )

        # Prevent unauthorized field modifications

        allowed_fields = {
            "full_name",
            "bio",
        }

        for field_name, value in update_data.items():

            if field_name in allowed_fields:

                setattr(
                    user,
                    field_name,
                    value,
                )

        updated_user = await self._save_profile_changes(
            db=db,
            user=user,
        )

        logger.info(
            "User profile updated successfully."
        )

        return updated_user

    # ==========================================
    # Update User Avatar
    # ==========================================

    async def update_avatar(
        self,
        db: AsyncSession,
        current_user: User,
        avatar_url: str,
    ) -> User:

        self.validate_profile_access(
            current_user
        )

        # This URL must come from our trusted
        # Supabase Storage service, not directly
        # from an untrusted client request.

        if (
            not isinstance(avatar_url, str)
            or not avatar_url.strip()
        ):

            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid profile picture URL.",
            )

        avatar_url = avatar_url.strip()

        if (
            not avatar_url.startswith("https://")
            or len(avatar_url) > 2048
        ):

            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid profile picture URL.",
            )

        user_id = current_user.id

        user = await self.get_active_user(
            db=db,
            user_id=user_id,
        )

        self.validate_profile_access(user)

        # Save the trusted storage URL

        user.avatar_url = avatar_url

        updated_user = await self._save_profile_changes(
            db=db,
            user=user,
        )

        logger.info(
            "User profile picture updated successfully."
        )

        return updated_user

    # ==========================================
    # Remove User Avatar
    # ==========================================

    async def remove_avatar(
        self,
        db: AsyncSession,
        current_user: User,
    ) -> User:

        self.validate_profile_access(
            current_user
        )

        user_id = current_user.id

        user = await self.get_active_user(
            db=db,
            user_id=user_id,
        )

        self.validate_profile_access(user)

        # Return existing profile if no avatar exists

        if user.avatar_url is None:

            return user

        # Remove the avatar reference from database.
        # Actual storage file deletion will be
        # handled by our Supabase Storage service.

        user.avatar_url = None

        updated_user = await self._save_profile_changes(
            db=db,
            user=user,
        )

        logger.info(
            "User profile picture removed successfully."
        )

        return updated_user


# ==========================================
# Service Instance
# ==========================================

user_service = UserService()
