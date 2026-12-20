# Mentor Student Platform

A real-time 1-on-1 mentorship platform for collaborative coding and communication.

## Features

- Mentor and student authentication, profiles, discovery, availability, and session booking
- Role- and session-authorized workspaces with waiting room, participant presence, and session chat
- Live Yjs/Monaco code collaboration, read-only snapshots, and source downloads
- One-to-one WebRTC audio/video calling over the authenticated session WebSocket
- Responsive light/dark interface for desktop, tablet, and mobile

## Frontend

Requirements: Node.js and npm. From PowerShell:

```powershell
Set-Location D:\mentor-student-platform\frontend
npm ci
Copy-Item .env.example .env
npm run dev
```

Set `VITE_BACKEND_URL`, `VITE_API_BASE_URL`, and `VITE_WS_BASE_URL` in the local frontend environment file to match the backend. The WebSocket URL must use `wss://` when deployed over HTTPS. Do not put backend secrets in `VITE_*` variables; Vite exposes them to browsers.

Available checks:

```powershell
npx tsc -b --force
npx vitest run
npm run lint
npm run build
```

See [frontend/README.md](./frontend/README.md) for the application scripts and browser configuration.

## Backend

Requirements: Python 3.12 and a configured database/auth provider. From PowerShell:

```powershell
Set-Location D:\mentor-student-platform\backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
Copy-Item .env.example .env
```

Fill in the local backend environment settings, then run migrations and start the API:

```powershell
alembic upgrade head
uvicorn app.main:app --reload
```

The API and authenticated WebSocket share the backend origin by default. Local API documentation is available at `http://127.0.0.1:8000/docs`.

WebRTC ICE settings are supplied by the backend after session authorization; signaling and media state are validated server-side. STUN is configured by default. Add TURN configuration to the backend for reliable calling across restrictive networks. Never place TURN credentials or other server secrets in frontend configuration.

Backend tests and lint:

```powershell
python -m pytest
python -m ruff check .
```

## Deployment notes

Serve the frontend over HTTPS with SPA route fallback enabled. Configure the backend URL with HTTPS and the session socket with WSS. Verify CORS/auth provider redirects, backend origins, and browser camera/microphone permissions in the target environment. Do not deploy from this repository without environment-specific review.
