/**
 * Mentor Student Platform
 * Student Booking Availability Slot Picker
 */

import { useMemo } from "react";

import {
  AlertCircle,
  CalendarDays,
  CalendarX,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Globe,
  Loader2,
  RefreshCw,
} from "lucide-react";

import {
  SESSION_BOOKING_CONFIG,
} from "../../hooks/useSessionBooking";

import type {
  SessionBookingData,
} from "../../hooks/useSessionBooking";

import type {
  MentorPublicAvailabilityResponse,
} from "../../types/availability";

import { cn } from "../../utils/cn";

// ============================================================
// COMPONENT PROPS
// ============================================================

export interface AvailabilitySlotPickerProps {
  booking: SessionBookingData;

  disabled?: boolean;

  className?: string;
}

// ============================================================
// TYPES
// ============================================================

interface AvailabilityDateGroup {
  key: string;

  label: string;

  slots: MentorPublicAvailabilityResponse[];
}

// ============================================================
// SHARED STYLES
// ============================================================

const BUTTON_CLASS_NAME = cn(
  "inline-flex min-h-10",
  "items-center justify-center gap-2",
  "rounded-control border border-border",
  "bg-surface px-3 py-2",
  "text-xs font-medium text-foreground",
  "transition-smooth",
  "hover:bg-surface-hover",
  "focus-visible:outline-none",
  "focus-visible:ring-2 focus-visible:ring-ring",
  "disabled:cursor-not-allowed disabled:opacity-40",
);

// ============================================================
// DATE AND TIME UTILITIES
// ============================================================

function getLocalDateKey(value: string): string {
  const date = new Date(value);

  const year = date.getFullYear();

  const month = String(
    date.getMonth() + 1,
  ).padStart(2, "0");

  const day = String(
    date.getDate(),
  ).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatDate(value: string): string {
  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return "Unknown date";
  }

  return new Intl.DateTimeFormat(undefined, {
    weekday: "long",

    day: "numeric",

    month: "long",

    year: "numeric",
  }).format(date);
}

function formatTime(value: string): string {
  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return "Unknown time";
  }

  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",

    minute: "2-digit",
  }).format(date);
}

