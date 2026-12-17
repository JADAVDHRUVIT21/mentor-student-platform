
import {
  forwardRef,
  useId,
  useState,
} from "react";

import type {
  TextareaHTMLAttributes,
} from "react";

import { AlertCircle } from "lucide-react";

import { cn } from "../../utils/cn";

/* ==========================================
   Textarea Types
========================================== */

export type TextareaSize =
  | "sm"
  | "md"
  | "lg";

export type TextareaResize =
  | "none"
  | "vertical"
  | "horizontal"
  | "both";

/* ==========================================
   Textarea Properties
========================================== */

export interface TextareaProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;

  description?: string;

  error?: string;

  size?: TextareaSize;

  resize?: TextareaResize;

  showCharacterCount?: boolean;

  containerClassName?: string;

  labelClassName?: string;
}

/* ==========================================
   Textarea Size Styles
========================================== */

const SIZE_STYLES: Record<
  TextareaSize,
  string
> = {
  sm: "min-h-20 px-3 py-2 text-sm",

  md: "min-h-28 px-3.5 py-3 text-sm",

  lg: "min-h-40 px-4 py-3.5 text-base",
};

/* ==========================================
   Textarea Resize Styles
========================================== */

const RESIZE_STYLES: Record<
  TextareaResize,
  string
> = {
  none: "resize-none",

  vertical: "resize-y",

  horizontal: "resize-x",

  both: "resize",
};

/* ==========================================
   Shared Textarea Styles
========================================== */

const BASE_STYLES = [
  "block w-full min-w-0 max-w-full",
  "rounded-control border border-input",

  "bg-surface text-foreground",
  "placeholder:text-muted-foreground",

  "leading-relaxed transition-smooth",

  "focus:border-primary",
  "focus:outline-none",
  "focus:ring-2",
  "focus:ring-primary/20",

  "disabled:cursor-not-allowed",
  "disabled:bg-muted",
  "disabled:opacity-60",

  "read-only:bg-surface-secondary",

  "max-sm:text-base",
].join(" ");

/* ==========================================
   Text Value Length Utility
========================================== */

function getValueLength(
  value: unknown,
): number {
  if (value === null || value === undefined) {
    return 0;
  }

  return String(value).length;
}

/* ==========================================
   Textarea Component
========================================== */

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaProps
>(function Textarea(
  {
    id,
    label,
    description,
    error,

    size = "md",
    resize = "vertical",

    rows = 4,

    value,
    defaultValue,
    maxLength,

    showCharacterCount = false,

    required = false,
    disabled = false,
    readOnly = false,

    className,
    containerClassName,
    labelClassName,

    onChange,

    "aria-describedby": externalDescription,
    "aria-invalid": externalInvalid,

    ...props
  },
  ref,
) {
  const generatedId = useId();

  const textareaId = id ?? generatedId;

  const descriptionId =
    `${textareaId}-description`;

  const errorId =
    `${textareaId}-error`;

  const countId =
    `${textareaId}-count`;

  /* ==========================================
     Controlled / Uncontrolled Character Count
  ========================================== */

  const [internalCount, setInternalCount] =
    useState(() =>
      getValueLength(defaultValue),
    );

  const isControlled = value !== undefined;

  const characterCount = isControlled
    ? getValueLength(value)
    : internalCount;

  const hasMaxLength =
    typeof maxLength === "number" &&
    Number.isInteger(maxLength) &&
    maxLength >= 0;

  const isNearLimit =
    hasMaxLength &&
    maxLength > 0 &&
    characterCount >= maxLength * 0.9;

  const isOverLimit =
    hasMaxLength &&
    characterCount > maxLength;

  /* ==========================================
     Validation State
  ========================================== */

  const hasError =
    Boolean(error) ||
    externalInvalid === true ||
    externalInvalid === "true" ||
    externalInvalid === "grammar" ||
    externalInvalid === "spelling";

  const describedBy = [
    externalDescription,

    description
      ? descriptionId
      : undefined,

    error
      ? errorId
      : undefined,

    showCharacterCount
      ? countId
      : undefined,
  ]
    .filter(Boolean)
    .join(" ") || undefined;

  /* ==========================================
     Render Textarea
  ========================================== */

  return (
    <div
      className={cn(
        "flex w-full min-w-0 flex-col gap-1.5",
        containerClassName,
      )}
    >
      {/* Textarea Label */}

      {label && (
        <label
          htmlFor={textareaId}
          className={cn(
            "text-sm font-medium text-foreground",

            disabled && "opacity-60",

            labelClassName,
          )}
        >
          {label}

          {required && (
            <span
              aria-hidden="true"
              className="ml-1 text-danger"
            >
              *
            </span>
          )}
        </label>
      )}

      {/* Native Textarea */}

      <textarea
        {...props}
        ref={ref}
        id={textareaId}
        rows={rows}
        value={value}
        defaultValue={
          isControlled
            ? undefined
            : defaultValue
        }
        maxLength={
          hasMaxLength
            ? maxLength
            : undefined
        }
        required={required}
        disabled={disabled}
        readOnly={readOnly}
        aria-invalid={
          error
            ? true
            : externalInvalid
        }
        aria-describedby={describedBy}
        onChange={(event) => {
          if (!isControlled) {
            setInternalCount(
              event.currentTarget.value.length,
            );
          }

          onChange?.(event);
        }}
        className={cn(
          BASE_STYLES,

          SIZE_STYLES[size],

          RESIZE_STYLES[resize],

          hasError && [
            "border-danger",
            "focus:border-danger",
            "focus:ring-danger/20",
          ],

          className,
        )}
      />

      {/* Description and Character Counter */}

      {(description || showCharacterCount) && (
        <div
          className="
            flex flex-wrap items-start
            justify-between gap-x-3 gap-y-1
          "
        >
          {description && (
            <p
              id={descriptionId}
              className="
                min-w-0 flex-1 text-xs
                leading-relaxed
                text-muted-foreground
              "
            >
              {description}
            </p>
          )}

          {showCharacterCount && (
            <span
              id={countId}
              className={cn(
                "ml-auto shrink-0",
                "text-xs tabular-nums",

                isOverLimit
                  ? "text-danger"
                  : isNearLimit
                    ? "text-warning"
                    : "text-muted-foreground",
              )}
            >
              {characterCount}

              {hasMaxLength
                ? ` / ${maxLength}`
                : " characters"}
            </span>
          )}
        </div>
      )}

      {/* Validation Error */}

      {error && (
        <p
          id={errorId}
          role="alert"
          className="
            flex items-start gap-1.5
            text-xs leading-relaxed
            text-danger
          "
        >
          <AlertCircle
            aria-hidden="true"
            className="mt-0.5 size-3.5 shrink-0"
          />

          <span className="min-w-0 break-words">
            {error}
          </span>
        </p>
      )}
    </div>
  );
});

/* ==========================================
   Default Export
========================================== */

export default Textarea;