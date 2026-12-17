
import {
  forwardRef,
  useId,
  useState,
} from "react";

import type {
  InputHTMLAttributes,
  ReactNode,
} from "react";

import {
  AlertCircle,
  Eye,
  EyeOff,
  LockKeyhole,
} from "lucide-react";

import { cn } from "../../utils/cn";

/* ==========================================
   Input Types
========================================== */

export type InputSize =
  | "sm"
  | "md"
  | "lg";

export interface InputProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    "size"
  > {
  label?: string;

  description?: string;

  error?: string;

  size?: InputSize;

  leftIcon?: ReactNode;

  rightIcon?: ReactNode;

  rightAction?: ReactNode;

  containerClassName?: string;

  labelClassName?: string;
}

/* ==========================================
   Input Size Styles
========================================== */

const SIZE_STYLES: Record<
  InputSize,
  string
> = {
  sm: "min-h-9 px-3 py-1.5 text-sm",

  md: "min-h-11 px-3.5 py-2.5 text-sm",

  lg: "min-h-12 px-4 py-3 text-base",
};

/* ==========================================
   Shared Input Styles
========================================== */

const BASE_STYLES = [
  "block w-full min-w-0",
  "rounded-control border border-input",
  "bg-surface text-foreground",
  "placeholder:text-muted-foreground",
  "transition-smooth",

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
   Input Component
========================================== */

export const Input = forwardRef<
  HTMLInputElement,
  InputProps
>(function Input(
  {
    id,
    label,
    description,
    error,
    size = "md",
    type = "text",
    leftIcon,
    rightIcon,
    rightAction,
    containerClassName,
    labelClassName,
    className,
    required = false,
    disabled = false,
    readOnly = false,
    "aria-describedby": externalDescription,
    "aria-invalid": externalInvalid,
    ...props
  },
  ref,
) {
  const generatedId = useId();

  const inputId = id ?? generatedId;

  const descriptionId =
    `${inputId}-description`;

  const errorId =
    `${inputId}-error`;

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

  const hasRightContent = Boolean(
    rightAction || rightIcon || hasError,
  );

  return (
    <div
      className={cn(
        "flex w-full min-w-0 flex-col gap-1.5",
        containerClassName,
      )}
    >
      {/* Input Label */}

      {label && (
        <label
          htmlFor={inputId}
          className={cn(
            "text-sm font-medium",
            "text-foreground",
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

      {/* Input Wrapper */}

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

        {/* Native Input */}

        <input
          {...props}
          ref={ref}
          id={inputId}
          type={type}
          required={required}
          disabled={disabled}
          readOnly={readOnly}
          aria-invalid={
            error
              ? true
              : externalInvalid
          }
          aria-describedby={describedBy}
          className={cn(
            BASE_STYLES,

            SIZE_STYLES[size],

            leftIcon && "pl-10",

            hasRightContent && "pr-10",

            rightAction && "pr-12",

            hasError && [
              "border-danger",
              "focus:border-danger",
              "focus:ring-danger/20",
            ],

            className,
          )}
        />

        {/* Interactive Right Action */}

        {rightAction ? (
          <div
            className={cn(
              "absolute inset-y-0 right-1",
              "flex items-center",
            )}
          >
            {rightAction}
          </div>
        ) : hasRightContent ? (
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none",
              "absolute inset-y-0 right-3.5",
              "flex items-center",
              "[&_svg]:size-4",
              hasError
                ? "text-danger"
                : "text-muted-foreground",
              disabled && "opacity-60",
            )}
          >
            {hasError
              ? <AlertCircle />
              : rightIcon}
          </div>
        ) : null}
      </div>

      {/* Input Description */}

      {description && (
        <p
          id={descriptionId}
          className={cn(
            "text-xs leading-relaxed",
            "text-muted-foreground",
          )}
        >
          {description}
        </p>
      )}

      {/* Validation Error */}

      {error && (
        <p
          id={errorId}
          role="alert"
          className={cn(
            "flex items-start gap-1.5",
            "text-xs leading-relaxed",
            "text-danger",
          )}
        >
          <AlertCircle
            aria-hidden="true"
            className="mt-0.5 size-3.5 shrink-0"
          />

          <span>{error}</span>
        </p>
      )}
    </div>
  );
});

/* ==========================================
   Password Input Properties
========================================== */

export interface PasswordInputProps
  extends Omit<
    InputProps,
    "type" | "rightIcon" | "rightAction"
  > {
  defaultVisible?: boolean;
}

/* ==========================================
   Password Input Component
========================================== */

export const PasswordInput = forwardRef<
  HTMLInputElement,
  PasswordInputProps
>(function PasswordInput(
  {
    defaultVisible = false,
    leftIcon,
    disabled = false,
    autoComplete = "current-password",
    size = "md",
    ...props
  },
  ref,
) {
  const [isVisible, setIsVisible] =
    useState(defaultVisible);

  const toggleLabel = isVisible
    ? "Hide password"
    : "Show password";

  return (
    <Input
      {...props}
      ref={ref}
      type={isVisible ? "text" : "password"}
      disabled={disabled}
      autoComplete={autoComplete}
      size={size}
      spellCheck={false}
      autoCapitalize="none"
      autoCorrect="off"
      leftIcon={
        leftIcon ?? <LockKeyhole />
      }
      rightAction={
        <button
          type="button"
          disabled={disabled}
          aria-label={toggleLabel}
          title={toggleLabel}
          onClick={() => {
            setIsVisible(
              (previous) => !previous,
            );
          }}
          className={cn(
            "flex size-8 shrink-0",
            "items-center justify-center",
            "rounded-lg",
            "text-muted-foreground",
            "transition-smooth",

            size !== "sm" && "size-10",

            "enabled:hover:bg-surface-hover",
            "enabled:hover:text-foreground",

            "focus-visible:outline-none",
            "focus-visible:ring-2",
            "focus-visible:ring-ring",

            "disabled:cursor-not-allowed",
            "disabled:opacity-50",
          )}
        >
          {isVisible ? (
            <EyeOff
              aria-hidden="true"
              className="size-4"
            />
          ) : (
            <Eye
              aria-hidden="true"
              className="size-4"
            />
          )}
        </button>
      }
    />
  );
});

/* ==========================================
   Default Export
========================================== */

export default Input;