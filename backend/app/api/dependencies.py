
from typing import Annotated
from uuid import UUID

from fastapi import Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user_id
from app.db.database import get_db
from app.models.user import User, UserRole
from app.services.user_service import user_service


# ==========================================
# Database Session Dependency
# ==========================================

DatabaseSession = Annotated[
    AsyncSession,
    Depends(get_db),
]


# ==========================================
# Get Current Active User
# ==========================================

async def get_current_active_user(
    db: DatabaseSession,
    user_id: UUID = Depends(get_current_user_id),
) -> User:

    return await user_service.get_active_user(
        db=db,
        user_id=user_id,
    )


# ==========================================
# Current User Dependency
# ==========================================

CurrentUser = Annotated[
    User,
    Depends(get_current_active_user),
]


# ==========================================
# Role-Based Access Control
# ==========================================

def require_roles(*allowed_roles: UserRole):

    allowed_role_values = {
        role.value for role in allowed_roles
    }

    async def role_checker(
        current_user: CurrentUser,
    ) -> User:

        # Validate user role
        if current_user.role not in allowed_role_values:

            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=(
                    "You do not have permission "
                    "to access this resource."
                ),
            )

        return current_user

    return role_checker


# ==========================================
# Mentor Dependency
# ==========================================

require_mentor = require_roles(
    UserRole.MENTOR,
)

MentorUser = Annotated[
    User,
    Depends(require_mentor),
]


# ==========================================
# Student Dependency
# ==========================================

require_student = require_roles(
    UserRole.STUDENT,
)

StudentUser = Annotated[
    User,
    Depends(require_student),
]


# ==========================================
# Mentor or Student Dependency
# ==========================================

require_mentor_or_student = require_roles(
    UserRole.MENTOR,
    UserRole.STUDENT,
)

AuthenticatedUser = Annotated[
    User,
    Depends(require_mentor_or_student),
]
