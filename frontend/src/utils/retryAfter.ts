
import { AxiosHeaders } from "axios";

/* ==========================================
   Retry-After Header Configuration
========================================== */

export const RETRY_AFTER_HEADER =
  "retry-after";

const MAX_HEADER_LENGTH = 128;

/* ==========================================
   Supported HTTP Date Formats
========================================== */

const HTTP_DATE_PATTERNS = [
  // IMF-fixdate
  /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \d{2}:\d{2}:\d{2} GMT$/,

  // Obsolete RFC 850 format
  /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), \d{2}-(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)-\d{2} \d{2}:\d{2}:\d{2} GMT$/,

  // Obsolete asctime format
  /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (?: \d|\d{2}) \d{2}:\d{2}:\d{2} \d{4}$/,
];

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
   Validate Retry Delay

   Retry delays must be non-negative,
   finite and safe integer values.
========================================== */

function isValidRetryDelay(
  value: number,
): boolean {
  return (
    Number.isSafeInteger(value) &&
    value >= 0
  );
}

/* ==========================================
   Validate HTTP Date Format
========================================== */

function isHttpDate(
  value: string,
): boolean {
  return HTTP_DATE_PATTERNS.some(
    (pattern) => pattern.test(value),
  );
}

/* ==========================================
   Parse Retry-After Header

   Supports:

   1. Delay in seconds
   2. HTTP date
   3. Numeric header values

   Returns null for missing or invalid values.
========================================== */

export function parseRetryAfter(
  value: unknown,
  now: number = Date.now(),
): number | null {
  /* ========================================
     Validate Current Timestamp
  ======================================== */

  if (
    !Number.isFinite(now) ||
    now < 0
  ) {
    return null;
  }

  /* ========================================
     Handle Numeric Header Values
  ======================================== */

  if (typeof value === "number") {
    return isValidRetryDelay(value)
      ? value
      : null;
  }

  /* ========================================
     Validate String Header Values
  ======================================== */

  if (
    typeof value !== "string" ||
    value.length > MAX_HEADER_LENGTH
  ) {
    return null;
  }

  const headerValue = value.trim();

  if (!headerValue) {
    return null;
  }

  /* ========================================
     Parse Delay In Seconds
  ======================================== */

  if (/^\d+$/.test(headerValue)) {
    const seconds = Number(headerValue);

    return isValidRetryDelay(seconds)
      ? seconds
      : null;
  }

  /* ========================================
     Validate HTTP Date Format
  ======================================== */

  if (!isHttpDate(headerValue)) {
    return null;
  }

  /* ========================================
     Parse HTTP Date

     The obsolete asctime format does not
     explicitly include a timezone.

     HTTP dates are interpreted as UTC.
  ======================================== */

  const dateValue = headerValue.endsWith("GMT")
    ? headerValue
    : `${headerValue} GMT`;

  const retryTimestamp =
    Date.parse(dateValue);

  if (!Number.isFinite(retryTimestamp)) {
    return null;
  }

  /* ========================================
     Calculate Remaining Delay

     Round upward so that the client does
     not retry before the requested time.
  ======================================== */

  const seconds = Math.max(
    0,
    Math.ceil(
      (retryTimestamp - now) / 1000,
    ),
  );

  return isValidRetryDelay(seconds)
    ? seconds
    : null;
}

/* ==========================================
   Extract Retry-After Header Value

   Supports AxiosHeaders and plain
   response header objects.

   HTTP header names are case-insensitive.
========================================== */

export function getRetryAfterHeader(
  headers: unknown,
): unknown {
  if (headers instanceof AxiosHeaders) {
    return headers.get(
      RETRY_AFTER_HEADER,
    );
  }

  if (!isRecord(headers)) {
    return undefined;
  }

  const matchingKeys = Object.keys(
    headers,
  ).filter(
    (key) =>
      key.toLowerCase() ===
      RETRY_AFTER_HEADER,
  );

  /* ========================================
     Reject Ambiguous Duplicate Headers
  ======================================== */

  if (matchingKeys.length !== 1) {
    return undefined;
  }

  const key = matchingKeys[0];

  if (key === undefined) {
    return undefined;
  }

  return headers[key];
}

/* ==========================================
   Extract Retry Delay From Response Headers
========================================== */

export function getRetryAfterSeconds(
  headers: unknown,
  now: number = Date.now(),
): number | null {
  const value =
    getRetryAfterHeader(headers);

  return parseRetryAfter(
    value,
    now,
  );
}

/* ==========================================
   Convert Retry Delay To Milliseconds

   Returns null if conversion would exceed
   JavaScript's safe integer range.
========================================== */

export function retryAfterToMilliseconds(
  seconds: number | null,
): number | null {
  if (
    seconds === null ||
    !isValidRetryDelay(seconds)
  ) {
    return null;
  }

  const milliseconds =
    seconds * 1000;

  return Number.isSafeInteger(
    milliseconds,
  )
    ? milliseconds
    : null;
}

/* ==========================================
   Calculate Retry Availability Timestamp
========================================== */

export function getRetryAvailableAt(
  seconds: number | null,
  now: number = Date.now(),
): number | null {
  if (
    !Number.isSafeInteger(now) ||
    now < 0
  ) {
    return null;
  }

  const milliseconds =
    retryAfterToMilliseconds(seconds);

  if (milliseconds === null) {
    return null;
  }

  const availableAt =
    now + milliseconds;

  return Number.isSafeInteger(availableAt)
    ? availableAt
    : null;
}

/* ==========================================
   Calculate Remaining Retry Seconds
========================================== */

export function getRemainingRetrySeconds(
  availableAt: number | null,
  now: number = Date.now(),
): number | null {
  if (
    availableAt === null ||
    !Number.isSafeInteger(availableAt) ||
    availableAt < 0 ||
    !Number.isSafeInteger(now) ||
    now < 0
  ) {
    return null;
  }

  return Math.max(
    0,
    Math.ceil(
      (availableAt - now) / 1000,
    ),
  );
}

/* ==========================================
   Check Whether Retry Waiting Period
   Has Completed

   This only checks the waiting period.
   It does not authorize request replay.
========================================== */

export function isRetryDelayComplete(
  availableAt: number | null,
  now: number = Date.now(),
): boolean {
  const remaining =
    getRemainingRetrySeconds(
      availableAt,
      now,
    );

  return remaining === 0;
}

/* ==========================================
   Default Export
========================================== */

export default getRetryAfterSeconds;
