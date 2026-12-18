import { useState } from "react";

import {
  SlidersHorizontal,
  ChevronDown,
  RotateCcw,
  Check,
  X,
  AlertCircle,
} from "lucide-react";

import {
  SESSION_STATUS,
  PROGRAMMING_LANGUAGE,
  getSessionStatusLabel,
  getProgrammingLanguageLabel,
} from "../../types/session";

import type {
  SessionManagementFilters,
  SessionStatusFilter,
  SessionLanguageFilter,
} from "../../hooks/useSessionManagement";

import { cn } from "../../utils/cn";

// ============================================================
// TYPES
// ============================================================

interface SessionFiltersProps {
  filters: SessionManagementFilters;

  activeFilterCount: number;

  disabled?: boolean;

  isFetching?: boolean;

  onChange: (
    filters: Partial<SessionManagementFilters>,
  ) => void;

  onClear: () => void;

  className?: string;
}

// ============================================================
// STYLES
// ============================================================

const FIELD_CLASS = cn(
  "min-h-11 w-full min-w-0",
  "rounded-control border border-border",
  "bg-background px-3 py-2.5",
  "text-sm text-foreground",
  "transition-smooth",
  "focus:border-primary focus:outline-none",
  "focus:ring-2 focus:ring-primary/20",
  "disabled:cursor-not-allowed disabled:opacity-50",
);

const LABEL_CLASS =
  "mb-2 block text-sm font-medium text-foreground";

// ============================================================
// SESSION FILTERS
// ============================================================

