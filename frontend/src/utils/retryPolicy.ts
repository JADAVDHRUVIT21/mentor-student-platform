
import axios from "axios";

import {
  API_ERROR_TYPES,
  HTTP_STATUS,
} from "../types/api";

import type {
  NormalizedApiError,
} from "../types/api";

import {
  normalizeApiError,
} from "./apiError";

import {
  isBrowserOffline,
} from "./networkErrors";

import {
  getRetryAfterSeconds,
  retryAfterToMilliseconds,
} from "./retryAfter";

/* ==========================================
   Default Retry Configuration
========================================== */

export const API_RETRY_CONFIG = Object.freeze({
  MAX_RETRIES: 2,

  BASE_DELAY_MS: 1000,

  MAX_BACKOFF_DELAY_MS: 30000,

  MAX_AUTOMATIC_WAIT_MS: 60000,

  BACKOFF_MULTIPLIER: 2,

  JITTER_RATIO: 0.2,

  DEFAULT_RATE_LIMIT_DELAY_MS: 30000,
});

/* ==========================================
   Retry Decision Reasons
========================================== */

export const RETRY_DECISION_REASONS = {
  ALLOWED: "allowed",

  UNSAFE_METHOD: "unsafe_method",

  UNKNOWN_METHOD: "unknown_method",

  CANCELLED: "cancelled",

  NOT_RETRYABLE: "not_retryable",

  MAX_RETRIES_REACHED: "max_retries_reached",

  BROWSER_OFFLINE: "browser_offline",

  INVALID_FAILURE_COUNT: "invalid_failure_count",

  WAIT_TOO_LONG: "wait_too_long",
} as const;

/* ==========================================
   Retry Decision Reason Type
========================================== */

export type RetryDecisionReason =
  (typeof RETRY_DECISION_REASONS)[keyof typeof RETRY_DECISION_REASONS];

/* ==========================================
   Retry Decision Interface
========================================== */

export interface ApiRetryDecision {
  shouldRetry: boolean;

  delayMs: number | null;

  reason: RetryDecisionReason;
}

/* ==========================================
   Retry Policy Options
========================================== */

export interface ApiRetryOptions {
  method?: string;

  signal?: AbortSignal;

  random?: () => number;
}

/* ==========================================
   Safe HTTP Methods
========================================== */

const SAFE_RETRY_METHODS =
  new Set<string>([
    "GET",
    "HEAD",
  ]);

/* ==========================================
   Retryable HTTP Status Codes
========================================== */

const RETRYABLE_HTTP_STATUSES =
  new Set<number>([
    HTTP_STATUS.REQUEST_TIMEOUT,

    HTTP_STATUS.TOO_MANY_REQUESTS,

    HTTP_STATUS.BAD_GATEWAY,

    HTTP_STATUS.SERVICE_UNAVAILABLE,

    HTTP_STATUS.GATEWAY_TIMEOUT,
  ]);

/* ==========================================
   Normalize HTTP Request Method
========================================== */

function normalizeRequestMethod(
  method: unknown,
): string | null {
  if (typeof method !== "string") {
    return null;
  }

  const normalized =
    method.trim().toUpperCase();

  if (!normalized) {
    return null;
  }

  return normalized;
}

/* ==========================================
   Resolve Actual HTTP Request Method

   Prefer the original Axios request method.

   If no method can be determined,
   automatic retry is denied.
========================================== */

export function getRetryRequestMethod(
  error: unknown,
  fallbackMethod?: string,
): string | null {
  if (axios.isAxiosError<unknown>(error)) {
    const method =
      normalizeRequestMethod(
        error.config?.method,
      );

    if (method !== null) {
      return method;
    }
  }

  return normalizeRequestMethod(
    fallbackMethod,
  );
}

/* ==========================================
   Check Safe HTTP Retry Method
========================================== */

export function isSafeRetryMethod(
  method: unknown,
): boolean {
  const normalized =
    normalizeRequestMethod(method);

  return (
    normalized !== null &&
    SAFE_RETRY_METHODS.has(normalized)
  );
}

/* ==========================================
   Validate Failure Count

   Zero represents the first failure,
   before any retry has been attempted.
========================================== */

