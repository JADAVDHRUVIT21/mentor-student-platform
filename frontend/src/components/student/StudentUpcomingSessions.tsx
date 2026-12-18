/**
 * Mentor Student Platform
 * Student Upcoming Sessions Component
 */

import { useState } from "react";

import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Code2,
  RefreshCw,
  Users,
} from "lucide-react";

import { Link } from "react-router-dom";

import { APP_ROUTES } from "../../config/navigation";

import {
  SESSION_STATUS,
  getProgrammingLanguageLabel,
} from "../../types/session";

import type {
  SessionDetailResponse,
} from "../../types/session";

import { cn } from "../../utils/cn";

// ============================================================
// COMPONENT PROPS
// ============================================================

export interface StudentUpcomingSessionsProps {
  sessions: readonly SessionDetailResponse[];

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

const dateFormatter = new Intl.DateTimeFormat(
  undefined,
  {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  },
);

const timeFormatter = new Intl.DateTimeFormat(
  undefined,
  {
    hour: "numeric",
    minute: "2-digit",
  },
);

const numberFormatter = new Intl.NumberFormat();

// ============================================================
// DATE HELPERS
// ============================================================

function parseDate(value: string): Date | null {
  const date = new Date(value);

  return Number.isFinite(date.getTime())
    ? date
    : null;
}

function formatSessionDate(value: string): string {
  const date = parseDate(value);

  return date
    ? dateFormatter.format(date)
    : "Date unavailable";
}

function formatSessionTime(
  startValue: string,
  endValue: string,
): string {
  const start = parseDate(startValue);

  const end = parseDate(endValue);

  if (!start || !end) {
    return "Time unavailable";
  }

  const isSameDay =
    start.toDateString() === end.toDateString();

  const startTime =
    timeFormatter.format(start);

  const endTime =
    timeFormatter.format(end);

  if (isSameDay) {
    return `${startTime} – ${endTime}`;
  }

  return (
    `${startTime} – ` +
    `${dateFormatter.format(end)}, ${endTime}`
  );
}

// ============================================================
// DURATION FORMATTER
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
// AVATAR INITIALS
// ============================================================

function getInitials(fullName: string): string {
  const words = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) {
    return "M";
  }