export function SessionFilters({
  filters,
  activeFilterCount,
  disabled = false,
  isFetching = false,
  onChange,
  onClear,
  className,
}: SessionFiltersProps) {
  const [isOpen, setIsOpen] =
    useState(false);

  const [draft, setDraft] =
    useState<SessionManagementFilters>({
      ...filters,
    });

  const [error, setError] =
    useState<string | null>(null);

  function toggleFilters(): void {
    if (disabled) {
      return;
    }

    if (!isOpen) {
      setDraft({ ...filters });

      setError(null);
    }

    setIsOpen(!isOpen);
  }

  function updateDraft<
    K extends keyof SessionManagementFilters,
  >(
    field: K,
    value: SessionManagementFilters[K],
  ): void {
    setDraft((previous) => ({
      ...previous,
      [field]: value,
    }));

    setError(null);
  }

  function applyFilters(): void {
    if (disabled) {
      return;
    }

    if (
      draft.startDate &&
      draft.endDate &&
      draft.startDate > draft.endDate
    ) {
      setError(
        "End date must not be before start date.",
      );

      return;
    }

    try {
      onChange(draft);

      setIsOpen(false);

      setError(null);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to apply filters.",
      );
    }
  }

  function clearFilters(): void {
    onClear();

    setIsOpen(false);

    setError(null);
  }

  function cancelFilters(): void {
    setDraft({ ...filters });

    setError(null);

    setIsOpen(false);
  }

  return (
    <section
      aria-label="Session filters"
      className={cn(
        "overflow-hidden rounded-window",
        "border border-border bg-surface",
        "shadow-soft",
        className,
      )}
    >
      {/* Header */}

      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <button
          type="button"
          disabled={disabled}
          aria-expanded={isOpen}
          onClick={toggleFilters}
          className={cn(
            "flex min-h-10 items-center gap-2.5",
            "rounded-control px-2 py-1",
            "text-sm font-semibold text-foreground",
            "transition-smooth hover:bg-surface-hover",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            "disabled:opacity-50",
          )}
        >
          <SlidersHorizontal
            size={19}
            className="text-primary"
          />

          Filters

          {activeFilterCount > 0 && (
            <span className="flex size-5 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">
              {activeFilterCount}
            </span>
          )}

          <ChevronDown
            size={16}
            className={cn(
              "text-muted-foreground transition-transform",
              isOpen && "rotate-180",
            )}
          />
        </button>

        <div className="flex items-center gap-3">
          {isFetching && (
            <span className="text-xs text-muted-foreground">
              Updating...
            </span>
          )}

          {activeFilterCount > 0 && (
            <button
              type="button"
              disabled={disabled}
              onClick={clearFilters}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline disabled:opacity-50"
            >
              <RotateCcw size={14} />

              Clear all
            </button>
          )}
        </div>
      </div>

      {/* Active filters */}

      {activeFilterCount > 0 && !isOpen && (
        <div className="flex flex-wrap gap-2 px-4 pb-4">
          {filters.status !== "all" && (
            <span className="rounded-full bg-primary-soft px-3 py-1.5 text-xs font-medium text-primary">
              {getSessionStatusLabel(
                filters.status,
              )}
            </span>
          )}

          {filters.programmingLanguage !==
            "all" && (
            <span className="rounded-full bg-primary-soft px-3 py-1.5 text-xs font-medium text-primary">
              {getProgrammingLanguageLabel(
                filters.programmingLanguage,
              )}
            </span>
          )}

          {filters.startDate && (
            <span className="rounded-full bg-surface-secondary px-3 py-1.5 text-xs text-foreground">
              From: {filters.startDate}
            </span>
          )}

          {filters.endDate && (
            <span className="rounded-full bg-surface-secondary px-3 py-1.5 text-xs text-foreground">
              To: {filters.endDate}
            </span>
          )}

          {filters.upcomingOnly && (
            <span className="rounded-full bg-primary-soft px-3 py-1.5 text-xs font-medium text-primary">
              Upcoming only
            </span>
          )}
        </div>
      )}

      {/* Filter form */}

      {isOpen && (
        <form
          onSubmit={(event) => {
            event.preventDefault();

            applyFilters();
          }}
          className="space-y-5 border-t border-border p-4 sm:p-5"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {/* Status */}

            <div>
              <label
                htmlFor="session-filter-status"
                className={LABEL_CLASS}
              >
                Session Status
              </label>

              <select
                id="session-filter-status"
                value={draft.status}
                disabled={disabled}
                onChange={(event) =>
                  updateDraft(
                    "status",
                    event.target
                      .value as SessionStatusFilter,
                  )
                }
                className={FIELD_CLASS}
              >
                <option value="all">
                  All Statuses
                </option>

                {Object.values(
                  SESSION_STATUS,
                ).map((status) => (
                  <option
                    key={status}
                    value={status}
                  >
                    {getSessionStatusLabel(
                      status,
                    )}
                  </option>
                ))}
              </select>
            </div>

            {/* Language */}

            <div>
              <label
                htmlFor="session-filter-language"
                className={LABEL_CLASS}
              >
                Programming Language
              </label>

              <select
                id="session-filter-language"
                value={
                  draft.programmingLanguage
                }
                disabled={disabled}
                onChange={(event) =>
                  updateDraft(
                    "programmingLanguage",
                    event.target
                      .value as SessionLanguageFilter,
                  )
                }
                className={FIELD_CLASS}
              >
                <option value="all">
                  All Languages
                </option>

                {Object.values(
                  PROGRAMMING_LANGUAGE,
                ).map((language) => (
                  <option
                    key={language}
                    value={language}
                  >
                    {getProgrammingLanguageLabel(
                      language,
                    )}
                  </option>
                ))}
              </select>
            </div>

            {/* Start date */}

            <div>
              <label
                htmlFor="session-filter-start"
                className={LABEL_CLASS}
              >
                From Date
              </label>

              <input
                id="session-filter-start"
                type="date"
                value={draft.startDate}
                max={
                  draft.endDate || undefined
                }
                disabled={disabled}
                onChange={(event) =>
                  updateDraft(
                    "startDate",
                    event.target.value,
                  )
                }
                className={FIELD_CLASS}
              />
            </div>

            {/* End date */}

            <div>
              <label
                htmlFor="session-filter-end"
                className={LABEL_CLASS}
              >
                To Date
              </label>

              <input
                id="session-filter-end"
                type="date"
                value={draft.endDate}
                min={
                  draft.startDate || undefined
                }
                disabled={disabled}
                onChange={(event) =>
                  updateDraft(
                    "endDate",
                    event.target.value,
                  )
                }
                className={FIELD_CLASS}
              />
            </div>
          </div>

          {/* Upcoming sessions toggle */}

          <label className="flex cursor-pointer items-center justify-between gap-4 rounded-panel border border-border bg-surface-secondary/50 p-4">
            <div>
              <p className="text-sm font-semibold text-foreground">
                Upcoming Sessions Only
              </p>

              <p className="mt-1 text-xs text-muted-foreground">
                Show sessions matching the
                backend upcoming-session filter.
              </p>
            </div>

            <div className="relative shrink-0">
              <input
                type="checkbox"
                role="switch"
                checked={draft.upcomingOnly}
                disabled={disabled}
                onChange={(event) =>
                  updateDraft(
                    "upcomingOnly",
                    event.target.checked,
                  )
                }
                className="peer sr-only"
              />

              <div
                className={cn(
                  "h-7 w-12 rounded-full bg-muted",
                  "transition-colors peer-checked:bg-primary",
                  "peer-focus-visible:ring-2 peer-focus-visible:ring-ring",
                  "peer-disabled:opacity-50",
                )}
              />

              <div
                className={cn(
                  "pointer-events-none absolute left-1 top-1",
                  "size-5 rounded-full bg-white shadow-sm",
                  "transition-transform peer-checked:translate-x-5",
                )}
              />
            </div>
          </label>

          {/* Error */}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-control bg-danger-soft p-3 text-sm text-danger"
            >
              <AlertCircle
                size={17}
                className="mt-0.5 shrink-0"
              />

              {error}
            </div>
          )}

          {/* Actions */}

          <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={cancelFilters}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control border border-border px-4 text-sm font-medium text-foreground transition-smooth hover:bg-surface-hover"
            >
              <X size={16} />

              Cancel
            </button>

            <button
              type="submit"
              disabled={disabled}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-primary px-5 text-sm font-semibold text-primary-foreground transition-smooth hover:bg-primary-hover disabled:opacity-50"
            >
              <Check size={17} />

              Apply Filters
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

export default SessionFilters;