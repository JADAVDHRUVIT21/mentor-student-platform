
import type {
  HTMLAttributes,
  ReactNode,
} from "react";

import {
  AlertCircle,
  AlertTriangle,
  WifiOff,
  ShieldAlert,
  Clock,
  Server,
  FileQuestion,
  RefreshCw,
  ArrowLeft,
  LogIn,
  Timer,
  X,
} from "lucide-react";

import { cn } from "../../utils/cn";

import { normalizeApiError } from "../../utils/apiError";

import { Button } from "./Button";

/* ==========================================
   Error State Types
========================================== */

export type ErrorStateSize =
  | "sm"
  | "md"
  | "lg";

export type ErrorStateVariant =
  | "danger"
  | "warning"
  | "muted";

/* ==========================================
   Error State Action
========================================== */

export interface ErrorStateAction {
  label: string;

  onClick: () => void;

  icon?: ReactNode;

  disabled?: boolean;

  isLoading?: boolean;
}

/* ==========================================
   Error State Properties
========================================== */

export interface ErrorStateProps
  extends Omit<
    HTMLAttributes<HTMLDivElement>,
    "children" | "title"
  > {
  title: string;

  description?: string;

  icon?: ReactNode;

  size?: ErrorStateSize;

  variant?: ErrorStateVariant;

  primaryAction?: ErrorStateAction;

  secondaryAction?: ErrorStateAction;

  bordered?: boolean;

  children?: ReactNode;
}

/* ==========================================
   Size Configuration
========================================== */

const SIZE_STYLES = {
  sm: {
    container: "gap-3 px-4 py-6",

    iconContainer: "size-12 rounded-xl",

    icon: "[&_svg]:size-6",

    title: "text-sm",

    description: "text-xs",
  },

  md: {
    container: "min-h-56 gap-4 px-6 py-10",

    iconContainer: "size-16 rounded-2xl",

    icon: "[&_svg]:size-8",

    title: "text-lg",

    description: "text-sm",
  },

  lg: {
    container: "min-h-80 gap-5 px-6 py-14",

    iconContainer: "size-20 rounded-3xl",

    icon: "[&_svg]:size-10",

    title: "text-xl sm:text-2xl",

    description: "text-sm sm:text-base",
  },
} as const;

/* ==========================================
   Variant Configuration
========================================== */

const VARIANT_STYLES: Record<
  ErrorStateVariant,
  string
> = {
  danger: "bg-danger-soft text-danger",

  warning: "bg-warning-soft text-warning",

  muted: "bg-surface-secondary text-muted-foreground",
};

/* ==========================================
   Base Error State Component
========================================== */

