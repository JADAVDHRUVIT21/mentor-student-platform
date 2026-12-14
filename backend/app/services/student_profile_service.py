
import logging

from uuid import UUID

from fastapi import HTTPException, status

from sqlalchemy import select

from sqlalchemy.exc import (
    IntegrityError,
    SQLAlchemyError,
)

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.user import User, UserRole
from app.models.student_profile import StudentProfile

from app.schemas.student_profile import (
    StudentProfileCreate,
    StudentProfileUpdate,
)


logger = logging.getLogger(__name__)


# ==========================================
# Student Profile Service
# ==========================================

class StudentProfileService:

    # ======================================
    # Validate Student Permissions
    # ======================================

    @staticmethod
    def validate_student(user: User) -> None:

        if not user.is_active:

            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your account is inactive.",
            )

        if user.role != UserRole.STUDENT.value:

            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only students can perform this action.",
            )

    # ======================================
    # Get Student Profile by User ID
    # ======================================

    async def get_profile_by_user_id(
        self,
        db: AsyncSession,
        user_id: UUID,
    ) -> StudentProfile | None:

        statement = (
            select(StudentProfile)
            .options(
                selectinload(StudentProfile.user)
            )
            .where(
                StudentProfile.user_id == user_id
            )
            .execution_options(
                populate_existing=True
            )
        )

        try:

            result = await db.execute(statement)

            return result.scalar_one_or_none()

        except SQLAlchemyError as exc:

            await db.rollback()

            logger.error(
                "Failed to retrieve student profile."
            )

            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Unable to retrieve student profile.",
            ) from exc

    # ======================================
    # Get Own Student Profile
    # ======================================

    async def get_my_profile(
        self,
        db: AsyncSession,
        current_user: User,
    ) -> StudentProfile:

        self.validate_student(current_user)

        profile = await self.get_profile_by_user_id(
            db=db,
            user_id=current_user.id,
        )

        if profile is None:

            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Student profile not found.",
            )

        return profile

    # ======================================
    # Create Student Profile
    # ======================================

    async def create_profile(
        self,
        db: AsyncSession,
        current_user: User,
        payload: StudentProfileCreate,
    ) -> StudentProfile:

        self.validate_student(current_user)

        user_id = current_user.id

        # ==================================
        # Check Existing Profile
        # ==================================

        existing_profile = (
            await self.get_profile_by_user_id(
                db=db,
                user_id=user_id,
            )
        )

        if existing_profile is not None:

            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Student profile already exists.",
            )

        # ==================================
        # Prepare Profile Data
        # ==================================

        profile_data = payload.model_dump(
            mode="json",
        )

        profile = StudentProfile(
            user_id=user_id,
            **profile_data,
        )

        # ==================================
        # Save Student Profile
        # ==================================

        try:

            db.add(profile)

            await db.commit()

        except IntegrityError as exc:

            await db.rollback()

            logger.warning(
                "Student profile creation conflict."
            )

            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Unable to create student profile.",
            ) from exc

        except SQLAlchemyError as exc:

            await db.rollback()

            logger.error(
                "Failed to create student profile."
            )

            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Unable to create student profile.",
            ) from exc

        # ==================================
        # Retrieve Created Profile
        # ==================================

        created_profile = (
            await self.get_profile_by_user_id(
                db=db,
                user_id=user_id,
            )
        )

        if created_profile is None:

            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Unable to retrieve created profile.",
            )

        return created_profile

    # ======================================
    # Update Student Profile
    # ======================================

    async def update_profile(
        self,
        db: AsyncSession,
        current_user: User,
        payload: StudentProfileUpdate,
    ) -> StudentProfile:

        self.validate_student(current_user)

        user_id = current_user.id

        # ==================================
        # Retrieve Existing Profile
        # ==================================

        profile = await self.get_my_profile(
            db=db,
            current_user=current_user,
        )

        # ==================================
        # Extract Provided Fields Only
        # ==================================

        update_data = payload.model_dump(
            mode="json",
            exclude_unset=True,
        )

        # ==================================
        # Allowed Editable Fields
        # ==================================

        allowed_fields = {
            "education_level",
            "institution",
            "field_of_study",
            "skills",
            "learning_goals",
            "interests",
            "github_url",
            "linkedin_url",
            "portfolio_url",
        }

        # ==================================
        # Apply Profile Updates
        # ==================================

        try:

            for field_name, value in update_data.items():

                if field_name in allowed_fields:

                    setattr(
                        profile,
                        field_name,
                        value,
                    )

            await db.commit()

        except IntegrityError as exc:

            await db.rollback()

            logger.warning(
                "Student profile update conflict."
            )

            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Unable to update student profile.",
            ) from exc

        except SQLAlchemyError as exc:

            await db.rollback()

            logger.error(
                "Failed to update student profile."
            )

            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Unable to update student profile.",
            ) from exc

        # ==================================
        # Retrieve Updated Profile
        # ==================================

        updated_profile = (
            await self.get_profile_by_user_id(
                db=db,
                user_id=user_id,
            )
        )

        if updated_profile is None:

            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Student profile not found.",
            )

        return updated_profile


# ==========================================
# Service Instance
# ==========================================

student_profile_service = StudentProfileService()