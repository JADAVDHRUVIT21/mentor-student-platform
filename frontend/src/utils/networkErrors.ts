
import axios from "axios";

/* ==========================================
   Network Error Categories
========================================== */

export const NETWORK_ERROR_TYPES = {
  NETWORK: "network",

  TIMEOUT: "timeout",

  CANCELLED: "cancelled",

  CONFIGURATION: "configuration",

  UNKNOWN: "unknown",
} as const;

/* ==========================================
   Network Error Type
========================================== */

export type NetworkErrorType =
  (typeof NETWORK_ERROR_TYPES)[keyof typeof NETWORK_ERROR_TYPES];

/* ==========================================
   Axios Error Codes
========================================== */

export const AXIOS_ERROR_CODES = {
  NETWORK: "ERR_NETWORK",

  CONNECTION_ABORTED: "ECONNABORTED",

  TIMED_OUT: "ETIMEDOUT",

  CANCELLED: "ERR_CANCELED",

  BAD_OPTION: "ERR_BAD_OPTION",

  BAD_OPTION_VALUE: "ERR_BAD_OPTION_VALUE",

  INVALID_URL: "ERR_INVALID_URL",

  NOT_SUPPORTED: "ERR_NOT_SUPPORT",

  DEPRECATED: "ERR_DEPRECATED",
} as const;

/* ==========================================
   Network Error Information
========================================== */

export interface NetworkErrorInfo {
  type: NetworkErrorType;

  isNetworkError: boolean;

  isTimeout: boolean;

  isCancelled: boolean;

  isConfigurationError: boolean;

  isRetryable: boolean;
}

/* ==========================================
   Axios Configuration Error Codes
========================================== */

const CONFIGURATION_ERROR_CODES =
  new Set<string>([
    AXIOS_ERROR_CODES.BAD_OPTION,

    AXIOS_ERROR_CODES.BAD_OPTION_VALUE,

    AXIOS_ERROR_CODES.INVALID_URL,

    AXIOS_ERROR_CODES.NOT_SUPPORTED,

    AXIOS_ERROR_CODES.DEPRECATED,
  ]);

/* ==========================================
   Browser Connectivity Status
========================================== */

export const BROWSER_CONNECTION_STATUS = {
  ONLINE: "online",

  OFFLINE: "offline",

  UNKNOWN: "unknown",
} as const;

/* ==========================================
   Browser Connectivity Status Type
========================================== */

export type BrowserConnectionStatus =
  (typeof BROWSER_CONNECTION_STATUS)[keyof typeof BROWSER_CONNECTION_STATUS];

/* ==========================================
   Get Browser Connectivity Status

   Browser connectivity is only a hint.

   Being online does not guarantee that
   the backend server is reachable.
========================================== */

export function getBrowserConnectionStatus():
  BrowserConnectionStatus {
  if (
    typeof navigator === "undefined" ||
    typeof navigator.onLine !== "boolean"
  ) {
    return BROWSER_CONNECTION_STATUS.UNKNOWN;
  }

  return navigator.onLine
    ? BROWSER_CONNECTION_STATUS.ONLINE
    : BROWSER_CONNECTION_STATUS.OFFLINE;
}

/* ==========================================
   Check Browser Offline Status
========================================== */

export function isBrowserOffline(): boolean {
  return (
    getBrowserConnectionStatus() ===
    BROWSER_CONNECTION_STATUS.OFFLINE
  );
}

/* ==========================================
   Check Browser Online Status
========================================== */

export function isBrowserOnline(): boolean {
  return (
    getBrowserConnectionStatus() ===
    BROWSER_CONNECTION_STATUS.ONLINE
  );
}

/* ==========================================
   Detect Cancelled Requests
========================================== */

export function isCancelledRequestError(
  error: unknown,
): boolean {
  if (axios.isCancel(error)) {
    return true;
  }

  if (axios.isAxiosError<unknown>(error)) {
    return (
      error.code ===
      AXIOS_ERROR_CODES.CANCELLED
    );
  }

  return false;
}

/* ==========================================
   Detect Request Timeout Errors

   HTTP timeout responses are handled
   separately by the API error normalizer.
========================================== */

export function isRequestTimeoutError(
  error: unknown,
): boolean {
  if (
    !axios.isAxiosError<unknown>(error) ||
    isCancelledRequestError(error) ||
    error.response
  ) {
    return false;
  }

  return (
    error.code ===
      AXIOS_ERROR_CODES.CONNECTION_ABORTED ||
    error.code ===
      AXIOS_ERROR_CODES.TIMED_OUT
  );
}

