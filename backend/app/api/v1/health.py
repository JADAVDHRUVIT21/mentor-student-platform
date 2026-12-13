from datetime import datetime, timezone

from fastapi import APIRouter, Response, status

from app.core.config import settings
from app.core.logging import get_logger
from app.db.database import (
    check_database_connection,
)
from app.schemas.health import (
    DatabaseHealthResponse,
    HealthResponse,
)

router = APIRouter(
    prefix="/health",
    tags=["Health"],
)

logger = get_logger(__name__)


@router.get(
    "",
    response_model=HealthResponse,
)
async def health_check():

    return HealthResponse(
        status="healthy",
        application=settings.APP_NAME,
        version=settings.APP_VERSION,
        environment=settings.APP_ENV,
        timestamp=datetime.now(timezone.utc),
    )


@router.get(
    "/database",
    response_model=DatabaseHealthResponse,
    responses={
        503: {
            "model": DatabaseHealthResponse,
            "description": "Database unavailable",
        }
    },
)
async def database_health_check(
    response: Response,
):

    try:
        connected = await check_database_connection()

        if connected:
            return DatabaseHealthResponse(
                status="healthy",
                database="connected",
                timestamp=datetime.now(timezone.utc),
            )

    except Exception as exc:
        logger.warning(
            "Database health check failed: %s",
            type(exc).__name__,
        )

    response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE

    return DatabaseHealthResponse(
        status="unhealthy",
        database="disconnected",
        timestamp=datetime.now(timezone.utc),
    )
