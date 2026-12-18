/**
 * Mentor Student Platform
 * Responsive Mentor Discovery Grid
 */

import {
  AlertCircle,
  GraduationCap,
  LoaderCircle,
  RefreshCw,
  SearchX,
  UsersRound,
  RotateCcw,
} from "lucide-react";

import MentorCard from "./MentorCard";

import type {
  MentorPublicProfileResponse,
} from "../../types/mentor";

import { cn } from "../../utils/cn";

// ============================================================
// COMPONENT PROPS
// ============================================================

export interface MentorGridProps {
  mentors: readonly MentorPublicProfileResponse[];

  totalMentors?: number | null;

  page?: number;

  pageSize?: number;

  search?: string;

  hasActiveCriteria?: boolean;

  isLoading?: boolean;

  isFetching?: boolean;

  isDebouncing?: boolean;

  isError?: boolean;

  errorMessage?: string | null;

  disabled?: boolean;

  onViewProfile: (mentorId: string) => void;

  onRetry: () => void | Promise<void>;

  onReset: () => void;

  className?: string;
}

// ============================================================
// GRID CONFIGURATION
// ============================================================

const GRID_CLASS_NAME = cn(
  "grid min-w-0 grid-cols-1",
  "gap-4 sm:grid-cols-2",
  "sm:gap-5",
  "xl:grid-cols-3",
  "2xl:grid-cols-4",
);

const SECONDARY_BUTTON_CLASS_NAME = cn(
  "inline-flex min-h-11",
  "items-center justify-center gap-2",
  "rounded-control",
  "border border-border",
  "bg-surface px-4 py-2",
  "text-sm font-medium text-foreground",
  "transition-smooth",
  "hover:bg-surface-hover",
  "focus-visible:outline-none",
  "focus-visible:ring-2",
  "focus-visible:ring-ring",
  "disabled:cursor-not-allowed",
  "disabled:opacity-50",
);

const PRIMARY_BUTTON_CLASS_NAME = cn(
  "inline-flex min-h-11",
  "items-center justify-center gap-2",
  "rounded-control",
  "bg-primary px-4 py-2",
  "text-sm font-semibold",
  "text-primary-foreground",
  "transition-smooth",
  "hover:bg-primary-hover",
  "focus-visible:outline-none",
  "focus-visible:ring-2",
  "focus-visible:ring-ring",
  "disabled:cursor-not-allowed",
  "disabled:opacity-50",
);

// ============================================================
// NUMBER FORMATTING
// ============================================================

function formatNumber(value: number): string {
  return new Intl.NumberFormat().format(value);
}

// ============================================================
// MENTOR CARD SKELETON
// ============================================================

export function MentorDiscoveryCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "overflow-hidden",
        "rounded-window",
        "border border-border",
        "bg-surface",
        "shadow-soft",
      )}
    >
      <div
        className={cn(
          "animate-pulse",
          "motion-reduce:animate-none",
        )}
      >
        {/* Profile cover */}

        <div className="h-24 bg-surface-secondary" />

        <div className="relative px-4 pb-5 sm:px-5">
          {/* Avatar and availability */}

          <div className="-mt-10 flex items-end justify-between gap-3">
            <div
              className={cn(
                "size-20 rounded-full",
                "border-4 border-surface",
                "bg-surface-hover",
                "sm:size-24",
              )}
            />

            <div className="mb-1 h-7 w-24 rounded-full bg-surface-secondary" />
          </div>

          {/* Name and headline */}

          <div className="mt-5 space-y-3">
            <div className="h-3 w-14 rounded bg-surface-secondary" />

            <div className="h-6 w-3/4 rounded-md bg-surface-secondary" />

            <div className="h-4 w-full rounded bg-surface-secondary" />

            <div className="h-4 w-2/3 rounded bg-surface-secondary" />
          </div>

          {/* Professional information */}

          <div
            className={cn(
              "mt-5 space-y-4",
              "rounded-panel",
              "border border-border",
              "p-3",
            )}
          >
            {Array.from(
              { length: 3 },
              (_, index) => (
                <div
                  key={index}
                  className="flex items-center gap-3"
                >
                  <div className="size-8 shrink-0 rounded-control bg-surface-secondary" />

                  <div className="flex-1 space-y-2">
                    <div className="h-3 w-20 rounded bg-surface-secondary" />

                    <div className="h-4 w-3/4 rounded bg-surface-secondary" />
                  </div>
                </div>
              ),
            )}
          </div>

          {/* Biography */}

          <div className="mt-5 space-y-2">
            <div className="h-3 w-12 rounded bg-surface-secondary" />

            <div className="h-4 w-full rounded bg-surface-secondary" />

            <div className="h-4 w-4/5 rounded bg-surface-secondary" />
          </div>

          {/* Skills */}

          <div className="mt-5">
            <div className="h-4 w-24 rounded bg-surface-secondary" />

            <div className="mt-3 flex flex-wrap gap-2">
              {[16, 20, 14, 18].map(
                (width, index) => (
                  <div
                    key={index}
                    style={{
                      width: `${width * 4}px`,
                    }}
                    className="h-6 rounded-full bg-surface-secondary"
                  />
                ),
              )}
            </div>
          </div>

          {/* Profile button */}

          <div className="mt-5 border-t border-border pt-4">
            <div className="mb-3 h-3 w-3/4 rounded bg-surface-secondary" />

            <div className="h-11 w-full rounded-control bg-surface-secondary" />
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// MENTOR GRID SKELETON
// ============================================================