  if (words.length === 1) {
    return Array.from(words[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();
  }

  return (
    Array.from(words[0])[0] +
    Array.from(words[words.length - 1])[0]
  ).toUpperCase();
}

// ============================================================
// MENTOR AVATAR PROPS
// ============================================================

interface MentorAvatarProps {
  fullName: string;

  avatarUrl?: string | null;
}

// ============================================================
// MENTOR AVATAR
// ============================================================

function MentorAvatar({
  fullName,
  avatarUrl,
}: MentorAvatarProps) {
  const [failedUrl, setFailedUrl] =
    useState<string | null>(null);

  const normalizedUrl =
    avatarUrl?.trim() || null;

  const showImage =
    normalizedUrl !== null &&
    normalizedUrl !== failedUrl;

  return (
    <div
      className={cn(
        "flex size-12 shrink-0",
        "items-center justify-center",
        "overflow-hidden rounded-full",
        "border border-border",
        "bg-primary-soft text-primary",
        "sm:size-14",
      )}
    >
      {showImage ? (
        <img
          src={normalizedUrl}
          alt={`${fullName}'s profile`}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => {
            setFailedUrl(normalizedUrl);
          }}
          className="size-full object-cover"
        />
      ) : (
        <span
          aria-hidden="true"
          className="text-sm font-semibold sm:text-base"
        >
          {getInitials(fullName)}
        </span>
      )}
    </div>
  );
}

// ============================================================
// SESSION CARD PROPS
// ============================================================

export interface StudentUpcomingSessionCardProps {
  session: SessionDetailResponse;
}

// ============================================================
// INDIVIDUAL UPCOMING SESSION CARD
// ============================================================

export function StudentUpcomingSessionCard({
  session,
}: StudentUpcomingSessionCardProps) {
  const mentor = session.mentor;

  const mentorName =
    mentor.full_name.trim() || "Mentor";

  const sessionDate =
    formatSessionDate(
      session.scheduled_start,
    );

  const sessionTime =
    formatSessionTime(
      session.scheduled_start,
      session.scheduled_end,
    );

  const duration =
    formatDuration(
      session.duration_minutes,
    );

  const language =
    getProgrammingLanguageLabel(
      session.programming_language,
    );

  return (
    <article
      className={cn(
        "min-w-0 rounded-panel",
        "border border-border",
        "bg-background",
        "p-4 sm:p-5",
        "transition-smooth",
        "hover:shadow-soft",
      )}
    >
      {/* Mentor information and status */}

      <div
        className={cn(
          "flex flex-wrap items-start",
          "justify-between gap-3",
        )}
      >
        <div className="flex min-w-0 items-center gap-3">
          <MentorAvatar
            fullName={mentorName}
            avatarUrl={mentor.avatar_url}
          />

          <div className="min-w-0">
            <p
              className={cn(
                "text-xs",
                "text-muted-foreground",
              )}
            >
              Your Mentor
            </p>

            <h3
              className={cn(
                "mt-0.5 wrap-break-word",
                "text-sm font-semibold",
                "text-foreground",
                "sm:text-base",
              )}
            >
              {mentorName}
            </h3>
          </div>
        </div>

        {/* Confirmed status */}

        <span
          className={cn(
            "inline-flex shrink-0",
            "items-center gap-1.5",
            "rounded-full",
            "bg-success-soft",
            "px-2.5 py-1",
            "text-xs font-medium",
            "text-success",
          )}
        >
          <CheckCircle2
            size={13}
            aria-hidden="true"
          />

          Confirmed
        </span>
      </div>

      {/* Session information */}

      <div className="mt-4">
        <h4
          className={cn(
            "wrap-break-word",
            "text-base font-semibold",
            "tracking-tight",
            "text-foreground",
          )}
        >
          {session.title}
        </h4>

        {session.description?.trim() && (
          <p
            className={cn(
              "mt-2 line-clamp-3",
              "wrap-break-word",
              "text-sm leading-relaxed",
              "text-muted-foreground",
            )}
          >
            {session.description}
          </p>
        )}
      </div>

      {/* Session schedule */}

      <div
        className={cn(
          "mt-4 grid grid-cols-1",
          "gap-3",
          "rounded-control",
          "bg-surface-secondary",
          "p-3",
          "sm:grid-cols-2",
        )}
      >
        {/* Date */}

        <div className="flex min-w-0 items-start gap-2.5">
          <CalendarDays
            size={17}
            aria-hidden="true"
            className="mt-0.5 shrink-0 text-primary"
          />

          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">
              Session Date
            </p>

            <p
              className={cn(
                "mt-0.5 text-sm font-medium",
                "text-foreground",
              )}
            >
              {sessionDate}
            </p>
          </div>
        </div>

        {/* Time */}

        <div className="flex min-w-0 items-start gap-2.5">
          <Clock3
            size={17}
            aria-hidden="true"
            className="mt-0.5 shrink-0 text-primary"
          />

          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">
              Local Time
            </p>

            <p
              className={cn(
                "mt-0.5 text-sm font-medium",
                "text-foreground",
              )}
            >
              {sessionTime}
            </p>
          </div>
        </div>
      </div>

      {/* Duration and programming language */}

      <div
        className={cn(
          "mt-4 flex flex-wrap",
          "items-center gap-2",
        )}
      >
        <span
          className={cn(
            "inline-flex items-center gap-1.5",
            "rounded-full",
            "border border-border",
            "bg-surface px-2.5 py-1",
            "text-xs text-muted-foreground",
          )}
        >
          <CalendarClock
            size={14}
            aria-hidden="true"
          />

          {duration}
        </span>

        <span
          className={cn(
            "inline-flex items-center gap-1.5",
            "rounded-full",
            "bg-primary-soft",
            "px-2.5 py-1",
            "text-xs font-medium",
            "text-primary",
          )}
        >
          <Code2
            size={14}
            aria-hidden="true"
          />

          {language}
        </span>
      </div>
    </article>
  );
}

// ============================================================
// UPCOMING SESSION SKELETON
// ============================================================

function UpcomingSessionSkeleton() {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "rounded-panel",
        "border border-border",
        "bg-background",
        "p-4 sm:p-5",
      )}
    >
      <div
        className={cn(
          "animate-pulse space-y-4",
          "motion-reduce:animate-none",
        )}
      >
        <div className="flex items-center gap-3">
          <div
            className={cn(
              "size-12 shrink-0",
              "rounded-full",
              "bg-surface-secondary",
            )}
          />

          <div className="flex-1 space-y-2">
            <div className="h-3 w-20 rounded-full bg-surface-secondary" />

            <div className="h-4 w-32 max-w-full rounded-full bg-surface-secondary" />
          </div>

          <div className="h-6 w-20 rounded-full bg-surface-secondary" />
        </div>

        <div className="h-5 w-3/4 rounded-control bg-surface-secondary" />

        <div className="h-3 w-full rounded-full bg-surface-secondary" />

        <div className="h-3 w-2/3 rounded-full bg-surface-secondary" />

        <div
          className={cn(
            "grid grid-cols-2 gap-3",
            "rounded-control",
            "bg-surface-secondary",
            "p-3",
          )}
        >
          <div className="space-y-2">
            <div className="h-3 w-16 rounded-full bg-muted" />

            <div className="h-4 w-full max-w-28 rounded-full bg-muted" />
          </div>

          <div className="space-y-2">
            <div className="h-3 w-16 rounded-full bg-muted" />

            <div className="h-4 w-full max-w-28 rounded-full bg-muted" />
          </div>
        </div>

        <div className="flex gap-2">
          <div className="h-6 w-16 rounded-full bg-surface-secondary" />

          <div className="h-6 w-20 rounded-full bg-surface-secondary" />
        </div>
      </div>
    </div>
  );
}

