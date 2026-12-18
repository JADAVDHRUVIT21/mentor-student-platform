/**
 * Mentor Student Platform
 * Advanced Mentor Discovery Filters
 */

import {
  useId,
  useState,
} from "react";

import type {
  FormEvent,
  ReactNode,
} from "react";

import {
  SlidersHorizontal,
  ChevronDown,
  BriefcaseBusiness,
  Code2,
  GraduationCap,
  CalendarCheck,
  RotateCcw,
  Check,
  X,
} from "lucide-react";

// ============================================================
// DISCOVERY CONFIGURATION
// ============================================================

import {
  MENTOR_DISCOVERY_CONFIG,
  MENTOR_AVAILABILITY_FILTER,
  DEFAULT_MENTOR_DISCOVERY_FILTERS,
} from "../../hooks/useMentorDiscovery";

import type {
  MentorDiscoveryFilters,
  MentorAvailabilityFilter,
} from "../../hooks/useMentorDiscovery";

// ============================================================
// UTILITIES
// ============================================================

import { cn } from "../../utils/cn";

// ============================================================
// COMPONENT PROPS
// ============================================================

export interface MentorFiltersProps {
  filters: MentorDiscoveryFilters;

  activeFilterCount: number;

  onChange: (
    filters: Partial<MentorDiscoveryFilters>,
  ) => void;

  onClear: () => void;

  disabled?: boolean;

  isFetching?: boolean;

  className?: string;
}

// ============================================================
// FILTER FIELD PROPS
// ============================================================

interface FilterFieldProps {
  id: string;

  label: string;

  icon: ReactNode;

  description?: string;

  children: ReactNode;
}

// ============================================================
// AVAILABILITY OPTIONS
// ============================================================

const AVAILABILITY_OPTIONS: readonly {
  value: MentorAvailabilityFilter;
  label: string;
}[] = [
  {
    value: MENTOR_AVAILABILITY_FILTER.ALL,
    label: "All mentors",
  },

  {
    value: MENTOR_AVAILABILITY_FILTER.AVAILABLE,
    label: "Available mentors",
  },

  {
    value: MENTOR_AVAILABILITY_FILTER.UNAVAILABLE,
    label: "Unavailable mentors",
  },
];

// ============================================================
// EXPERIENCE OPTIONS
// ============================================================

const EXPERIENCE_OPTIONS = [
  1,
  2,
  3,
  5,
  7,
  10,
  15,
  20,
] as const;

// ============================================================
// SHARED INPUT STYLES
// ============================================================

const FILTER_INPUT_CLASS_NAME = cn(
  "min-h-11 w-full min-w-0",
  "rounded-control",
  "border border-border",
  "bg-background",
  "px-3 py-2.5",
  "text-base sm:text-sm",
  "text-foreground",
  "placeholder:text-muted-foreground",
  "outline-none",
  "transition-smooth",
  "hover:border-primary/30",
  "focus:border-primary/60",
  "focus:ring-4",
  "focus:ring-primary/10",
  "disabled:cursor-not-allowed",
  "disabled:opacity-60",
);

// ============================================================
// FILTER FIELD
// ============================================================

function FilterField({
  id,
  label,
  icon,
  description,
  children,
}: FilterFieldProps) {
  return (
    <div className="min-w-0 space-y-2">
      <label
        htmlFor={id}
        className={cn(
          "flex items-center gap-2",
          "text-sm font-medium",
          "text-foreground",
        )}
      >
        <span
          aria-hidden="true"
          className="shrink-0 text-primary"
        >
          {icon}
        </span>

        {label}
      </label>

      {children}

      {description && (
        <p
          id={`${id}-description`}
          className="text-xs leading-relaxed text-muted-foreground"
        >
          {description}
        </p>
      )}
    </div>
  );
}

// ============================================================
// FILTER CHIP PROPS
// ============================================================

interface FilterChipProps {
  label: string;

  onRemove: () => void;

  disabled?: boolean;
}

// ============================================================
// ACTIVE FILTER CHIP
// ============================================================

