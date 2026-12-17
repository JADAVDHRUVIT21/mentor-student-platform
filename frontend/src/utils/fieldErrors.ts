
import {
  API_VALIDATION_SOURCES,
} from "../types/api";

import type {
  ApiFieldError,
  ApiFieldErrorMap,
  ApiValidationSource,
  NormalizedApiError,
} from "../types/api";

/* ==========================================
   Field Error Grouping Options
========================================== */

export interface FieldErrorGroupingOptions {
  source?: ApiValidationSource;

  allowedFields?: readonly string[];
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
   Field Path Validation
========================================== */

function isSafeFieldPath(
  field: string,
): boolean {
  if (!field || field.length > 256) {
    return false;
  }

  const segments = field.split(".");

  if (segments.length > 32) {
    return false;
  }

  return segments.every(
    (segment) =>
      /^[a-zA-Z0-9_-]+$/.test(segment) &&
      !UNSAFE_FIELD_SEGMENTS.has(segment),
  );
}

/* ==========================================
   Filter Field Validation Errors
========================================== */

export function filterFieldErrors(
  errors: readonly ApiFieldError[],
  options: FieldErrorGroupingOptions = {},
): ApiFieldError[] {
  const allowedFields =
    options.allowedFields !== undefined
      ? new Set(options.allowedFields)
      : null;

  return errors.filter((error) => {
    if (!isSafeFieldPath(error.field)) {
      return false;
    }

    if (!error.message.trim()) {
      return false;
    }

    if (
      options.source !== undefined &&
      error.source !== options.source
    ) {
      return false;
    }

    if (
      allowedFields !== null &&
      !allowedFields.has(error.field)
    ) {
      return false;
    }

    return true;
  });
}

/* ==========================================
   Group Field Validation Errors

   A null-prototype object prevents inherited
   object properties from becoming field keys.
========================================== */

export function groupFieldErrors(
  errors: readonly ApiFieldError[],
  options: FieldErrorGroupingOptions = {},
): ApiFieldErrorMap {
  const groupedErrors =
    Object.create(null) as ApiFieldErrorMap;

  const filteredErrors =
    filterFieldErrors(errors, options);

  for (const error of filteredErrors) {
    const message = error.message.trim();

    const existingMessages =
      groupedErrors[error.field];

    if (!existingMessages) {
      groupedErrors[error.field] = [message];

      continue;
    }

    if (!existingMessages.includes(message)) {
      existingMessages.push(message);
    }
  }

  return groupedErrors;
}

/* ==========================================
   Retrieve All Messages For A Field
========================================== */

export function getFieldErrorMessages(
  errors: ApiFieldErrorMap,
  field: string,
): string[] {
  if (!isSafeFieldPath(field)) {
    return [];
  }

  if (
    !Object.prototype.hasOwnProperty.call(
      errors,
      field,
    )
  ) {
    return [];
  }

  const messages = errors[field];

  return Array.isArray(messages)
    ? [...messages]
    : [];
}

/* ==========================================
   Retrieve First Field Error Message
========================================== */

export function getFirstFieldError(
  errors: ApiFieldErrorMap,
  field: string,
): string | undefined {
  return getFieldErrorMessages(
    errors,
    field,
  )[0];
}

/* ==========================================
   Check Whether A Field Has Errors
========================================== */

export function hasFieldError(
  errors: ApiFieldErrorMap,
  field: string,
): boolean {
  return (
    getFieldErrorMessages(errors, field)
      .length > 0
  );
}

/* ==========================================
   Check Whether Any Field Has Errors
========================================== */

export function hasFieldErrors(
  errors: ApiFieldErrorMap,
): boolean {
  return Object.keys(errors).some(
    (field) => hasFieldError(errors, field),
  );
}

/* ==========================================
   Count Fields With Validation Errors
========================================== */

export function countInvalidFields(
  errors: ApiFieldErrorMap,
): number {
  return Object.keys(errors).filter(
    (field) => hasFieldError(errors, field),
  ).length;
}

/* ==========================================
   Count Individual Validation Messages
========================================== */

export function countFieldErrorMessages(
  errors: ApiFieldErrorMap,
): number {
  return Object.keys(errors).reduce(
    (total, field) =>
      total +
      getFieldErrorMessages(errors, field)
        .length,
    0,
  );
}

/* ==========================================
   Retrieve Invalid Field Names
========================================== */

export function getInvalidFields(
  errors: ApiFieldErrorMap,
): string[] {
  return Object.keys(errors).filter(
    (field) => hasFieldError(errors, field),
  );
}

/* ==========================================
   Retrieve Form Validation Errors

   Only request body errors are included.

   Allowed fields must be explicitly supplied
   by the form consuming the errors.
========================================== */

export function getFormFieldErrors(
  error: NormalizedApiError,
  allowedFields: readonly string[],
): ApiFieldErrorMap {
  return groupFieldErrors(
    error.fieldErrors,
    {
      source: API_VALIDATION_SOURCES.BODY,

      allowedFields,
    },
  );
}

/* ==========================================
   Retrieve Query Parameter Errors
========================================== */

export function getQueryFieldErrors(
  error: NormalizedApiError,
): ApiFieldErrorMap {
  return groupFieldErrors(
    error.fieldErrors,
    {
      source: API_VALIDATION_SOURCES.QUERY,
    },
  );
}

/* ==========================================
   Retrieve Path Parameter Errors
========================================== */

export function getPathFieldErrors(
  error: NormalizedApiError,
): ApiFieldErrorMap {
  return groupFieldErrors(
    error.fieldErrors,
    {
      source: API_VALIDATION_SOURCES.PATH,
    },
  );
}

/* ==========================================
   Retrieve First Error For Every Field

   Useful for displaying a single validation
   message below each form input.
========================================== */

export function getFirstFieldErrors(
  errors: ApiFieldErrorMap,
): Record<string, string> {
  const firstErrors =
    Object.create(null) as Record<
      string,
      string
    >;

  for (const field of getInvalidFields(
    errors,
  )) {
    const message = getFirstFieldError(
      errors,
      field,
    );

    if (message !== undefined) {
      firstErrors[field] = message;
    }
  }

  return firstErrors;
}

/* ==========================================
   Default Export
========================================== */

export default groupFieldErrors;