/* ==========================================
   Detect Network Connection Errors

   ERR_NETWORK can represent connectivity,
   DNS, TLS, CORS or other browser-level
   transport failures.
========================================== */

export function isNetworkConnectionError(
  error: unknown,
): boolean {
  if (
    !axios.isAxiosError<unknown>(error) ||
    isCancelledRequestError(error) ||
    error.response
  ) {
    return false;
  }

  return (
    error.code ===
    AXIOS_ERROR_CODES.NETWORK
  );
}

/* ==========================================
   Detect Axios Configuration Errors

   Configuration errors should not trigger
   automatic retry attempts.
========================================== */

export function isRequestConfigurationError(
  error: unknown,
): boolean {
  if (
    !axios.isAxiosError<unknown>(error) ||
    isCancelledRequestError(error) ||
    error.response ||
    typeof error.code !== "string"
  ) {
    return false;
  }

  return CONFIGURATION_ERROR_CODES.has(
    error.code,
  );
}

/* ==========================================
   Classify Network Error
========================================== */

export function classifyNetworkError(
  error: unknown,
): NetworkErrorType {
  if (isCancelledRequestError(error)) {
    return NETWORK_ERROR_TYPES.CANCELLED;
  }

  if (isRequestTimeoutError(error)) {
    return NETWORK_ERROR_TYPES.TIMEOUT;
  }

  if (isNetworkConnectionError(error)) {
    return NETWORK_ERROR_TYPES.NETWORK;
  }

  if (isRequestConfigurationError(error)) {
    return NETWORK_ERROR_TYPES.CONFIGURATION;
  }

  return NETWORK_ERROR_TYPES.UNKNOWN;
}

/* ==========================================
   Create Network Error Information
========================================== */

export function getNetworkErrorInfo(
  error: unknown,
): NetworkErrorInfo {
  const type =
    classifyNetworkError(error);

  return {
    type,

    isNetworkError:
      type === NETWORK_ERROR_TYPES.NETWORK,

    isTimeout:
      type === NETWORK_ERROR_TYPES.TIMEOUT,

    isCancelled:
      type === NETWORK_ERROR_TYPES.CANCELLED,

    isConfigurationError:
      type === NETWORK_ERROR_TYPES.CONFIGURATION,

    isRetryable:
      type === NETWORK_ERROR_TYPES.NETWORK ||
      type === NETWORK_ERROR_TYPES.TIMEOUT,
  };
}

/* ==========================================
   Safe Network Error Messages
========================================== */

export const NETWORK_ERROR_MESSAGES =
  Object.freeze({
    OFFLINE:
      "You appear to be offline. Please check your internet connection.",

    CONNECTION_FAILED:
      "Unable to connect to the server. Please try again.",

    TIMEOUT:
      "The request timed out. Please try again.",

    CANCELLED:
      "The request was cancelled.",

    CONFIGURATION:
      "Unable to complete the request. Please try again later.",

    UNKNOWN:
      "Something went wrong. Please try again.",
  });

/* ==========================================
   Resolve Safe Network Error Message
========================================== */

export function getNetworkErrorMessage(
  error: unknown,
): string {
  const type =
    classifyNetworkError(error);

  switch (type) {
    case NETWORK_ERROR_TYPES.NETWORK:
      return isBrowserOffline()
        ? NETWORK_ERROR_MESSAGES.OFFLINE
        : NETWORK_ERROR_MESSAGES.CONNECTION_FAILED;

    case NETWORK_ERROR_TYPES.TIMEOUT:
      return NETWORK_ERROR_MESSAGES.TIMEOUT;

    case NETWORK_ERROR_TYPES.CANCELLED:
      return NETWORK_ERROR_MESSAGES.CANCELLED;

    case NETWORK_ERROR_TYPES.CONFIGURATION:
      return NETWORK_ERROR_MESSAGES.CONFIGURATION;

    default:
      return NETWORK_ERROR_MESSAGES.UNKNOWN;
  }
}

/* ==========================================
   Check Potentially Retryable Network Error

   This indicates a potentially temporary
   transport failure.

   It does not authorize automatic replay
   of any request.
========================================== */

export function isRetryableNetworkError(
  error: unknown,
): boolean {
  return getNetworkErrorInfo(error)
    .isRetryable;
}

/* ==========================================
   Default Export
========================================== */

export default classifyNetworkError;