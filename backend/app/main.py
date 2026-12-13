from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import api_router
from app.core.config import settings
from app.core.exceptions import (
    register_exception_handlers,
)
from app.core.logging import (
    configure_logging,
    get_logger,
)
from app.db.database import (
    close_database_connection,
)

configure_logging()

logger = get_logger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):

    logger.info("=" * 50)
    logger.info("Starting Mentor Student Platform API")
    logger.info("Environment: %s", settings.APP_ENV)
    logger.info("Version: %s", settings.APP_VERSION)
    logger.info("=" * 50)

    try:
        yield

    finally:
        logger.info("Shutting down application")

        await close_database_connection()

        logger.info("Database connections closed")


def create_app() -> FastAPI:

    application = FastAPI(
        title=settings.APP_NAME,
        description=("Backend API for a real-time 1-on-1 mentor-student platform."),
        version=settings.APP_VERSION,
        debug=(settings.DEBUG and not settings.is_production),
        lifespan=lifespan,
        docs_url=(None if settings.is_production else "/docs"),
        redoc_url=(None if settings.is_production else "/redoc"),
        openapi_url=(None if settings.is_production else "/openapi.json"),
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    register_exception_handlers(application)

    application.include_router(
        api_router,
        prefix=settings.API_V1_PREFIX,
    )

    @application.get(
        "/",
        tags=["Root"],
    )
    async def root():

        return {
            "success": True,
            "message": ("Welcome to Mentor Student Platform API"),
            "version": settings.APP_VERSION,
            "status": "running",
            "documentation": (None if settings.is_production else "/docs"),
        }

    return application


app = create_app()
