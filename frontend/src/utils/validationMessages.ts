
import {
  API_VALIDATION_MESSAGES,
} from "../types/api";

import type {
  ApiFieldError,
} from "../types/api";

import type {
  ParsedValidationError,
} from "./apiValidation";

/* ==========================================
   Safe Validation Message Mapping
========================================== */

const VALIDATION_MESSAGE_MAP: Readonly<
  Record<string, string>
> = Object.freeze({
  /* Required Fields */

  missing:
    API_VALIDATION_MESSAGES.REQUIRED,

  "value_error.missing":
    API_VALIDATION_MESSAGES.REQUIRED,

  /* String Validation */

  string_type:
    API_VALIDATION_MESSAGES.INVALID,

  string_unicode:
    API_VALIDATION_MESSAGES.INVALID,

  string_too_short:
    API_VALIDATION_MESSAGES.TOO_SHORT,

  string_too_long:
    API_VALIDATION_MESSAGES.TOO_LONG,

  string_pattern_mismatch:
    API_VALIDATION_MESSAGES.INVALID_FORMAT,

  "value_error.any_str.min_length":
    API_VALIDATION_MESSAGES.TOO_SHORT,

  "value_error.any_str.max_length":
    API_VALIDATION_MESSAGES.TOO_LONG,

  "value_error.str.regex":
    API_VALIDATION_MESSAGES.INVALID_FORMAT,

  /* Email Validation */

  email:
    API_VALIDATION_MESSAGES.INVALID_EMAIL,

  "value_error.email":
    API_VALIDATION_MESSAGES.INVALID_EMAIL,

  /* Integer Validation */

  int_type:
    API_VALIDATION_MESSAGES.INVALID_INTEGER,

  int_parsing:
    API_VALIDATION_MESSAGES.INVALID_INTEGER,

  int_from_float:
    API_VALIDATION_MESSAGES.INVALID_INTEGER,

  "type_error.integer":
    API_VALIDATION_MESSAGES.INVALID_INTEGER,

  /* Number Validation */

  float_type:
    API_VALIDATION_MESSAGES.INVALID_NUMBER,

  float_parsing:
    API_VALIDATION_MESSAGES.INVALID_NUMBER,

  decimal_type:
    API_VALIDATION_MESSAGES.INVALID_NUMBER,

  decimal_parsing:
    API_VALIDATION_MESSAGES.INVALID_NUMBER,

  finite_number:
    API_VALIDATION_MESSAGES.INVALID_NUMBER,

  /* Boolean Validation */

  bool_type:
    API_VALIDATION_MESSAGES.INVALID_BOOLEAN,

  bool_parsing:
    API_VALIDATION_MESSAGES.INVALID_BOOLEAN,

  /* Date Validation */

  date_type:
    API_VALIDATION_MESSAGES.INVALID_DATE,

  date_parsing:
    API_VALIDATION_MESSAGES.INVALID_DATE,

  date_from_datetime_parsing:
    API_VALIDATION_MESSAGES.INVALID_DATE,

  date_from_datetime_inexact:
    API_VALIDATION_MESSAGES.INVALID_DATE,

  date_past:
    API_VALIDATION_MESSAGES.INVALID_DATE,

  date_future:
    API_VALIDATION_MESSAGES.INVALID_DATE,

  /* DateTime Validation */

  datetime_type:
    API_VALIDATION_MESSAGES.INVALID_DATETIME,

  datetime_parsing:
    API_VALIDATION_MESSAGES.INVALID_DATETIME,

  datetime_from_date_parsing:
    API_VALIDATION_MESSAGES.INVALID_DATETIME,

  datetime_past:
    API_VALIDATION_MESSAGES.INVALID_DATETIME,

  datetime_future:
    API_VALIDATION_MESSAGES.INVALID_DATETIME,

  timezone_aware:
    API_VALIDATION_MESSAGES.INVALID_DATETIME,

  timezone_naive:
    API_VALIDATION_MESSAGES.INVALID_DATETIME,

  /* URL Validation */

  url_type:
    API_VALIDATION_MESSAGES.INVALID_URL,

  url_parsing:
    API_VALIDATION_MESSAGES.INVALID_URL,

  url_scheme:
    API_VALIDATION_MESSAGES.INVALID_URL,

  url_syntax_violation:
    API_VALIDATION_MESSAGES.INVALID_URL,

  url_too_long:
    API_VALIDATION_MESSAGES.TOO_LONG,

  /* UUID Validation */

  uuid_type:
    API_VALIDATION_MESSAGES.INVALID_UUID,

  uuid_parsing:
    API_VALIDATION_MESSAGES.INVALID_UUID,

  uuid_version:
    API_VALIDATION_MESSAGES.INVALID_UUID,

  /* Option Validation */

  enum:
    API_VALIDATION_MESSAGES.INVALID_OPTION,

  literal_error:
    API_VALIDATION_MESSAGES.INVALID_OPTION,

  /* Range Validation */

  greater_than:
    API_VALIDATION_MESSAGES.OUT_OF_RANGE,

  greater_than_equal:
    API_VALIDATION_MESSAGES.OUT_OF_RANGE,

  less_than:
    API_VALIDATION_MESSAGES.OUT_OF_RANGE,

  less_than_equal:
    API_VALIDATION_MESSAGES.OUT_OF_RANGE,

  multiple_of:
    API_VALIDATION_MESSAGES.OUT_OF_RANGE,

  /* Collection Validation */

  too_short:
    API_VALIDATION_MESSAGES.TOO_SHORT,

  too_long:
    API_VALIDATION_MESSAGES.TOO_LONG,

  list_type:
    API_VALIDATION_MESSAGES.INVALID,

  dict_type:
    API_VALIDATION_MESSAGES.INVALID,

  tuple_type:
    API_VALIDATION_MESSAGES.INVALID,

  set_type:
    API_VALIDATION_MESSAGES.INVALID,

  /* JSON Validation */

  json_invalid:
    API_VALIDATION_MESSAGES.INVALID_JSON,

  json_type:
    API_VALIDATION_MESSAGES.INVALID_JSON,

  /* General Validation */

  extra_forbidden:
    "This field is not supported.",

  missing_argument:
    API_VALIDATION_MESSAGES.REQUIRED,

  value_error:
    API_VALIDATION_MESSAGES.INVALID,

  assertion_error:
    API_VALIDATION_MESSAGES.INVALID,
});

