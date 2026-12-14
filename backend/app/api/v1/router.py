
from fastapi import APIRouter

from app.api.v1 import health

from app.api.v1.endpoints import (
    auth,
    user,
    mentor,
    student,
    availability,
    session,
    collaboration,
    chat,
)

from app.websocket.router import (
    router as websocket_router,
)


# ==========================================
# Main API Router
# ==========================================

api_router = APIRouter()


# ==========================================
# Health Check Routes
# ==========================================

api_router.include_router(health.router)


# ==========================================
# Authentication Routes
# ==========================================

api_router.include_router(auth.router)


# ==========================================
# User Management Routes
# ==========================================

api_router.include_router(user.router)


# ==========================================
# Mentor Profile Routes
# ==========================================

api_router.include_router(mentor.router)


# ==========================================
# Student Profile Routes
# ==========================================

api_router.include_router(student.router)


# ==========================================
# Mentor Availability Routes
# ==========================================

api_router.include_router(availability.router)


# ==========================================
# Session Management Routes
# ==========================================

api_router.include_router(session.router)


# ==========================================
# Collaborative Code Editor Routes
# ==========================================

api_router.include_router(collaboration.router)


# ==========================================
# Real-Time Chat Routes
# ==========================================

api_router.include_router(chat.router)


# ==========================================
# WebSocket Communication Routes
# ==========================================

api_router.include_router(websocket_router)