function FilterChip({
  label,
  onRemove,
  disabled = false,
}: FilterChipProps) {
  return (
    <div
      className={cn(
        "inline-flex max-w-full",
        "items-center gap-1.5",
        "rounded-full",
        "border border-primary/15",
        "bg-primary-soft",
        "py-1 pl-3 pr-1",
        "text-xs font-medium",
        "text-primary",
      )}
    >
      <span className="min-w-0 wrap-break-word">
        {label}
      </span>

      <button
        type="button"
        disabled={disabled}
        aria-label={`Remove filter: ${label}`}
        onClick={onRemove}
        className={cn(
          "inline-flex size-7",
          "shrink-0",
          "items-center justify-center",
          "rounded-full",
          "transition-smooth",
          "hover:bg-primary/10",
          "focus-visible:outline-none",
          "focus-visible:ring-2",
          "focus-visible:ring-ring",
          "disabled:cursor-not-allowed",
          "disabled:opacity-50",
        )}
      >
        <X
          size={13}
          strokeWidth={2}
          aria-hidden="true"
        />
      </button>
    </div>
  );
}

// ============================================================
// FILTER COMPARISON
// ============================================================

function areFiltersEqual(
  first: MentorDiscoveryFilters,
  second: MentorDiscoveryFilters,
): boolean {
  return (
    first.specialization === second.specialization &&
    first.skill === second.skill &&
    first.minExperience === second.minExperience &&
    first.availability === second.availability
  );
}

// ============================================================
// COMPLETE MENTOR FILTERS COMPONENT
// ============================================================

