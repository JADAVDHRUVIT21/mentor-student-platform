# Mentor Student Platform

A real-time 1-on-1 mentorship platform
for collaborative coding and communication.

## Core Features

- Mentor and student authentication
- Role-based authorization
- Session scheduling and management
- Real-time collaborative code editor
- Python and JavaScript language support
- Session-based messaging
- WebRTC video conferencing

## Backend Technology Stack

- Python 3.12
- FastAPI
- PostgreSQL
- Supabase
- SQLAlchemy Async
- Alembic
- Pytest

## Backend Setup

```powershell
cd backend

py -3.12 -m venv .venv

.\.venv\Scripts\Activate.ps1

pip install -r requirements-dev.txt

Copy-Item .env.example .env
```

Configure the database credentials in `.env`.

## Database Migrations

```powershell
alembic upgrade head
```

## Run Backend

```powershell
uvicorn app.main:app --reload
```

## API Documentation

- Swagger: http://127.0.0.1:8000/docs
- ReDoc: http://127.0.0.1:8000/redoc

## Testing

```powershell
pytest
```

## Code Quality

```powershell
ruff check .
ruff format .
```

## Development Status

Phase 1: Backend Foundation

Frontend development will begin after
the backend implementation and testing.