function isValidFailureCount(
  failureCount: number,
): boolean {
  return (
    Number.isSafeInteger(failureCount) &&
    failureCount >= 0
  );
}

/* ==========================================
   Check Retryable Error Category
========================================== */

export function isRetryableErrorCategory(
  error: NormalizedApiError,
): boolean {
  if (
    error.isCancelled ||
    !error.isRetryable
  ) {
    return false;
  }

  if (error.status !== null) {
    return RETRYABLE_HTTP_STATUSES.has(
      error.status,
    );
  }

  return (
    error.type === API_ERROR_TYPES.NETWORK ||
    error.type === API_ERROR_TYPES.TIMEOUT
  );
}

/* ==========================================
   Create Denied Retry Decision
========================================== */

function denyRetry(
  reason: RetryDecisionReason,
): ApiRetryDecision {
  return {
    shouldRetry: false,

    delayMs: null,

    reason,
  };
}

/* ==========================================
   Calculate Exponential Backoff

   Retry 1: approximately 1000 ms
   Retry 2: approximately 2000 ms

   Jitter reduces simultaneous retry
   attempts from multiple clients.
========================================== */

export function calculateBackoffDelay(
  failureCount: number,
  random: () => number = Math.random,
): number {
  if (!isValidFailureCount(failureCount)) {
    return API_RETRY_CONFIG.BASE_DELAY_MS;
  }

  const exponent = Math.min(
    failureCount,
    30,
  );

  const exponentialDelay = Math.min(
    API_RETRY_CONFIG.BASE_DELAY_MS *
      Math.pow(
        API_RETRY_CONFIG.BACKOFF_MULTIPLIER,
        exponent,
      ),

    API_RETRY_CONFIG.MAX_BACKOFF_DELAY_MS,
  );

  const randomValue = random();

  const safeRandom =
    Number.isFinite(randomValue)
      ? Math.min(
          1,
          Math.max(0, randomValue),
        )
      : 0.5;

  const jitter =
    exponentialDelay *
    API_RETRY_CONFIG.JITTER_RATIO *
    ((safeRandom * 2) - 1);

  return Math.min(
    API_RETRY_CONFIG.MAX_BACKOFF_DELAY_MS,

    Math.max(
      0,
      Math.ceil(
        exponentialDelay + jitter,
      ),
    ),
  );
}

/* ==========================================
   Resolve Server Retry-After Delay

   Read the normalized value when available.

   Until apiError.ts integration is complete,
   Axios response headers are also supported.
========================================== */

function resolveServerRetryAfter(
  originalError: unknown,
  normalizedError: NormalizedApiError,
): number | null {
  if (
    normalizedError.status !==
      HTTP_STATUS.TOO_MANY_REQUESTS &&
    normalizedError.status !==
      HTTP_STATUS.SERVICE_UNAVAILABLE
  ) {
    return null;
  }

  if (normalizedError.retryAfter !== null) {
    return normalizedError.retryAfter;
  }

  if (
    axios.isAxiosError<unknown>(
      originalError,
    )
  ) {
    return getRetryAfterSeconds(
      originalError.response?.headers,
    );
  }

  return null;
}

/* ==========================================
   Resolve Retry Delay
========================================== */

function resolveRetryDelay(
  originalError: unknown,
  normalizedError: NormalizedApiError,
  failureCount: number,
  random: () => number,
): number | null {
  const backoffDelay =
    calculateBackoffDelay(
      failureCount,
      random,
    );

  const serverRetryAfter =
    resolveServerRetryAfter(
      originalError,
      normalizedError,
    );

  /* ========================================
     Respect Server Retry-After
  ======================================== */

  if (serverRetryAfter !== null) {
    const serverDelay =
      retryAfterToMilliseconds(
        serverRetryAfter,
      );

    if (serverDelay === null) {
      return null;
    }

    return Math.max(
      backoffDelay,
      serverDelay,
    );
  }

  /* ========================================
     Rate Limit Without Retry-After

     Use a conservative client-side delay.

     This is not a server-confirmed
     rate-limit reset time.
  ======================================== */

  if (
    normalizedError.type ===
    API_ERROR_TYPES.RATE_LIMIT
  ) {
    return Math.max(
      backoffDelay,

      API_RETRY_CONFIG
        .DEFAULT_RATE_LIMIT_DELAY_MS,
    );
  }

  return backoffDelay;
}

