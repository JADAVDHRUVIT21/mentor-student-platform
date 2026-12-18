/**
 * Mentor Student Platform
 * Mentor Dashboard Availability Overview
 */

import {
  useEffect,
  useState,
} from "react";

import {
  ArrowRight,
  CalendarClock,
  CalendarDays,
  Clock3,
  Plus,
  RefreshCw,
  AlertCircle,
} from "lucide-react";

import { Link } from "react-router-dom";

import {
  AVAILABILITY_STATUS,
  getAvailabilityStatus,
  getAvailabilityStatusLabel,
} from "../../types/availability";

import type {
  MentorAvailabilityResponse,
  AvailabilityStatus,
} from "../../types/availability";

import { APP_ROUTES } from "../../config/navigation";

import { cn } from "../../utils/cn";

// ============================================================
// COMPONENT PROPS
// ============================================================

export interface MentorAvailabilityOverviewProps {
  slots: readonly MentorAvailabilityResponse[];

  total?: number | null;

  hasMore?: boolean;

  isLoading?: boolean;

  isFetching?: boolean;

  isError?: boolean;

  errorMessage?: string | null;

  onRetry?: () => void | Promise<void>;

  className?: string;
}

// ============================================================
// DATE FORMATTERS
// ============================================================

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});

const timeFormatter = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
});

const dayFormatter = new Intl.DateTimeFormat(undefined, {
  day: "2-digit",
});

const monthFormatter = new Intl.DateTimeFormat(undefined, {
  month: "short",
});

// ============================================================
// DATE UTILITIES
// ============================================================

function parseDate(value: string): Date | null {
  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? null
    : date;
}

function formatDate(value: string): string {
  const date = parseDate(value);

  return date
    ? dateFormatter.format(date)
    : "Date unavailable";
}

function formatTimeRange(
  startValue: string,
  endValue: string,
): string {
  const start = parseDate(startValue);

  const end = parseDate(endValue);

  if (!start || !end) {
    return "Time unavailable";
  }

  const isSameDay =
    start.getFullYear() === end.getFullYear() &&
    start.getMonth() === end.getMonth() &&
    start.getDate() === end.getDate();

  if (!isSameDay) {
    return (
      `${dateFormatter.format(start)}, ` +
      `${timeFormatter.format(start)} – ` +
      `${dateFormatter.format(end)}, ` +
      `${timeFormatter.format(end)}`
    );
  }

  return (
    `${timeFormatter.format(start)} – ` +
    `${timeFormatter.format(end)}`
  );
}

// ============================================================
// DURATION FORMATTING
// ============================================================

function formatDuration(minutes: number): string {
  if (
    !Number.isFinite(minutes) ||
    minutes <= 0
  ) {
    return "Duration unavailable";
  }

  const totalMinutes = Math.round(minutes);

  const hours = Math.floor(totalMinutes / 60);

  const remainingMinutes = totalMinutes % 60;

  if (hours === 0) {
    return `${remainingMinutes} min`;
  }

  if (remainingMinutes === 0) {
    return `${hours} hr`;
  }

  return `${hours} hr ${remainingMinutes} min`;
}

// ============================================================
// AVAILABILITY STATUS STYLES
// ============================================================

const STATUS_STYLES: Record<
  AvailabilityStatus,
  {
    container: string;
    dot: string;
  }
> = {
  [AVAILABILITY_STATUS.UPCOMING]: {
    container: "bg-primary-soft text-primary",
    dot: "bg-primary",
  },

  [AVAILABILITY_STATUS.IN_PROGRESS]: {
    container: "bg-warning-soft text-warning",
    dot: "bg-warning",
  },

  [AVAILABILITY_STATUS.PAST]: {
    container: "bg-surface-secondary text-muted-foreground",
    dot: "bg-muted-foreground",
  },

  [AVAILABILITY_STATUS.INACTIVE]: {
    container: "bg-danger-soft text-danger",
    dot: "bg-danger",
  },

  [AVAILABILITY_STATUS.UNKNOWN]: {
    container: "bg-surface-secondary text-muted-foreground",
    dot: "bg-muted-foreground",
  },
};

// ============================================================
// AVAILABILITY STATUS BADGE
// ============================================================

