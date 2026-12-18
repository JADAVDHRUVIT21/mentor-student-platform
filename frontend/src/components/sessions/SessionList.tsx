import {
  AlertCircle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  RefreshCw,
  CalendarX,
  FilterX,
  Loader2,
} from "lucide-react";

import type {
  SessionDetailResponse,
  SessionParticipantRole,
} from "../../types/session";

import {
  SESSION_MANAGEMENT_CONFIG,
} from "../../hooks/useSessionManagement";

import SessionCard from "./SessionCard";

import { cn } from "../../utils/cn";

// ============================================================
// TYPES
// ============================================================

interface SessionListProps {
  sessions: readonly SessionDetailResponse[];

  role: SessionParticipantRole;

  totalSessions: number | null;

  currentPage: number;

  pageSize: number;

  totalPages: number | null;

  hasNextPage: boolean;

  hasPreviousPage: boolean;

  hasActiveFilters?: boolean;

  isLoading?: boolean;

  isFetching?: boolean;

  isError?: boolean;

  errorMessage?: string | null;

  disabled?: boolean;

  onViewDetails: (sessionId: string) => void;

  onPageChange: (page: number) => void;

  onPageSizeChange: (pageSize: number) => void;

  onRetry: () => void | Promise<void>;

  onClearFilters: () => void;

  className?: string;
}

// ============================================================
// SKELETON
// ============================================================

export function SessionCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="animate-pulse space-y-5 rounded-window border border-border bg-surface p-5 motion-reduce:animate-none"
    >
      <div className="flex items-center justify-between">
        <div className="size-12 rounded-panel bg-surface-secondary" />

        <div className="h-7 w-24 rounded-full bg-surface-secondary" />
      </div>

      <div className="space-y-3">
        <div className="h-5 w-4/5 rounded bg-surface-secondary" />

        <div className="h-3 w-full rounded bg-surface-secondary" />

        <div className="h-3 w-3/4 rounded bg-surface-secondary" />
      </div>

      <div className="h-7 w-24 rounded-full bg-surface-secondary" />

      <div className="flex items-center gap-3">
        <div className="size-10 rounded-full bg-surface-secondary" />

        <div className="flex-1 space-y-2">
          <div className="h-4 w-32 rounded bg-surface-secondary" />

          <div className="h-3 w-16 rounded bg-surface-secondary" />
        </div>
      </div>

      <div className="h-24 rounded-panel bg-surface-secondary" />

      <div className="h-11 rounded-control bg-surface-secondary" />
    </div>
  );
}

export function SessionListSkeleton({
  count = 6,
}: {
  count?: number;
}) {
  return (
    <div
      role="status"
      aria-label="Loading sessions"
      className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3"
    >
      {Array.from(
        {
          length: Math.max(
            1,
            Math.min(12, Math.floor(count)),
          ),
        },
        (_, index) => (
          <SessionCardSkeleton key={index} />
        ),
      )}
    </div>
  );
}

// ============================================================
// EMPTY STATE
// ============================================================

function SessionEmptyState({
  role,
  hasActiveFilters,
  onClearFilters,
}: {
  role: SessionParticipantRole;

  hasActiveFilters: boolean;

  onClearFilters: () => void;
}) {
  return (
    <div className="flex flex-col items-center rounded-window border border-dashed border-border bg-surface px-6 py-16 text-center">
      <div className="flex size-20 items-center justify-center rounded-window bg-primary-soft text-primary">
        <CalendarX
          size={36}
          strokeWidth={1.5}
        />
      </div>

      <h3 className="mt-5 text-xl font-semibold tracking-tight text-foreground">
        {hasActiveFilters
          ? "No Matching Sessions"
          : "No Sessions Yet"}
      </h3>

      <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
        {hasActiveFilters
          ? "Try changing or clearing your filters to find more sessions."
          : role === "mentor"
            ? "Student booking requests and your mentoring sessions will appear here."
            : "Your booked mentoring sessions and session history will appear here."}
      </p>

      {hasActiveFilters && (
        <button
          type="button"
          onClick={onClearFilters}
          className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-control bg-primary px-5 text-sm font-semibold text-primary-foreground transition-smooth hover:bg-primary-hover"
        >
          <FilterX size={17} />

          Clear Filters
        </button>
      )}
    </div>
  );
}