export function ErrorState({
  title,
  description,

  icon,

  size = "md",
  variant = "danger",

  primaryAction,
  secondaryAction,

  bordered = false,

  children,

  className,

  ...props
}: ErrorStateProps) {
  const styles = SIZE_STYLES[size];

  return (
    <div
      {...props}
      className={cn(
        "flex w-full min-w-0",
        "flex-col items-center justify-center",
        "text-center",

        styles.container,

        bordered && [
          "rounded-panel",
          "border border-border",
          "bg-surface",
        ],

        className,
      )}
    >
      {/* Error Icon */}

      <div
        aria-hidden="true"
        className={cn(
          "flex shrink-0 items-center",
          "justify-center",

          styles.iconContainer,

          styles.icon,

          VARIANT_STYLES[variant],
        )}
      >
        {icon ?? <AlertCircle strokeWidth={1.6} />}
      </div>

      {/* Error Message */}

      <div
        role="alert"
        className="w-full max-w-md space-y-2"
      >
        <h3
          className={cn(
            "font-semibold tracking-tight",
            "break-words text-foreground",

            styles.title,
          )}
        >
          {title}
        </h3>

        {description && (
          <p
            className={cn(
              "break-words leading-relaxed",
              "text-muted-foreground",

              styles.description,
            )}
          >
            {description}
          </p>
        )}
      </div>

      {/* Optional Content */}

      {children != null && (
        <div className="w-full max-w-md">
          {children}
        </div>
      )}

      {/* Error Recovery Actions */}

      {(primaryAction || secondaryAction) && (
        <div
          className="
            flex w-full max-w-sm
            flex-col items-stretch gap-3
            sm:w-auto sm:flex-row
            sm:flex-wrap sm:justify-center
          "
        >
          {primaryAction && (
            <Button
              type="button"
              variant="primary"
              disabled={primaryAction.disabled}
              isLoading={primaryAction.isLoading}
              onClick={primaryAction.onClick}
            >
              {primaryAction.icon && (
                <span
                  aria-hidden="true"
                  className="
                    inline-flex shrink-0
                    items-center
                    [&_svg]:size-4
                  "
                >
                  {primaryAction.icon}
                </span>
              )}

              {primaryAction.label}
            </Button>
          )}

          {secondaryAction && (
            <Button
              type="button"
              variant="secondary"
              disabled={secondaryAction.disabled}
              isLoading={secondaryAction.isLoading}
              onClick={secondaryAction.onClick}
            >
              {secondaryAction.icon && (
                <span
                  aria-hidden="true"
                  className="
                    inline-flex shrink-0
                    items-center
                    [&_svg]:size-4
                  "
                >
                  {secondaryAction.icon}
                </span>
              )}

              {secondaryAction.label}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/* ==========================================
   Shared Error Preset Properties
========================================== */

type ErrorPresetProps = Omit<
  ErrorStateProps,
  "title" | "description" | "icon"
> & {
  title?: string;

  description?: string;

  onRetry?: () => void;

  isRetrying?: boolean;
};

/* ==========================================
   Retry Action Helper
========================================== */

function createRetryAction(
  onRetry?: () => void,

  isRetrying = false,

  disabled = false,
): ErrorStateAction | undefined {
  if (!onRetry) {
    return undefined;
  }

  return {
    label: "Try again",

    icon: <RefreshCw />,

    onClick: onRetry,

    isLoading: isRetrying,

    disabled,
  };
}

/* ==========================================
   Network Error State
========================================== */

export function NetworkErrorState({
  title = "Connection unavailable",

  description =
    "Unable to connect to the server. Check your internet connection and try again.",

  onRetry,

  isRetrying = false,

  primaryAction,

  variant = "warning",

  ...props
}: ErrorPresetProps) {
  return (
    <ErrorState
      {...props}
      title={title}
      description={description}
      icon={<WifiOff strokeWidth={1.6} />}
      variant={variant}
      primaryAction={
        primaryAction ??
        createRetryAction(
          onRetry,
          isRetrying,
        )
      }
    />
  );
}

/* ==========================================
   Server Error State
========================================== */

export function ServerErrorState({
  title = "Something went wrong",

  description =
    "The server could not complete your request. Please try again later.",

  onRetry,

  isRetrying = false,

  primaryAction,

  ...props
}: ErrorPresetProps) {
  return (
    <ErrorState
      {...props}
      title={title}
      description={description}
      icon={<Server strokeWidth={1.6} />}
      primaryAction={
        primaryAction ??
        createRetryAction(
          onRetry,
          isRetrying,
        )
      }
    />
  );
}

/* ==========================================
   Timeout Error State
========================================== */

export function TimeoutErrorState({
  title = "Request timed out",

  description =
    "The request took longer than expected. Please try again.",

  onRetry,

  isRetrying = false,

  primaryAction,

  variant = "warning",

  ...props
}: ErrorPresetProps) {
  return (
    <ErrorState
      {...props}
      title={title}
      description={description}
      icon={<Timer strokeWidth={1.6} />}
      variant={variant}
      primaryAction={
        primaryAction ??
        createRetryAction(
          onRetry,
          isRetrying,
        )
      }
    />
  );
}

/* ==========================================
   Navigation Error Properties
========================================== */

type NavigationErrorProps = Omit<
  ErrorPresetProps,
  "onRetry" | "isRetrying"
> & {
  onGoBack?: () => void;
};

/* ==========================================
   Permission Denied State
========================================== */

export function PermissionDeniedState({
  title = "Access denied",

  description =
    "You do not have permission to access this resource.",

  onGoBack,

  primaryAction,

  ...props
}: NavigationErrorProps) {
  return (
    <ErrorState
      {...props}
      title={title}
      description={description}
      icon={<ShieldAlert strokeWidth={1.6} />}
      primaryAction={
        primaryAction ??
        (
          onGoBack
            ? {
                label: "Go back",

                icon: <ArrowLeft />,

                onClick: onGoBack,
              }
            : undefined
        )
      }
    />
  );
}

/* ==========================================
   Not Found State
========================================== */

export function NotFoundState({
  title = "Resource not found",

  description =
    "The requested resource does not exist or is no longer available.",

  onGoBack,

  primaryAction,

  variant = "muted",

  ...props
}: NavigationErrorProps) {
  return (
    <ErrorState
      {...props}
      title={title}
      description={description}
      icon={<FileQuestion strokeWidth={1.6} />}
      variant={variant}
      primaryAction={
        primaryAction ??
        (
          onGoBack
            ? {
                label: "Go back",

                icon: <ArrowLeft />,

                onClick: onGoBack,
              }
            : undefined
        )
      }
    />
  );
}

/* ==========================================
   Session Expired Properties
========================================== */

export interface SessionExpiredStateProps
  extends NavigationErrorProps {
  onSignIn?: () => void;
}

/* ==========================================
   Authentication Session Expired State
========================================== */

export function SessionExpiredState({
  title = "Sign in required",

  description =
    "Your authentication session is no longer valid. Please sign in again to continue.",

  onSignIn,

  onGoBack,

  primaryAction,

  secondaryAction,

  variant = "warning",

  ...props
}: SessionExpiredStateProps) {
  return (
    <ErrorState
      {...props}
      title={title}
      description={description}
      icon={<Clock strokeWidth={1.6} />}
      variant={variant}
      primaryAction={
        primaryAction ??
        (
          onSignIn
            ? {
                label: "Sign in",

                icon: <LogIn />,

                onClick: onSignIn,
              }
            : undefined
        )
      }
      secondaryAction={
        secondaryAction ??
        (
          onGoBack
            ? {
                label: "Go back",

                icon: <ArrowLeft />,

                onClick: onGoBack,
              }
            : undefined
        )
      }
    />
  );
}

/* ==========================================
   Rate Limit Properties
========================================== */

export interface RateLimitStateProps
  extends ErrorPresetProps {
  retryAfter?: number | null;
}

/* ==========================================
   Rate Limit Error State
========================================== */

export function RateLimitState({
  title = "Too many requests",

  description,

  retryAfter,

  onRetry,

  isRetrying = false,

  primaryAction,

  variant = "warning",

  ...props
}: RateLimitStateProps) {
  const waitSeconds =
    typeof retryAfter === "number" &&
    Number.isFinite(retryAfter)
      ? Math.max(0, Math.ceil(retryAfter))
      : null;

  const defaultDescription =
    waitSeconds !== null && waitSeconds > 0
      ? `Please wait at least ${waitSeconds} ${
          waitSeconds === 1
            ? "second"
            : "seconds"
        } before trying again.`
      : "You have made too many requests. Please wait a moment before trying again.";

  return (
    <ErrorState
      {...props}
      title={title}
      description={
        description ?? defaultDescription
      }
      icon={<Timer strokeWidth={1.6} />}
      variant={variant}
      primaryAction={
        primaryAction ??
        createRetryAction(
          onRetry,
          isRetrying,
          waitSeconds !== null &&
            waitSeconds > 0,
        )
      }
    />
  );
}

/* ==========================================
   API Error State Properties
========================================== */

export interface ApiErrorStateProps
  extends Omit<
    ErrorStateProps,
    "title" | "description" | "icon"
  > {
  error: unknown;

  onRetry?: () => void;

  onGoBack?: () => void;

  onSignIn?: () => void;

  isRetrying?: boolean;

  retryAfterRemaining?: number | null;
}

/* ==========================================
   Automatic API Error State
========================================== */

export function ApiErrorState({
  error,

  onRetry,
  onGoBack,
  onSignIn,

  isRetrying = false,

  retryAfterRemaining,

  primaryAction,

  ...props
}: ApiErrorStateProps) {
  if (error == null) {
    return null;
  }

  const normalizedError =
    normalizeApiError(error);

  /* Cancelled Requests */

  if (normalizedError.isCancelled) {
    return null;
  }

  const status =
    normalizedError.status;

  const retryAction =
    primaryAction ??
    (
      normalizedError.isRetryable
        ? createRetryAction(
            onRetry,
            isRetrying,
          )
        : undefined
    );

  /* Authentication Error */

  if (status === 401) {
    return (
      <SessionExpiredState
        {...props}
        onSignIn={onSignIn}
        onGoBack={onGoBack}
        primaryAction={primaryAction}
      />
    );
  }

  /* Permission Error */

  if (status === 403) {
    return (
      <PermissionDeniedState
        {...props}
        onGoBack={onGoBack}
        primaryAction={primaryAction}
      />
    );
  }

  /* Resource Not Found */

  if (status === 404 || status === 410) {
    return (
      <NotFoundState
        {...props}
        onGoBack={onGoBack}
        primaryAction={primaryAction}
      />
    );
  }

  /* Rate Limit Error */

  if (status === 429) {
    return (
      <RateLimitState
        {...props}
        retryAfter={
          retryAfterRemaining !== undefined
            ? retryAfterRemaining
            : normalizedError.retryAfter
        }
        onRetry={onRetry}
        isRetrying={isRetrying}
        primaryAction={primaryAction}
      />
    );
  }

  /* Request Timeout */

  if (
    status === 408 ||
    normalizedError.type === "timeout"
  ) {
    return (
      <TimeoutErrorState
        {...props}
        description={normalizedError.message}
        primaryAction={retryAction}
      />
    );
  }

  /* Network Error */

  if (normalizedError.type === "network") {
    return (
      <NetworkErrorState
        {...props}
        description={normalizedError.message}
        primaryAction={retryAction}
      />
    );
  }

  /* Server Error */

  if (status !== null && status >= 500) {
    return (
      <ServerErrorState
        {...props}
        description={normalizedError.message}
        primaryAction={retryAction}
      />
    );
  }

  /* Validation Error */

  if (status === 400 || status === 422) {
    return (
      <ErrorState
        {...props}
        title="Unable to complete request"
        description={normalizedError.message}
        icon={<AlertTriangle strokeWidth={1.6} />}
        variant="warning"
        primaryAction={primaryAction}
      />
    );
  }

  /* Conflict Error */

  if (status === 409) {
    return (
      <ErrorState
        {...props}
        title="Request conflict"
        description={normalizedError.message}
        icon={<AlertTriangle strokeWidth={1.6} />}
        variant="warning"
        primaryAction={primaryAction}
      />
    );
  }

  /* Generic API Error */

  return (
    <ErrorState
      {...props}
      title="Something went wrong"
      description={normalizedError.message}
      primaryAction={retryAction}
      secondaryAction={
        props.secondaryAction ??
        (
          onGoBack
            ? {
                label: "Go back",

                icon: <ArrowLeft />,

                onClick: onGoBack,
              }
            : undefined
        )
      }
    />
  );
}

/* ==========================================
   Inline Error Properties
========================================== */

export interface InlineErrorProps
  extends Omit<
    HTMLAttributes<HTMLDivElement>,
    "children" | "title"
  > {
  message: string;

  title?: string;

  variant?: "danger" | "warning";

  onDismiss?: () => void;

  onRetry?: () => void;

  isRetrying?: boolean;
}

/* ==========================================
   Inline Error Component
========================================== */

export function InlineError({
  message,

  title,

  variant = "danger",

  onDismiss,

  onRetry,

  isRetrying = false,

  className,

  ...props
}: InlineErrorProps) {
  if (!message.trim()) {
    return null;
  }

  const isWarning =
    variant === "warning";

  const ErrorIcon =
    isWarning
      ? AlertTriangle
      : AlertCircle;

  return (
    <div
      {...props}
      className={cn(
        "flex w-full min-w-0",
        "items-start gap-3",
        "rounded-control border p-3",

        isWarning
          ? [
              "border-warning/20",
              "bg-warning-soft",
              "text-warning",
            ]
          : [
              "border-danger/20",
              "bg-danger-soft",
              "text-danger",
            ],

        className,
      )}
    >
      <ErrorIcon
        aria-hidden="true"
        className="mt-0.5 size-5 shrink-0"
      />

      <div className="min-w-0 flex-1">
        <div role="alert">
          {title && (
            <p className="mb-1 text-sm font-semibold">
              {title}
            </p>
          )}

          <p className="break-words text-sm leading-relaxed">
            {message}
          </p>
        </div>

        {onRetry && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            isLoading={isRetrying}
            onClick={onRetry}
            className="mt-2 text-current"
          >
            <RefreshCw
              aria-hidden="true"
              className="size-4"
            />

            Try again
          </Button>
        )}
      </div>

      {onDismiss && (
        <button
          type="button"
          aria-label="Dismiss error"
          onClick={onDismiss}
          className="
            flex size-8 shrink-0
            items-center justify-center
            rounded-lg transition-smooth
            hover:bg-current/10
            focus-visible:outline-none
            focus-visible:ring-2
            focus-visible:ring-ring
          "
        >
          <X
            aria-hidden="true"
            className="size-4"
          />
        </button>
      )}
    </div>
  );
}

/* ==========================================
   Default Export
========================================== */

export default ErrorState;