function formatDuration(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) {
    return "Unknown duration";
  }

  const hours = Math.floor(minutes / 60);

  const remaining = minutes % 60;

  return [
    hours > 0 ? `${hours} hr` : "",

    remaining > 0 ? `${remaining} min` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

// ============================================================
// GROUP AVAILABILITY BY LOCAL DATE
// ============================================================

export function groupAvailabilityByDate(
  slots: readonly MentorPublicAvailabilityResponse[],
): AvailabilityDateGroup[] {
  const groups = new Map<
    string,
    AvailabilityDateGroup
  >();

  const sortedSlots = [...slots].sort(
    (first, second) =>
      Date.parse(first.start_time) -
      Date.parse(second.start_time),
  );

  for (const slot of sortedSlots) {
    if (
      !Number.isFinite(
        Date.parse(slot.start_time),
      )
    ) {
      continue;
    }

    const key = getLocalDateKey(
      slot.start_time,
    );

    const existingGroup = groups.get(key);

    if (existingGroup) {
      existingGroup.slots.push(slot);

      continue;
    }

    groups.set(key, {
      key,

      label: formatDate(slot.start_time),

      slots: [slot],
    });
  }

  return Array.from(groups.values());
}

// ============================================================
// INDIVIDUAL SLOT BUTTON
// ============================================================

interface AvailabilitySlotButtonProps {
  slot: MentorPublicAvailabilityResponse;

  selected: boolean;

  disabled: boolean;

  onSelect: (availabilityId: string) => void;
}

function AvailabilitySlotButton({
  slot,
  selected,
  disabled,
  onSelect,
}: AvailabilitySlotButtonProps) {
  const crossesMidnight =
    getLocalDateKey(slot.start_time) !==
    getLocalDateKey(slot.end_time);

  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      aria-label={
        `${formatDate(slot.start_time)}, ` +
        `${formatTime(slot.start_time)} to ` +
        `${formatTime(slot.end_time)}, ` +
        `${formatDuration(slot.duration_minutes)}` +
        (crossesMidnight
          ? `, ending ${formatDate(slot.end_time)}`
          : "")
      }
      onClick={() => onSelect(slot.id)}
      className={cn(
        "relative min-w-0",
        "rounded-panel border p-3.5",
        "text-left transition-smooth",
        "focus-visible:outline-none",
        "focus-visible:ring-2 focus-visible:ring-ring",
        "disabled:cursor-not-allowed",
        "disabled:opacity-50",

        selected
          ? [
              "border-primary",
              "bg-primary-soft",
              "ring-1 ring-primary",
            ]
          : [
              "border-border",
              "bg-surface",
              "hover:border-primary/40",
              "hover:bg-surface-hover",
            ],
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div
          className={cn(
            "flex size-8 shrink-0",
            "items-center justify-center",
            "rounded-lg",

            selected
              ? "bg-primary text-primary-foreground"
              : "bg-surface-secondary text-muted-foreground",
          )}
        >
          <Clock
            size={16}
            aria-hidden="true"
          />
        </div>

        <div
          aria-hidden="true"
          className={cn(
            "flex size-5 shrink-0",
            "items-center justify-center",
            "rounded-full border",

            selected
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-surface",
          )}
        >
          {selected && (
            <Check
              size={12}
              strokeWidth={3}
            />
          )}
        </div>
      </div>

      <p
        className={cn(
          "mt-3 text-sm font-semibold",

          selected
            ? "text-primary"
            : "text-foreground",
        )}
      >
        {formatTime(slot.start_time)}
      </p>

      <p className="mt-1 text-xs text-muted-foreground">
        To {formatTime(slot.end_time)}
      </p>

      {crossesMidnight && (
        <p className="mt-1 text-xs text-muted-foreground">
          Ends {formatDate(slot.end_time)}
        </p>
      )}

      <div className="mt-3 border-t border-border pt-2.5">
        <span className="text-xs font-medium text-muted-foreground">
          {formatDuration(
            slot.duration_minutes,
          )}
        </span>
      </div>
    </button>
  );
}

// ============================================================
// LOADING SKELETON
// ============================================================

export function AvailabilitySlotPickerSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading available time slots"
      className="space-y-4"
    >
      <span className="sr-only">
        Loading mentor availability...
      </span>

      {Array.from(
        { length: 2 },
        (_, groupIndex) => (
          <div
            key={groupIndex}
            aria-hidden="true"
            className="animate-pulse space-y-3 motion-reduce:animate-none"
          >
            <div className="h-5 w-48 rounded bg-surface-secondary" />

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {Array.from(
                { length: 3 },
                (_, slotIndex) => (
                  <div
                    key={slotIndex}
                    className="space-y-3 rounded-panel border border-border bg-surface p-4"
                  >
                    <div className="size-8 rounded-lg bg-surface-secondary" />

                    <div className="h-4 w-20 rounded bg-surface-secondary" />

                    <div className="h-3 w-16 rounded bg-surface-secondary" />

                    <div className="h-3 w-12 rounded bg-surface-secondary" />
                  </div>
                ),
              )}
            </div>
          </div>
        ),
      )}
    </div>
  );
}

// ============================================================
// MAIN AVAILABILITY SLOT PICKER
// ============================================================

