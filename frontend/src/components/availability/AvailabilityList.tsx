/**
 * Mentor Student Platform
 * Availability Management List
 */

import {
  useId,
  useState,
} from "react";

import type { FormEvent } from "react";

import {
  AlertCircle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Filter,
  Loader2,
  Plus,
  RefreshCw,
  X,
} from "lucide-react";

import AvailabilityCard from "./AvailabilityCard";

import {
  AVAILABILITY_MANAGEMENT_CONFIG,
} from "../../hooks/useMentorAvailability";

import type {
  AvailabilityFilters,
  AvailabilityActiveFilter,
} from "../../hooks/useMentorAvailability";

import type {
  MentorAvailabilityResponse,
} from "../../types/availability";

import { cn } from "../../utils/cn";

// ============================================================
// COMPONENT PROPS
// ============================================================

export interface AvailabilityListProps {
  availabilitySlots:
    readonly MentorAvailabilityResponse[];

  totalSlots: number | null;

  now: number;

  filters: AvailabilityFilters;

  activeFilterCount: number;

  currentPage: number;

  pageSize: number;

  totalPages: number | null;

  hasNextPage: boolean;

  hasPreviousPage: boolean;

  isLoading?: boolean;

  isFetching?: boolean;

  isError?: boolean;

  errorMessage?: string | null;

  isMutating?: boolean;

  updatingAvailabilityId?: string | null;

  deletingAvailabilityId?: string | null;

  disabled?: boolean;

  onAdd: () => void;

  onEdit: (
    availability: MentorAvailabilityResponse,
  ) => void;

  onToggleActive: (
    availability: MentorAvailabilityResponse,
  ) => void;

  onDelete: (
    availability: MentorAvailabilityResponse,
  ) => void;

  onFiltersChange: (
    filters: Partial<AvailabilityFilters>,
  ) => void;

  onClearFilters: () => void;

  onPageChange: (page: number) => void;

  onPageSizeChange: (pageSize: number) => void;

  onRetry: () => void | Promise<void>;
}

// ============================================================
// SHARED STYLES
// ============================================================

const BUTTON_CLASS_NAME = cn(
  "inline-flex min-h-10",
  "items-center justify-center gap-2",
  "rounded-control border border-border",
  "bg-surface px-3.5 py-2",
  "text-sm font-medium text-foreground",
  "transition-smooth",
  "hover:bg-surface-hover",
  "focus-visible:outline-none",
  "focus-visible:ring-2 focus-visible:ring-ring",
  "disabled:cursor-not-allowed disabled:opacity-50",
);

const PRIMARY_BUTTON_CLASS_NAME = cn(
  "inline-flex min-h-10",
  "items-center justify-center gap-2",
  "rounded-control bg-primary",
  "px-4 py-2.5",
  "text-sm font-semibold text-primary-foreground",
  "transition-smooth hover:bg-primary-hover",
  "focus-visible:outline-none",
  "focus-visible:ring-2 focus-visible:ring-ring",
  "disabled:cursor-not-allowed disabled:opacity-50",
);

const INPUT_CLASS_NAME = cn(
  "w-full min-w-0",
  "rounded-control border border-input",
  "bg-surface-secondary px-3 py-2.5",
  "text-sm text-foreground",
  "outline-none transition-smooth",
  "focus:border-primary",
  "focus:ring-2 focus:ring-ring/20",
  "disabled:opacity-50",
  "dark:[color-scheme:dark]",
);

// ============================================================
// FILTER FORM
// ============================================================

interface AvailabilityFilterFormProps {
  filters: AvailabilityFilters;

  disabled: boolean;

  onApply: (
    filters: Partial<AvailabilityFilters>,
  ) => void;

  onClear: () => void;

  onClose: () => void;
}

