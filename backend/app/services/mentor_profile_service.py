
import logging
import math

from uuid import UUID

from fastapi import HTTPException, status

from sqlalchemy import (
    select,
    func,
    or_,
)

from sqlalchemy.exc import (
    IntegrityError,
    SQLAlchemyError,
)

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.user import User, UserRole
from app.models.mentor_profile import MentorProfile

from app.schemas.mentor_profile import (
    MentorProfileCreate,
    MentorProfileUpdate,
    MentorPublicProfileResponse,
    MentorSearchParams,
    MentorListResponse,
)


logger = logging.getLogger(__name__)


# ==========================================
# Mentor Profile Service
# ==========================================

class MentorProfileService:

    # ======================================
    # Validate Mentor Permissions
    # ======================================

    @staticmethod
    def validate_mentor(user: User) -> None:

        if not user.is_active:

            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your account is inactive.",
            )

        if user.role != UserRole.MENTOR.value:

            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only mentors can perform this action.",
            )

    # ======================================
    # Escape SQL LIKE Wildcards
    # ======================================

    @staticmethod
    def escape_search(value: str) -> str:

        return (
            value.replace("\\", "\\\\")
            .replace("%", "\\%")
            .replace("_", "\\_")
        )

    # ======================================
    # Get Mentor Profile by User ID
    # ======================================

    async def get_profile_by_user_id(
        self,
        db: AsyncSession,
        user_id: UUID,
    ) -> MentorProfile | None:

        statement = (
            select(MentorProfile)
            .options(
                selectinload(MentorProfile.user)
            )
            .where(
                MentorProfile.user_id == user_id
            )
        )

        result = await db.execute(statement)

        return result.scalar_one_or_none()

    # ======================================
    # Get Own Mentor Profile
    # ======================================

    async def get_my_profile(
        self,
        db: AsyncSession,
        current_user: User,
    ) -> MentorProfile:

        self.validate_mentor(current_user)

        profile = await self.get_profile_by_user_id(
            db=db,
            user_id=current_user.id,
        )

        if profile is None:

            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Mentor profile not found.",
            )

        return profile

    # ======================================
    # Create Mentor Profile
    # ======================================

    async def create_profile(
        self,
        db: AsyncSession,
        current_user: User,
        payload: MentorProfileCreate,
    ) -> MentorProfile:

        self.validate_mentor(current_user)

        user_id = current_user.id

        existing_profile = (
            await self.get_profile_by_user_id(
                db=db,
                user_id=user_id,
            )
        )

        if existing_profile is not None:

            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Mentor profile already exists.",
            )

        profile_data = payload.model_dump(
            mode="json",
        )

        profile = MentorProfile(
            user_id=user_id,
            **profile_data,
        )

        try:

            db.add(profile)

            await db.commit()

        except IntegrityError as exc:

            await db.rollback()

            logger.warning(
                "Mentor profile creation conflict."
            )

            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Unable to create mentor profile.",
            ) from exc

        except SQLAlchemyError as exc:

            await db.rollback()

            logger.exception(
                "Failed to create mentor profile."
            )

            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Unable to create mentor profile.",
            ) from exc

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
    # Update Mentor Profile
    # ======================================

    async def update_profile(
        self,
        db: AsyncSession,
        current_user: User,
        payload: MentorProfileUpdate,
    ) -> MentorProfile:

        self.validate_mentor(current_user)

        user_id = current_user.id

        profile = await self.get_my_profile(
            db=db,
            current_user=current_user,
        )

        update_data = payload.model_dump(
            mode="json",
            exclude_unset=True,
        )

        allowed_fields = {
            "headline",
            "specialization",
            "skills",
            "experience_years",
            "company",
            "job_title",
            "github_url",
            "linkedin_url",
            "portfolio_url",
            "is_available",
        }

        try:

            for field_name, value in update_data.items():

                if field_name in allowed_fields:

                    setattr(
                        profile,
                        field_name,
                        value,
                    )

            await db.commit()

            await db.refresh(profile)

        except IntegrityError as exc:

            await db.rollback()

            logger.warning(
                "Mentor profile update conflict."
            )

            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Unable to update mentor profile.",
            ) from exc

        except SQLAlchemyError as exc:

            await db.rollback()

            logger.exception(
                "Failed to update mentor profile."
            )

            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Unable to update mentor profile.",
            ) from exc

        updated_profile = (
            await self.get_profile_by_user_id(
                db=db,
                user_id=user_id,
            )
        )

        if updated_profile is None:

            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Mentor profile not found.",
            )

        return updated_profile

    # ======================================
    # Get Public Mentor Profile
    # ======================================

    async def get_public_profile(
        self,
        db: AsyncSession,
        mentor_id: UUID,
    ) -> MentorProfile:

        statement = (
            select(MentorProfile)
            .join(
                User,
                MentorProfile.user_id == User.id,
            )
            .options(
                selectinload(MentorProfile.user)
            )
            .where(
                MentorProfile.id == mentor_id,
                User.is_active.is_(True),
                User.role == UserRole.MENTOR.value,
            )
        )

        result = await db.execute(statement)

        profile = result.scalar_one_or_none()

        if profile is None:

            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Mentor profile not found.",
            )

        return profile

    # ======================================
    # Search and Discover Mentors
    # ======================================

    async def list_mentors(
        self,
        db: AsyncSession,
        params: MentorSearchParams,
    ) -> MentorListResponse:

        filters = [

            User.is_active.is_(True),

            User.role == UserRole.MENTOR.value,

        ]

        # ==================================
        # General Search
        # ==================================

        if params.search:

            search_value = self.escape_search(
                params.search.strip()
            )

            search_pattern = f"%{search_value}%"

            filters.append(
                or_(
                    User.full_name.ilike(
                        search_pattern,
                        escape="\\",
                    ),
                    MentorProfile.headline.ilike(
                        search_pattern,
                        escape="\\",
                    ),
                    MentorProfile.specialization.ilike(
                        search_pattern,
                        escape="\\",
                    ),
                    MentorProfile.company.ilike(
                        search_pattern,
                        escape="\\",
                    ),
                    MentorProfile.job_title.ilike(
                        search_pattern,
                        escape="\\",
                    ),
                )
            )

        # ==================================
        # Specialization Filter
        # ==================================

        if params.specialization:

            specialization = self.escape_search(
                params.specialization.strip()
            )

            filters.append(
                MentorProfile.specialization.ilike(
                    f"%{specialization}%",
                    escape="\\",
                )
            )

        # ==================================
        # Technical Skill Filter
        # ==================================

        if params.skill:

            skill = params.skill.strip().lower()

            skill_items = (
                func.unnest(MentorProfile.skills)
                .table_valued("skill_name")
                .render_derived()
                .alias("skill_items")
            )

            skill_exists = (
                select(1)
                .select_from(skill_items)
                .where(
                    func.lower(
                        skill_items.c.skill_name
                    ) == skill
                )
                .correlate(MentorProfile)
                .exists()
            )

            filters.append(skill_exists)

        # ==================================
        # Minimum Experience Filter
        # ==================================

        if params.min_experience is not None:

            filters.append(
                MentorProfile.experience_years
                >= params.min_experience
            )

        # ==================================
        # Availability Filter
        # ==================================

        if params.is_available is not None:

            filters.append(
                MentorProfile.is_available.is_(
                    params.is_available
                )
            )

        # ==================================
        # Count Matching Mentors
        # ==================================

        count_statement = (
            select(func.count(MentorProfile.id))
            .select_from(MentorProfile)
            .join(
                User,
                MentorProfile.user_id == User.id,
            )
            .where(*filters)
        )

        # ==================================
        # Pagination
        # ==================================

        offset = (
            params.page - 1
        ) * params.page_size

        statement = (
            select(MentorProfile)
            .join(
                User,
                MentorProfile.user_id == User.id,
            )
            .options(
                selectinload(MentorProfile.user)
            )
            .where(*filters)
            .order_by(
                MentorProfile.is_available.desc(),
                MentorProfile.experience_years.desc(),
                MentorProfile.created_at.desc(),
                MentorProfile.id.asc(),
            )
            .offset(offset)
            .limit(params.page_size)
        )

        try:

            count_result = await db.execute(
                count_statement
            )

            total = count_result.scalar_one()

            result = await db.execute(statement)

            profiles = result.scalars().all()

        except SQLAlchemyError as exc:

            await db.rollback()

            logger.exception(
                "Failed to retrieve mentor profiles."
            )

            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Unable to retrieve mentors.",
            ) from exc

        # ==================================
        # Calculate Pagination Metadata
        # ==================================

        total_pages = math.ceil(
            total / params.page_size
        )

        # ==================================
        # Serialize Public Mentor Profiles
        # ==================================

        items = [

            MentorPublicProfileResponse.model_validate(
                profile
            )

            for profile in profiles

        ]

        return MentorListResponse(
            items=items,
            total=total,
            page=params.page,
            page_size=params.page_size,
            total_pages=total_pages,
            has_next=params.page < total_pages,
            has_previous=params.page > 1,
        )


# ==========================================
# Service Instance
# ==========================================

mentor_profile_service = MentorProfileService()