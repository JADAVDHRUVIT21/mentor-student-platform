
import type {
  HTMLAttributes,
  ReactNode,
} from "react";

import { LoaderCircle } from "lucide-react";

import { cn } from "../../utils/cn";

/* ==========================================
   Loading Types
========================================== */

export type SpinnerSize =
  | "xs"
  | "sm"
  | "md"
  | "lg"
  | "xl"
  | "2xl";

export type SpinnerVariant =
  | "primary"
  | "muted"
  | "foreground"
  | "inherit";

/* ==========================================
   Spinner Properties
========================================== */

export interface SpinnerProps
  extends Omit<
    HTMLAttributes<HTMLSpanElement>,
    "children"
  > {
  size?: SpinnerSize;

  variant?: SpinnerVariant;

  label?: string;

  decorative?: boolean;
}

/* ==========================================
   Spinner Size Styles
========================================== */

const SPINNER_SIZES: Record<
  SpinnerSize,
  string
> = {
  xs: "size-3",

  sm: "size-4",

  md: "size-5",

  lg: "size-6",

  xl: "size-8",

  "2xl": "size-12",
};

/* ==========================================
   Spinner Color Styles
========================================== */

const SPINNER_VARIANTS: Record<
  SpinnerVariant,
  string
> = {
  primary: "text-primary",

  muted: "text-muted-foreground",

  foreground: "text-foreground",

  inherit: "text-current",
};

/* ==========================================
   Spinner Component
========================================== */

export function Spinner({
  size = "md",

  variant = "primary",

  label = "Loading",

  decorative = false,

  className,

  ...props
}: SpinnerProps) {
  return (
    <span
      {...props}
      role={
        decorative
          ? undefined
          : "status"
      }
      aria-hidden={
        decorative
          ? true
          : undefined
      }
      className={cn(
        "inline-flex shrink-0",
        "items-center justify-center",

        SPINNER_SIZES[size],

        SPINNER_VARIANTS[variant],

        className,
      )}
    >
      <LoaderCircle
        aria-hidden="true"
        strokeWidth={2.5}
        className="
          size-full animate-spin
          motion-reduce:animate-none
        "
      />

      {!decorative && (
        <span className="sr-only">
          {label}
        </span>
      )}
    </span>
  );
}

/* ==========================================
   Loading Dots Properties
========================================== */

export interface LoadingDotsProps
  extends Omit<
    HTMLAttributes<HTMLSpanElement>,
    "children"
  > {
  label?: string;

  decorative?: boolean;

  variant?: SpinnerVariant;
}

/* ==========================================
   Loading Dots Component
========================================== */

export function LoadingDots({
  label = "Loading",

  decorative = false,

  variant = "primary",

  className,

  ...props
}: LoadingDotsProps) {
  return (
    <span
      {...props}
      role={
        decorative
          ? undefined
          : "status"
      }
      aria-hidden={
        decorative
          ? true
          : undefined
      }
      className={cn(
        "inline-flex shrink-0",
        "items-center justify-center gap-1",

        SPINNER_VARIANTS[variant],

        className,
      )}
    >
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          aria-hidden="true"
          style={{
            animationDelay: `${delay}ms`,
          }}
          className="
            size-1.5 rounded-full
            bg-current animate-bounce
            motion-reduce:animate-none
          "
        />
      ))}

      {!decorative && (
        <span className="sr-only">
          {label}
        </span>
      )}
    </span>
  );
}

/* ==========================================
   Loading State Properties
========================================== */

export interface LoadingStateProps
  extends Omit<
    HTMLAttributes<HTMLDivElement>,
    "children" | "title"
  > {
  title?: string;

  description?: string;

  size?: SpinnerSize;

  compact?: boolean;

  indicator?: "spinner" | "dots";
}

/* ==========================================
   Loading State Component
========================================== */

