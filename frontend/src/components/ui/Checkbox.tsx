
import { forwardRef, useId } from "react";

import type {
  InputHTMLAttributes,
  ReactNode,
} from "react";

import {
  Check,
  AlertCircle,
} from "lucide-react";

import { cn } from "../../utils/cn";

/* ==========================================
   Checkbox Properties
========================================== */

export interface CheckboxProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    "type" | "size"
  > {
  label?: ReactNode;

  description?: string;

  error?: string;

  containerClassName?: string;

  labelClassName?: string;
}

/* ==========================================
   Checkbox Component
========================================== */

export const Checkbox = forwardRef<
  HTMLInputElement,
  CheckboxProps
>(function Checkbox(
  {
    id,
    label,
    description,
    error,

    disabled = false,
    required = false,

    className,
    containerClassName,
    labelClassName,

    "aria-describedby": externalDescription,
    "aria-invalid": externalInvalid,

    ...props
  },
  ref,
) {
  const generatedId = useId();

  const checkboxId = id ?? generatedId;

  const descriptionId =
    `${checkboxId}-description`;

  const errorId =
    `${checkboxId}-error`;

  const hasError =
    Boolean(error) ||
    externalInvalid === true ||
    externalInvalid === "true" ||
    externalInvalid === "grammar" ||
    externalInvalid === "spelling";

  const describedBy = [
    externalDescription,
    description ? descriptionId : undefined,
    error ? errorId : undefined,
  ]
    .filter(Boolean)
    .join(" ") || undefined;

  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-1.5",
        containerClassName,
      )}
    >
      <label
        htmlFor={checkboxId}
        className={cn(
          "flex min-h-11 items-center gap-3",
          "select-none",

          disabled
            ? "cursor-not-allowed opacity-60"
            : "cursor-pointer",

          labelClassName,
        )}
      >
        {/* Checkbox Control */}

        <span
          className="
            relative inline-flex size-5
            shrink-0 items-center
            justify-center
          "
        >
          {/* Native Accessible Input */}

          <input
            {...props}
            ref={ref}
            id={checkboxId}
            type="checkbox"
            disabled={disabled}
            required={required}
            aria-invalid={
              error ? true : externalInvalid
            }
            aria-describedby={describedBy}
            className="peer sr-only"
          />

          {/* Visual Checkbox */}

          <span
            aria-hidden="true"
            className={cn(
              "absolute inset-0",
              "rounded-md border border-input",
              "bg-surface transition-smooth",

              "peer-checked:border-primary",
              "peer-checked:bg-primary",

              "peer-focus-visible:ring-2",
              "peer-focus-visible:ring-ring",
              "peer-focus-visible:ring-offset-2",
              "peer-focus-visible:ring-offset-background",

              hasError && [
                "border-danger",
                "peer-focus-visible:ring-danger",
              ],

              className,
            )}
          />

          {/* Check Indicator */}

          <Check
            aria-hidden="true"
            strokeWidth={3}
            className={cn(
              "pointer-events-none relative",
              "size-3.5",
              "text-primary-foreground",

              "scale-75 opacity-0",
              "transition-smooth",

              "peer-checked:scale-100",
              "peer-checked:opacity-100",
            )}
          />
        </span>

        {/* Checkbox Label */}

        {label != null && (
          <span
            className="
              min-w-0 text-sm
              font-medium leading-relaxed
              text-foreground
            "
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
          </span>
        )}
      </label>

      {/* Description */}

      {description && (
        <p
          id={descriptionId}
          className="
            pl-8 text-xs leading-relaxed
            text-muted-foreground
          "
        >
          {description}
        </p>
      )}

      {/* Validation Error */}

      {error && (
        <p
          id={errorId}
          role="alert"
          className="
            flex items-start gap-1.5
            pl-8 text-xs leading-relaxed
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

export default Checkbox;