/* ==========================================
   Email Field Identification
========================================== */

function isEmailField(
  field: string,
): boolean {
  const segments = field
    .toLowerCase()
    .split(".");

  const fieldName =
    segments[segments.length - 1];

  return (
    fieldName === "email" ||
    fieldName === "email_address"
  );
}

/* ==========================================
   Resolve Safe Validation Message
========================================== */

export function getValidationMessage(
  error: ParsedValidationError,
): string {
  const type = error.type
    .trim()
    .toLowerCase();

  /* ========================================
     Handle Required Fields First
  ======================================== */

  if (
    type === "missing" ||
    type === "value_error.missing"
  ) {
    return API_VALIDATION_MESSAGES.REQUIRED;
  }

  /* ========================================
     Handle Email Validation

     Pydantic EmailStr may return value_error.
  ======================================== */

  if (
    isEmailField(error.field) &&
    (
      type === "value_error" ||
      type === "email" ||
      type === "value_error.email"
    )
  ) {
    return API_VALIDATION_MESSAGES.INVALID_EMAIL;
  }

  /* ========================================
     Resolve Known Validation Error Types
  ======================================== */

  if (
    Object.prototype.hasOwnProperty.call(
      VALIDATION_MESSAGE_MAP,
      type,
    )
  ) {
    return (
      VALIDATION_MESSAGE_MAP[type] ??
      API_VALIDATION_MESSAGES.INVALID
    );
  }

  /* ========================================
     Safe Fallback

     Never display raw backend messages,
     submitted values or exception details.
  ======================================== */

  return API_VALIDATION_MESSAGES.INVALID;
}

/* ==========================================
   Normalize Individual Field Error
========================================== */

export function createFieldValidationError(
  error: ParsedValidationError,
): ApiFieldError {
  return {
    field: error.field,

    message: getValidationMessage(error),

    code: error.type,

    source: error.source,
  };
}

/* ==========================================
   Normalize All Field Validation Errors
========================================== */

export function createFieldValidationErrors(
  errors: readonly ParsedValidationError[],
): ApiFieldError[] {
  const fieldErrors: ApiFieldError[] = [];

  const seenErrors = new Set<string>();

  for (const error of errors) {
    const fieldError =
      createFieldValidationError(error);

    const key = JSON.stringify([
      fieldError.source,
      fieldError.field,
      fieldError.message,
    ]);

    if (seenErrors.has(key)) {
      continue;
    }

    seenErrors.add(key);

    fieldErrors.push(fieldError);
  }

  return fieldErrors;
}

/* ==========================================
   Default Export
========================================== */

export default getValidationMessage;