// ============================================================
// ERROR STATE
// ============================================================

function SessionListError({
  message,
  onRetry,
}: {
  message?: string | null;

  onRetry: () => void | Promise<void>;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center rounded-window border border-border bg-surface px-6 py-14 text-center"
    >
      <div className="flex size-16 items-center justify-center rounded-window bg-danger-soft text-danger">
        <AlertCircle size={30} />
      </div>

      <h3 className="mt-5 text-lg font-semibold text-foreground">
        Unable to Load Sessions
      </h3>

      <p className="mt-2 max-w-md break-words text-sm text-muted-foreground">
        {message ||
          "Something went wrong while retrieving your sessions."}
      </p>

      <button
        type="button"
        onClick={() => void onRetry()}
        className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-control bg-primary px-5 text-sm font-semibold text-primary-foreground transition-smooth hover:bg-primary-hover"
      >
        <RefreshCw size={16} />

        Try Again
      </button>
    </div>
  );
}

// ============================================================
// PAGINATION
// ============================================================

const PAGINATION_BUTTON_CLASS = cn(
  "inline-flex size-10 items-center justify-center",
  "rounded-control border border-border",
  "bg-surface text-foreground",
  "transition-smooth hover:bg-surface-hover",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
  "disabled:cursor-not-allowed disabled:opacity-40",
);

function SessionPagination({
  currentPage,
  pageSize,
  totalPages,
  totalSessions,
  hasNextPage,
  hasPreviousPage,
  disabled,
  onPageChange,
  onPageSizeChange,
}: {
  currentPage: number;

  pageSize: number;

  totalPages: number | null;

  totalSessions: number | null;

  hasNextPage: boolean;

  hasPreviousPage: boolean;

  disabled: boolean;

  onPageChange: (page: number) => void;

  onPageSizeChange: (pageSize: number) => void;
}) {
  const firstResult =
    totalSessions === 0
      ? 0
      : (currentPage - 1) * pageSize + 1;

  const lastResult =
    totalSessions === null
      ? null
      : Math.min(
          currentPage * pageSize,
          totalSessions,
        );

  return (
    <nav
      aria-label="Session pagination"
      className="flex flex-col gap-4 rounded-panel border border-border bg-surface p-4 lg:flex-row lg:items-center lg:justify-between"
    >
      <div className="flex flex-wrap items-center gap-3">
        {totalSessions !== null &&
          lastResult !== null && (
            <p className="text-sm text-muted-foreground">
              Showing{" "}
              <strong className="font-semibold text-foreground">
                {firstResult}–{lastResult}
              </strong>{" "}
              of{" "}
              <strong className="font-semibold text-foreground">
                {totalSessions}
              </strong>
            </p>
          )}

        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          Per page

          <select
            value={pageSize}
            disabled={disabled}
            onChange={(event) =>
              onPageSizeChange(
                Number(event.target.value),
              )
            }
            className="h-10 rounded-control border border-border bg-background px-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          >
            {SESSION_MANAGEMENT_CONFIG
              .PAGE_SIZE_OPTIONS.map(
                (size) => (
                  <option
                    key={size}
                    value={size}
                  >
                    {size}
                  </option>
                ),
              )}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <button
          type="button"
          aria-label="First page"
          disabled={
            disabled || !hasPreviousPage
          }
          onClick={() => onPageChange(1)}
          className={cn(
            PAGINATION_BUTTON_CLASS,
            "hidden sm:inline-flex",
          )}
        >
          <ChevronsLeft size={17} />
        </button>

        <button
          type="button"
          aria-label="Previous page"
          disabled={
            disabled || !hasPreviousPage
          }
          onClick={() =>
            onPageChange(currentPage - 1)
          }
          className={PAGINATION_BUTTON_CLASS}
        >
          <ChevronLeft size={17} />
        </button>

        <span className="px-3 text-sm font-medium tabular-nums text-foreground">
          Page {currentPage}

          {totalPages !== null &&
            ` of ${Math.max(1, totalPages)}`}
        </span>

        <button
          type="button"
          aria-label="Next page"
          disabled={
            disabled || !hasNextPage
          }
          onClick={() =>
            onPageChange(currentPage + 1)
          }
          className={PAGINATION_BUTTON_CLASS}
        >
          <ChevronRight size={17} />
        </button>

        <button
          type="button"
          aria-label="Last page"
          disabled={
            disabled ||
            !hasNextPage ||
            totalPages === null
          }
          onClick={() => {
            if (totalPages !== null) {
              onPageChange(totalPages);
            }
          }}
          className={cn(
            PAGINATION_BUTTON_CLASS,
            "hidden sm:inline-flex",
          )}
        >
          <ChevronsRight size={17} />
        </button>
      </div>
    </nav>
  );
}