/* ==========================================
   Evaluate API Retry Policy
========================================== */

export function evaluateApiRetry(
  failureCount: number,
  error: unknown,
  options: ApiRetryOptions = {},
): ApiRetryDecision {
  /* ========================================
     Validate Failure Count
  ======================================== */

  if (!isValidFailureCount(failureCount)) {
    return denyRetry(
      RETRY_DECISION_REASONS
        .INVALID_FAILURE_COUNT,
    );
  }

  /* ========================================
     Normalize Original API Error
  ======================================== */

  const normalizedError =
    normalizeApiError(error);

  /* ========================================
     Reject Cancelled Requests
  ======================================== */

  if (
    normalizedError.isCancelled ||
    options.signal?.aborted ||
    (
      axios.isAxiosError<unknown>(error) &&
      (
        error.config?.signal?.aborted ||
        error.config?.cancelToken?.reason
      )
    )
  ) {
    return denyRetry(
      RETRY_DECISION_REASONS.CANCELLED,
    );
  }

  /* ========================================
     Resolve Request Method
  ======================================== */

  const method =
    getRetryRequestMethod(
      error,
      options.method,
    );

  if (method === null) {
    return denyRetry(
      RETRY_DECISION_REASONS.UNKNOWN_METHOD,
    );
  }

  /* ========================================
     Reject Unsafe HTTP Methods
  ======================================== */

  if (
    !isSafeRetryMethod(method) ||
    (
      options.method !== undefined &&
      !isSafeRetryMethod(options.method)
    )
  ) {
    return denyRetry(
      RETRY_DECISION_REASONS.UNSAFE_METHOD,
    );
  }

  /* ========================================
     Check Retry Limit
  ======================================== */

  if (
    failureCount >=
    API_RETRY_CONFIG.MAX_RETRIES
  ) {
    return denyRetry(
      RETRY_DECISION_REASONS
        .MAX_RETRIES_REACHED,
    );
  }

  /* ========================================
     Check Browser Connectivity
  ======================================== */

  if (isBrowserOffline()) {
    return denyRetry(
      RETRY_DECISION_REASONS
        .BROWSER_OFFLINE,
    );
  }

  /* ========================================
     Check Error Eligibility
  ======================================== */

  if (
    !isRetryableErrorCategory(
      normalizedError,
    )
  ) {
    return denyRetry(
      RETRY_DECISION_REASONS.NOT_RETRYABLE,
    );
  }

  /* ========================================
     Calculate Retry Delay
  ======================================== */

  const delayMs =
    resolveRetryDelay(
      error,

      normalizedError,

      failureCount,

      options.random ?? Math.random,
    );

  /* ========================================
     Reject Excessively Long Automatic Waits

     Never shorten the server-requested
     waiting period to force an early retry.
  ======================================== */

  if (
    delayMs === null ||
    !Number.isSafeInteger(delayMs) ||
    delayMs < 0 ||
    delayMs >
      API_RETRY_CONFIG.MAX_AUTOMATIC_WAIT_MS
  ) {
    return denyRetry(
      RETRY_DECISION_REASONS.WAIT_TOO_LONG,
    );
  }

  /* ========================================
     Retry Allowed
  ======================================== */

  return {
    shouldRetry: true,

    delayMs,

    reason: RETRY_DECISION_REASONS.ALLOWED,
  };
}

/* ==========================================
   Check Whether API Retry Is Allowed
========================================== */

export function shouldRetryApiRequest(
  failureCount: number,
  error: unknown,
  options: ApiRetryOptions = {},
): boolean {
  return evaluateApiRetry(
    failureCount,
    error,
    options,
  ).shouldRetry;
}

/* ==========================================
   Retrieve API Retry Delay

   Returns null when retry is not allowed.
========================================== */

export function getApiRetryDelay(
  failureCount: number,
  error: unknown,
  options: ApiRetryOptions = {},
): number | null {
  return evaluateApiRetry(
    failureCount,
    error,
    options,
  ).delayMs;
}

/* ==========================================
   Default Export
========================================== */

export default evaluateApiRetry;