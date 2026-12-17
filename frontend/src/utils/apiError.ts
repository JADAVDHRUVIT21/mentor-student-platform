
import axios from "axios";

import {
  API_ERROR_TYPES,
  API_ERROR_MESSAGES,
  BACKEND_ERROR_CODES,
  HTTP_STATUS,
  DEFAULT_API_ERROR_MESSAGE,
} from "../types/api";

import type {
  ApiErrorType,
  ApiErrorOptions,
  ApiFieldError,
  ApiFieldErrorMap,
  NormalizedApiError,
} from "../types/api";

import {
  parseValidationErrors,
} from "./apiValidation";

import {
  createFieldValidationErrors,
} from "./validationMessages";

import {
  getFormFieldErrors,
  getQueryFieldErrors,
  getPathFieldErrors,
} from "./fieldErrors";

import {
  NETWORK_ERROR_TYPES,
  classifyNetworkError,
  isCancelledRequestError,
  getNetworkErrorMessage,
} from "./networkErrors";

import {
  getRetryAfterSeconds,
} from "./retryAfter";

/* ==========================================
   Runtime Object Validation
========================================== */

function isRecord(
  value: unknown,
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

/* ==========================================
   HTTP Status Error Classification
========================================== */

function getErrorTypeFromStatus(
  status: number,
): ApiErrorType {
  switch (status) {
    case HTTP_STATUS.BAD_REQUEST:
      return API_ERROR_TYPES.BAD_REQUEST;

    case HTTP_STATUS.UNAUTHORIZED:
      return API_ERROR_TYPES.UNAUTHORIZED;

    case HTTP_STATUS.FORBIDDEN:
      return API_ERROR_TYPES.FORBIDDEN;

    case HTTP_STATUS.NOT_FOUND:
    case HTTP_STATUS.GONE:
      return API_ERROR_TYPES.NOT_FOUND;

    case HTTP_STATUS.CONFLICT:
      return API_ERROR_TYPES.CONFLICT;

    case HTTP_STATUS.UNPROCESSABLE_ENTITY:
      return API_ERROR_TYPES.VALIDATION;

    case HTTP_STATUS.TOO_MANY_REQUESTS:
      return API_ERROR_TYPES.RATE_LIMIT;

    case HTTP_STATUS.REQUEST_TIMEOUT:
      return API_ERROR_TYPES.TIMEOUT;

    case HTTP_STATUS.METHOD_NOT_ALLOWED:
    case HTTP_STATUS.PAYLOAD_TOO_LARGE:
    case HTTP_STATUS.UNSUPPORTED_MEDIA_TYPE:
      return API_ERROR_TYPES.BAD_REQUEST;

    default:
      if (status >= 500 && status <= 599) {
        return API_ERROR_TYPES.SERVER;
      }

      if (status >= 400 && status <= 499) {
        return API_ERROR_TYPES.BAD_REQUEST;
      }

      return API_ERROR_TYPES.UNKNOWN;
  }
}

/* ==========================================
   Retry Eligibility

   Indicates potentially temporary errors.

   Does not authorize automatic retries
   or automatic replay of mutation requests.

   Actual retry decisions are handled
   separately by retryPolicy.ts.
========================================== */

function isRetryableError(
  type: ApiErrorType,
  status: number | null,
): boolean {
  if (
    type === API_ERROR_TYPES.NETWORK ||
    type === API_ERROR_TYPES.TIMEOUT ||
    type === API_ERROR_TYPES.RATE_LIMIT
  ) {
    return true;
  }

  return (
    status === HTTP_STATUS.BAD_GATEWAY ||
    status === HTTP_STATUS.SERVICE_UNAVAILABLE ||
    status === HTTP_STATUS.GATEWAY_TIMEOUT
  );
}

/* ==========================================
   Safe Error Message Resolution
========================================== */

function resolveErrorMessage(
  type: ApiErrorType,
  options: ApiErrorOptions,
): string {
  if (type === API_ERROR_TYPES.UNKNOWN) {
    const fallback =
      options.fallbackMessage?.trim();

    return (
      fallback ||
      DEFAULT_API_ERROR_MESSAGE
    );
  }

  return API_ERROR_MESSAGES[type];
}

/* ==========================================
   Extract Known Backend Error Code

   Only recognized backend codes are
   retained in the normalized response.
========================================== */

function extractBackendErrorCode(
  response: unknown,
  status: number,
): string | null {
  if (!isRecord(response)) {
    return null;
  }

  if (response.success !== false) {
    return null;
  }

  if (!isRecord(response.error)) {
    return null;
  }

  const code = response.error.code;

  if (typeof code !== "string") {
    return null;
  }

  /* ========================================
     Validation Error
  ======================================== */

  if (
    code === BACKEND_ERROR_CODES.VALIDATION_ERROR &&
    status === HTTP_STATUS.UNPROCESSABLE_ENTITY
  ) {
    return code;
  }

  /* ========================================
     Internal Server Error
  ======================================== */

  if (
    code === BACKEND_ERROR_CODES.INTERNAL_SERVER_ERROR &&
    status === HTTP_STATUS.INTERNAL_SERVER_ERROR
  ) {
    return code;
  }

  /* ========================================
     General Application Error
  ======================================== */

  if (
    code === BACKEND_ERROR_CODES.APPLICATION_ERROR &&
    status >= 400 &&
    status <= 599
  ) {
    return code;
  }

  /* ========================================
     HTTP Exception Error Code
  ======================================== */

  if (
    status >= 400 &&
    status <= 599 &&
    code === `HTTP_${status}`
  ) {
    return code;
  }

  return null;
}

/* ==========================================
   Extract Normalized Validation Errors

   Supports custom backend error.details
   and standard FastAPI detail arrays.
========================================== */

function extractValidationErrors(
  response: unknown,
  status: number,
): ApiFieldError[] {
  if (
    status !== HTTP_STATUS.UNPROCESSABLE_ENTITY
  ) {
    return [];
  }

  const parsedErrors =
    parseValidationErrors(response);

  if (parsedErrors.length === 0) {
    return [];
  }

  return createFieldValidationErrors(
    parsedErrors,
  );
}

/* ==========================================
   Extract Retry-After Delay

   Supported HTTP statuses:

   429 - Too Many Requests
   503 - Service Unavailable

   Returns seconds or null.
========================================== */

function extractRetryAfter(
  status: number,
  headers: unknown,
): number | null {
  if (
    status !== HTTP_STATUS.TOO_MANY_REQUESTS &&
    status !== HTTP_STATUS.SERVICE_UNAVAILABLE
  ) {
    return null;
  }

  return getRetryAfterSeconds(
    headers,
  );
}

/* ==========================================
   Create Normalized API Error
========================================== */

function createNormalizedError(
  type: ApiErrorType,
  status: number | null,
  options: ApiErrorOptions,
): NormalizedApiError {
  return {
    type,

    message: resolveErrorMessage(
      type,
      options,
    ),

    status,

    code: null,

    fieldErrors: [],

    retryAfter: null,

    isRetryable: isRetryableError(
      type,
      status,
    ),

    isCancelled:
      type === API_ERROR_TYPES.CANCELLED,
  };
}

/* ==========================================
   Normalize HTTP Error Response
========================================== */

function normalizeHttpError(
  status: number,
  response: unknown,
  headers: unknown,
  options: ApiErrorOptions,
): NormalizedApiError {
  const type =
    getErrorTypeFromStatus(status);

  const normalizedError =
    createNormalizedError(
      type,
      status,
      options,
    );

  /* ========================================
     Extract Known Backend Error Code
  ======================================== */

  normalizedError.code =
    extractBackendErrorCode(
      response,
      status,
    );

  /* ========================================
     Extract Field-Level Validation Errors
  ======================================== */

  if (
    type === API_ERROR_TYPES.VALIDATION
  ) {
    normalizedError.fieldErrors =
      extractValidationErrors(
        response,
        status,
      );
  }

  /* ========================================
     Extract Server Retry-After Delay
  ======================================== */

  normalizedError.retryAfter =
    extractRetryAfter(
      status,
      headers,
    );

  return normalizedError;
}

/* ==========================================
   Normalize Transport Error

   Handles:

   - Network failures
   - Request timeouts
   - Cancelled requests
   - Axios configuration errors
   - Unknown transport errors
========================================== */

function normalizeTransportError(
  error: unknown,
  options: ApiErrorOptions,
): NormalizedApiError {
  const networkType =
    classifyNetworkError(error);

  switch (networkType) {
    /* ======================================
       Cancelled Request
    ====================================== */

    case NETWORK_ERROR_TYPES.CANCELLED:
      return createNormalizedError(
        API_ERROR_TYPES.CANCELLED,
        null,
        options,
      );

    /* ======================================
       Request Timeout
    ====================================== */

    case NETWORK_ERROR_TYPES.TIMEOUT: {
      const normalizedError =
        createNormalizedError(
          API_ERROR_TYPES.TIMEOUT,
          null,
          options,
        );

      normalizedError.message =
        getNetworkErrorMessage(error);

      return normalizedError;
    }

    /* ======================================
       Network Connection Failure
    ====================================== */

    case NETWORK_ERROR_TYPES.NETWORK: {
      const normalizedError =
        createNormalizedError(
          API_ERROR_TYPES.NETWORK,
          null,
          options,
        );

      normalizedError.message =
        getNetworkErrorMessage(error);

      return normalizedError;
    }

    /* ======================================
       Axios Configuration Error

       Never expose configuration internals.
       Configuration errors are not retryable.
    ====================================== */

    case NETWORK_ERROR_TYPES.CONFIGURATION: {
      const normalizedError =
        createNormalizedError(
          API_ERROR_TYPES.UNKNOWN,
          null,
          options,
        );

      normalizedError.message =
        getNetworkErrorMessage(error);

      return normalizedError;
    }

    /* ======================================
       Unknown Transport Error
    ====================================== */

    default:
      return createNormalizedError(
        API_ERROR_TYPES.UNKNOWN,
        null,
        options,
      );
  }
}

/* ==========================================
   Normalize API Error

   Original Axios errors remain unchanged.

   Normalization is performed only when
   explicitly requested by the caller.
========================================== */

export function normalizeApiError(
  error: unknown,
  options: ApiErrorOptions = {},
): NormalizedApiError {
  /* ========================================
     Handle Cancelled Requests First
  ======================================== */

  if (isCancelledRequestError(error)) {
    return createNormalizedError(
      API_ERROR_TYPES.CANCELLED,
      null,
      options,
    );
  }

  /* ========================================
     Handle Axios HTTP Error Responses
  ======================================== */

  if (axios.isAxiosError<unknown>(error)) {
    const status =
      error.response?.status;

    if (
      typeof status === "number" &&
      Number.isInteger(status) &&
      status >= 100 &&
      status <= 599
    ) {
      return normalizeHttpError(
        status,

        error.response?.data,

        error.response?.headers,

        options,
      );
    }
  }

  /* ========================================
     Handle Transport And Unknown Errors
  ======================================== */

  return normalizeTransportError(
    error,
    options,
  );
}

/* ==========================================
   Retrieve User-Friendly Error Message
========================================== */

export function getApiErrorMessage(
  error: unknown,
  fallbackMessage?: string,
): string {
  return normalizeApiError(error, {
    ...(fallbackMessage !== undefined
      ? { fallbackMessage }
      : {}),
  }).message;
}

/* ==========================================
   Retrieve HTTP Error Status
========================================== */

export function getNormalizedErrorStatus(
  error: unknown,
): number | null {
  return normalizeApiError(error).status;
}

/* ==========================================
   Retrieve Known Backend Error Code
========================================== */

export function getBackendErrorCode(
  error: unknown,
): string | null {
  return normalizeApiError(error).code;
}

/* ==========================================
   Retrieve All Validation Errors
========================================== */

export function getApiValidationErrors(
  error: unknown,
): ApiFieldError[] {
  return normalizeApiError(error).fieldErrors;
}

/* ==========================================
   Retrieve Allowed Form Validation Errors

   Only body errors matching the explicit
   form field allowlist are returned.
========================================== */

export function getApiFormErrors(
  error: unknown,
  allowedFields: readonly string[],
): ApiFieldErrorMap {
  const normalizedError =
    normalizeApiError(error);

  return getFormFieldErrors(
    normalizedError,
    allowedFields,
  );
}

/* ==========================================
   Retrieve Query Parameter Errors
========================================== */

export function getApiQueryErrors(
  error: unknown,
): ApiFieldErrorMap {
  return getQueryFieldErrors(
    normalizeApiError(error),
  );
}

/* ==========================================
   Retrieve Path Parameter Errors
========================================== */

export function getApiPathErrors(
  error: unknown,
): ApiFieldErrorMap {
  return getPathFieldErrors(
    normalizeApiError(error),
  );
}

/* ==========================================
   Check Whether Field Errors Exist
========================================== */

export function hasApiFieldErrors(
  error: unknown,
): boolean {
  return (
    normalizeApiError(error)
      .fieldErrors.length > 0
  );
}

/* ==========================================
   Retrieve Server Retry-After Seconds
========================================== */

export function getApiRetryAfter(
  error: unknown,
): number | null {
  return normalizeApiError(error).retryAfter;
}

/* ==========================================
   Check Whether Retry-After Is Available

   Zero is a valid Retry-After value.
========================================== */

export function hasApiRetryAfter(
  error: unknown,
): boolean {
  return getApiRetryAfter(error) !== null;
}

/* ==========================================
   Check API Error Category
========================================== */

export function isApiErrorType(
  error: unknown,
  type: ApiErrorType,
): boolean {
  return normalizeApiError(error).type === type;
}

/* ==========================================
   Check Authentication Error
========================================== */

export function isAuthenticationError(
  error: unknown,
): boolean {
  return isApiErrorType(
    error,
    API_ERROR_TYPES.UNAUTHORIZED,
  );
}

/* ==========================================
   Check Permission Error
========================================== */

export function isPermissionError(
  error: unknown,
): boolean {
  return isApiErrorType(
    error,
    API_ERROR_TYPES.FORBIDDEN,
  );
}

/* ==========================================
   Check Validation Error
========================================== */

export function isValidationError(
  error: unknown,
): boolean {
  return isApiErrorType(
    error,
    API_ERROR_TYPES.VALIDATION,
  );
}

/* ==========================================
   Check Rate Limit Error
========================================== */

export function isRateLimitError(
  error: unknown,
): boolean {
  return isApiErrorType(
    error,
    API_ERROR_TYPES.RATE_LIMIT,
  );
}

/* ==========================================
   Check Network API Error
========================================== */

export function isNetworkApiError(
  error: unknown,
): boolean {
  return isApiErrorType(
    error,
    API_ERROR_TYPES.NETWORK,
  );
}

/* ==========================================
   Check Timeout API Error

   Includes HTTP 408 and transport timeouts.
========================================== */

export function isTimeoutApiError(
  error: unknown,
): boolean {
  return isApiErrorType(
    error,
    API_ERROR_TYPES.TIMEOUT,
  );
}

/* ==========================================
   Check Server API Error
========================================== */

export function isServerApiError(
  error: unknown,
): boolean {
  return isApiErrorType(
    error,
    API_ERROR_TYPES.SERVER,
  );
}

/* ==========================================
   Check Retryable API Error

   Indicates error eligibility only.

   Use retryPolicy.ts for actual retry
   decisions.
========================================== */

export function isRetryableApiError(
  error: unknown,
): boolean {
  return normalizeApiError(error).isRetryable;
}

/* ==========================================
   Check Cancelled API Error
========================================== */

export function isCancelledApiError(
  error: unknown,
): boolean {
  return normalizeApiError(error).isCancelled;
}

/* ==========================================
   Default Export
========================================== */

export default normalizeApiError;