// ============================================================
// COMPLETE SESSION LIST
// ============================================================

export function SessionList({
  sessions,
  role,
  totalSessions,
  currentPage,
  pageSize,
  totalPages,
  hasNextPage,
  hasPreviousPage,
  hasActiveFilters = false,
  isLoading = false,
  isFetching = false,
  isError = false,
  errorMessage,
  disabled = false,
  onViewDetails,
  onPageChange,
  onPageSizeChange,
  onRetry,
  onClearFilters,
  className,
}: SessionListProps) {
  return (
    <section
      aria-label="Session results"
      aria-busy={isFetching}
      className={cn(
        "min-w-0 space-y-5",
        className,
      )}
    >
      {/* Results header */}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-panel bg-primary-soft text-primary">
            <CalendarDays size={20} />
          </div>

          <div>
            <h2 className="text-lg font-semibold tracking-tight text-foreground">
              Your Sessions
            </h2>

            <p className="mt-0.5 text-xs text-muted-foreground">
              {totalSessions === null
                ? "Session results"
                : `${totalSessions} ${
                    totalSessions === 1
                      ? "session"
                      : "sessions"
                  } found`}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={disabled || isFetching}
          onClick={() => void onRetry()}
          className="inline-flex min-h-10 items-center gap-2 rounded-control border border-border bg-surface px-3 text-sm font-medium text-foreground transition-smooth hover:bg-surface-hover disabled:opacity-50"
        >
          <RefreshCw
            size={15}
            className={cn(
              isFetching &&
                "animate-spin motion-reduce:animate-none",
            )}
          />

          Refresh
        </button>
      </div>

      {/* Loading state */}

      {isLoading ? (
        <SessionListSkeleton />
      ) : isError && sessions.length === 0 ? (
        <SessionListError
          message={errorMessage}
          onRetry={onRetry}
        />
      ) : sessions.length === 0 ? (
        <SessionEmptyState
          role={role}
          hasActiveFilters={hasActiveFilters}
          onClearFilters={onClearFilters}
        />
      ) : (
        <>
          {/* Cached results warning */}

          {isError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-panel border border-warning/20 bg-warning-soft p-4 text-sm text-warning"
            >
              <AlertCircle
                size={17}
                className="mt-0.5 shrink-0"
              />

              <span>
                Unable to refresh sessions.
                Previously loaded results are
                being displayed.
              </span>
            </div>
          )}

          {/* Background refresh */}

          {isFetching && (
            <div
              role="status"
              className="flex items-center gap-2 text-xs text-muted-foreground"
            >
              <Loader2
                size={14}
                className="animate-spin motion-reduce:animate-none"
              />

              Updating sessions...
            </div>
          )}

          {/* Actual backend results */}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {sessions.map((session) => (
              <SessionCard
                key={session.id}
                session={session}
                role={role}
                disabled={disabled}
                onViewDetails={onViewDetails}
              />
            ))}
          </div>
        </>
      )}

      {/* Server-side pagination */}

      {!isLoading &&
        totalSessions !== null &&
        totalSessions > 0 && (
          <SessionPagination
            currentPage={currentPage}
            pageSize={pageSize}
            totalPages={totalPages}
            totalSessions={totalSessions}
            hasNextPage={hasNextPage}
            hasPreviousPage={hasPreviousPage}
            disabled={
              disabled ||
              isFetching ||
              isError
            }
            onPageChange={onPageChange}
            onPageSizeChange={
              onPageSizeChange
            }
          />
        )}
    </section>
  );
}

export default SessionList;