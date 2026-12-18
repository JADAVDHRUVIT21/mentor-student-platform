/**
 * Mentor Student Platform
 * Mentor Discovery Server-Side Pagination
 */

import { useId } from "react";

import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ChevronDown,
  MoreHorizontal,
  LoaderCircle,
} from "lucide-react";

import {
  MENTOR_DISCOVERY_CONFIG,
} from "../../hooks/useMentorDiscovery";

import { cn } from "../../utils/cn";

// ============================================================
// COMPONENT PROPS
// ============================================================

export interface MentorPaginationProps {
  currentPage: number;

  totalPages: number | null;

  totalMentors: number | null;

  pageSize: number;

  hasNextPage: boolean;

  hasPreviousPage: boolean;

  onPageChange: (page: number) => void;

  onPageSizeChange: (pageSize: number) => void;

  isLoading?: boolean;

  isFetching?: boolean;

  disabled?: boolean;

  className?: string;
}

// ============================================================
// PAGINATION TYPES
// ============================================================

type PaginationItem =
  | number
  | "left-ellipsis"
  | "right-ellipsis";

// ============================================================
// SHARED BUTTON STYLES
// ============================================================

const PAGINATION_BUTTON_CLASS_NAME = cn(
  "inline-flex min-h-10 min-w-10",
  "shrink-0",
  "items-center justify-center",
  "rounded-control",
  "border border-border",
  "bg-surface",
  "px-2.5 py-2",
  "text-sm font-medium",
  "text-foreground",
  "transition-smooth",
  "hover:border-primary/30",
  "hover:bg-surface-hover",
  "focus-visible:outline-none",
  "focus-visible:ring-2",
  "focus-visible:ring-ring",
  "disabled:cursor-not-allowed",
  "disabled:opacity-40",
  "motion-reduce:transition-none",
);

// ============================================================
// NUMBER FORMATTING
// ============================================================

function formatNumber(value: number): string {
  return new Intl.NumberFormat().format(value);
}

// ============================================================
// NORMALIZE POSITIVE INTEGER
// ============================================================

function normalizePositiveInteger(
  value: number,
  fallback = 1,
): number {
  if (!Number.isFinite(value)) {
    return fallback;
  }

  return Math.max(
    1,
    Math.trunc(value),
  );
}

// ============================================================
// BUILD PAGINATION ITEMS
// ============================================================

export function getPaginationItems(
  currentPage: number,
  totalPages: number,
): PaginationItem[] {
  if (
    !Number.isFinite(totalPages) ||
    totalPages <= 0
  ) {
    return [];
  }

  const pages =
    Math.trunc(totalPages);

  const current = Math.min(
    normalizePositiveInteger(currentPage),
    pages,
  );

  // Display all pages when the total is small.

  if (pages <= 7) {
    return Array.from(
      { length: pages },
      (_, index) => index + 1,
    );
  }

  // Current page is near the beginning.

  if (current <= 4) {
    return [
      1,
      2,
      3,
      4,
      5,
      "right-ellipsis",
      pages,
    ];
  }

  // Current page is near the end.

  if (current >= pages - 3) {
    return [
      1,
      "left-ellipsis",
      pages - 4,
      pages - 3,
      pages - 2,
      pages - 1,
      pages,
    ];
  }

  // Current page is in the middle.

  return [
    1,
    "left-ellipsis",
    current - 1,
    current,
    current + 1,
    "right-ellipsis",
    pages,
  ];
}

// ============================================================
// COMPLETE MENTOR PAGINATION COMPONENT
// ============================================================