function AvailabilityFilterForm({
  filters,
  disabled,
  onApply,
  onClear,
  onClose,
}: AvailabilityFilterFormProps) {
  const startId = useId();
  const endId = useId();
  const statusId = useId();

  const [draft, setDraft] =
    useState<AvailabilityFilters>({
      ...filters,
    });

  const [error, setError] =
    useState<string | null>(null);

  function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): void {
    event.preventDefault();

    if (disabled) {
      return;
    }

    setError(null);

    if (
      draft.startDate &&
      draft.endDate &&
      draft.startDate > draft.endDate
    ) {
      setError(
        "The end date cannot be before the start date.",
      );

      return;
    }

    try {
      onApply(draft);
      onClose();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Invalid filters.",
      );
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 border-t border-border p-4 sm:p-5"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="space-y-2">
          <label
            htmlFor={startId}
            className="text-xs font-medium text-muted-foreground"
          >
            From date
          </label>

          <input
            id={startId}
            type="date"
            value={draft.startDate}
            disabled={disabled}
            onChange={(event) => {
              setError(null);

              setDraft((previous) => ({
                ...previous,
                startDate: event.target.value,
              }));
            }}
            className={INPUT_CLASS_NAME}
          />
        </div>

        <div className="space-y-2">
          <label
            htmlFor={endId}
            className="text-xs font-medium text-muted-foreground"
          >
            To date
          </label>

          <input
            id={endId}
            type="date"
            min={draft.startDate || undefined}
            value={draft.endDate}
            disabled={disabled}
            onChange={(event) => {
              setError(null);

              setDraft((previous) => ({
                ...previous,
                endDate: event.target.value,
              }));
            }}
            className={INPUT_CLASS_NAME}
          />
        </div>

        <div className="space-y-2">
          <label
            htmlFor={statusId}
            className="text-xs font-medium text-muted-foreground"
          >
            Availability status
          </label>

          <select
            id={statusId}
            value={draft.activeStatus}
            disabled={disabled}
            onChange={(event) => {
              setDraft((previous) => ({
                ...previous,
                activeStatus:
                  event.target.value as AvailabilityActiveFilter,
              }));
            }}
            className={INPUT_CLASS_NAME}
          >
            <option value="all">
              All statuses
            </option>

            <option value="active">
              Active
            </option>

            <option value="inactive">
              Inactive
            </option>
          </select>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-control bg-danger-soft p-3 text-sm text-danger"
        >
          {error}
        </div>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            onClear();
            onClose();
          }}
          className={BUTTON_CLASS_NAME}
        >
          Clear Filters
        </button>

        <button
          type="button"
          onClick={onClose}
          className={BUTTON_CLASS_NAME}
        >
          Cancel
        </button>

        <button
          type="submit"
          disabled={disabled}
          className={PRIMARY_BUTTON_CLASS_NAME}
        >
          Apply Filters
        </button>
      </div>
    </form>
  );
}

// ============================================================
// LOADING SKELETON
// ============================================================

export function AvailabilityListSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading availability"
      className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3"
    >
      <span className="sr-only">
        Loading availability slots...
      </span>

      {Array.from(
        { length: 6 },
        (_, index) => (
          <div
            key={index}
            aria-hidden="true"
            className="animate-pulse space-y-4 rounded-panel border border-border bg-surface p-5 motion-reduce:animate-none"
          >
            <div className="flex gap-4">
              <div className="size-16 rounded-panel bg-surface-secondary" />

              <div className="flex-1 space-y-3">
                <div className="h-5 w-24 rounded-full bg-surface-secondary" />

                <div className="h-5 w-4/5 rounded bg-surface-secondary" />

                <div className="h-4 w-2/3 rounded bg-surface-secondary" />
              </div>
            </div>

            <div className="h-11 rounded-control bg-surface-secondary" />

            <div className="flex gap-2">
              <div className="h-9 w-16 rounded-control bg-surface-secondary" />

              <div className="h-9 w-24 rounded-control bg-surface-secondary" />

              <div className="h-9 w-20 rounded-control bg-surface-secondary" />
            </div>
          </div>
        ),
      )}
    </div>
  );
}

// ============================================================
// AVAILABILITY LIST
// ============================================================