// ============================================================
// LOADING STATE
// ============================================================

function UpcomingSessionsLoading() {
  return (
    <div
      role="status"
      aria-label="Loading upcoming sessions"
      className="space-y-3"
    >
      <UpcomingSessionSkeleton />

      <UpcomingSessionSkeleton />

      <span className="sr-only">
        Loading upcoming sessions
      </span>
    </div>
  );
}

// ============================================================
// EMPTY STATE
// ============================================================

function UpcomingSessionsEmpty() {
  return (
    <div
      className={cn(
        "flex flex-col",
        "items-center justify-center",
        "rounded-panel",
        "border border-dashed border-border",
        "bg-background",
        "px-4 py-10",
        "text-center",
      )}
    >
      <div
        className={cn(
          "mb-4 flex size-16",
          "items-center justify-center",
          "rounded-window",
          "bg-primary-soft text-primary",
        )}
      >
        <CalendarClock
          size={30}
          strokeWidth={1.6}
          aria-hidden="true"
        />
      </div>

      <h3 className="text-base font-semibold text-foreground">
        No upcoming sessions
      </h3>

      <p
        className={cn(
          "mt-2 max-w-xs",
          "text-sm leading-relaxed",
          "text-muted-foreground",
        )}
      >
        Your confirmed mentoring sessions
        will appear here once a mentor
        accepts your booking request.
      </p>

      <Link
        to={APP_ROUTES.STUDENT.DISCOVER_MENTORS}
        className={cn(
          "mt-5 inline-flex min-h-10",
          "items-center justify-center gap-2",
          "rounded-control",
          "bg-primary px-4 py-2",
          "text-sm font-medium",
          "text-primary-foreground",
          "transition-smooth",
          "hover:bg-primary-hover",
          "focus-visible:outline-none",
          "focus-visible:ring-2",
          "focus-visible:ring-ring",
        )}
      >
        <Users
          size={16}
          aria-hidden="true"
        />

        Find Mentors
      </Link>
    </div>
  );
}

// ============================================================
// ERROR STATE PROPS
// ============================================================

interface UpcomingSessionsErrorProps {
  message?: string | null;

  hasCachedData: boolean;

  isFetching: boolean;

  onRetry?: () => void | Promise<void>;
}

// ============================================================
// ERROR STATE
// ============================================================