function AvailabilityStatusBadge({
  status,
}: {
  status: AvailabilityStatus;
}) {
  const styles = STATUS_STYLES[status];

  return (
    <span
      className={cn(
        "inline-flex shrink-0",
        "items-center gap-1.5",
        "rounded-full px-2.5 py-1",
        "text-xs font-medium",
        styles.container,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 rounded-full",
          styles.dot,
        )}
      />

      {getAvailabilityStatusLabel(status)}
    </span>
  );
}

// ============================================================
// AVAILABILITY DATE TILE
// ============================================================

function AvailabilityDateTile({
  startTime,
}: {
  startTime: string;
}) {
  const date = parseDate(startTime);

  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex min-h-16 w-16 shrink-0",
        "flex-col items-center justify-center",
        "rounded-panel",
        "border border-cyan-500/10",
        "bg-cyan-500/10 text-cyan-700",
        "dark:text-cyan-400",
        "sm:min-h-20 sm:w-20",
      )}
    >
      {date ? (
        <>
          <span className="text-xs font-semibold uppercase tracking-wide">
            {monthFormatter.format(date)}
          </span>

          <span className="mt-1 text-2xl font-bold leading-none tabular-nums sm:text-3xl">
            {dayFormatter.format(date)}
          </span>
        </>
      ) : (
        <CalendarDays size={24} />
      )}
    </div>
  );
}

// ============================================================
// AVAILABILITY SLOT CARD
// ============================================================

interface AvailabilitySlotCardProps {
  slot: MentorAvailabilityResponse;

  currentTime: number;
}

export function AvailabilitySlotCard({
  slot,
  currentTime,
}: AvailabilitySlotCardProps) {
  const status = getAvailabilityStatus(
    slot,
    currentTime,
  );

  return (
    <article
      className={cn(
        "min-w-0 rounded-panel",
        "border border-border",
        "bg-surface p-4",
        "transition-smooth",
        "hover:border-primary/20",
        "hover:shadow-soft",
      )}
    >
      <div className="flex items-start gap-3 sm:gap-4">
        <AvailabilityDateTile
          startTime={slot.start_time}
        />

        <div className="min-w-0 flex-1">
          {/* Date and status */}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3
              className={cn(
                "text-sm font-semibold",
                "text-foreground sm:text-base",
              )}
            >
              {formatDate(slot.start_time)}
            </h3>

            <AvailabilityStatusBadge
              status={status}
            />
          </div>

          {/* Time range */}

          <div
            className={cn(
              "mt-2 flex items-start gap-2",
              "text-sm text-muted-foreground",
            )}
          >
            <Clock3
              size={15}
              className="mt-0.5 shrink-0"
              aria-hidden="true"
            />

            <span className="wrap-break-word">
              {formatTimeRange(
                slot.start_time,
                slot.end_time,
              )}
            </span>
          </div>

          {/* Duration and active status */}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1.5",
                "rounded-control",
                "bg-surface-secondary px-2.5 py-1",
                "text-xs text-muted-foreground",
              )}
            >
              <CalendarClock
                size={13}
                aria-hidden="true"
              />

              {formatDuration(
                slot.duration_minutes,
              )}
            </span>

            <span
              className={cn(
                "inline-flex items-center gap-1.5",
                "rounded-control px-2.5 py-1",
                "text-xs font-medium",
                slot.is_active
                  ? "bg-success-soft text-success"
                  : "bg-surface-secondary text-muted-foreground",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "size-1.5 rounded-full",
                  slot.is_active
                    ? "bg-success"
                    : "bg-muted-foreground",
                )}
              />

              {slot.is_active
                ? "Active"
                : "Inactive"}
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}

// ============================================================
// LOADING SKELETON
// ============================================================

function AvailabilitySlotSkeleton() {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "rounded-panel border border-border",
        "bg-surface p-4",
        "motion-safe:animate-pulse",
      )}
    >
      <div className="flex items-start gap-4">
        <div
          className={cn(
            "size-16 shrink-0 rounded-panel",
            "bg-surface-secondary sm:size-20",
          )}
        />

        <div className="min-w-0 flex-1 space-y-3">
          <div className="h-4 w-3/4 rounded-md bg-surface-secondary" />

          <div className="h-3 w-1/2 rounded-md bg-surface-secondary" />

          <div className="flex gap-2">
            <div className="h-6 w-20 rounded-md bg-surface-secondary" />

            <div className="h-6 w-16 rounded-md bg-surface-secondary" />
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// EMPTY STATE
// ============================================================

