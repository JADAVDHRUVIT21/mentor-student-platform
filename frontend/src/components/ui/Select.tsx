
import {
  forwardRef,
  useId,
} from "react";

import type {
  SelectHTMLAttributes,
  ReactNode,
} from "react";

import {
  ChevronDown,
  AlertCircle,
} from "lucide-react";

import { cn } from "../../utils/cn";

/* ==========================================
   Select Types
========================================== */

export type SelectSize =
  | "sm"
  | "md"
  | "lg";

export interface SelectOption {
  value: string;

  label: string;

  disabled?: boolean;
}

export interface SelectOptionGroup {
  label: string;

  options: readonly SelectOption[];

  disabled?: boolean;
}

/* ==========================================
   Select Properties
========================================== */

export interface SelectProps
  extends Omit<
    SelectHTMLAttributes<HTMLSelectElement>,
    "size" | "multiple"
  > {
  label?: string;

  description?: string;

  error?: string;

  placeholder?: string;

  options?: readonly SelectOption[];

  groups?: readonly SelectOptionGroup[];

  size?: SelectSize;

  leftIcon?: ReactNode;

  containerClassName?: string;

  labelClassName?: string;
}

/* ==========================================
   Select Size Styles
========================================== */

const SIZE_STYLES: Record<
  SelectSize,
  string
> = {
  sm: "min-h-9 px-3 py-1.5 text-sm",

  md: "min-h-11 px-3.5 py-2.5 text-sm",

  lg: "min-h-12 px-4 py-3 text-base",
};

/* ==========================================
   Shared Select Styles
========================================== */

const BASE_STYLES = [
  "block w-full min-w-0",
  "appearance-none",
  "rounded-control border border-input",

  "bg-surface text-foreground",

  "cursor-pointer transition-smooth",

  "focus:border-primary",
  "focus:outline-none",
  "focus:ring-2",
  "focus:ring-primary/20",

  "disabled:cursor-not-allowed",
  "disabled:bg-muted",
  "disabled:opacity-60",

  "max-sm:text-base",

  "[&>option]:bg-surface",
  "[&>option]:text-foreground",
].join(" ");

/* ==========================================
   Select Component
========================================== */

export const Select = forwardRef<
  HTMLSelectElement,
  SelectProps
>(function Select(
  {
    id,
    label,
    description,
    error,

    placeholder,
    options = [],
    groups = [],

    size = "md",
    leftIcon,

    children,

    value,
    defaultValue,

    required = false,
    disabled = false,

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

  const selectId = id ?? generatedId;

  const descriptionId =
    `${selectId}-description`;

  const errorId =
    `${selectId}-error`;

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
  ]
    .filter(Boolean)
    .join(" ") || undefined;

  const isControlled = value !== undefined;

  /* ==========================================
     Render Select
  ========================================== */

  return (
    <div
      className={cn(
        "flex w-full min-w-0 flex-col gap-1.5",
        containerClassName,
      )}
    >
      {/* Select Label */}

      {label && (
        <label
          htmlFor={selectId}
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

      {/* Select Wrapper */}

      <div className="relative w-full min-w-0">

        {/* Left Icon */}

        {leftIcon && (
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none",
              "absolute inset-y-0 left-3.5",
              "flex items-center",
              "[&_svg]:size-4",

              hasError
                ? "text-danger"
                : "text-muted-foreground",

              disabled && "opacity-60",
            )}
          >
            {leftIcon}
          </div>
        )}

        {/* Native Select Element */}

        <select
          {...props}
          ref={ref}
          id={selectId}
          value={value}
          defaultValue={
            isControlled
              ? undefined
              : defaultValue ??
                (placeholder ? "" : undefined)
          }
          required={required}
          disabled={disabled}
          aria-invalid={
            error
              ? true
              : externalInvalid
          }
          aria-describedby={describedBy}
          className={cn(
            BASE_STYLES,

            SIZE_STYLES[size],

            "pr-10",

            leftIcon && "pl-10",

            hasError && [
              "border-danger",
              "focus:border-danger",
              "focus:ring-danger/20",
            ],

            className,
          )}
        >
          {/* Placeholder Option */}

          {placeholder && (
            <option
              value=""
              disabled={required}
            >
              {placeholder}
            </option>
          )}

          {/* Standard Options */}

          {options.map((option) => (
            <option
              key={option.value}
              value={option.value}
              disabled={option.disabled}
            >
              {option.label}
            </option>
          ))}

          {/* Grouped Options */}

          {groups.map((group) => (
            <optgroup
              key={group.label}
              label={group.label}
              disabled={group.disabled}
            >
              {group.options.map((option) => (
                <option
                  key={option.value}
                  value={option.value}
                  disabled={option.disabled}
                >
                  {option.label}
                </option>
              ))}
            </optgroup>
          ))}

          {/* Custom Native Options */}

          {children}
        </select>

        {/* Dropdown Indicator */}

        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none",
            "absolute inset-y-0 right-3.5",
            "flex items-center",

            hasError
              ? "text-danger"
              : "text-muted-foreground",

            disabled && "opacity-60",
          )}
        >
          <ChevronDown className="size-4" />
        </div>
      </div>

      {/* Select Description */}

      {description && (
        <p
          id={descriptionId}
          className="
            text-xs leading-relaxed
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

export default Select;