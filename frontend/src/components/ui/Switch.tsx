
import { forwardRef, useId } from "react";

import type {
  InputHTMLAttributes,
  ReactNode,
} from "react";

import { AlertCircle } from "lucide-react";

import { cn } from "../../utils/cn";

/* ==========================================
   Switch Types
========================================== */

export type SwitchSize =
  | "sm"
  | "md"
  | "lg";

export interface SwitchProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    "type" | "size" | "role"
  > {
  label?: ReactNode;

  description?: string;

  error?: string;

  size?: SwitchSize;

  icon?: ReactNode;

  containerClassName?: string;

  labelClassName?: string;

  onCheckedChange?: (
    checked: boolean,
  ) => void;
}

/* ==========================================
   Switch Size Configuration
========================================== */

const TRACK_STYLES: Record<
  SwitchSize,
  string
> = {
  sm: "h-6 w-10",

  md: "h-8 w-[52px]",

  lg: "h-9 w-[60px]",
};

const THUMB_STYLES: Record<
  SwitchSize,
  string
> = {
  sm: [
    "size-5",
    "peer-checked:translate-x-4",
  ].join(" "),

  md: [
    "size-7",
    "peer-checked:translate-x-5",
  ].join(" "),

  lg: [
    "size-8",
    "peer-checked:translate-x-6",
  ].join(" "),
};

/* ==========================================
   Switch Component
========================================== */

export const Switch = forwardRef<
  HTMLInputElement,
  SwitchProps
>(function Switch(
  {
    id,
    label,
    description,
    error,

    size = "md",
    icon,

    disabled = false,

    className,
    containerClassName,
    labelClassName,

    onChange,
    onCheckedChange,

    "aria-describedby": externalDescription,
    "aria-invalid": externalInvalid,

    ...props
  },
  ref,
) {
  const generatedId = useId();

  const switchId = id ?? generatedId;

  const descriptionId =
    `${switchId}-description`;

  const errorId =
    `${switchId}-error`;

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
        "flex w-full min-w-0 flex-col gap-1.5",
        containerClassName,
      )}
    >
      <label
        htmlFor={switchId}
        className={cn(
          "flex min-h-11 w-full min-w-0",
          "items-center justify-between gap-4",
          "select-none",

          disabled
            ? "cursor-not-allowed opacity-60"
            : "cursor-pointer",

          labelClassName,
        )}
      >
        {/* Switch Label and Description */}

        {(label != null ||
          description ||
          icon) && (
          <span
            className="
              flex min-w-0 flex-1
              items-center gap-3
            "
          >
            {icon && (
              <span
                aria-hidden="true"
                className="
                  flex size-10 shrink-0
                  items-center justify-center
                  rounded-xl bg-primary-soft
                  text-primary
                  [&_svg]:size-5
                "
              >
                {icon}
              </span>
            )}

            <span
              className="
                flex min-w-0 flex-1
                flex-col gap-0.5
              "
            >
              {label != null && (
                <span
                  className="
                    text-sm font-medium
                    leading-relaxed
                    text-foreground
                  "
                >
                  {label}
                </span>
              )}

              {description && (
                <span
                  id={descriptionId}
                  className="
                    text-xs leading-relaxed
                    text-muted-foreground
                  "
                >
                  {description}
                </span>
              )}
            </span>
          </span>
        )}

        {/* Switch Control */}

        <span
          dir="ltr"
          className={cn(
            "relative inline-flex shrink-0",
            "items-center rounded-full",

            TRACK_STYLES[size],
          )}
        >
          {/* Native Accessible Input */}

          <input
            {...props}
            ref={ref}
            id={switchId}
            type="checkbox"
            role="switch"
            disabled={disabled}
            aria-invalid={
              error ? true : externalInvalid
            }
            aria-describedby={describedBy}
            onChange={(event) => {
              const checked =
                event.currentTarget.checked;

              onChange?.(event);

              onCheckedChange?.(checked);
            }}
            className="peer sr-only"
          />

          {/* Switch Track */}

          <span
            aria-hidden="true"
            className={cn(
              "absolute inset-0 rounded-full",
              "bg-[#8e8e93]",
              "dark:bg-[#48484a]",

              "transition-colors duration-200",
              "motion-reduce:transition-none",

              "peer-checked:bg-[#34c759]",
              "dark:peer-checked:bg-[#30d158]",

              "peer-focus-visible:ring-2",
              "peer-focus-visible:ring-ring",
              "peer-focus-visible:ring-offset-2",
              "peer-focus-visible:ring-offset-background",

              hasError && [
                "ring-1 ring-danger",
                "peer-focus-visible:ring-danger",
              ],

              className,
            )}
          />

          {/* Animated Switch Thumb */}

          <span
            aria-hidden="true"
            className={cn(
              "pointer-events-none",
              "absolute left-0.5 top-0.5",

              "rounded-full bg-white",

              "shadow-[0_1px_4px_rgba(0,0,0,0.20)]",

              "transition-transform duration-200",
              "ease-in-out",
              "motion-reduce:transition-none",

              THUMB_STYLES[size],
            )}
          />
        </span>
      </label>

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

export default Switch;