export function MentorPagination({
  currentPage,

  totalPages,

  totalMentors,

  pageSize,

  hasNextPage,

  hasPreviousPage,

  onPageChange,

  onPageSizeChange,

  isLoading = false,

  isFetching = false,

  disabled = false,

  className,
}: MentorPaginationProps) {
  // ----------------------------------------------------------
  // Accessible field ID
  // ----------------------------------------------------------

  const pageSizeId = useId();

  // ----------------------------------------------------------
  // Normalize backend pagination values
  // ----------------------------------------------------------

  const safeTotalPages =
    typeof totalPages === "number" &&
    Number.isFinite(totalPages)
      ? Math.max(0, Math.trunc(totalPages))
      : null;

  const safeTotalMentors =
    typeof totalMentors === "number" &&
    Number.isFinite(totalMentors)
      ? Math.max(0, Math.trunc(totalMentors))
      : null;

  const safeCurrentPage =
    normalizePositiveInteger(currentPage);

  const safePageSize =
    normalizePositiveInteger(
      pageSize,
      MENTOR_DISCOVERY_CONFIG.DEFAULT_PAGE_SIZE,
    );

  // ----------------------------------------------------------
  // Pagination state
  // ----------------------------------------------------------

  const isBusy =
    isLoading || isFetching;

  const controlsDisabled =
    disabled || isBusy;

  const hasKnownPagination =
    safeTotalPages !== null;

  const hasResults =
    safeTotalMentors !== null &&
    safeTotalMentors > 0;

  const canGoPrevious =
    !controlsDisabled &&
    hasPreviousPage &&
    safeCurrentPage > 1;

  const canGoNext =
    !controlsDisabled &&
    hasNextPage &&
    (
      safeTotalPages === null ||
      safeCurrentPage < safeTotalPages
    );

  // ----------------------------------------------------------
  // Page size options
  // ----------------------------------------------------------

  const pageSizeOptions: readonly number[] =
    MENTOR_DISCOVERY_CONFIG.PAGE_SIZE_OPTIONS;

  // ----------------------------------------------------------
  // Dynamic pagination items
  // ----------------------------------------------------------

  const paginationItems =
    safeTotalPages !== null
      ? getPaginationItems(
          safeCurrentPage,
          safeTotalPages,
        )
      : [];

  // ----------------------------------------------------------
  // Backend result range
  // ----------------------------------------------------------

  const firstResult =
    hasResults &&
    safeTotalMentors !== null &&
    (safeCurrentPage - 1) * safePageSize <
      safeTotalMentors
      ? (safeCurrentPage - 1) * safePageSize + 1
      : 0;

  const lastResult =
    firstResult > 0 &&
    safeTotalMentors !== null
      ? Math.min(
          safeCurrentPage * safePageSize,
          safeTotalMentors,
        )
      : 0;

  // ==========================================================
  // HANDLE PAGE CHANGE
  // ==========================================================

  function handlePageChange(
    requestedPage: number,
  ): void {
    if (
      controlsDisabled ||
      !Number.isFinite(requestedPage)
    ) {
      return;
    }

    const nextPage =
      Math.trunc(requestedPage);

    if (
      nextPage < 1 ||
      nextPage === safeCurrentPage
    ) {
      return;
    }

    if (
      safeTotalPages !== null &&
      nextPage > safeTotalPages
    ) {
      return;
    }

    onPageChange(nextPage);
  }

  // ==========================================================
  // HANDLE PAGE SIZE CHANGE
  // ==========================================================

  function handlePageSizeChange(
    value: string,
  ): void {
    if (controlsDisabled) {
      return;
    }

    const nextPageSize = Number(value);

    if (
      !pageSizeOptions.includes(nextPageSize) ||
      nextPageSize === safePageSize
    ) {
      return;
    }

    onPageSizeChange(nextPageSize);
  }

  // ==========================================================
  // RESULT SUMMARY
  // ==========================================================

  function getResultSummary(): string {
    if (isLoading) {
      return "Loading mentor results...";
    }

    if (safeTotalMentors === null) {
      return "Result count unavailable";
    }

    if (safeTotalMentors === 0) {
      return "0 mentors found";
    }

    if (firstResult === 0) {
      return `${formatNumber(safeTotalMentors)} mentors found`;
    }

    return (
      `Showing ${formatNumber(firstResult)}` +
      `–${formatNumber(lastResult)}` +
      ` of ${formatNumber(safeTotalMentors)} ` +
      `${safeTotalMentors === 1 ? "mentor" : "mentors"}`
    );
  }

  // ==========================================================
  // COMPONENT RENDER
  // ==========================================================

  return (
    <section
      aria-label="Mentor results pagination"
      className={cn(
        "w-full min-w-0",
        "rounded-window",
        "border border-border",
        "bg-surface",
        "p-4 sm:p-5",
        "shadow-soft",
        className,
      )}
    >
      {/* ================================================== */}
      {/* RESULT SUMMARY AND PAGE SIZE                       */}
      {/* ================================================== */}

      <div
        className={cn(
          "flex flex-wrap",
          "items-center justify-between",
          "gap-4",
        )}
      >
        {/* Result information */}

        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">
            Mentor Results
          </p>

          <div
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className="mt-1 flex items-center gap-2"
          >
            {isBusy && (
              <LoaderCircle
                size={14}
                aria-hidden="true"
                className={cn(
                  "shrink-0",
                  "animate-spin",
                  "text-primary",
                  "motion-reduce:animate-none",
                )}
              />
            )}

            <p className="text-xs text-muted-foreground sm:text-sm">
              {getResultSummary()}
            </p>
          </div>
        </div>

        {/* Results per page */}

        <div className="flex items-center gap-2.5">
          <label
            htmlFor={pageSizeId}
            className="text-xs font-medium text-muted-foreground sm:text-sm"
          >
            Per page
          </label>

          <div className="relative">
            <select
              id={pageSizeId}
              value={safePageSize}
              disabled={controlsDisabled}
              onChange={(event) => {
                handlePageSizeChange(
                  event.target.value,
                );
              }}
              className={cn(
                "min-h-10",
                "min-w-20",
                "appearance-none",
                "rounded-control",
                "border border-border",
                "bg-background",
                "py-2 pl-3 pr-8",
                "text-base sm:text-sm",
                "font-medium",
                "text-foreground",
                "outline-none",
                "transition-smooth",
                "focus:border-primary/50",
                "focus:ring-4",
                "focus:ring-primary/10",
                "disabled:cursor-not-allowed",
                "disabled:opacity-50",
              )}
            >
              {!pageSizeOptions.includes(
                safePageSize,
              ) && (
                <option
                  value={safePageSize}
                  disabled
                >
                  {safePageSize}
                </option>
              )}

              {pageSizeOptions.map((size) => (
                <option
                  key={size}
                  value={size}
                >
                  {size}
                </option>
              ))}
            </select>

            <ChevronDown
              size={15}
              aria-hidden="true"
              className={cn(
                "pointer-events-none",
                "absolute right-2.5",
                "top-1/2",
                "-translate-y-1/2",
                "text-muted-foreground",
              )}
            />
          </div>
        </div>
      </div>

      {/* ================================================== */}
      {/* PAGINATION NAVIGATION                              */}
      {/* ================================================== */}

      {hasKnownPagination &&
        safeTotalPages !== null &&
        safeTotalPages > 1 && (
          <div className="mt-4 border-t border-border pt-4">
            <nav
              aria-label="Mentor result pages"
              className={cn(
                "flex flex-wrap",
                "items-center justify-center",
                "gap-1.5 sm:gap-2",
              )}
            >
              {/* ========================================== */}
              {/* FIRST PAGE                                 */}
              {/* ========================================== */}

              <button
                type="button"
                aria-label="Go to first page"
                title="First page"
                disabled={!canGoPrevious}
                onClick={() => {
                  handlePageChange(1);
                }}
                className={cn(
                  PAGINATION_BUTTON_CLASS_NAME,
                  "hidden sm:inline-flex",
                )}
              >
                <ChevronsLeft
                  size={18}
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              </button>

              {/* ========================================== */}
              {/* PREVIOUS PAGE                              */}
              {/* ========================================== */}

              <button
                type="button"
                aria-label="Go to previous page"
                title="Previous page"
                disabled={!canGoPrevious}
                onClick={() => {
                  handlePageChange(
                    safeCurrentPage - 1,
                  );
                }}
                className={
                  PAGINATION_BUTTON_CLASS_NAME
                }
              >
                <ChevronLeft
                  size={18}
                  strokeWidth={1.8}
                  aria-hidden="true"
                />

                <span className="ml-1 hidden lg:inline">
                  Previous
                </span>
              </button>

              {/* ========================================== */}
              {/* MOBILE PAGE INDICATOR                      */}
              {/* ========================================== */}

              <div
                className={cn(
                  "inline-flex min-h-10",
                  "items-center justify-center",
                  "rounded-control",
                  "border border-border",
                  "bg-surface-secondary",
                  "px-4 py-2",
                  "text-sm font-medium",
                  "text-foreground",
                  "tabular-nums",
                  "sm:hidden",
                )}
              >
                {safeCurrentPage}

                <span className="mx-1.5 text-muted-foreground">
                  /
                </span>

                {safeTotalPages}
              </div>

              {/* ========================================== */}
              {/* DESKTOP PAGE NUMBERS                       */}
              {/* ========================================== */}

              <div className="hidden items-center gap-1.5 sm:flex">
                {paginationItems.map((item) => {
                  if (typeof item !== "number") {
                    return (
                      <span
                        key={item}
                        aria-hidden="true"
                        className={cn(
                          "inline-flex size-8",
                          "items-center justify-center",
                          "text-muted-foreground",
                        )}
                      >
                        <MoreHorizontal
                          size={17}
                          strokeWidth={2}
                        />
                      </span>
                    );
                  }

                  const isCurrentPage =
                    item === safeCurrentPage;

                  return (
                    <button
                      key={item}
                      type="button"
                      aria-label={`Go to page ${item}`}
                      aria-current={
                        isCurrentPage
                          ? "page"
                          : undefined
                      }
                      disabled={
                        controlsDisabled ||
                        isCurrentPage
                      }
                      onClick={() => {
                        handlePageChange(item);
                      }}
                      className={cn(
                        PAGINATION_BUTTON_CLASS_NAME,
                        "tabular-nums",

                        isCurrentPage &&
                          cn(
                            "border-primary",
                            "bg-primary",
                            "font-semibold",
                            "text-primary-foreground",
                            "hover:bg-primary",
                            "hover:border-primary",
                            "disabled:cursor-default",
                            "disabled:opacity-100",
                          ),
                      )}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>

              {/* ========================================== */}
              {/* NEXT PAGE                                  */}
              {/* ========================================== */}

              <button
                type="button"
                aria-label="Go to next page"
                title="Next page"
                disabled={!canGoNext}
                onClick={() => {
                  handlePageChange(
                    safeCurrentPage + 1,
                  );
                }}
                className={
                  PAGINATION_BUTTON_CLASS_NAME
                }
              >
                <span className="mr-1 hidden lg:inline">
                  Next
                </span>

                <ChevronRight
                  size={18}
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              </button>

              {/* ========================================== */}
              {/* LAST PAGE                                  */}
              {/* ========================================== */}

              <button
                type="button"
                aria-label="Go to last page"
                title="Last page"
                disabled={!canGoNext}
                onClick={() => {
                  handlePageChange(
                    safeTotalPages,
                  );
                }}
                className={cn(
                  PAGINATION_BUTTON_CLASS_NAME,
                  "hidden sm:inline-flex",
                )}
              >
                <ChevronsRight
                  size={18}
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              </button>
            </nav>

            {/* Current page information */}

            <p
              className={cn(
                "mt-3 text-center",
                "text-xs text-muted-foreground",
                "tabular-nums",
              )}
            >
              Page {formatNumber(safeCurrentPage)}
              {" "}of{" "}
              {formatNumber(safeTotalPages)}
            </p>
          </div>
        )}

      {/* ================================================== */}
      {/* SINGLE PAGE INFORMATION                            */}
      {/* ================================================== */}

      {!isLoading &&
        safeTotalPages === 1 &&
        hasResults && (
          <div className="mt-4 border-t border-border pt-3">
            <p className="text-center text-xs text-muted-foreground">
              All matching mentors are displayed on
              this page.
            </p>
          </div>
        )}
    </section>
  );
}

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default MentorPagination;