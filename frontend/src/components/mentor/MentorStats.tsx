/**
 * Mentor Student Platform
 * Mentor Dashboard Statistics
 */

import {
  CalendarDays,
  CalendarClock,
  Clock3,
  CheckCircle2,
  Layers,
  RefreshCw,
  AlertCircle,
} from "lucide-react";

import type { LucideIcon } from "lucide-react";

import type {
  MentorDashboardStatistics,
} from "../../hooks/useMentorDashboard";

import { cn } from "../../utils/cn";

// ============================================================
// TYPES
// ============================================================

type StatisticVariant =
  | "blue"
  | "orange"
  | "purple"
  | "green"
  | "cyan";

type StatisticKey = keyof MentorDashboardStatistics;

interface StatisticConfiguration {
  key: StatisticKey;
  title: string;
  description: string;
  icon: LucideIcon;
  variant: StatisticVariant;
}

export interface StatisticState {
  isLoading?: boolean;
  isFetching?: boolean;
  isError?: boolean;
  onRetry?: () => void | Promise<void>;
}

export interface MentorStatsProps {
  statistics: MentorDashboardStatistics;

  states?: Partial<
    Record<StatisticKey, StatisticState>
  >;

  className?: string;
}

// ============================================================
// STATISTIC CONFIGURATION
// ============================================================

const STATISTICS_CONFIG: readonly StatisticConfiguration[] = [
  {
    key: "totalSessions",
    title: "Total Sessions",
    description: "All session records",
    icon: Layers,
    variant: "blue",
  },
  {
    key: "pendingRequests",
    title: "Pending Requests",
    description: "Awaiting your response",
    icon: Clock3,
    variant: "orange",
  },
  {
    key: "upcomingSessions",
    title: "Upcoming Sessions",
    description: "Confirmed upcoming sessions",
    icon: CalendarDays,
    variant: "purple",
  },
  {
    key: "completedSessions",
    title: "Completed Sessions",
    description: "Successfully completed sessions",
    icon: CheckCircle2,
    variant: "green",
  },
  {
    key: "activeAvailabilitySlots",
    title: "Active Availability",
    description: "Active availability slots",
    icon: CalendarClock,
    variant: "cyan",
  },
];

// ============================================================
// STATISTIC VARIANT STYLES
// ============================================================

const VARIANT_STYLES: Record<
  StatisticVariant,
  {
    icon: string;
    decoration: string;
  }
> = {
  blue: {
    icon: cn(
      "bg-blue-500/10 text-blue-600",
      "dark:bg-blue-500/15 dark:text-blue-400",
    ),

    decoration: "bg-blue-500/5",
  },

  orange: {
    icon: cn(
      "bg-orange-500/10 text-orange-600",
      "dark:bg-orange-500/15 dark:text-orange-400",
    ),

    decoration: "bg-orange-500/5",
  },

  purple: {
    icon: cn(
      "bg-violet-500/10 text-violet-600",
      "dark:bg-violet-500/15 dark:text-violet-400",
    ),

    decoration: "bg-violet-500/5",
  },

  green: {
    icon: cn(
      "bg-emerald-500/10 text-emerald-600",
      "dark:bg-emerald-500/15 dark:text-emerald-400",
    ),

    decoration: "bg-emerald-500/5",
  },

  cyan: {
    icon: cn(
      "bg-cyan-500/10 text-cyan-700",
      "dark:bg-cyan-500/15 dark:text-cyan-400",
    ),

    decoration: "bg-cyan-500/5",
  },
};

// ============================================================
// NUMBER FORMATTING
// ============================================================

const statisticNumberFormatter = new Intl.NumberFormat();

function formatStatisticValue(
  value: number | null,
): string {
  if (
    value === null ||
    !Number.isSafeInteger(value) ||
    value < 0
  ) {
    return "—";
  }

  return statisticNumberFormatter.format(value);
}

// ============================================================
// STATISTIC CARD PROPS
// ============================================================

interface MentorStatCardProps {
  title: string;

  description: string;

  value: number | null;

  icon: LucideIcon;

  variant: StatisticVariant;

  state?: StatisticState;

  className?: string;
}

// ============================================================
// STATISTIC CARD
// ============================================================