export function AvailabilityList({
  availabilitySlots,
  totalSlots,
  now,
  filters,
  activeFilterCount,
  currentPage,
  pageSize,
  totalPages,
  hasNextPage,
  hasPreviousPage,
  isLoading = false,
  isFetching = false,
  isError = false,
  errorMessage = null,
  isMutating = false,
  updatingAvailabilityId = null,
  deletingAvailabilityId = null,
  disabled = false,
  onAdd,
  onEdit,
  onToggleActive,
  onDelete,
  onFiltersChange,
  onClearFilters,
  onPageChange,
  onPageSizeChange,
  onRetry,
}: AvailabilityListProps) {
  const [filtersOpen, setFiltersOpen] =
    useState(false);

  const filterPanelId = useId();
  const pageSizeId = useId();

  const hasSlots =
    availabilitySlots.length > 0;

  const hasFilters =
    activeFilterCount > 0;

  const controlsDisabled =
    disabled || isMutating;

  const paginationDisabled =
    controlsDisabled ||
    isFetching ||
    isLoading ||
    isError;

  const firstResult = hasSlots
    ? (currentPage - 1) * pageSize + 1
    : 0;

  const lastResult = hasSlots
    ? firstResult +
      availabilitySlots.length -
      1
    : 0;

  return (
    <section
      aria-label="Manage availability"
      className="min-w-0 space-y-5"
    >
      {/* Toolbar and filters */}

      <div className="overflow-hidden rounded-panel border border-border bg-surface shadow-soft">
        <div className="flex flex-col gap-4 p-4 sm:p-5 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-foreground">
              Your Availability
            </h2>

            <p className="mt-1 text-sm text-muted-foreground">
              {totalSlots === null
                ? "Manage your mentoring schedule."
                : `${totalSlots} matching time ${
                    totalSlots === 1
                      ? "slot"
                      : "slots"
                  }`}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={controlsDisabled || isFetching}
              onClick={() => void onRetry()}
              className={BUTTON_CLASS_NAME}
            >
              <RefreshCw
                size={16}
                className={cn(
                  isFetching &&
                    "animate-spin motion-reduce:animate-none",
                )}
              />

              Refresh
            </button>

            <button
              type="button"
              disabled={controlsDisabled}
              aria-expanded={filtersOpen}
              aria-controls={filterPanelId}
              onClick={() =>
                setFiltersOpen((previous) => !previous)
              }
              className={cn(
                BUTTON_CLASS_NAME,

                hasFilters &&
                  "border-primary/30 bg-primary-soft text-primary",
              )}
            >
              <Filter size={16} />

              Filters

              {hasFilters && (
                <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] text-primary-foreground">
                  {activeFilterCount}
                </span>
              )}
            </button>

            <button
              type="button"
              disabled={controlsDisabled}
              onClick={onAdd}
              className={PRIMARY_BUTTON_CLASS_NAME}
            >
              <Plus size={18} />

              Add Availability
            </button>
          </div>
        </div>

        {filtersOpen && (
          <div id={filterPanelId}>
            <AvailabilityFilterForm
              filters={filters}
              disabled={controlsDisabled}
              onApply={onFiltersChange}
              onClear={onClearFilters}
              onClose={() =>
                setFiltersOpen(false)
              }
            />
          </div>
        )}

        {hasFilters && !filtersOpen && (
          <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-3 sm:px-5">
            {filters.startDate && (
              <span className="rounded-full bg-primary-soft px-3 py-1.5 text-xs text-primary">
                From: {filters.startDate}
              </span>
            )}

            {filters.endDate && (
              <span className="rounded-full bg-primary-soft px-3 py-1.5 text-xs text-primary">
                To: {filters.endDate}
              </span>
            )}

            {filters.activeStatus !== "all" && (
              <span className="rounded-full bg-primary-soft px-3 py-1.5 text-xs capitalize text-primary">
                {filters.activeStatus}
              </span>
            )}

            <button
              type="button"
              disabled={controlsDisabled}
              onClick={onClearFilters}
              className="inline-flex items-center gap-1.5 rounded-control px-2 py-1.5 text-xs font-medium text-muted-foreground hover:text-danger disabled:opacity-50"
            >
              <X size={14} />

              Clear all
            </button>
          </div>
        )}
      </div>

      {/* Background refresh */}

      {isFetching && hasSlots && !isError && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-control bg-primary-soft px-4 py-3 text-xs font-medium text-primary"
        >
          <Loader2
            size={16}
            className="animate-spin motion-reduce:animate-none"
          />

          Refreshing availability...
        </div>
      )}

      {/* Cached data warning */}

      {isError && hasSlots && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-panel border border-warning/20 bg-warning-soft p-4"
        >
          <AlertCircle
            size={20}
            className="shrink-0 text-warning"
          />

          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">
              Unable to refresh availability
            </p>

            <p className="mt-1 wrap-break-word text-xs text-muted-foreground">
              {errorMessage ||
                "Showing previously loaded availability."}
            </p>
          </div>

          <button
            type="button"
            disabled={isFetching}
            onClick={() => void onRetry()}
            className={BUTTON_CLASS_NAME}
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading state */}

      {isLoading && !hasSlots && !isError && (
        <AvailabilityListSkeleton />
      )}

      {/* Complete error state */}

      {isError && !hasSlots && (
        <div
          role="alert"
          className="flex min-h-72 flex-col items-center justify-center rounded-panel border border-border bg-surface p-6 text-center"
        >
          <div className="flex size-16 items-center justify-center rounded-3xl bg-danger-soft text-danger">
            <AlertCircle size={30} />
          </div>

          <h3 className="mt-4 text-lg font-semibold">
            Unable to load availability
          </h3>

          <p className="mt-2 max-w-sm wrap-break-word text-sm text-muted-foreground">
            {errorMessage ||
              "Please check your connection and try again."}
          </p>

          <button
            type="button"
            disabled={isFetching}
            onClick={() => void onRetry()}
            className={cn(
              PRIMARY_BUTTON_CLASS_NAME,
              "mt-5",
            )}
          >
            <RefreshCw
              size={16}
              className={cn(
                isFetching && "animate-spin",
              )}
            />

            Try Again
          </button>
        </div>
      )}

      {/* Empty state */}

      {!isLoading &&
        !isFetching &&
        !isError &&
        !hasSlots && (
          <div className="flex min-h-72 flex-col items-center justify-center rounded-panel border border-dashed border-border bg-surface p-6 text-center">
            <div className="flex size-20 items-center justify-center rounded-3xl bg-primary-soft text-primary">
              <CalendarDays
                size={36}
                strokeWidth={1.5}
              />
            </div>

            <h3 className="mt-5 text-xl font-semibold">
              {hasFilters
                ? "No matching availability"
                : "No availability slots yet"}
            </h3>

            <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
              {hasFilters
                ? "Try changing your filters to find other time slots."
                : "Create your first availability slot so students can request mentoring sessions."}
            </p>

            <button
              type="button"
              disabled={controlsDisabled}
              onClick={
                hasFilters
                  ? onClearFilters
                  : onAdd
              }
              className={cn(
                PRIMARY_BUTTON_CLASS_NAME,
                "mt-5",
              )}
            >
              {hasFilters ? (
                <X size={16} />
              ) : (
                <Plus size={18} />
              )}

              {hasFilters
                ? "Clear Filters"
                : "Add Availability"}
            </button>
          </div>
        )}

      {/* Actual availability records */}

      {hasSlots && (
        <div
          aria-busy={isFetching}
          className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3"
        >
          {availabilitySlots.map((availability) => (
            <AvailabilityCard
              key={availability.id}
              availability={availability}
              now={now}
              disabled={
                controlsDisabled ||
                isError ||
                isFetching
              }
              isUpdating={
                updatingAvailabilityId ===
                availability.id
              }
              isDeleting={
                deletingAvailabilityId ===
                availability.id
              }
              onEdit={onEdit}
              onToggleActive={onToggleActive}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}

      {/* Server-side pagination */}

      {totalSlots !== null && totalSlots > 0 && (
        <div className="flex flex-col gap-4 rounded-panel border border-border bg-surface p-4 sm:p-5 xl:flex-row xl:items-center xl:justify-between">
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">
              Showing {firstResult}–{lastResult} of{" "}
              {totalSlots} slots
            </p>

            <p className="text-xs text-muted-foreground">
              Page {currentPage} of{" "}
              {Math.max(1, totalPages ?? 1)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label
                htmlFor={pageSizeId}
                className="text-xs text-muted-foreground"
              >
                Per page
              </label>

              <select
                id={pageSizeId}
                value={pageSize}
                disabled={paginationDisabled}
                onChange={(event) =>
                  onPageSizeChange(
                    Number(event.target.value),
                  )
                }
                className="rounded-control border border-border bg-surface-secondary px-3 py-2 text-sm text-foreground disabled:opacity-50"
              >
                {AVAILABILITY_MANAGEMENT_CONFIG.PAGE_SIZE_OPTIONS.map(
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
            </div>

            <button
              type="button"
              disabled={
                paginationDisabled ||
                !hasPreviousPage
              }
              onClick={() =>
                onPageChange(currentPage - 1)
              }
              className={BUTTON_CLASS_NAME}
            >
              <ChevronLeft size={16} />

              Previous
            </button>

            <button
              type="button"
              disabled={
                paginationDisabled ||
                !hasNextPage
              }
              onClick={() =>
                onPageChange(currentPage + 1)
              }
              className={BUTTON_CLASS_NAME}
            >
              Next

              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

export default AvailabilityList;