interface MentorDiscoveryGridSkeletonProps {
  count?: number;

  className?: string;
}

export function MentorDiscoveryGridSkeleton({
  count = 6,

  className,
}: MentorDiscoveryGridSkeletonProps) {
  const skeletonCount = Number.isFinite(count)
    ? Math.min(12, Math.max(1, Math.trunc(count)))
    : 6;

  return (
    <div
      role="status"
      aria-label="Loading mentor profiles"
      className={cn(
        GRID_CLASS_NAME,
        className,
      )}
    >
      <span className="sr-only">
        Loading mentor profiles...
      </span>

      {Array.from(
        { length: skeletonCount },
        (_, index) => (
          <MentorDiscoveryCardSkeleton
            key={index}
          />
        ),
      )}
    </div>
  );
}

// ============================================================
// EMPTY STATE
// ============================================================

interface MentorGridEmptyProps {
  hasActiveCriteria: boolean;

  onReset: () => void;

  onRetry: () => void | Promise<void>;

  disabled?: boolean;
}

export function MentorGridEmpty({
  hasActiveCriteria,

  onReset,

  onRetry,

  disabled = false,
}: MentorGridEmptyProps) {
  const Icon = hasActiveCriteria
    ? SearchX
    : GraduationCap;

  return (
    <div
      className={cn(
        "flex min-h-80 flex-col",
        "items-center justify-center",
        "rounded-window",
        "border border-dashed border-border",
        "bg-surface",
        "px-5 py-12",
        "text-center",
        "sm:px-8",
      )}
    >
      <div
        className={cn(
          "flex size-20",
          "items-center justify-center",
          "rounded-3xl",
          "bg-primary-soft",
          "text-primary",
        )}
      >
        <Icon
          size={36}
          strokeWidth={1.5}
          aria-hidden="true"
        />
      </div>

      <h3 className="mt-5 text-xl font-semibold tracking-tight text-foreground">
        {hasActiveCriteria
          ? "No matching mentors"
          : "No mentors found"}
      </h3>

      <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
        {hasActiveCriteria
          ? "We couldn't find mentors matching your current search and filters. Try adjusting your criteria."
          : "There are no mentor profiles to display right now. Check again later to discover mentors."}
      </p>

      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {hasActiveCriteria && (
          <button
            type="button"
            disabled={disabled}
            onClick={onReset}
            className={PRIMARY_BUTTON_CLASS_NAME}
          >
            <RotateCcw
              size={16}
              aria-hidden="true"
            />

            Clear Search & Filters
          </button>
        )}

        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            void onRetry();
          }}
          className={SECONDARY_BUTTON_CLASS_NAME}
        >
          <RefreshCw
            size={16}
            aria-hidden="true"
          />

          Refresh Results
        </button>
      </div>
    </div>
  );
}

// ============================================================
// COMPLETE ERROR STATE
// ============================================================

interface MentorGridErrorProps {
  message?: string | null;

  isFetching?: boolean;

  disabled?: boolean;

  onRetry: () => void | Promise<void>;
}