export function MentorStatCard({
  title,
  description,
  value,
  icon: Icon,
  variant,
  state,
  className,
}: MentorStatCardProps) {
  const styles = VARIANT_STYLES[variant];

  const isLoading = state?.isLoading === true;

  const isFetching = state?.isFetching === true;

  const isError = state?.isError === true;

  const hasValue =
    value !== null &&
    Number.isSafeInteger(value) &&
    value >= 0;

  const showSkeleton = isLoading && !hasValue;

  return (
    <article
      aria-label={title}
      aria-busy={isLoading || isFetching}
      className={cn(
        "group relative isolate min-w-0",
        "overflow-hidden rounded-panel",
        "border border-border",
        "bg-surface p-4 shadow-soft",
        "sm:p-5",
        "transition-smooth",
        "hover:border-primary/20",
        "hover:shadow-card",
        className,
      )}
    >
      {/* Decorative background */}

      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute",
          "-right-12 -top-12 size-32",
          "rounded-full blur-2xl",
          styles.decoration,
        )}
      />

      {/* Icon and query status */}

      <div
        className={cn(
          "relative mb-5 flex",
          "items-start justify-between gap-2",
        )}
      >
        <div
          className={cn(
            "flex size-11 shrink-0",
            "items-center justify-center",
            "rounded-control",
            "sm:size-12",
            styles.icon,
          )}
        >
          <Icon
            size={23}
            strokeWidth={1.9}
            aria-hidden="true"
          />
        </div>

        {isFetching && !showSkeleton && (
          <span
            role="status"
            aria-label={`Refreshing ${title}`}
            className="text-muted-foreground"
          >
            <RefreshCw
              size={15}
              aria-hidden="true"
              className="motion-safe:animate-spin"
            />
          </span>
        )}
      </div>

      {/* Statistic title */}

      <h3
        className={cn(
          "relative text-sm font-medium",
          "leading-snug text-muted-foreground",
        )}
      >
        {title}
      </h3>

      {/* Statistic value */}

      <div className="relative mt-2 min-h-10">
        {showSkeleton ? (
          <div
            role="status"
            aria-label={`Loading ${title}`}
          >
            <div
              aria-hidden="true"
              className={cn(
                "h-9 w-20 rounded-control",
                "bg-surface-secondary",
                "motion-safe:animate-pulse",
              )}
            />
          </div>
        ) : (
          <p
            className={cn(
              "wrap-break-word",
              "text-3xl font-bold",
              "tracking-tight tabular-nums",
              "text-foreground",
              "sm:text-4xl",
              !hasValue &&
                "text-muted-foreground",
            )}
          >
            {formatStatisticValue(value)}
          </p>
        )}
      </div>

      {/* Statistic description */}

      <p
        className={cn(
          "relative mt-2",
          "text-xs leading-relaxed",
          "text-muted-foreground",
        )}
      >
        {description}
      </p>

      {/* Error state */}

      {isError && (
        <div
          className={cn(
            "relative mt-4",
            "border-t border-border pt-3",
          )}
        >
          <div
            role="alert"
            className={cn(
              "flex items-start gap-1.5",
              "text-xs text-danger",
            )}
          >
            <AlertCircle
              size={14}
              className="mt-0.5 shrink-0"
              aria-hidden="true"
            />

            <span>
              {hasValue
                ? "Could not refresh. Showing last available value."
                : "Unable to load this statistic."}
            </span>
          </div>

          {state?.onRetry && (
            <button
              type="button"
              disabled={isFetching}
              onClick={() => {
                void state.onRetry?.();
              }}
              className={cn(
                "mt-2 inline-flex min-h-9",
                "items-center gap-1.5",
                "rounded-control px-2",
                "text-xs font-medium text-primary",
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
                    "motion-safe:animate-spin",
                )}
              />

              {isFetching ? "Retrying..." : "Retry"}
            </button>
          )}
        </div>
      )}
    </article>
  );
}

// ============================================================
// MENTOR STATISTICS GRID
// ============================================================

export function MentorStats({
  statistics,
  states,
  className,
}: MentorStatsProps) {
  return (
    <section
      aria-labelledby="mentor-statistics-title"
      className={cn("space-y-4", className)}
    >
      {/* Section heading */}

      <div>
        <h2
          id="mentor-statistics-title"
          className={cn(
            "text-lg font-semibold",
            "tracking-tight text-foreground",
            "sm:text-xl",
          )}
        >
          Overview
        </h2>

        <p
          className={cn(
            "mt-1 text-sm",
            "text-muted-foreground",
          )}
        >
          Your mentoring activity at a glance.
        </p>
      </div>

      {/* Responsive statistics grid */}

      <div
        className={cn(
          "grid grid-cols-1 gap-3",
          "sm:grid-cols-2 sm:gap-4",
          "xl:grid-cols-3",
          "2xl:grid-cols-5",
        )}
      >
        {STATISTICS_CONFIG.map((statistic) => (
          <MentorStatCard
            key={statistic.key}
            title={statistic.title}
            description={statistic.description}
            icon={statistic.icon}
            variant={statistic.variant}
            value={statistics[statistic.key]}
            state={states?.[statistic.key]}
          />
        ))}
      </div>
    </section>
  );
}

export default MentorStats;