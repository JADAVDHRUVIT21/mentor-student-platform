# Mentor Student Platform frontend

React, TypeScript, Vite, Tailwind CSS, and TanStack Query client for the Mentor Student Platform.

## Local development

```powershell
Set-Location D:\mentor-student-platform\frontend
npm ci
Copy-Item .env.example .env
npm run dev
```

The default environment connects to the API at `http://127.0.0.1:8000` and the session WebSocket at `ws://127.0.0.1:8000/api/v1/ws`, matching the backend's IPv4 loopback development command. Local `localhost` overrides are normalized to IPv4 during development. Set `VITE_BACKEND_URL`, `VITE_API_BASE_URL`, and `VITE_WS_BASE_URL` in `.env` when using a different local backend. Production requires HTTPS and WSS. Never place server credentials in frontend `VITE_*` settings.

For local development without confirmation emails, set `APP_ENV=development`, provide the development project's server-only `SUPABASE_SECRET_KEY` in `backend/.env`, and set `DEV_AUTO_CONFIRM_SIGNUP=true`. The backend creates an email-confirmed account through Supabase's admin API, then the frontend signs in and opens the selected role's dashboard. This setting is rejected outside development; never expose the secret key in frontend `VITE_*` settings. Keep production signup and email confirmation enabled.

## Validation and build

```powershell
npx tsc -b --force
npx vitest run
npm run lint
npm run build
```

The authenticated session workspace loads as a separate route chunk; Monaco and call-related code are loaded with that workspace. Use `npm run preview` after a production build to verify route fallback, editor workers, and lazy chunks in a browser.
