
import env from "./env";

import {
  WS_ENDPOINTS,
} from "../api/endpoints";

/* ==========================================
   WebSocket Configuration
========================================== */

export const WEBSOCKET_CONFIG = Object.freeze({
  BASE_URL: env.WS_BASE_URL,

  /* ========================================
     Connection Configuration
  ======================================== */

  CONNECTION_TIMEOUT_MS: 10_000,

  AUTH_TIMEOUT_MS: 10_000,

  /* ========================================
     Heartbeat Configuration

     Matches the backend configuration.
  ======================================== */

  HEARTBEAT_INTERVAL_MS: 20_000,

  HEARTBEAT_TIMEOUT_MS: 45_000,

  /* ========================================
     Reconnection Configuration
  ======================================== */

  RECONNECT_INTERVAL_MS:
    env.WS_RECONNECT_INTERVAL,

  MAX_RECONNECT_ATTEMPTS:
    env.WS_MAX_RECONNECT_ATTEMPTS,

  /* ========================================
     WebSocket Close Codes
  ======================================== */

  CLOSE_CODES: Object.freeze({
    NORMAL_CLOSURE: 1000,

    GOING_AWAY: 1001,

    PROTOCOL_ERROR: 1002,

    ABNORMAL_CLOSURE: 1006,

    INTERNAL_ERROR: 1011,

    HEARTBEAT_TIMEOUT: 4411,
  }),

  /* ========================================
     Real-Time Feature Configuration
  ======================================== */

  FEATURES: Object.freeze({
    COLLABORATION:
      env.ENABLE_COLLABORATION,

    CHAT:
      env.ENABLE_CHAT,

    VIDEO_CALL:
      env.ENABLE_VIDEO_CALL,

    SCREEN_SHARE:
      env.ENABLE_SCREEN_SHARE,
  }),
});

/* ==========================================
   Session Identifier Validation
========================================== */

const SESSION_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidSessionId(
  sessionId: unknown,
): sessionId is string {
  return (
    typeof sessionId === "string" &&
    SESSION_ID_PATTERN.test(sessionId)
  );
}

/* ==========================================
   Build Session WebSocket URL

   Authentication tokens must never be
   included in the WebSocket URL.
========================================== */

export function getSessionWebSocketUrl(
  sessionId: string,
): string {
  if (!isValidSessionId(sessionId)) {
    throw new Error(
      "Invalid WebSocket session identifier.",
    );
  }

  const baseUrl = new URL(
    WEBSOCKET_CONFIG.BASE_URL,
  );

  const url = new URL(
    WS_ENDPOINTS.SESSION(sessionId),
  );

  const basePath = baseUrl.pathname.replace(
    /\/+$/,
    "",
  );

  const expectedPath =
    `${basePath}/sessions/${sessionId}`;

  if (
    url.origin !== baseUrl.origin ||
    url.pathname !== expectedPath ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      "Invalid WebSocket session endpoint.",
    );
  }

  if (
    url.protocol !== "ws:" &&
    url.protocol !== "wss:"
  ) {
    throw new Error(
      "Unsupported WebSocket protocol.",
    );
  }

  if (
    env.IS_PRODUCTION &&
    url.protocol !== "wss:"
  ) {
    throw new Error(
      "Production WebSocket connections must use WSS.",
    );
  }

  return url.toString();
}

/* ==========================================
   WebSocket Configuration Types
========================================== */

export type WebSocketConfig =
  typeof WEBSOCKET_CONFIG;

export type WebSocketCloseCode =
  (typeof WEBSOCKET_CONFIG.CLOSE_CODES)[
    keyof typeof WEBSOCKET_CONFIG.CLOSE_CODES
  ];

/* ==========================================
   Default Export
========================================== */

export default WEBSOCKET_CONFIG;    