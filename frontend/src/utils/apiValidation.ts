
import {
  API_VALIDATION_SOURCES,
} from "../types/api";

import type {
  ApiValidationSource,
} from "../types/api";

/* ==========================================
   Validation Parsing Limits
========================================== */

const MAX_VALIDATION_ERRORS = 100;

const MAX_FIELD_PATH_LENGTH = 256;

const MAX_FIELD_SEGMENTS = 32;

const MAX_ERROR_TYPE_LENGTH = 100;

/* ==========================================
   Parsed Validation Error
========================================== */

export interface ParsedValidationError {
  field: string;

  source: ApiValidationSource;

  type: string;
}

/* ==========================================
   Normalized Validation Field
========================================== */

export interface NormalizedValidationField {
  field: string;

  source: ApiValidationSource;
}

/* ==========================================
   Unsafe Field Path Segments
========================================== */

const UNSAFE_FIELD_SEGMENTS = new Set([
  "__proto__",
  "prototype",
  "constructor",
]);

/* ==========================================
   Object Validation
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
   Validate Error Type
========================================== */

function normalizeErrorType(
  value: unknown,
): string {
  if (
    typeof value !== "string" ||
    value.length > MAX_ERROR_TYPE_LENGTH
  ) {
    return "unknown";
  }

  const type = value.trim();

  if (
    !type ||
    !/^[a-zA-Z0-9_.-]+$/.test(type)
  ) {
    return "unknown";
  }

  return type;
}

/* ==========================================
   Resolve Validation Source
========================================== */

function resolveValidationSource(
  value: string,
): ApiValidationSource {
  switch (value) {
    case API_VALIDATION_SOURCES.BODY:
      return API_VALIDATION_SOURCES.BODY;

    case API_VALIDATION_SOURCES.QUERY:
      return API_VALIDATION_SOURCES.QUERY;

    case API_VALIDATION_SOURCES.PATH:
      return API_VALIDATION_SOURCES.PATH;

    case API_VALIDATION_SOURCES.HEADER:
      return API_VALIDATION_SOURCES.HEADER;

    case API_VALIDATION_SOURCES.COOKIE:
      return API_VALIDATION_SOURCES.COOKIE;

    default:
      return API_VALIDATION_SOURCES.UNKNOWN;
  }
}

/* ==========================================
   Validate Field Path Segment
========================================== */

function isValidFieldSegment(
  segment: string,
): boolean {
  if (
    !segment ||
    UNSAFE_FIELD_SEGMENTS.has(segment)
  ) {
    return false;
  }

  return /^[a-zA-Z0-9_-]+$/.test(segment);
}

/* ==========================================
   Normalize Validation Field Path
========================================== */

export function normalizeValidationField(
  location: unknown,
): NormalizedValidationField | null {
  let segments: string[];

  /* ========================================
     Custom Backend Field Path

     Example: body.profile.full_name
  ======================================== */

  if (typeof location === "string") {
    if (
      !location ||
      location.length > MAX_FIELD_PATH_LENGTH
    ) {
      return null;
    }

    segments = location.split(".");
  }

  /* ========================================
     Standard FastAPI Location

     Example: ["body", "profile", "full_name"]
  ======================================== */

  else if (Array.isArray(location)) {
    if (
      location.length === 0 ||
      location.length > MAX_FIELD_SEGMENTS
    ) {
      return null;
    }

    segments = [];

    for (const segment of location) {
      if (typeof segment === "string") {
        if (
          segment.length > MAX_FIELD_PATH_LENGTH
        ) {
          return null;
        }

        segments.push(segment);

        continue;
      }

      if (
        typeof segment === "number" &&
        Number.isSafeInteger(segment) &&
        segment >= 0
      ) {
        segments.push(String(segment));

        continue;
      }

      return null;
    }
  } else {
    return null;
  }

  /* ========================================
     Validate Field Segments
  ======================================== */

  if (
    segments.length === 0 ||
    segments.length > MAX_FIELD_SEGMENTS ||
    segments.join(".").length >
      MAX_FIELD_PATH_LENGTH ||
    !segments.every(isValidFieldSegment)
  ) {
    return null;
  }

  /* ========================================
     Extract Request Location
  ======================================== */

  const source = resolveValidationSource(
    segments[0] ?? "",
  );

  if (
    source !== API_VALIDATION_SOURCES.UNKNOWN
  ) {
    segments = segments.slice(1);
  }

  /* ========================================
     Ignore Request-Level Validation Errors

     Errors without a specific field will
     use the general validation message.
  ======================================== */

  if (segments.length === 0) {
    return null;
  }

  /* ========================================
     Return Normalized Field
  ======================================== */

  return {
    field: segments.join("."),

    source,
  };
}

/* ==========================================
   Extract Custom Backend Validation Details
========================================== */

function getCustomValidationDetails(
  response: Record<string, unknown>,
): unknown[] | null {
  if (response.success !== false) {
    return null;
  }

  if (!isRecord(response.error)) {
    return null;
  }

  if (
    response.error.code !== "VALIDATION_ERROR"
  ) {
    return null;
  }

  if (!Array.isArray(response.error.details)) {
    return null;
  }

  return response.error.details;
}

/* ==========================================
   Extract Standard FastAPI Validation Details
========================================== */

function getStandardValidationDetails(
  response: Record<string, unknown>,
): unknown[] | null {
  if (!Array.isArray(response.detail)) {
    return null;
  }

  return response.detail;
}

/* ==========================================
   Parse Individual Validation Error
========================================== */

function parseValidationError(
  value: unknown,
  format: "custom" | "standard",
): ParsedValidationError | null {
  if (!isRecord(value)) {
    return null;
  }

  /* ========================================
     Normalize Field Location
  ======================================== */

  const location =
    format === "custom"
      ? value.field
      : value.loc;

  const normalizedField =
    normalizeValidationField(location);

  if (!normalizedField) {
    return null;
  }

  /* ========================================
     Validate Error Type
  ======================================== */

  const type = normalizeErrorType(
    value.type,
  );

  /* ========================================
     Return Safe Parsed Error

     Raw backend messages and input values
     are intentionally excluded.
  ======================================== */

  return {
    field: normalizedField.field,

    source: normalizedField.source,

    type,
  };
}

/* ==========================================
   Parse Backend Validation Errors
========================================== */

export function parseValidationErrors(
  response: unknown,
): ParsedValidationError[] {
  if (!isRecord(response)) {
    return [];
  }

  /* ========================================
     Resolve Supported Response Format
  ======================================== */

  const customDetails =
    getCustomValidationDetails(response);

  const standardDetails =
    customDetails === null
      ? getStandardValidationDetails(response)
      : null;

  const details =
    customDetails ?? standardDetails;

  if (!details) {
    return [];
  }

  const format =
    customDetails !== null
      ? "custom"
      : "standard";

  /* ========================================
     Parse Validation Details
  ======================================== */

  const errors: ParsedValidationError[] = [];

  const seenErrors = new Set<string>();

  for (const detail of details.slice(
    0,
    MAX_VALIDATION_ERRORS,
  )) {
    const parsed = parseValidationError(
      detail,
      format,
    );

    if (!parsed) {
      continue;
    }

    /* ======================================
       Prevent Duplicate Validation Errors
    ====================================== */

    const key = JSON.stringify([
      parsed.source,
      parsed.field,
      parsed.type,
    ]);

    if (seenErrors.has(key)) {
      continue;
    }

    seenErrors.add(key);

    errors.push(parsed);
  }

  return errors;
}

/* ==========================================
   Default Export
========================================== */

export default parseValidationErrors;