export function MentorGridError({
  message,

  isFetching = false,

  disabled = false,

  onRetry,
}: MentorGridErrorProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex min-h-80 flex-col",
        "items-center justify-center",
        "rounded-window",
        "border border-border",
        "bg-surface",
        "px-5 py-12",
        "text-center",
      )}
    >
      <div
        className={cn(
          "flex size-20",
          "items-center justify-center",
          "rounded-3xl",
          "bg-danger-soft",
          "text-danger",
        )}
      >
        <AlertCircle
          size={36}
          strokeWidth={1.5}
          aria-hidden="true"
        />
      </div>

      <h3 className="mt-5 text-xl font-semibold text-foreground">
        Unable to load mentors
      </h3>

      <p className="mt-2 max-w-md wrap-break-word text-sm leading-relaxed text-muted-foreground">
        {message?.trim() ||
          "Something went wrong while retrieving mentor profiles. Please try again."}
      </p>

      <button
        type="button"
        disabled={disabled || isFetching}
        onClick={() => {
          void onRetry();
        }}
        className={cn(
          PRIMARY_BUTTON_CLASS_NAME,
          "mt-6",
        )}
      >
        <RefreshCw
          size={16}
          aria-hidden="true"
          className={cn(
            isFetching &&
              "animate-spin motion-reduce:animate-none",
          )}
        />

        {isFetching
          ? "Retrying..."
          : "Try Again"}
      </button>
    </div>
  );
}

// ============================================================
// CACHED RESULTS WARNING
// ============================================================

function MentorGridCachedError({
  message,

  isFetching = false,

  disabled = false,

  onRetry,
}: MentorGridErrorProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col gap-3",
        "rounded-panel",
        "border border-warning/20",
        "bg-warning-soft",
        "p-4",
        "sm:flex-row",
        "sm:items-center",
        "sm:justify-between",
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        <AlertCircle
          size={20}
          aria-hidden="true"
          className="mt-0.5 shrink-0 text-warning"
        />

        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">
            Couldn't refresh mentor results
          </p>

          <p className="mt-1 wrap-break-word text-xs leading-relaxed text-muted-foreground">
            {message?.trim() ||
              "Showing previously loaded mentor profiles."}
          </p>
        </div>
      </div>

      <button
        type="button"
        disabled={disabled || isFetching}
        onClick={() => {
          void onRetry();
        }}
        className={cn(
          SECONDARY_BUTTON_CLASS_NAME,
          "shrink-0",
        )}
      >
        <RefreshCw
          size={15}
          aria-hidden="true"
          className={cn(
            isFetching &&
              "animate-spin motion-reduce:animate-none",
          )}
        />

        Retry
      </button>
    </div>
  );
}

// ============================================================
// COMPLETE MENTOR GRID
// ============================================================

