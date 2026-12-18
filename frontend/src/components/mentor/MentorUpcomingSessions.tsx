/**
 * Mentor Student Platform
 * Mentor Dashboard Upcoming Sessions
 */

import { useState } from "react";

import {
  ArrowRight,
  CalendarDays,
  CalendarClock,
  Clock3,
  Code2,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";

import { Link } from "react-router-dom";

import {
  getProgrammingLanguageLabel,
  getSessionStatusLabel,
  SESSION_STATUS,
} from "../../types/session";

import type {
  SessionDetailResponse,
  SessionParticipantResponse,
} from "../../types/session";

import { APP_ROUTES } from "../../config/navigation";

import { cn } from "../../utils/cn";

// ============================================================
// COMPONENT PROPS
// ============================================================

export interface MentorUpcomingSessionsProps {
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

function formatSessionDate(value: string): string {
  const date = parseDate(value);

  return date
    ? dateFormatter.format(date)
    : "Date unavailable";
}

function formatSessionTime(
  startTime: string,
  endTime: string,
): string {
  const start = parseDate(startTime);
  const end = parseDate(endTime);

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
// STUDENT INITIALS
// ============================================================

function getInitials(fullName: string): string {
  const names = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (names.length === 0) {
    return "S";
  }

  if (names.length === 1) {
    return Array.from(names[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();
  }

  return (
    (Array.from(names[0])[0] ?? "") +
    (Array.from(names[names.length - 1])[0] ?? "")
  ).toUpperCase();
}

// ============================================================
// STUDENT AVATAR
// ============================================================

interface StudentAvatarProps {
  student: SessionParticipantResponse;
}

function StudentAvatar({
  student,
}: StudentAvatarProps) {
  const [failedUrl, setFailedUrl] =
    useState<string | null>(null);

  const avatarUrl = student.avatar_url;

  const showImage =
    Boolean(avatarUrl) &&
    avatarUrl !== failedUrl;

  return (
    <div
      className={cn(
        "flex size-9 shrink-0",
        "items-center justify-center",
        "overflow-hidden rounded-full",
        "border border-border",
        "bg-primary-soft text-primary",
      )}
    >
      {showImage ? (
        <img
          src={avatarUrl ?? undefined}
          alt=""
          referrerPolicy="no-referrer"
          className="size-full object-cover"
          onError={() =>
            setFailedUrl(avatarUrl ?? null)
          }
        />
      ) : (
        <span
          aria-hidden="true"
          className="text-xs font-semibold"
        >
          {getInitials(student.full_name)}
        </span>
      )}
    </div>
  );
}

// ============================================================
// SESSION DATE TILE
// ============================================================

interface SessionDateTileProps {
  scheduledStart: string;
}

function SessionDateTile({
  scheduledStart,
}: SessionDateTileProps) {
  const date = parseDate(scheduledStart);

  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex min-h-16 w-16 shrink-0",
        "flex-col items-center justify-center",
        "rounded-panel",
        "border border-primary/10",
        "bg-primary-soft text-primary",
        "sm:min-h-20 sm:w-20",
      )}
    >
      {date ? (
        <>
          <span
            className={cn(
              "text-xs font-semibold",
              "uppercase tracking-wide",
            )}
          >
            {monthFormatter.format(date)}
          </span>

          <span
            className={cn(
              "mt-0.5 text-2xl font-bold",
              "leading-none tabular-nums",
              "sm:text-3xl",
            )}
          >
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
// SESSION STATUS BADGE
// ============================================================

interface SessionStatusBadgeProps {
  status: SessionDetailResponse["status"];
}

function SessionStatusBadge({
  status,
}: SessionStatusBadgeProps) {
  const isConfirmed =
    status === SESSION_STATUS.CONFIRMED;

  return (
    <span
      className={cn(
        "inline-flex shrink-0",
        "items-center gap-1.5",
        "rounded-full px-2.5 py-1",
        "text-xs font-medium",
        isConfirmed
          ? "bg-success-soft text-success"
          : "bg-surface-secondary text-muted-foreground",
      )}
    >
      {isConfirmed && (
        <CheckCircle2
          size={13}
          aria-hidden="true"
        />
      )}

      {getSessionStatusLabel(status)}
    </span>
  );
}

// ============================================================
// UPCOMING SESSION CARD
// ============================================================

interface UpcomingSessionCardProps {
  session: SessionDetailResponse;
}

export function UpcomingSessionCard({
  session,
}: UpcomingSessionCardProps) {
  return (
    <article
      className={cn(
        "group min-w-0 rounded-panel",
        "border border-border",
        "bg-surface p-4",
        "transition-smooth",
        "hover:border-primary/20",
        "hover:shadow-soft",
      )}
    >
      <div className="flex items-start gap-3 sm:gap-4">
        {/* Calendar tile */}

        <SessionDateTile
          scheduledStart={session.scheduled_start}
        />

        {/* Session information */}

        <div className="min-w-0 flex-1">
          <div
            className={cn(
              "flex flex-wrap items-start",
              "justify-between gap-2",
            )}
          >
            <h3
              className={cn(
                "min-w-0 wrap-break-word",
                "text-sm font-semibold",
                "text-foreground sm:text-base",
              )}
            >
              {session.title}
            </h3>

            <SessionStatusBadge
              status={session.status}
            />
          </div>

          {session.description && (
            <p
              className={cn(
                "mt-1 line-clamp-2",
                "wrap-break-word",
                "text-xs leading-relaxed",
                "text-muted-foreground sm:text-sm",
              )}
            >
              {session.description}
            </p>
          )}

          {/* Student information */}

          <div className="mt-3 flex items-center gap-2">
            <StudentAvatar student={session.student} />

            <div className="min-w-0">
              <p
                className={cn(
                  "truncate text-sm font-medium",
                  "text-foreground",
                )}
              >
                {session.student.full_name}
              </p>

              <p className="text-xs text-muted-foreground">
                Student
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Session metadata */}

      <div
        className={cn(
          "mt-4 flex flex-wrap",
          "items-center gap-2",
        )}
      >
        <span
          className={cn(
            "inline-flex items-center gap-1.5",
            "rounded-control",
            "bg-surface-secondary px-2.5 py-1.5",
            "text-xs text-muted-foreground",
          )}
        >
          <CalendarDays
            size={14}
            aria-hidden="true"
          />

          {formatSessionDate(session.scheduled_start)}
        </span>

        <span
          className={cn(
            "inline-flex items-center gap-1.5",
            "rounded-control",
            "bg-surface-secondary px-2.5 py-1.5",
            "text-xs text-muted-foreground",
          )}
        >
          <Clock3
            size={14}
            aria-hidden="true"
          />

          {formatSessionTime(
            session.scheduled_start,
            session.scheduled_end,
          )}
        </span>

        <span
          className={cn(
            "inline-flex items-center gap-1.5",
            "rounded-control",
            "bg-surface-secondary px-2.5 py-1.5",
            "text-xs text-muted-foreground",
          )}
        >
          <CalendarClock
            size={14}
            aria-hidden="true"
          />

          {formatDuration(session.duration_minutes)}
        </span>

        <span
          className={cn(
            "inline-flex items-center gap-1.5",
            "rounded-control",
            "px-2.5 py-1.5",
            "text-xs font-medium",
            session.programming_language === "python"
              ? "bg-blue-500/10 text-blue-700 dark:text-blue-400"
              : "bg-amber-500/10 text-amber-700 dark:text-amber-400",
          )}
        >
          <Code2
            size={14}
            aria-hidden="true"
          />

          {getProgrammingLanguageLabel(
            session.programming_language,
          )}
        </span>
      </div>
    </article>
  );
}

// ============================================================
// LOADING SKELETON
// ============================================================

function UpcomingSessionSkeleton() {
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
          <div
            className={cn(
              "h-4 w-3/4 rounded-md",
              "bg-surface-secondary",
            )}
          />

          <div
            className={cn(
              "h-3 w-1/2 rounded-md",
              "bg-surface-secondary",
            )}
          />

          <div className="flex items-center gap-2">
            <div
              className={cn(
                "size-9 rounded-full",
                "bg-surface-secondary",
              )}
            />

            <div
              className={cn(
                "h-3 w-24 rounded-md",
                "bg-surface-secondary",
              )}
            />
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <div className="h-6 w-24 rounded-md bg-surface-secondary" />

        <div className="h-6 w-20 rounded-md bg-surface-secondary" />

        <div className="h-6 w-16 rounded-md bg-surface-secondary" />
      </div>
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
        "flex flex-col items-center",
        "justify-center px-4 py-10",
        "text-center sm:py-14",
      )}
    >
      <div
        className={cn(
          "mb-4 flex size-16",
          "items-center justify-center",
          "rounded-panel",
          "bg-primary-soft text-primary",
        )}
      >
        <CalendarDays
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
        Your confirmed upcoming mentoring sessions
        will appear here.
      </p>
    </div>
  );
}

// ============================================================
// ERROR STATE
// ============================================================

interface UpcomingSessionsErrorProps {
  message?: string | null;

  hasCachedData: boolean;

  isFetching: boolean;

  onRetry?: () => void | Promise<void>;
}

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
              ? "Unable to refresh sessions"
              : "Unable to load sessions"}
          </h3>

          <p
            className={cn(
              "mt-1 text-sm leading-relaxed",
              "text-muted-foreground",
            )}
          >
            {message ||
              "Please check your connection and try again."}
          </p>

          {hasCachedData && (
            <p className="mt-1 text-xs text-muted-foreground">
              Showing previously loaded sessions.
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

              {isFetching ? "Retrying..." : "Try Again"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================
// UPCOMING SESSIONS COMPONENT
// ============================================================

export function MentorUpcomingSessions({
  sessions,
  total = null,
  hasMore = false,
  isLoading = false,
  isFetching = false,
  isError = false,
  errorMessage,
  onRetry,
  className,
}: MentorUpcomingSessionsProps) {
  const hasSessions = sessions.length > 0;

  const showLoading = isLoading && !hasSessions;

  const showEmpty =
    !isLoading &&
    !isFetching &&
    !isError &&
    !hasSessions;

  const validTotal =
    total !== null &&
    Number.isSafeInteger(total) &&
    total >= 0;

  return (
    <section
      aria-labelledby="mentor-upcoming-sessions-title"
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
              "bg-primary-soft text-primary",
            )}
          >
            <CalendarDays
              size={22}
              aria-hidden="true"
            />
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="mentor-upcoming-sessions-title"
                className={cn(
                  "text-base font-semibold",
                  "tracking-tight text-foreground",
                  "sm:text-lg",
                )}
              >
                Upcoming Sessions
              </h2>

              {validTotal && (
                <span
                  className={cn(
                    "rounded-full",
                    "bg-primary-soft px-2 py-0.5",
                    "text-xs font-semibold",
                    "tabular-nums text-primary",
                  )}
                >
                  {total}
                </span>
              )}

              {isFetching && !showLoading && (
                <RefreshCw
                  size={14}
                  aria-label="Refreshing sessions"
                  className={cn(
                    "text-muted-foreground",
                    "motion-safe:animate-spin",
                  )}
                />
              )}
            </div>

            <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
              Your scheduled mentoring sessions.
            </p>
          </div>
        </div>

        <Link
          to={APP_ROUTES.MENTOR.SESSIONS}
          className={cn(
            "inline-flex min-h-10 shrink-0",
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
          View All

          <ArrowRight
            size={15}
            aria-hidden="true"
          />
        </Link>
      </div>

      {/* Section content */}

      <div className="space-y-3 p-4 sm:p-5">
        {showLoading && (
          <div
            role="status"
            aria-label="Loading upcoming sessions"
            className="space-y-3"
          >
            <UpcomingSessionSkeleton />

            <UpcomingSessionSkeleton />

            <UpcomingSessionSkeleton />
          </div>
        )}

        {isError && (
          <UpcomingSessionsError
            message={errorMessage}
            hasCachedData={hasSessions}
            isFetching={isFetching}
            onRetry={onRetry}
          />
        )}

        {showEmpty && <UpcomingSessionsEmpty />}

        {hasSessions &&
          sessions.map((session) => (
            <UpcomingSessionCard
              key={session.id}
              session={session}
            />
          ))}
      </div>

      {/* Pagination summary */}

      {hasSessions && (hasMore || validTotal) && (
        <div
          className={cn(
            "flex flex-wrap items-center",
            "justify-between gap-2",
            "border-t border-border",
            "bg-surface-secondary/40",
            "px-4 py-3 sm:px-5",
          )}
        >
          <p className="text-xs text-muted-foreground">
            {validTotal
              ? `Showing ${sessions.length} of ${total} upcoming sessions`
              : `Showing ${sessions.length} upcoming sessions`}
          </p>

          {hasMore && (
            <Link
              to={APP_ROUTES.MENTOR.SESSIONS}
              className={cn(
                "inline-flex items-center gap-1",
                "rounded-control px-2 py-2",
                "text-xs font-medium text-primary",
                "hover:bg-primary-soft",
                "focus-visible:outline-none",
                "focus-visible:ring-2",
                "focus-visible:ring-ring",
              )}
            >
              See More

              <ArrowRight
                size={13}
                aria-hidden="true"
              />
            </Link>
          )}
        </div>
      )}
    </section>
  );
}

export default MentorUpcomingSessions;