export function AvailabilitySlotPicker({
  booking,

  disabled = false,

  className,
}: AvailabilitySlotPickerProps) {
  const groups = useMemo(
    () =>
      groupAvailabilityByDate(
        booking.availabilitySlots,
      ),

    [booking.availabilitySlots],
  );

  const hasSlots =
    booking.availabilitySlots.length > 0;

  const controlsDisabled =
    disabled ||
    !booking.isEnabled ||
    booking.isSubmitting ||
    booking.isSuccess;

  const selectionDisabled =
    controlsDisabled ||
    booking.isFetching ||
    booking.isError;

  const paginationDisabled =
    selectionDisabled ||
    booking.isLoading;

  const timeZone =
    Intl.DateTimeFormat()
      .resolvedOptions()
      .timeZone;

  return (
    <section
      aria-label="Select an available time slot"
      className={cn(
        "min-w-0 space-y-5",

        className,
      )}
    >
      {/* =====================================
          Section Header
      ===================================== */}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
            <CalendarDays size={22} />
          </div>

          <div className="min-w-0">
            <h3 className="text-base font-semibold tracking-tight text-foreground">
              Select a Time Slot
            </h3>

            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Choose an available time for your
              mentoring session.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={
            controlsDisabled ||
            booking.isFetching
          }
          onClick={() =>
            void booking.refreshAvailability()
          }
          className={BUTTON_CLASS_NAME}
        >
          <RefreshCw
            size={15}
            className={cn(
              booking.isFetching &&
                "animate-spin motion-reduce:animate-none",
            )}
          />

          Refresh
        </button>
      </div>

      {/* =====================================
          Timezone Information
      ===================================== */}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-surface-secondary px-3.5 py-3">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Globe
            size={15}
            className="shrink-0"
          />

          Times shown in your local timezone
        </div>

        <span className="wrap-break-word text-xs font-semibold text-foreground">
          {timeZone}
        </span>
      </div>

      {/* =====================================
          Availability Summary
      ===================================== */}

      {booking.totalSlots !== null &&
        !booking.isError && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-muted-foreground">
              {booking.totalSlots}{" "}
              {booking.totalSlots === 1
                ? "available time slot"
                : "available time slots"}
            </p>

            {booking.isFetching && hasSlots && (
              <div
                role="status"
                className="flex items-center gap-1.5 text-xs text-primary"
              >
                <Loader2
                  size={13}
                  className="animate-spin motion-reduce:animate-none"
                />

                Updating...
              </div>
            )}
          </div>
        )}

      {/* =====================================
          Initial Loading
      ===================================== */}

      {(booking.isLoading ||
        booking.isFetching) &&
        !hasSlots &&
        !booking.isError && (
          <AvailabilitySlotPickerSkeleton />
        )}

      {/* =====================================
          Error State
      ===================================== */}

      {booking.isError && (
        <div
          role="alert"
          className={cn(
            "rounded-panel border p-4",

            hasSlots
              ? "border-warning/20 bg-warning-soft"
              : "border-danger/20 bg-danger-soft",
          )}
        >
          <div className="flex items-start gap-3">
            <AlertCircle
              size={20}
              className={cn(
                "shrink-0",

                hasSlots
                  ? "text-warning"
                  : "text-danger",
              )}
            />

            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground">
                Unable to load availability
              </p>

              <p className="mt-1 wrap-break-word text-xs leading-relaxed text-muted-foreground">
                {booking.availabilityError?.message ||
                  "Please refresh and try again."}
              </p>

              {hasSlots && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Previously loaded slots cannot
                  be selected until availability
                  is refreshed.
                </p>
              )}

              <button
                type="button"
                disabled={
                  controlsDisabled ||
                  booking.isFetching
                }
                onClick={() =>
                  void booking.refreshAvailability()
                }
                className={cn(
                  BUTTON_CLASS_NAME,

                  "mt-3",
                )}
              >
                <RefreshCw
                  size={14}
                  className={cn(
                    booking.isFetching &&
                      "animate-spin",
                  )}
                />

                Try Again
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================
          Empty Availability
      ===================================== */}

      {booking.isEmpty &&
        !booking.isError &&
        !booking.isFetching && (
          <div className="flex min-h-52 flex-col items-center justify-center rounded-panel border border-dashed border-border bg-surface p-5 text-center">
            <div className="flex size-16 items-center justify-center rounded-2xl bg-surface-secondary text-muted-foreground">
              <CalendarX
                size={30}
                strokeWidth={1.5}
              />
            </div>

            <h4 className="mt-4 text-sm font-semibold text-foreground">
              No Available Time Slots
            </h4>

            <p className="mt-2 max-w-xs text-xs leading-relaxed text-muted-foreground">
              No eligible time slots were found
              on this page. Please check again
              later or browse another page.
            </p>

            <button
              type="button"
              disabled={controlsDisabled}
              onClick={() =>
                void booking.refreshAvailability()
              }
              className={cn(
                BUTTON_CLASS_NAME,

                "mt-4",
              )}
            >
              <RefreshCw size={14} />

              Check Availability
            </button>
          </div>
        )}

      {/* =====================================
          Actual Date-Grouped Availability
      ===================================== */}

      {hasSlots && (
        <div
          aria-busy={booking.isFetching}
          className="space-y-5"
        >
          {groups.map((group) => (
            <section
              key={group.key}
              aria-label={group.label}
              className="space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <CalendarDays
                    size={15}
                    className="shrink-0 text-primary"
                  />

                  {group.label}
                </h4>

                <span className="rounded-full bg-surface-secondary px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                  {group.slots.length}{" "}
                  {group.slots.length === 1
                    ? "slot"
                    : "slots"}
                </span>
              </div>

              <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3">
                {group.slots.map((slot) => (
                  <AvailabilitySlotButton
                    key={slot.id}
                    slot={slot}
                    selected={
                      booking.selectedAvailabilityId ===
                      slot.id
                    }
                    disabled={
                      selectionDisabled ||
                      Date.parse(slot.start_time) <=
                        booking.now
                    }
                    onSelect={
                      booking.selectAvailability
                    }
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* =====================================
          Availability Validation Error
      ===================================== */}

      {booking.formErrors.availability && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-control bg-danger-soft p-3 text-danger"
        >
          <AlertCircle
            size={16}
            className="mt-0.5 shrink-0"
          />

          <p className="text-xs leading-relaxed">
            {booking.formErrors.availability}
          </p>
        </div>
      )}

      {/* =====================================
          Server-Side Pagination
      ===================================== */}

      {booking.totalSlots !== null &&
        booking.totalSlots > 0 && (
          <div className="flex flex-col gap-3 rounded-panel border border-border bg-surface p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-medium text-foreground">
                Page {booking.currentPage} of{" "}
                {Math.max(
                  1,

                  booking.totalPages ?? 1,
                )}
              </p>

              <p className="mt-1 text-[11px] text-muted-foreground">
                Changing pages clears your
                selected slot.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Time slots per page"
                value={booking.pageSize}
                disabled={paginationDisabled}
                onChange={(event) =>
                  booking.setPageSize(
                    Number(event.target.value),
                  )
                }
                className={cn(
                  "min-h-10 rounded-control",
                  "border border-border",
                  "bg-surface-secondary",
                  "px-2.5 py-2 text-xs",
                  "text-foreground",
                  "disabled:opacity-50",
                  "dark:[color-scheme:dark]",
                )}
              >
                {SESSION_BOOKING_CONFIG.PAGE_SIZE_OPTIONS.map(
                  (size) => (
                    <option
                      key={size}
                      value={size}
                    >
                      {size} / page
                    </option>
                  ),
                )}
              </select>

              <button
                type="button"
                aria-label="Previous availability page"
                disabled={
                  paginationDisabled ||
                  !booking.hasPreviousPage
                }
                onClick={booking.previousPage}
                className={BUTTON_CLASS_NAME}
              >
                <ChevronLeft size={16} />
              </button>

              <button
                type="button"
                aria-label="Next availability page"
                disabled={
                  paginationDisabled ||
                  !booking.hasNextPage
                }
                onClick={booking.nextPage}
                className={BUTTON_CLASS_NAME}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}

      {/* =====================================
          Selected Slot Summary
      ===================================== */}

      {booking.selectedSlot && (
        <div
          aria-live="polite"
          className="rounded-panel border border-primary/20 bg-primary-soft p-4"
        >
          <div className="flex items-start gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <Check
                size={19}
                strokeWidth={2.5}
              />
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                Selected Time Slot
              </p>

              <p className="mt-2 text-sm font-semibold text-foreground">
                {formatDate(
                  booking.selectedSlot.start_time,
                )}
              </p>

              <p className="mt-1 text-xs text-muted-foreground">
                {formatTime(
                  booking.selectedSlot.start_time,
                )}

                {" – "}

                {formatTime(
                  booking.selectedSlot.end_time,
                )}
              </p>

              {getLocalDateKey(
                booking.selectedSlot.start_time,
              ) !==
                getLocalDateKey(
                  booking.selectedSlot.end_time,
                ) && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Ends{" "}
                  {formatDate(
                    booking.selectedSlot.end_time,
                  )}
                </p>
              )}

              <p className="mt-2 text-xs font-medium text-primary">
                {formatDuration(
                  booking.selectedSlot.duration_minutes,
                )}
              </p>
            </div>

            <button
              type="button"
              disabled={controlsDisabled}
              onClick={booking.clearAvailability}
              className="shrink-0 rounded-control px-2 py-1 text-xs font-medium text-primary hover:underline disabled:opacity-50"
            >
              Change
            </button>
          </div>
        </div>
      )}

      {/* =====================================
          Booking Information
      ===================================== */}

      <div className="flex items-start gap-2 px-1 text-xs leading-relaxed text-muted-foreground">
        <AlertCircle
          size={15}
          className="mt-0.5 shrink-0"
        />

        <p>
          Time slots are subject to availability.
          Your booking request will require mentor
          approval before the session is confirmed.
        </p>
      </div>
    </section>
  );
}

export default AvailabilitySlotPicker;