export function MentorGrid({
  mentors,

  totalMentors = null,

  page = 1,

  pageSize = 12,

  search = "",

  hasActiveCriteria = false,

  isLoading = false,

  isFetching = false,

  isDebouncing = false,

  isError = false,

  errorMessage = null,

  disabled = false,

  onViewProfile,

  onRetry,

  onReset,

  className,
}: MentorGridProps) {
  // ----------------------------------------------------------
  // Derived result state
  // ----------------------------------------------------------

  const hasMentors = mentors.length > 0;

  const hasKnownTotal =
    typeof totalMentors === "number" &&
    Number.isFinite(totalMentors) &&
    totalMentors >= 0;

  const isBusy =
    isLoading ||
    isFetching ||
    isDebouncing;

  const showSkeleton =
    !hasMentors &&
    !isError &&
    isBusy;

  const showCompleteError =
    isError && !hasMentors;

  const showCachedError =
    isError && hasMentors;

  const showEmpty =
    !hasMentors &&
    !isBusy &&
    !isError &&
    !disabled;

  const safePage =
    Number.isFinite(page)
      ? Math.max(1, Math.trunc(page))
      : 1;

  const safePageSize =
    Number.isFinite(pageSize)
      ? Math.max(1, Math.trunc(pageSize))
      : 12;

  // ----------------------------------------------------------
  // Result range
  // ----------------------------------------------------------

  const firstResult = hasMentors
    ? (safePage - 1) * safePageSize + 1
    : 0;

  const lastResult = hasMentors
    ? firstResult + mentors.length - 1
    : 0;

  const normalizedSearch = search.trim();

  // ==========================================================
  // RESULT DESCRIPTION
  // ==========================================================

  function getResultDescription(): string {
    if (isDebouncing) {
      return "Preparing updated search results...";
    }

    if (isLoading && !hasMentors) {
      return "Loading mentor profiles...";
    }

    if (isError && !hasMentors) {
      return "Mentor results could not be loaded.";
    }

    if (isFetching && !hasMentors) {
      return "Finding matching mentors...";
    }

    if (hasKnownTotal && totalMentors !== null) {
      if (totalMentors === 0) {
        return "No mentors found.";
      }

      if (hasMentors) {
        return (
          `Showing ${formatNumber(firstResult)}` +
          `–${formatNumber(lastResult)}` +
          ` of ${formatNumber(totalMentors)} ` +
          `${totalMentors === 1 ? "mentor" : "mentors"}`
        );
      }

      return `${formatNumber(totalMentors)} mentors found`;
    }

    if (hasMentors) {
      return (
        `${formatNumber(mentors.length)} ` +
        `${mentors.length === 1 ? "mentor" : "mentors"} displayed`
      );
    }

    return "Explore available mentor profiles.";
  }

  // ==========================================================
  // COMPONENT RENDER
  // ==========================================================

  return (
    <section
      aria-label="Mentor discovery results"
      className={cn(
        "w-full min-w-0 space-y-5",
        className,
      )}
    >
      {/* ================================================== */}
      {/* RESULTS HEADER                                     */}
      {/* ================================================== */}

      <div
        className={cn(
          "flex flex-wrap",
          "items-center justify-between",
          "gap-3",
        )}
      >
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={cn(
              "flex size-11 shrink-0",
              "items-center justify-center",
              "rounded-panel",
              "bg-primary-soft",
              "text-primary",
            )}
          >
            <UsersRound
              size={22}
              strokeWidth={1.8}
              aria-hidden="true"
            />
          </div>

          <div className="min-w-0">
            <h2 className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">
              Explore Mentors
            </h2>

            <p
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className="mt-1 text-xs text-muted-foreground sm:text-sm"
            >
              {getResultDescription()}
            </p>
          </div>
        </div>

        {/* Refresh results */}

        <button
          type="button"
          disabled={disabled || isBusy}
          onClick={() => {
            void onRetry();
          }}
          aria-label="Refresh mentor results"
          className={cn(
            SECONDARY_BUTTON_CLASS_NAME,
            "min-h-10 px-3",
          )}
        >
          <RefreshCw
            size={16}
            strokeWidth={1.8}
            aria-hidden="true"
            className={cn(
              isFetching &&
                "animate-spin motion-reduce:animate-none",
            )}
          />

          <span className="hidden sm:inline">
            {isFetching
              ? "Refreshing..."
              : "Refresh"}
          </span>
        </button>
      </div>

      {/* ================================================== */}
      {/* APPLIED SEARCH                                     */}
      {/* ================================================== */}

      {normalizedSearch && !isDebouncing && (
        <p className="wrap-break-word text-sm text-muted-foreground">
          Search results for{" "}

          <span className="font-semibold text-foreground">
            “{normalizedSearch}”
          </span>
        </p>
      )}

      {/* ================================================== */}
      {/* CACHED RESULTS WARNING                             */}
      {/* ================================================== */}

      {showCachedError && (
        <MentorGridCachedError
          message={errorMessage}
          isFetching={isFetching}
          disabled={disabled}
          onRetry={onRetry}
        />
      )}

      {/* ================================================== */}
      {/* BACKGROUND REFRESH INDICATOR                       */}
      {/* ================================================== */}

      {hasMentors &&
        (isFetching || isDebouncing) &&
        !isError && (
          <div
            role="status"
            className={cn(
              "flex items-center gap-2",
              "rounded-control",
              "border border-primary/10",
              "bg-primary-soft",
              "px-3 py-2.5",
              "text-xs font-medium",
              "text-primary",
            )}
          >
            <LoaderCircle
              size={16}
              aria-hidden="true"
              className="animate-spin motion-reduce:animate-none"
            />

            {isDebouncing
              ? "Updating search..."
              : "Refreshing mentor profiles..."}
          </div>
        )}

      {/* ================================================== */}
      {/* RESULTS CONTENT                                    */}
      {/* ================================================== */}

      <div aria-busy={isBusy}>
        {/* Loading skeletons */}

        {showSkeleton && (
          <MentorDiscoveryGridSkeleton
            count={Math.min(safePageSize, 6)}
          />
        )}

        {/* Complete API error */}

        {showCompleteError && (
          <MentorGridError
            message={errorMessage}
            isFetching={isFetching}
            disabled={disabled}
            onRetry={onRetry}
          />
        )}

        {/* Empty results */}

        {showEmpty && (
          <MentorGridEmpty
            hasActiveCriteria={
              hasActiveCriteria
            }
            onReset={onReset}
            onRetry={onRetry}
            disabled={disabled}
          />
        )}

        {/* Actual mentor cards */}

        {hasMentors && (
          <div
            className={GRID_CLASS_NAME}
          >
            {mentors.map((mentor) => (
              <MentorCard
                key={mentor.id}
                mentor={mentor}
                onViewProfile={onViewProfile}
                disabled={
                  disabled ||
                  isDebouncing
                }
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default MentorGrid;