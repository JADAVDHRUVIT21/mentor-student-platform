/**
 * Mentor Student Platform
 * Student Dashboard Statistics Component
 */

import {
  AlertCircle,
  CalendarDays,
  CalendarClock,
  CheckCircle2,
  Clock3,
  RefreshCw,
} from "lucide-react";

import type { LucideIcon } from "lucide-react";

import type {
  StudentDashboardStatistics,
} from "../../hooks/useStudentDashboard";

import { cn } from "../../utils/cn";

// ============================================================
// STATISTIC STATE
// ============================================================

export interface StudentStatisticState {
  isLoading?: boolean;

  isFetching?: boolean;

  isError?: boolean;

  onRetry?: () => void | Promise<void>;
}

// ============================================================
// COMPONENT PROPS
// ============================================================

export interface StudentStatsProps {
  statistics: StudentDashboardStatistics;

  states?: Partial<
    Record<
      keyof StudentDashboardStatistics,
      StudentStatisticState
    >
  >;

  className?: string;
}

// ============================================================
// STATISTIC CARD CONFIGURATION
// ============================================================

interface StudentStatisticConfig {
  key: keyof StudentDashboardStatistics;

  title: string;

  description: string;

  icon: LucideIcon;

  iconClassName: string;
}

// ============================================================
// STATISTICS CONFIGURATION
// ============================================================

const STATISTIC_CONFIG: readonly StudentStatisticConfig[] = [
  {
    key: "totalSessions",

    title: "Total Sessions",

    description: "All your mentoring sessions",

    icon: CalendarDays,

    iconClassName:
      "bg-primary-soft text-primary",
  },

  {
    key: "pendingRequests",

    title: "Pending Requests",

    description: "Awaiting mentor confirmation",

    icon: Clock3,

    iconClassName:
      "bg-warning-soft text-warning",
  },

  {
    key: "upcomingSessions",

    title: "Upcoming Sessions",

    description: "Confirmed upcoming sessions",

    icon: CalendarClock,

    iconClassName:
      "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
  },

  {
    key: "completedSessions",

    title: "Completed Sessions",

    description: "Successfully completed sessions",

    icon: CheckCircle2,

    iconClassName:
      "bg-success-soft text-success",
  },
];

// ============================================================
// NUMBER FORMATTER
// ============================================================

const numberFormatter = new Intl.NumberFormat();

// ============================================================
// STATISTIC VALUE FORMATTER
// ============================================================

function formatStatisticValue(
  value: number | null,
): string {
  if (
    value === null ||
    !Number.isFinite(value) ||
    value < 0
  ) {
    return "—";
  }

  return numberFormatter.format(value);
}

// ============================================================
// INDIVIDUAL STATISTIC CARD PROPS
// ============================================================

interface StudentStatisticCardProps {
  config: StudentStatisticConfig;

  value: number | null;

  state?: StudentStatisticState;
}

// ============================================================
// STATISTIC CARD SKELETON
// ============================================================

function StudentStatisticCardSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading statistic"
      className={cn(
        "flex min-h-44 flex-col",

        "rounded-panel",

        "border border-border",

        "bg-surface",

        "p-4 sm:p-5",

        "shadow-soft",
      )}
    >
      <div
        aria-hidden="true"
        className={cn(
          "animate-pulse space-y-4",

          "motion-reduce:animate-none",
        )}
      >
        <div className="flex items-center justify-between">
          <div
            className={cn(
              "size-11",

              "rounded-control",

              "bg-surface-secondary",
            )}
          />

          <div
            className={cn(
              "h-3 w-12",

              "rounded-full",

              "bg-surface-secondary",
            )}
          />
        </div>

        <div
          className={cn(
            "h-4 w-28 max-w-full",

            "rounded-full",

            "bg-surface-secondary",
          )}
        />

        <div
          className={cn(
            "h-8 w-16",

            "rounded-control",

            "bg-surface-secondary",
          )}
        />

        <div
          className={cn(
            "h-3 w-full max-w-40",

            "rounded-full",

            "bg-surface-secondary",
          )}
        />
      </div>

      <span className="sr-only">
        Loading statistic
      </span>
    </div>
  );
}

// ============================================================
// INDIVIDUAL STATISTIC CARD
// ============================================================