function AvailabilityEmptyState() {
  return (
    <div
      className={cn(
        "flex flex-col items-center",
        "justify-center px-4 py-10",
        "text-center sm:py-12",
      )}
    >
      <div
        className={cn(
          "mb-4 flex size-16",
          "items-center justify-center",
          "rounded-panel",
          "bg-cyan-500/10 text-cyan-700",
          "dark:text-cyan-400",
        )}
      >
        <CalendarClock
          size={30}
          strokeWidth={1.6}
          aria-hidden="true"
        />
      </div>

      <h3 className="text-base font-semibold text-foreground">
        No active availability slots
      </h3>

      <p
        className={cn(
          "mt-2 max-w-xs",
          "text-sm leading-relaxed",
          "text-muted-foreground",
        )}
      >
        Set your mentoring schedule so students
        can request sessions during your
        available time.
      </p>

      <Link
        to={APP_ROUTES.MENTOR.AVAILABILITY}
        className={cn(
          "mt-5 inline-flex min-h-11",
          "items-center justify-center gap-2",
          "rounded-control",
          "bg-primary px-4",
          "text-sm font-medium",
          "text-primary-foreground",
          "transition-smooth",
          "hover:bg-primary-hover",
          "focus-visible:outline-none",
          "focus-visible:ring-2",
          "focus-visible:ring-ring",
        )}
      >
        <Plus size={17} aria-hidden="true" />

        Set Availability
      </Link>
    </div>
  );
}

// ============================================================
// ERROR STATE
// ============================================================

interface AvailabilityErrorProps {
  message?: string | null;

  hasCachedData: boolean;

  isFetching: boolean;

  onRetry?: () => void | Promise<void>;
}

