
/* ==========================================
   Environment Configuration Helpers
========================================== */

function getString(
  value: unknown,
  fallback: string,
): string {
  return typeof value === "string" && value.trim()
    ? value.trim()
    : fallback;
}

function getNumber(
  value: unknown,
  fallback: number,
  minimum = 1,
): number {
  if (typeof value !== "string" || !value.trim()) {
    return fallback;
  }

  const parsed = Number(value);

  return Number.isSafeInteger(parsed) && parsed >= minimum
    ? parsed
    : fallback;
}

function getBoolean(
  value: unknown,
  fallback = false,
): boolean {
  if (typeof value !== "string") {
    return fallback;
  }

  const normalized = value.trim().toLowerCase();

  if (normalized === "true") return true;
  if (normalized === "false") return false;

  return fallback;
}

function getUrl(
  value: unknown,
  fallback: string,
  protocols: string[],
): string {
  const raw = getString(value, fallback);
  const url = new URL(raw);

  if (
    !protocols.includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error("Invalid application endpoint URL.");
  }

  if (import.meta.env.DEV && url.hostname === "localhost") {
    url.hostname = "127.0.0.1";
  }

  return url.toString().replace(/\/+$/, "");
}

/* ==========================================
   Environment Variables
========================================== */

const variables = import.meta.env;

const appEnvironment = getString(
  variables.VITE_APP_ENV,
  variables.MODE,
);

const backendUrl = getUrl(
  variables.VITE_BACKEND_URL,
  "http://127.0.0.1:8000",
  ["http:", "https:"],
);

const apiBaseUrl = getUrl(
  variables.VITE_API_BASE_URL,
  `${backendUrl}/api/v1`,
  ["http:", "https:"],
);

const defaultWebSocketUrl =
  backendUrl.replace(/^http/, "ws") + "/api/v1/ws";

const wsBaseUrl = getUrl(
  variables.VITE_WS_BASE_URL,
  defaultWebSocketUrl,
  ["ws:", "wss:"],
);

/* ==========================================
   Centralized Application Configuration
========================================== */

export const env = Object.freeze({
  APP_NAME: getString(
    variables.VITE_APP_NAME,
    "Mentor Student Platform",
  ),

  APP_VERSION: getString(
    variables.VITE_APP_VERSION,
    "1.0.0",
  ),

  APP_ENV: appEnvironment,

  IS_DEVELOPMENT: variables.DEV,

  IS_PRODUCTION: variables.PROD,

  /* Backend Configuration */

  BACKEND_URL: backendUrl,

  API_BASE_URL: apiBaseUrl,

  API_TIMEOUT: getNumber(
    variables.VITE_API_TIMEOUT,
    30000,
  ),

  /* WebSocket Configuration */

  WS_BASE_URL: wsBaseUrl,

  WS_RECONNECT_INTERVAL: getNumber(
    variables.VITE_WS_RECONNECT_INTERVAL,
    2000,
  ),

  WS_MAX_RECONNECT_ATTEMPTS: getNumber(
    variables.VITE_WS_MAX_RECONNECT_ATTEMPTS,
    5,
    0,
  ),

  /* Feature Configuration */

  ENABLE_COLLABORATION: getBoolean(
    variables.VITE_ENABLE_COLLABORATION,
    true,
  ),

  ENABLE_CHAT: getBoolean(
    variables.VITE_ENABLE_CHAT,
    true,
  ),

  ENABLE_VIDEO_CALL: getBoolean(
    variables.VITE_ENABLE_VIDEO_CALL,
    true,
  ),

  ENABLE_SCREEN_SHARE: getBoolean(
    variables.VITE_ENABLE_SCREEN_SHARE,
    true,
  ),
});

/* ==========================================
   Production Security Validation
========================================== */

if (env.IS_PRODUCTION) {
  if (
    !env.BACKEND_URL.startsWith("https://") ||
    !env.API_BASE_URL.startsWith("https://")
  ) {
    throw new Error(
      "Production backend URLs must use HTTPS.",
    );
  }

  if (!env.WS_BASE_URL.startsWith("wss://")) {
    throw new Error(
      "Production WebSocket URL must use WSS.",
    );
  }
}

/* ==========================================
   Configuration Type
========================================== */

export type EnvironmentConfig = typeof env;

export default env;