function UpcomingSessionsError({
  message,
  hasCachedData,
  isFetching,
  onRetry,
}: UpcomingSessionsErrorProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col gap-3",
        "rounded-panel border",
        "p-4",
        "sm:flex-row sm:items-start",
        hasCachedData
          ? "border-warning/20 bg-warning-soft"
          : "border-danger/20 bg-danger-soft",
      )}
    >
      <AlertCircle
        size={21}
        aria-hidden="true"
        className={cn(
          "shrink-0",
          hasCachedData
            ? "text-warning"
            : "text-danger",
        )}
      />

      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-semibold text-foreground">
          {hasCachedData
            ? "Could not refresh sessions"
            : "Unable to load upcoming sessions"}
        </h3>

        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          {message ||
            "Something went wrong while loading your sessions. Please try again."}
        </p>

        {hasCachedData && (
          <p className="mt-2 text-xs text-muted-foreground">
            Previously loaded session information
            is displayed below and may be outdated.
          </p>
        )}
      </div>

      {onRetry && (
        <button
          type="button"
          disabled={isFetching}
          onClick={() => {
            void onRetry();
          }}
          className={cn(
            "inline-flex min-h-9 shrink-0",
            "items-center justify-center gap-2",
            "rounded-control",
            "border border-border",
            "bg-surface px-3 py-2",
            "text-xs font-medium",
            "text-foreground",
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
            size={14}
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
  );
}

// ============================================================
// STUDENT UPCOMING SESSIONS COMPONENT
// ============================================================

export function StudentUpcomingSessions({
  sessions,

  total = null,

  hasMore = false,

  isLoading = false,

  isFetching = false,

  isError = false,

  errorMessage,

  onRetry,

  className,
}: StudentUpcomingSessionsProps) {
  // ----------------------------------------------------------
  // Only display confirmed sessions
  // ----------------------------------------------------------

  const confirmedSessions = sessions.filter(
    (session) =>
      session.status === SESSION_STATUS.CONFIRMED,
  );

  const hasSessions =
    confirmedSessions.length > 0;

  const showLoading =
    isLoading && !hasSessions && !isError;

  const showEmpty =
    !isLoading &&
    !isFetching &&
    !isError &&
    !hasSessions;

  const showRefreshing =
    isFetching && !showLoading;

  const hasValidTotal =
    total !== null &&
    Number.isFinite(total) &&
    total >= 0;

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <section
      aria-labelledby="student-upcoming-sessions-title"
      aria-busy={isFetching}
      className={cn(
        "min-w-0 rounded-window",
        "border border-border",
        "bg-surface",
        "p-4 sm:p-5 lg:p-6",
        "shadow-soft",
        "animate-fade-in",
        "motion-reduce:animate-none",
        className,
      )}
    >
      {/* ================================================== */}
      {/* SECTION HEADER                                     */}
      {/* ================================================== */}

      <div
        className={cn(
          "mb-5 flex flex-wrap",
          "items-start justify-between",
          "gap-3",
        )}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id="student-upcoming-sessions-title"
              className={cn(
                "text-lg font-semibold",
                "tracking-tight",
                "text-foreground",
                "sm:text-xl",
              )}
            >
              Upcoming Sessions
            </h2>

            {hasValidTotal && (
              <span
                className={cn(
                  "rounded-full",
                  "bg-primary-soft",
                  "px-2.5 py-1",
                  "text-xs font-medium",
                  "tabular-nums text-primary",
                )}
              >
                {numberFormatter.format(total)}
              </span>
            )}
          </div>

          <p className="mt-1 text-sm text-muted-foreground">
            Your confirmed mentoring sessions.
          </p>
        </div>

        <Link
          to={APP_ROUTES.STUDENT.SESSIONS}
          className={cn(
            "inline-flex min-h-9",
            "items-center gap-1.5",
            "rounded-control",
            "px-2 py-1",
            "text-sm font-medium",
            "text-primary",
            "transition-smooth",
            "hover:bg-primary-soft",
            "focus-visible:outline-none",
            "focus-visible:ring-2",
            "focus-visible:ring-ring",
          )}
        >
          View All

          <ArrowRight
            size={15}
            aria-hidden="true"
          />
        </Link>
      </div>

      {/* ================================================== */}
      {/* BACKGROUND REFRESH                                 */}
      {/* ================================================== */}

      {showRefreshing && (
        <div
          role="status"
          className={cn(
            "mb-3 flex items-center gap-2",
            "text-xs text-muted-foreground",
          )}
        >
          <RefreshCw
            size={13}
            aria-hidden="true"
            className="animate-spin motion-reduce:animate-none"
          />

          Updating sessions...
        </div>
      )}

      {/* ================================================== */}
      {/* ERROR STATE                                        */}
      {/* ================================================== */}

      {isError && (
        <div className={cn(hasSessions && "mb-4")}>
          <UpcomingSessionsError
            message={errorMessage}
            hasCachedData={hasSessions}
            isFetching={isFetching}
            onRetry={onRetry}
          />
        </div>
      )}

      {/* ================================================== */}
      {/* LOADING STATE                                      */}
      {/* ================================================== */}

      {showLoading && (
        <UpcomingSessionsLoading />
      )}

      {/* ================================================== */}
      {/* EMPTY STATE                                        */}
      {/* ================================================== */}

      {showEmpty && (
        <UpcomingSessionsEmpty />
      )}

      {/* ================================================== */}
      {/* ACTUAL UPCOMING SESSIONS                           */}
      {/* ================================================== */}

      {hasSessions && (
        <div className="space-y-3">
          {confirmedSessions.map((session) => (
            <StudentUpcomingSessionCard
              key={session.id}
              session={session}
            />
          ))}
        </div>
      )}

      {/* ================================================== */}
      {/* PAGINATION FOOTER                                  */}
      {/* ================================================== */}

      {hasSessions && hasMore && (
        <div
          className={cn(
            "mt-4 flex flex-wrap",
            "items-center justify-between",
            "gap-3",
            "border-t border-border",
            "pt-4",
          )}
        >
          <p className="text-xs text-muted-foreground">
            {hasValidTotal
              ? `Showing ${confirmedSessions.length} of ${numberFormatter.format(total)} sessions`
              : `Showing ${confirmedSessions.length} sessions`}
          </p>

          <Link
            to={APP_ROUTES.STUDENT.SESSIONS}
            className={cn(
              "inline-flex items-center gap-1.5",
              "rounded-control",
              "px-2 py-1",
              "text-sm font-medium",
              "text-primary",
              "transition-smooth",
              "hover:bg-primary-soft",
              "focus-visible:outline-none",
              "focus-visible:ring-2",
              "focus-visible:ring-ring",
            )}
          >
            See More

            <ArrowRight
              size={15}
              aria-hidden="true"
            />
          </Link>
        </div>
      )}
    </section>
  );
}

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default StudentUpcomingSessions;