export function MentorFilters({
  filters,

  activeFilterCount,

  onChange,

  onClear,

  disabled = false,

  isFetching = false,

  className,
}: MentorFiltersProps) {
  // ----------------------------------------------------------
  // Accessible field IDs
  // ----------------------------------------------------------

  const baseId = useId();

  const panelId = `${baseId}-panel`;

  const specializationId =
    `${baseId}-specialization`;

  const skillId =
    `${baseId}-skill`;

  const experienceId =
    `${baseId}-experience`;

  const availabilityId =
    `${baseId}-availability`;

  // ----------------------------------------------------------
  // Filter panel state
  // ----------------------------------------------------------

  const [isExpanded, setIsExpanded] =
    useState(false);

  // ----------------------------------------------------------
  // Draft filter state
  // ----------------------------------------------------------

  const [draft, setDraft] =
    useState<MentorDiscoveryFilters>({
      ...filters,
    });

  // ----------------------------------------------------------
  // Derived state
  // ----------------------------------------------------------

  const hasActiveFilters =
    activeFilterCount > 0;

  const normalizedDraft: MentorDiscoveryFilters = {
    specialization:
      draft.specialization.trim(),

    skill:
      draft.skill.trim(),

    minExperience:
      draft.minExperience,

    availability:
      draft.availability,
  };

  const hasUnsavedChanges =
    !areFiltersEqual(
      normalizedDraft,
      filters,
    );

  const isCustomExperience =
    draft.minExperience !== null &&
    !(EXPERIENCE_OPTIONS as readonly number[])
      .includes(draft.minExperience);

  // ==========================================================
  // TOGGLE FILTER PANEL
  // ==========================================================

  function handleToggle(): void {
    if (disabled) {
      return;
    }

    if (!isExpanded) {
      setDraft({
        ...filters,
      });
    }

    setIsExpanded(
      (previous) => !previous,
    );
  }

  // ==========================================================
  // UPDATE DRAFT FILTER
  // ==========================================================

  function updateDraft<
    K extends keyof MentorDiscoveryFilters,
  >(
    key: K,

    value: MentorDiscoveryFilters[K],
  ): void {
    setDraft((previous) => ({
      ...previous,

      [key]: value,
    }));
  }

  // ==========================================================
  // APPLY FILTERS
  // ==========================================================

  function handleApply(
    event: FormEvent<HTMLFormElement>,
  ): void {
    event.preventDefault();

    if (
      disabled ||
      !hasUnsavedChanges
    ) {
      return;
    }

    onChange(normalizedDraft);

    setDraft(normalizedDraft);

    setIsExpanded(false);
  }

  // ==========================================================
  // CLEAR ALL FILTERS
  // ==========================================================

  function handleClear(): void {
    if (disabled) {
      return;
    }

    setDraft({
      ...DEFAULT_MENTOR_DISCOVERY_FILTERS,
    });

    onClear();
  }

  // ==========================================================
  // REMOVE INDIVIDUAL ACTIVE FILTER
  // ==========================================================

  function removeFilter<
    K extends keyof MentorDiscoveryFilters,
  >(
    key: K,
  ): void {
    if (disabled) {
      return;
    }

    const defaultValue =
      DEFAULT_MENTOR_DISCOVERY_FILTERS[key];

    const updatedFilters = {
      ...filters,

      [key]: defaultValue,
    };

    onChange(updatedFilters);

    setDraft((previous) => ({
      ...previous,

      [key]: defaultValue,
    }));
  }

  // ==========================================================
  // DISCARD DRAFT CHANGES
  // ==========================================================

  function handleCancel(): void {
    setDraft({
      ...filters,
    });

    setIsExpanded(false);
  }

  // ==========================================================
  // COMPONENT RENDER
  // ==========================================================

  return (
    <section
      aria-label="Mentor discovery filters"
      className={cn(
        "w-full min-w-0",
        "overflow-hidden",
        "rounded-window",
        "border border-border",
        "bg-surface",
        "shadow-soft",
        className,
      )}
    >
      {/* ================================================== */}
      {/* FILTER HEADER                                      */}
      {/* ================================================== */}

      <div
        className={cn(
          "flex flex-wrap",
          "items-center justify-between",
          "gap-3",
          "p-4 sm:p-5",
        )}
      >
        <button
          type="button"
          disabled={disabled}
          aria-expanded={isExpanded}
          aria-controls={panelId}
          onClick={handleToggle}
          className={cn(
            "flex min-w-0 flex-1",
            "items-center gap-3",
            "rounded-control",
            "text-left",
            "focus-visible:outline-none",
            "focus-visible:ring-2",
            "focus-visible:ring-ring",
            "disabled:cursor-not-allowed",
            "disabled:opacity-60",
          )}
        >
          <div
            className={cn(
              "flex size-11 shrink-0",
              "items-center justify-center",
              "rounded-panel",
              "bg-primary-soft",
              "text-primary",
            )}
          >
            <SlidersHorizontal
              size={21}
              strokeWidth={1.8}
              aria-hidden="true"
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-foreground sm:text-base">
                Advanced Filters
              </h2>

              {hasActiveFilters && (
                <span
                  className={cn(
                    "inline-flex min-w-5",
                    "items-center justify-center",
                    "rounded-full",
                    "bg-primary",
                    "px-1.5 py-0.5",
                    "text-[11px] font-semibold",
                    "text-primary-foreground",
                    "tabular-nums",
                  )}
                >
                  {activeFilterCount}
                </span>
              )}
            </div>

            <p className="mt-1 text-xs text-muted-foreground">
              Refine your mentor discovery results.
            </p>
          </div>

          <ChevronDown
            size={18}
            aria-hidden="true"
            className={cn(
              "shrink-0",
              "text-muted-foreground",
              "transition-transform",
              "duration-200",
              "motion-reduce:transition-none",

              isExpanded &&
                "rotate-180",
            )}
          />
        </button>

        {hasActiveFilters && (
          <button
            type="button"
            disabled={disabled}
            onClick={handleClear}
            className={cn(
              "inline-flex min-h-10",
              "items-center justify-center",
              "gap-1.5",
              "rounded-control",
              "px-3 py-2",
              "text-xs font-medium",
              "text-muted-foreground",
              "transition-smooth",
              "hover:bg-surface-hover",
              "hover:text-foreground",
              "focus-visible:outline-none",
              "focus-visible:ring-2",
              "focus-visible:ring-ring",
              "disabled:opacity-50",
            )}
          >
            <RotateCcw
              size={14}
              aria-hidden="true"
            />

            Clear all
          </button>
        )}
      </div>

      {/* ================================================== */}
      {/* ACTIVE FILTER CHIPS                                */}
      {/* ================================================== */}

      {hasActiveFilters && (
        <div
          aria-label="Applied filters"
          className={cn(
            "flex flex-wrap",
            "items-center gap-2",
            "border-t border-border",
            "px-4 py-3",
            "sm:px-5",
          )}
        >
          <span className="mr-1 text-xs font-medium text-muted-foreground">
            Applied:
          </span>

          {filters.specialization && (
            <FilterChip
              label={`Specialization: ${filters.specialization}`}
              disabled={disabled}
              onRemove={() => {
                removeFilter("specialization");
              }}
            />
          )}

          {filters.skill && (
            <FilterChip
              label={`Skill: ${filters.skill}`}
              disabled={disabled}
              onRemove={() => {
                removeFilter("skill");
              }}
            />
          )}

          {filters.minExperience !== null && (
            <FilterChip
              label={`${filters.minExperience}+ years`}
              disabled={disabled}
              onRemove={() => {
                removeFilter("minExperience");
              }}
            />
          )}

          {filters.availability !==
            MENTOR_AVAILABILITY_FILTER.ALL && (
            <FilterChip
              label={
                filters.availability ===
                MENTOR_AVAILABILITY_FILTER.AVAILABLE
                  ? "Available mentors"
                  : "Unavailable mentors"
              }
              disabled={disabled}
              onRemove={() => {
                removeFilter("availability");
              }}
            />
          )}
        </div>
      )}

      {/* ================================================== */}
      {/* EXPANDABLE FILTER PANEL                            */}
      {/* ================================================== */}

      <div
        id={panelId}
        hidden={!isExpanded}
        className="border-t border-border"
      >
        <form
          onSubmit={handleApply}
          className="space-y-5 p-4 sm:p-5"
        >
          <fieldset
            disabled={disabled}
            className={cn(
              "grid min-w-0",
              "grid-cols-1",
              "gap-5",
              "sm:grid-cols-2",
              "xl:grid-cols-4",
            )}
          >
            <legend className="sr-only">
              Mentor filter options
            </legend>

            {/* ============================================ */}
            {/* SPECIALIZATION FILTER                        */}
            {/* ============================================ */}

            <FilterField
              id={specializationId}
              label="Specialization"
              icon={
                <GraduationCap size={17} />
              }
              description="Enter a professional specialization."
            >
              <input
                id={specializationId}
                type="text"
                value={draft.specialization}
                placeholder="e.g. Web Development"
                autoComplete="off"
                maxLength={
                  MENTOR_DISCOVERY_CONFIG
                    .SPECIALIZATION_MAX_LENGTH
                }
                aria-describedby={
                  `${specializationId}-description`
                }
                onChange={(event) => {
                  updateDraft(
                    "specialization",

                    event.target.value,
                  );
                }}
                className={
                  FILTER_INPUT_CLASS_NAME
                }
              />
            </FilterField>

            {/* ============================================ */}
            {/* TECHNICAL SKILL FILTER                       */}
            {/* ============================================ */}

            <FilterField
              id={skillId}
              label="Technical Skill"
              icon={<Code2 size={17} />}
              description="Enter a specific technical skill."
            >
              <input
                id={skillId}
                type="text"
                value={draft.skill}
                placeholder="e.g. Python"
                autoComplete="off"
                maxLength={
                  MENTOR_DISCOVERY_CONFIG
                    .SKILL_MAX_LENGTH
                }
                aria-describedby={
                  `${skillId}-description`
                }
                onChange={(event) => {
                  updateDraft(
                    "skill",

                    event.target.value,
                  );
                }}
                className={
                  FILTER_INPUT_CLASS_NAME
                }
              />
            </FilterField>

            {/* ============================================ */}
            {/* MINIMUM EXPERIENCE FILTER                    */}
            {/* ============================================ */}

            <FilterField
              id={experienceId}
              label="Minimum Experience"
              icon={
                <BriefcaseBusiness size={17} />
              }
              description="Minimum professional experience."
            >
              <div className="relative">
                <select
                  id={experienceId}
                  value={
                    draft.minExperience === null
                      ? ""
                      : String(
                          draft.minExperience,
                        )
                  }
                  aria-describedby={
                    `${experienceId}-description`
                  }
                  onChange={(event) => {
                    const value =
                      event.target.value;

                    updateDraft(
                      "minExperience",

                      value === ""
                        ? null
                        : Number(value),
                    );
                  }}
                  className={cn(
                    FILTER_INPUT_CLASS_NAME,
                    "appearance-none pr-9",
                  )}
                >
                  <option value="">
                    Any experience
                  </option>

                  {isCustomExperience && (
                    <option
                      value={
                        draft.minExperience ??
                        ""
                      }
                    >
                      {draft.minExperience}+ years
                    </option>
                  )}

                  {EXPERIENCE_OPTIONS.map(
                    (years) => (
                      <option
                        key={years}
                        value={years}
                      >
                        {years}+{" "}
                        {years === 1
                          ? "year"
                          : "years"}
                      </option>
                    ),
                  )}
                </select>

                <ChevronDown
                  size={16}
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none",
                    "absolute right-3",
                    "top-1/2",
                    "-translate-y-1/2",
                    "text-muted-foreground",
                  )}
                />
              </div>
            </FilterField>

            {/* ============================================ */}
            {/* AVAILABILITY FILTER                          */}
            {/* ============================================ */}

            <FilterField
              id={availabilityId}
              label="Availability"
              icon={
                <CalendarCheck size={17} />
              }
              description="Based on the mentor's availability preference."
            >
              <div className="relative">
                <select
                  id={availabilityId}
                  value={draft.availability}
                  aria-describedby={
                    `${availabilityId}-description`
                  }
                  onChange={(event) => {
                    updateDraft(
                      "availability",

                      event.target.value as
                        MentorAvailabilityFilter,
                    );
                  }}
                  className={cn(
                    FILTER_INPUT_CLASS_NAME,
                    "appearance-none pr-9",
                  )}
                >
                  {AVAILABILITY_OPTIONS.map(
                    (option) => (
                      <option
                        key={option.value}
                        value={option.value}
                      >
                        {option.label}
                      </option>
                    ),
                  )}
                </select>

                <ChevronDown
                  size={16}
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none",
                    "absolute right-3",
                    "top-1/2",
                    "-translate-y-1/2",
                    "text-muted-foreground",
                  )}
                />
              </div>
            </FilterField>
          </fieldset>

          {/* ============================================== */}
          {/* FILTER INFORMATION                             */}
          {/* ============================================== */}

          <div
            className={cn(
              "rounded-control",
              "border border-border",
              "bg-surface-secondary",
              "px-3 py-3",
              "text-xs leading-relaxed",
              "text-muted-foreground",
            )}
          >
            Availability indicates a mentor's
            preference to accept mentoring requests.
            Actual bookable time slots depend on
            their mentoring schedule.
          </div>

          {/* ============================================== */}
          {/* FILTER ACTIONS                                 */}
          {/* ============================================== */}

          <div
            className={cn(
              "flex flex-col gap-3",
              "border-t border-border",
              "pt-4",
              "sm:flex-row",
              "sm:items-center",
              "sm:justify-between",
            )}
          >
            <p
              role="status"
              className="text-xs text-muted-foreground"
            >
              {hasUnsavedChanges
                ? "You have unapplied filter changes."
                : isFetching
                  ? "Updating mentor results..."
                  : "Filters are applied to backend results."}
            </p>

            <div
              className={cn(
                "grid grid-cols-2",
                "gap-2",
                "sm:flex sm:items-center",
              )}
            >
              {/* Cancel */}

              <button
                type="button"
                onClick={handleCancel}
                className={cn(
                  "inline-flex min-h-11",
                  "items-center justify-center",
                  "rounded-control",
                  "border border-border",
                  "bg-surface",
                  "px-4 py-2",
                  "text-sm font-medium",
                  "text-foreground",
                  "transition-smooth",
                  "hover:bg-surface-hover",
                  "focus-visible:outline-none",
                  "focus-visible:ring-2",
                  "focus-visible:ring-ring",
                )}
              >
                Cancel
              </button>

              {/* Apply Filters */}

              <button
                type="submit"
                disabled={
                  disabled ||
                  !hasUnsavedChanges
                }
                className={cn(
                  "inline-flex min-h-11",
                  "items-center justify-center",
                  "gap-2",
                  "rounded-control",
                  "bg-primary",
                  "px-4 py-2",
                  "text-sm font-semibold",
                  "text-primary-foreground",
                  "transition-smooth",
                  "hover:bg-primary-hover",
                  "focus-visible:outline-none",
                  "focus-visible:ring-2",
                  "focus-visible:ring-ring",
                  "disabled:cursor-not-allowed",
                  "disabled:opacity-50",
                )}
              >
                <Check
                  size={16}
                  strokeWidth={2}
                  aria-hidden="true"
                />

                Apply Filters
              </button>
            </div>
          </div>
        </form>
      </div>
    </section>
  );
}

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default MentorFilters;