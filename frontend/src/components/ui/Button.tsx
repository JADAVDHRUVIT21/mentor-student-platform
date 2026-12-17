
import { forwardRef } from "react";

import type {
  ButtonHTMLAttributes,
  ReactNode,
} from "react";

import { LoaderCircle } from "lucide-react";

import { cn } from "../../utils/cn";

/* ==========================================
   Button Types
========================================== */

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "ghost"
  | "destructive"
  | "link";

export type ButtonSize =
  | "sm"
  | "md"
  | "lg"
  | "icon-sm"
  | "icon"
  | "icon-lg";

/* ==========================================
   Button Properties
========================================== */

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;

  size?: ButtonSize;

  isLoading?: boolean;

  loadingText?: string;

  leftIcon?: ReactNode;

  rightIcon?: ReactNode;

  fullWidth?: boolean;
}

/* ==========================================
   Shared Button Styles
========================================== */

const BASE_STYLES = [
  "relative inline-flex min-w-0 shrink-0",
  "items-center justify-center gap-2",
  "whitespace-nowrap select-none",
  "rounded-control font-medium",
  "transition-smooth interactive-scale",

  "focus-visible:outline-none",
  "focus-visible:ring-2",
  "focus-visible:ring-ring",
  "focus-visible:ring-offset-2",
  "focus-visible:ring-offset-background",

  "disabled:cursor-not-allowed",
  "disabled:opacity-50",

  "[&_svg]:shrink-0",
].join(" ");

/* ==========================================
   Button Variant Styles
========================================== */

const VARIANT_STYLES: Record<
  ButtonVariant,
  string
> = {
  primary: [
    "border border-transparent",
    "bg-primary text-primary-foreground",
    "shadow-soft",
    "enabled:hover:bg-primary-hover",
  ].join(" "),

  secondary: [
    "border border-transparent",
    "bg-surface-secondary text-foreground",
    "enabled:hover:bg-surface-hover",
  ].join(" "),

  outline: [
    "border border-input",
    "bg-transparent text-foreground",
    "enabled:hover:bg-surface-hover",
  ].join(" "),

  ghost: [
    "border border-transparent",
    "bg-transparent text-foreground",
    "enabled:hover:bg-surface-hover",
  ].join(" "),

  destructive: [
    "border border-transparent",
    "bg-danger text-white",
    "dark:text-[#101012]",
    "shadow-soft",
    "enabled:hover:brightness-90",
  ].join(" "),

  link: [
    "border border-transparent",
    "bg-transparent text-primary",
    "underline-offset-4",
    "enabled:hover:underline",
  ].join(" "),
};

/* ==========================================
   Button Size Styles
========================================== */

const SIZE_STYLES: Record<
  ButtonSize,
  string
> = {
  sm: [
    "min-h-9 px-3 py-1.5 text-xs",
    "[&_svg]:size-3.5",
  ].join(" "),

  md: [
    "min-h-11 px-4 py-2 text-sm",
    "[&_svg]:size-4",
  ].join(" "),

  lg: [
    "min-h-12 px-6 py-3 text-base",
    "[&_svg]:size-5",
  ].join(" "),

  "icon-sm": [
    "size-9 p-0",
    "[&_svg]:size-4",
  ].join(" "),

  icon: [
    "size-11 p-0",
    "[&_svg]:size-5",
  ].join(" "),

  "icon-lg": [
    "size-12 p-0",
    "[&_svg]:size-6",
  ].join(" "),
};

/* ==========================================
   Button Component
========================================== */

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonProps
>(function Button(
  {
    children,
    className,
    variant = "primary",
    size = "md",
    type = "button",
    isLoading = false,
    loadingText,
    leftIcon,
    rightIcon,
    fullWidth = false,
    disabled = false,
    ...props
  },
  ref,
) {
  const isDisabled =
    disabled || isLoading;

  const isIconButton =
    size === "icon-sm" ||
    size === "icon" ||
    size === "icon-lg";

  return (
    <button
      {...props}
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={isLoading || undefined}
      className={cn(
        BASE_STYLES,

        VARIANT_STYLES[variant],

        SIZE_STYLES[size],

        fullWidth &&
          !isIconButton &&
          "w-full",

        isLoading && "cursor-wait",

        className,
      )}
    >
      {/* Loading State */}

      {isLoading ? (
        <>
          <LoaderCircle
            aria-hidden="true"
            className="
              animate-spin
              motion-reduce:animate-none
            "
          />

          {isIconButton ? (
            <span className="sr-only">
              {loadingText ?? "Loading"}
            </span>
          ) : (
            <span className="min-w-0">
              {loadingText ?? children ?? "Loading"}
            </span>
          )}
        </>
      ) : (
        <>
          {/* Left Icon */}

          {leftIcon && (
            <span
              aria-hidden="true"
              className="
                inline-flex shrink-0
                items-center justify-center
              "
            >
              {leftIcon}
            </span>
          )}

          {/* Button Content */}

          {children}

          {/* Right Icon */}

          {rightIcon && (
            <span
              aria-hidden="true"
              className="
                inline-flex shrink-0
                items-center justify-center
              "
            >
              {rightIcon}
            </span>
          )}
        </>
      )}
    </button>
  );
});

/* ==========================================
   Icon Button Properties
========================================== */

export interface IconButtonProps
  extends Omit<
    ButtonProps,
    | "children"
    | "leftIcon"
    | "rightIcon"
    | "fullWidth"
    | "size"
    | "aria-label"
  > {
  icon: ReactNode;

  label: string;

  size?: "icon-sm" | "icon" | "icon-lg";
}

/* ==========================================
   Accessible Icon Button
========================================== */

export const IconButton = forwardRef<
  HTMLButtonElement,
  IconButtonProps
>(function IconButton(
  {
    icon,
    label,
    size = "icon",
    variant = "ghost",
    title,
    ...props
  },
  ref,
) {
  return (
    <Button
      {...props}
      ref={ref}
      size={size}
      variant={variant}
      aria-label={label}
      title={title ?? label}
    >
      <span
        aria-hidden="true"
        className="
          inline-flex items-center
          justify-center
        "
      >
        {icon}
      </span>
    </Button>
  );
});

/* ==========================================
   Default Export
========================================== */

export default Button;