function StudentStatisticCard({
  config,

  value,

  state,
}: StudentStatisticCardProps) {
  const Icon = config.icon;

  const isLoading =
    state?.isLoading === true;

  const isFetching =
    state?.isFetching === true;

  const isError =
    state?.isError === true;

  const hasValue =
    value !== null &&
    Number.isFinite(value) &&
    value >= 0;

  // ----------------------------------------------------------
  // Initial loading state
  // ----------------------------------------------------------

  if (isLoading && !hasValue && !isError) {
    return <StudentStatisticCardSkeleton />;
  }

  // ----------------------------------------------------------
  // Statistic card
  // ----------------------------------------------------------

  return (
    <article
      aria-busy={isFetching}
      className={cn(
        "group relative",

        "flex min-h-44 min-w-0 flex-col",

        "rounded-panel",

        "border border-border",

        "bg-surface",

        "p-4 sm:p-5",

        "shadow-soft",

        "transition-smooth",

        "hover:shadow-card",

        isError &&
          !hasValue &&
          "border-danger/30",
      )}
    >
      {/* ================================================== */}
      {/* CARD HEADER                                        */}
      {/* ================================================== */}

      <div
        className={cn(
          "mb-4 flex",

          "items-center justify-between",

          "gap-2",
        )}
      >
        {/* Statistic icon */}

        <div
          className={cn(
            "flex size-11 shrink-0",

            "items-center justify-center",

            "rounded-control",

            "transition-smooth",

            config.iconClassName,
          )}
        >
          <Icon
            size={22}
            strokeWidth={1.8}
            aria-hidden="true"
          />
        </div>

        {/* Background refresh indicator */}

        {isFetching && (
          <span
            role="status"
            className={cn(
              "inline-flex items-center gap-1.5",

              "text-xs",

              "text-muted-foreground",
            )}
          >
            <RefreshCw
              size={13}
              aria-hidden="true"
              className={cn(
                "animate-spin",

                "motion-reduce:animate-none",
              )}
            />

            <span className="hidden sm:inline">
              Updating
            </span>

            <span className="sr-only sm:hidden">
              Updating statistic
            </span>
          </span>
        )}
      </div>

      {/* ================================================== */}
      {/* STATISTIC INFORMATION                              */}
      {/* ================================================== */}

      <div className="min-w-0 flex-1">
        <h3
          className={cn(
            "text-sm font-medium",

            "leading-snug",

            "text-muted-foreground",
          )}
        >
          {config.title}
        </h3>

        {/* Actual backend value */}

        <div
          className={cn(
            "mt-2",

            "text-3xl font-semibold",

            "tracking-tight",

            "tabular-nums",

            "text-foreground",

            "sm:text-4xl",

            "wrap-break-word",
          )}
        >
          {formatStatisticValue(value)}
        </div>

        {/* Statistic description */}

        <p
          className={cn(
            "mt-2",

            "text-xs leading-relaxed",

            "text-muted-foreground",
          )}
        >
          {config.description}
        </p>
      </div>

      {/* ================================================== */}
      {/* ERROR STATE                                        */}
      {/* ================================================== */}

      {isError && (
        <div
          className={cn(
            "mt-4",

            "flex flex-wrap",

            "items-center justify-between",

            "gap-2",

            "border-t border-border",

            "pt-3",
          )}
        >
          <div
            role="status"
            className={cn(
              "flex items-center gap-1.5",

              "text-xs",

              hasValue
                ? "text-warning"
                : "text-danger",
            )}
          >
            <AlertCircle
              size={14}
              className="shrink-0"
              aria-hidden="true"
            />

            <span>
              {hasValue
                ? "Could not refresh"
                : "Unable to load"}
            </span>
          </div>

          {/* Retry action */}

          {state?.onRetry && (
            <button
              type="button"
              disabled={isFetching}
              aria-label={`Retry ${config.title}`}
              onClick={() => {
                void state.onRetry?.();
              }}
              className={cn(
                "inline-flex min-h-8",

                "items-center justify-center",

                "gap-1.5",

                "rounded-control",

                "px-2 py-1",

                "text-xs font-medium",

                "text-primary",

                "transition-smooth",

                "hover:bg-primary-soft",

                "focus-visible:outline-none",

                "focus-visible:ring-2",

                "focus-visible:ring-ring",

                "disabled:cursor-not-allowed",

                "disabled:opacity-50",
              )}
            >
              <RefreshCw
                size={13}
                aria-hidden="true"
                className={cn(
                  isFetching &&
                    "animate-spin motion-reduce:animate-none",
                )}
              />

              Retry
            </button>
          )}
        </div>
      )}
    </article>
  );
}

// ============================================================
// STUDENT STATISTICS COMPONENT
// ============================================================

export function StudentStats({
  statistics,

  states,

  className,
}: StudentStatsProps) {
  return (
    <section
      aria-labelledby="student-statistics-title"
      className={cn(
        "space-y-4",

        "animate-fade-in",

        "motion-reduce:animate-none",

        className,
      )}
    >
      {/* ================================================== */}
      {/* SECTION HEADER                                     */}
      {/* ================================================== */}

      <div>
        <h2
          id="student-statistics-title"
          className={cn(
            "text-lg font-semibold",

            "tracking-tight",

            "text-foreground",

            "sm:text-xl",
          )}
        >
          Learning Overview
        </h2>

        <p
          className={cn(
            "mt-1",

            "text-sm",

            "text-muted-foreground",
          )}
        >
          Track your mentoring sessions and
          learning activity.
        </p>
      </div>

      {/* ================================================== */}
      {/* RESPONSIVE STATISTICS GRID                         */}
      {/* ================================================== */}

      <div
        className={cn(
          "grid grid-cols-1",

          "gap-3",

          "sm:grid-cols-2 sm:gap-4",

          "xl:grid-cols-4",
        )}
      >
        {STATISTIC_CONFIG.map((config) => (
          <StudentStatisticCard
            key={config.key}
            config={config}
            value={statistics[config.key]}
            state={states?.[config.key]}
          />
        ))}
      </div>
    </section>
  );
}

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default StudentStats;