export function LoadingState({
  title = "Loading...",

  description,

  size = "xl",

  compact = false,

  indicator = "spinner",

  className,

  ...props
}: LoadingStateProps) {
  return (
    <div
      {...props}
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className={cn(
        "flex w-full min-w-0",
        "flex-col items-center",
        "justify-center text-center",

        compact
          ? "gap-2 px-4 py-6"
          : "min-h-48 gap-4 px-6 py-12",

        className,
      )}
    >
      {indicator === "spinner" ? (
        <Spinner
          size={size}
          decorative
        />
      ) : (
        <LoadingDots decorative />
      )}

      <div className="max-w-sm space-y-1.5">
        <p
          className={cn(
            "font-medium text-foreground",

            compact
              ? "text-sm"
              : "text-base",
          )}
        >
          {title}
        </p>

        {description && (
          <p
            className="
              text-sm leading-relaxed
              text-muted-foreground
            "
          >
            {description}
          </p>
        )}
      </div>
    </div>
  );
}

/* ==========================================
   Page Loader Properties
========================================== */

export interface PageLoaderProps
  extends LoadingStateProps {
  fullScreen?: boolean;
}

/* ==========================================
   Page Loader Component
========================================== */

export function PageLoader({
  title = "Loading your workspace...",

  description = "Please wait a moment.",

  fullScreen = false,

  className,

  ...props
}: PageLoaderProps) {
  return (
    <LoadingState
      {...props}
      title={title}
      description={description}
      size="2xl"
      className={cn(
        "w-full bg-background",

        fullScreen
          ? "min-h-dvh"
          : "min-h-[50dvh]",

        className,
      )}
    />
  );
}

/* ==========================================
   Loading Overlay Properties
========================================== */

export interface LoadingOverlayProps
  extends Omit<
    HTMLAttributes<HTMLDivElement>,
    "children"
  > {
  children: ReactNode;

  loading: boolean;

  title?: string;

  description?: string;

  blur?: boolean;

  overlayClassName?: string;
}

/* ==========================================
   Loading Overlay Component
========================================== */

export function LoadingOverlay({
  children,

  loading,

  title = "Please wait...",

  description,

  blur = true,

  className,

  overlayClassName,

  ...props
}: LoadingOverlayProps) {
  return (
    <div
      {...props}
      className={cn(
        "relative isolate min-w-0",
        className,
      )}
    >
      {/* Existing Application Content */}

      <div
        inert={loading}
        aria-busy={loading}
        className={cn(
          "min-w-0 transition-opacity",

          "motion-reduce:transition-none",

          loading && "opacity-60",
        )}
      >
        {children}
      </div>

      {/* Loading Overlay */}

      {loading && (
        <div
          className={cn(
            "absolute inset-0 z-20",
            "flex items-center justify-center",
            "rounded-[inherit]",

            "bg-background/60",

            blur && "backdrop-blur-sm",

            "animate-fade-in",
            "motion-reduce:animate-none",

            overlayClassName,
          )}
        >
          <LoadingState
            title={title}
            description={description}
            size="lg"
            compact
          />
        </div>
      )}
    </div>
  );
}

/* ==========================================
   Inline Loader Properties
========================================== */

export interface InlineLoaderProps
  extends HTMLAttributes<HTMLSpanElement> {
  label?: string;

  size?: SpinnerSize;

  variant?: SpinnerVariant;
}

/* ==========================================
   Inline Loader Component
========================================== */

export function InlineLoader({
  label = "Loading...",

  size = "sm",

  variant = "muted",

  className,

  ...props
}: InlineLoaderProps) {
  return (
    <span
      {...props}
      role="status"
      aria-live="polite"
      className={cn(
        "inline-flex min-w-0",
        "items-center gap-2",
        "text-sm",

        SPINNER_VARIANTS[variant],

        className,
      )}
    >
      <Spinner
        size={size}
        variant="inherit"
        decorative
      />

      <span className="min-w-0">
        {label}
      </span>
    </span>
  );
}

/* ==========================================
   Default Export
========================================== */

export default LoadingState;