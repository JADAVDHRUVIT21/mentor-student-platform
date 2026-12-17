
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from app.api.v1.router import api_router

from app.core.config import settings

from app.core.exceptions import (
    register_exception_handlers,
)

from app.core.logging import (
    configure_logging,
    get_logger,
)

from app.core.rate_limiter import limiter

from app.db.database import (
    close_database_connection,
)

from app.workers.session_worker import (
    session_worker,
)

from app.websocket.manager import (
    websocket_manager,
)

from app.websocket.lifecycle import (
    websocket_room_lifecycle_service,
)

from app.collaboration.persistence import (
    collaboration_persistence_service,
)

from app.collaboration.service import (
    collaboration_service,
)

from app.collaboration.awareness import (
    collaboration_awareness_service,
)

from app.chat.typing import (
    chat_typing_service,
)


# ==========================================
# Logging Configuration
# ==========================================

configure_logging()

logger = get_logger(__name__)


# ==========================================
# Collaboration Temporary State Cleanup
# ==========================================

async def cleanup_collaboration_state() -> None:

    try:

        await collaboration_awareness_service.clear_all()

        logger.info(
            "Collaboration awareness state cleared"
        )

    finally:

        await collaboration_service.clear_cache()

        logger.info(
            "Collaboration document cache cleared"
        )


# ==========================================
# Chat Temporary State Cleanup
# ==========================================

async def cleanup_chat_state() -> None:

    await chat_typing_service.clear_all()

    logger.info(
        "Chat typing state and rate limits cleared"
    )


# ==========================================
# Temporary Application State Cleanup
# ==========================================

async def cleanup_temporary_state() -> None:

    try:

        await cleanup_chat_state()

    finally:

        await cleanup_collaboration_state()


# ==========================================
# Background Service Shutdown
# ==========================================

async def shutdown_background_services() -> None:

    try:

        # ======================================
        # Stop Collaboration Persistence Worker
        # ======================================

        await collaboration_persistence_service.stop()

        logger.info(
            "Collaboration persistence worker stopped"
        )

    finally:

        try:

            # ======================================
            # Stop WebSocket Room Lifecycle Worker
            # Includes Chat Typing Cleanup Worker
            # ======================================

            await websocket_room_lifecycle_service.stop()

            logger.info(
                "WebSocket room lifecycle worker stopped"
            )

        finally:

            try:

                # ======================================
                # Disconnect Active WebSocket Clients
                # ======================================

                await websocket_manager.shutdown()

                logger.info(
                    "WebSocket connections closed"
                )

            finally:

                try:

                    # ======================================
                    # Stop Session Reconciliation Worker
                    # ======================================

                    await session_worker.stop()

                    logger.info(
                        "Session reconciliation worker stopped"
                    )

                finally:

                    try:

                        # ======================================
                        # Clear Chat and Collaboration State
                        # ======================================

                        await cleanup_temporary_state()

                        logger.info(
                            "Temporary application state cleared"
                        )

                    finally:

                        # ======================================
                        # Close Database Connections
                        # ======================================

                        await close_database_connection()

                        logger.info(
                            "Database connections closed"
                        )


# ==========================================
# Application Lifespan
# ==========================================

@asynccontextmanager
async def lifespan(app: FastAPI):

    logger.info("=" * 50)
    logger.info("Starting Mentor Student Platform API")
    logger.info("Environment: %s", settings.APP_ENV)
    logger.info("Version: %s", settings.APP_VERSION)
    logger.info("=" * 50)

    worker_enabled = (
        settings.APP_ENV != "testing"
    )

    try:

        # ======================================
        # Initialize WebSocket Manager
        # ======================================

        await websocket_manager.start()

        logger.info(
            "WebSocket manager initialized"
        )

        # ======================================
        # Initialize Temporary Chat State
        # ======================================

        await cleanup_chat_state()

        logger.info(
            "Chat typing service initialized"
        )

        if worker_enabled:

            # ======================================
            # Start Session Reconciliation Worker
            # ======================================

            await session_worker.start()

            logger.info(
                "Session reconciliation worker initialized"
            )

            # ======================================
            # Start WebSocket Room Lifecycle Worker
            # ======================================

            await websocket_room_lifecycle_service.start()

            logger.info(
                "WebSocket room lifecycle worker initialized"
            )

            logger.info(
                "Chat typing cleanup managed by "
                "WebSocket lifecycle worker"
            )

            # ======================================
            # Start Collaboration Persistence Worker
            # ======================================

            await collaboration_persistence_service.start()

            logger.info(
                "Collaboration persistence worker initialized"
            )

        else:

            logger.info(
                "Background workers disabled "
                "in testing environment"
            )

        logger.info(
            "Application startup completed"
        )

        logger.info(
            "WebSocket endpoint: %s/ws/sessions/{session_id}",
            settings.API_V1_PREFIX,
        )

        logger.info(
            "Collaboration API: %s/sessions/{session_id}/code",
            settings.API_V1_PREFIX,
        )

        yield

    finally:

        logger.info(
            "Shutting down application"
        )

        await shutdown_background_services()

        logger.info(
            "Application shutdown completed"
        )


# ==========================================
# Application Factory
# ==========================================

def create_app() -> FastAPI:

    # ======================================
    # FastAPI Configuration
    # ======================================

    application = FastAPI(
        title=settings.APP_NAME,
        description=(
            "Backend API for a real-time "
            "1-on-1 mentor-student platform."
        ),
        version=settings.APP_VERSION,
        debug=(
            settings.DEBUG
            and not settings.is_production
        ),
        lifespan=lifespan,
        docs_url=(
            None
            if settings.is_production
            else "/docs"
        ),
        redoc_url=(
            None
            if settings.is_production
            else "/redoc"
        ),
        openapi_url=(
            None
            if settings.is_production
            else "/openapi.json"
        ),
    )

    # ======================================
    # CORS Middleware
    # ======================================

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=[
            "Retry-After",
        ],
    )

    # ======================================
    # Global Exception Handlers
    # ======================================

    register_exception_handlers(application)

    # ======================================
    # Rate Limiting Configuration
    # ======================================

    application.state.limiter = limiter

    application.add_exception_handler(
        RateLimitExceeded,
        _rate_limit_exceeded_handler,
    )

    # ======================================
    # API Router Configuration
    # ======================================

    application.include_router(
        api_router,
        prefix=settings.API_V1_PREFIX,
    )

    # ======================================
    # Root Endpoint
    # ======================================

    @application.get(
        "/",
        tags=["Root"],
    )
    async def root():

        return {
            "success": True,
            "message": (
                "Welcome to Mentor Student Platform API"
            ),
            "version": settings.APP_VERSION,
            "status": "running",
            "documentation": (
                None
                if settings.is_production
                else "/docs"
            ),
        }

    return application


# ==========================================
# Application Instance
# ==========================================

app = create_app()