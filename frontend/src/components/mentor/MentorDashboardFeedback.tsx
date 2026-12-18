/**
 * Mentor Student Platform
 * Mentor Dashboard Feedback States
 */

import {
  AlertCircle,
  AlertTriangle,
  RefreshCw,
  GraduationCap,
  LoaderCircle,
} from "lucide-react";

import {
  StatsGridSkeleton,
} from "../ui/Skeleton";

import { cn } from "../../utils/cn";

// ============================================================
// COMPONENT PROPS
// ============================================================

export interface MentorDashboardFeedbackProps {
  isLoading: boolean;

  isFetching: boolean;

  hasData: boolean;

  hasPartialError: boolean;

  hasCompleteError: boolean;

  onRetry: () => void | Promise<void>;

  className?: string;
}

// ============================================================
// DASHBOARD LOADING STATE
// ============================================================

export function MentorDashboardSkeleton({
  className,
}: {
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-label="Loading mentor dashboard"
      aria-busy="true"
      className={cn(
        "space-y-6",
        className,
      )}
    >
      <span className="sr-only">
        Loading your mentoring workspace.
      </span>

      {/* Welcome section skeleton */}

      <div
        aria-hidden="true"
        className={cn(
          "relative overflow-hidden",
          "rounded-window",
          "border border-border",
          "bg-surface p-5 sm:p-8",
          "shadow-soft",
          "motion-safe:animate-pulse",
        )}
      >
        <div className="flex items-center justify-between gap-4">
          <div className="h-7 w-40 rounded-full bg-surface-secondary" />

          <div className="h-10 w-24 rounded-control bg-surface-secondary" />
        </div>

        <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center">
          <div
            className={cn(
              "size-16 shrink-0 rounded-full",
              "bg-surface-secondary lg:size-20",
            )}
          />

          <div className="min-w-0 flex-1 space-y-3">
            <div className="h-4 w-28 rounded-md bg-surface-secondary" />

            <div className="h-8 w-3/4 max-w-sm rounded-md bg-surface-secondary" />

            <div className="h-4 w-full max-w-lg rounded-md bg-surface-secondary" />

            <div className="h-4 w-2/3 max-w-md rounded-md bg-surface-secondary" />
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <div className="h-9 w-40 rounded-control bg-surface-secondary" />

          <div className="h-9 w-32 rounded-control bg-surface-secondary" />
        </div>
      </div>

      {/* Statistics skeleton */}

      <div className="space-y-4">
        <div
          aria-hidden="true"
          className="space-y-2 motion-safe:animate-pulse"
        >
          <div className="h-6 w-28 rounded-md bg-surface-secondary" />

          <div className="h-4 w-56 max-w-full rounded-md bg-surface-secondary" />
        </div>

        <StatsGridSkeleton />
      </div>

      {/* Dashboard sections skeleton */}

      <div
        aria-hidden="true"
        className={cn(
          "grid grid-cols-1 gap-5",
          "xl:grid-cols-2",
        )}
      >
        {[0, 1, 2, 3].map((section) => (
          <div
            key={section}
            className={cn(
              "overflow-hidden rounded-panel",
              "border border-border",
              "bg-surface shadow-soft",
              "motion-safe:animate-pulse",
            )}
          >
            {/* Section header */}

            <div className="flex items-center gap-3 border-b border-border p-5">
              <div className="size-11 shrink-0 rounded-control bg-surface-secondary" />

              <div className="min-w-0 flex-1 space-y-2">
                <div className="h-5 w-40 max-w-full rounded-md bg-surface-secondary" />

                <div className="h-3 w-48 max-w-full rounded-md bg-surface-secondary" />
              </div>
            </div>

            {/* Section records */}

            <div className="space-y-3 p-4 sm:p-5">
              {[0, 1].map((record) => (
                <div
                  key={record}
                  className={cn(
                    "flex items-start gap-3",
                    "rounded-panel",
                    "border border-border p-4",
                  )}
                >
                  <div className="size-14 shrink-0 rounded-control bg-surface-secondary" />

                  <div className="min-w-0 flex-1 space-y-3">
                    <div className="h-4 w-3/4 rounded-md bg-surface-secondary" />

                    <div className="h-3 w-1/2 rounded-md bg-surface-secondary" />

                    <div className="h-3 w-2/3 rounded-md bg-surface-secondary" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================
// RETRY BUTTON
// ============================================================

interface DashboardRetryButtonProps {
  isFetching: boolean;

  onRetry: () => void | Promise<void>;

  className?: string;
}

function DashboardRetryButton({
  isFetching,
  onRetry,
  className,
}: DashboardRetryButtonProps) {
  return (
    <button
      type="button"
      disabled={isFetching}
      onClick={() => {
        void onRetry();
      }}
      className={cn(
        "inline-flex min-h-11",
        "items-center justify-center gap-2",
        "rounded-control",
        "bg-primary px-4 py-2.5",
        "text-sm font-medium",
        "text-primary-foreground",
        "transition-smooth",
        "hover:bg-primary-hover",
        "focus-visible:outline-none",
        "focus-visible:ring-2",
        "focus-visible:ring-ring",
        "disabled:cursor-not-allowed",
        "disabled:opacity-60",
        className,
      )}
    >
      <RefreshCw
        size={16}
        aria-hidden="true"
        className={cn(
          isFetching &&
            "motion-safe:animate-spin",
        )}
      />

      {isFetching
        ? "Retrying..."
        : "Try Again"}
    </button>
  );
}

// ============================================================
// COMPLETE DASHBOARD ERROR
// ============================================================

export function MentorDashboardError({
  isFetching,
  onRetry,
  className,
}: DashboardRetryButtonProps) {
  return (
    <section
      role="alert"
      aria-labelledby="mentor-dashboard-error-title"
      aria-busy={isFetching}
      className={cn(
        "flex min-h-[50dvh]",
        "flex-col items-center justify-center",
        "rounded-window",
        "border border-border",
        "bg-surface px-5 py-12",
        "text-center shadow-soft",
        className,
      )}
    >
      <div
        className={cn(
          "relative mb-6 flex size-20",
          "items-center justify-center",
          "rounded-window",
          "bg-danger-soft text-danger",
        )}
      >
        <GraduationCap
          size={38}
          strokeWidth={1.5}
          aria-hidden="true"
        />

        <div
          className={cn(
            "absolute -bottom-1 -right-1",
            "flex size-8 items-center",
            "justify-center rounded-full",
            "border-2 border-surface",
            "bg-danger text-white",
            "dark:text-black",
          )}
        >
          <AlertCircle
            size={18}
            aria-hidden="true"
          />
        </div>
      </div>

      <h2
        id="mentor-dashboard-error-title"
        className={cn(
          "text-xl font-semibold",
          "tracking-tight text-foreground",
          "sm:text-2xl",
        )}
      >
        Unable to load your dashboard
      </h2>

      <p
        className={cn(
          "mt-3 max-w-md",
          "text-sm leading-relaxed",
          "text-muted-foreground",
        )}
      >
        We couldn't retrieve your mentoring workspace
        information. Check your internet connection
        or try again in a moment.
      </p>

      <DashboardRetryButton
        isFetching={isFetching}
        onRetry={onRetry}
        className="mt-6"
      />

      <p className="mt-4 text-xs text-muted-foreground">
        Retrying will reload your dashboard information.
      </p>
    </section>
  );
}

// ============================================================
// PARTIAL DASHBOARD ERROR
// ============================================================

export function MentorDashboardPartialError({
  isFetching,
  onRetry,
  className,
}: DashboardRetryButtonProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col gap-4",
        "rounded-panel",
        "border border-warning/20",
        "bg-warning-soft p-4",
        "sm:flex-row sm:items-center",
        "sm:justify-between",
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        <AlertTriangle
          size={21}
          className="mt-0.5 shrink-0 text-warning"
          aria-hidden="true"
        />

        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-warning">
            Some dashboard information is unavailable
          </h3>

          <p
            className={cn(
              "mt-1 text-sm leading-relaxed",
              "text-muted-foreground",
            )}
          >
            Available information is still displayed.
            Retry to reload the dashboard.
          </p>
        </div>
      </div>

      <button
        type="button"
        disabled={isFetching}
        onClick={() => {
          void onRetry();
        }}
        className={cn(
          "inline-flex min-h-10 shrink-0",
          "items-center justify-center gap-2",
          "rounded-control",
          "border border-border",
          "bg-surface px-4",
          "text-sm font-medium text-foreground",
          "transition-smooth",
          "hover:bg-surface-hover",
          "focus-visible:outline-none",
          "focus-visible:ring-2",
          "focus-visible:ring-ring",
          "disabled:cursor-not-allowed",
          "disabled:opacity-60",
        )}
      >
        <RefreshCw
          size={15}
          aria-hidden="true"
          className={cn(
            isFetching &&
              "motion-safe:animate-spin",
          )}
        />

        {isFetching
          ? "Retrying..."
          : "Retry"}
      </button>
    </div>
  );
}

// ============================================================
// BACKGROUND REFRESH INDICATOR
// ============================================================

export function MentorDashboardRefreshing({
  className,
}: {
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "inline-flex items-center gap-2",
        "text-xs text-muted-foreground",
        className,
      )}
    >
      <LoaderCircle
        size={14}
        aria-hidden="true"
        className="motion-safe:animate-spin"
      />

      <span>Updating dashboard...</span>
    </div>
  );
}

// ============================================================
// CENTRALIZED DASHBOARD FEEDBACK
// ============================================================

export function MentorDashboardFeedback({
  isLoading,
  isFetching,
  hasData,
  hasPartialError,
  hasCompleteError,
  onRetry,
  className,
}: MentorDashboardFeedbackProps) {
  // Initial dashboard loading.

  if (isLoading && !hasData) {
    return (
      <MentorDashboardSkeleton
        className={className}
      />
    );
  }

  // No dashboard data could be retrieved.

  if (hasCompleteError) {
    return (
      <MentorDashboardError
        isFetching={isFetching}
        onRetry={onRetry}
        className={className}
      />
    );
  }

  // Some queries failed, but other data is available.

  if (hasPartialError) {
    return (
      <MentorDashboardPartialError
        isFetching={isFetching}
        onRetry={onRetry}
        className={className}
      />
    );
  }

  // Background data refresh.

  if (isFetching && hasData) {
    return (
      <MentorDashboardRefreshing
        className={className}
      />
    );
  }

  // Normal dashboard state.

  return null;
}

export default MentorDashboardFeedback;