function AvailabilityError({
  message,
  hasCachedData,
  isFetching,
  onRetry,
}: AvailabilityErrorProps) {
  return (
    <div
      role="alert"
      className={cn(
        "rounded-panel",
        "border border-danger/20",
        "bg-danger-soft p-4",
      )}
    >
      <div className="flex items-start gap-3">
        <AlertCircle
          size={20}
          className="mt-0.5 shrink-0 text-danger"
          aria-hidden="true"
        />

        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-danger">
            {hasCachedData
              ? "Unable to refresh availability"
              : "Unable to load availability"}
          </h3>

          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            {message ||
              "Please check your connection and try again."}
          </p>

          {hasCachedData && (
            <p className="mt-2 text-xs text-muted-foreground">
              Showing previously loaded availability.
            </p>
          )}

          {onRetry && (
            <button
              type="button"
              disabled={isFetching}
              onClick={() => {
                void onRetry();
              }}
              className={cn(
                "mt-3 inline-flex min-h-10",
                "items-center gap-2",
                "rounded-control",
                "border border-border",
                "bg-surface px-3",
                "text-sm font-medium text-foreground",
                "transition-smooth",
                "hover:bg-surface-hover",
                "focus-visible:outline-none",
                "focus-visible:ring-2",
                "focus-visible:ring-ring",
                "disabled:cursor-not-allowed",
                "disabled:opacity-50",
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
                : "Try Again"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================
// MAIN AVAILABILITY OVERVIEW COMPONENT
// ============================================================

export function MentorAvailabilityOverview({
  slots,
  total = null,
  hasMore = false,
  isLoading = false,
  isFetching = false,
  isError = false,
  errorMessage,
  onRetry,
  className,
}: MentorAvailabilityOverviewProps) {
  const [currentTime, setCurrentTime] =
    useState(() => Date.now());

  // Update time-based status while the dashboard is open.

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrentTime(Date.now());
    }, 30_000);

    return () => {
      window.clearInterval(timer);
    };
  }, []);

  const hasSlots = slots.length > 0;

  const showLoading =
    isLoading && !hasSlots;

  const showEmpty =
    !isLoading &&
    !isFetching &&
    !isError &&
    !hasSlots;

  const validTotal =
    total !== null &&
    Number.isSafeInteger(total) &&
    total >= 0;

  return (
    <section
      aria-labelledby="mentor-availability-title"
      aria-busy={isLoading || isFetching}
      className={cn(
        "min-w-0 overflow-hidden",
        "rounded-panel border border-border",
        "bg-surface shadow-soft",
        className,
      )}
    >
      {/* Section header */}

      <div
        className={cn(
          "flex flex-wrap items-center",
          "justify-between gap-3",
          "border-b border-border",
          "p-4 sm:p-5",
        )}
      >
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={cn(
              "flex size-11 shrink-0",
              "items-center justify-center",
              "rounded-control",
              "bg-cyan-500/10 text-cyan-700",
              "dark:text-cyan-400",
            )}
          >
            <CalendarClock
              size={22}
              aria-hidden="true"
            />
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="mentor-availability-title"
                className={cn(
                  "text-base font-semibold",
                  "tracking-tight text-foreground",
                  "sm:text-lg",
                )}
              >
                Availability
              </h2>

              {validTotal && (
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5",
                    "bg-cyan-500/10 text-cyan-700",
                    "dark:text-cyan-400",
                    "text-xs font-semibold tabular-nums",
                  )}
                >
                  {total}
                </span>
              )}

              {isFetching && !showLoading && (
                <RefreshCw
                  size={14}
                  aria-label="Refreshing availability"
                  className={cn(
                    "text-muted-foreground",
                    "motion-safe:animate-spin",
                  )}
                />
              )}
            </div>

            <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
              Your active mentoring schedule.
            </p>
          </div>
        </div>

        <Link
          to={APP_ROUTES.MENTOR.AVAILABILITY}
          className={cn(
            "inline-flex min-h-10",
            "items-center gap-1.5",
            "rounded-control px-3",
            "text-sm font-medium text-primary",
            "transition-smooth",
            "hover:bg-primary-soft",
            "focus-visible:outline-none",
            "focus-visible:ring-2",
            "focus-visible:ring-ring",
          )}
        >
          Manage

          <ArrowRight
            size={15}
            aria-hidden="true"
          />
        </Link>
      </div>

      {/* Availability content */}

      <div className="space-y-3 p-4 sm:p-5">
        {showLoading && (
          <div
            role="status"
            aria-label="Loading availability"
            className="space-y-3"
          >
            <AvailabilitySlotSkeleton />

            <AvailabilitySlotSkeleton />

            <AvailabilitySlotSkeleton />
          </div>
        )}

        {isError && (
          <AvailabilityError
            message={errorMessage}
            hasCachedData={hasSlots}
            isFetching={isFetching}
            onRetry={onRetry}
          />
        )}

        {showEmpty && (
          <AvailabilityEmptyState />
        )}

        {slots.map((slot) => (
          <AvailabilitySlotCard
            key={slot.id}
            slot={slot}
            currentTime={currentTime}
          />
        ))}

        {hasSlots && (
          <div
            className={cn(
              "rounded-control",
              "bg-surface-secondary/60",
              "px-3 py-2.5",
            )}
          >
            <p className="text-xs leading-relaxed text-muted-foreground">
              Times are displayed in your local
              timezone. Active slots are not
              necessarily available for booking.
            </p>
          </div>
        )}
      </div>

      {/* Section footer */}

      {hasSlots && (
        <div
          className={cn(
            "flex flex-wrap items-center",
            "justify-between gap-3",
            "border-t border-border",
            "bg-surface-secondary/40",
            "px-4 py-3 sm:px-5",
          )}
        >
          <p className="text-xs text-muted-foreground">
            {validTotal
              ? `Showing ${slots.length} of ${total} active slots`
              : `Showing ${slots.length} slots`}
          </p>

          <Link
            to={APP_ROUTES.MENTOR.AVAILABILITY}
            className={cn(
              "inline-flex min-h-10",
              "items-center gap-1.5",
              "rounded-control px-3",
              "text-xs font-medium text-primary",
              "transition-smooth",
              "hover:bg-primary-soft",
              "focus-visible:outline-none",
              "focus-visible:ring-2",
              "focus-visible:ring-ring",
            )}
          >
            {hasMore ? (
              <>
                View All Slots

                <ArrowRight
                  size={14}
                  aria-hidden="true"
                />
              </>
            ) : (
              <>
                <Plus
                  size={15}
                  aria-hidden="true"
                />

                Add Slot
              </>
            )}
          </Link>
        </div>
      )}
    </section>
  );
}

export default MentorAvailabilityOverview;