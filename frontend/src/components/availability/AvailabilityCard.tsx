/**
 * Mentor Student Platform
 * Availability Schedule Card
 */

import {
  CalendarDays,
  Clock,
  Pencil,
  Power,
  Trash2,
  Loader2,
} from "lucide-react";

import {
  getAvailabilityStatus,
  getAvailabilityStatusLabel,
} from "../../types/availability";

import type {
  MentorAvailabilityResponse,
} from "../../types/availability";

import { cn } from "../../utils/cn";

// ============================================================
// COMPONENT PROPS
// ============================================================

export interface AvailabilityCardProps {
  availability: MentorAvailabilityResponse;
  now?: number;
  disabled?: boolean;
  isUpdating?: boolean;
  isDeleting?: boolean;

  onEdit: (
    availability: MentorAvailabilityResponse,
  ) => void;

  onToggleActive: (
    availability: MentorAvailabilityResponse,
  ) => void;

  onDelete: (
    availability: MentorAvailabilityResponse,
  ) => void;
}

// ============================================================
// DATE AND TIME UTILITIES
// ============================================================

function formatDate(value: string): string {
  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return "Invalid date";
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
    return "Invalid time";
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

function isSameDay(
  first: string,
  second: string,
): boolean {
  return (
    new Date(first).toDateString() ===
    new Date(second).toDateString()
  );
}

// ============================================================
// SHARED STYLES
// ============================================================

const ACTION_CLASS_NAME = cn(
  "inline-flex min-h-10",
  "items-center justify-center gap-2",
  "rounded-control border border-border",
  "bg-surface px-3 py-2",
  "text-xs font-medium",
  "transition-smooth",
  "hover:bg-surface-hover",
  "focus-visible:outline-none",
  "focus-visible:ring-2 focus-visible:ring-ring",
  "disabled:cursor-not-allowed",
  "disabled:opacity-40",
);

// ============================================================
// AVAILABILITY CARD
// ============================================================

export function AvailabilityCard({
  availability,
  now = Date.now(),
  disabled = false,
  isUpdating = false,
  isDeleting = false,
  onEdit,
  onToggleActive,
  onDelete,
}: AvailabilityCardProps) {
  const status = getAvailabilityStatus(
    availability,
    now,
  );

  const statusLabel =
    getAvailabilityStatusLabel(status);

  const start = new Date(
    availability.start_time,
  );

  const hasValidStart =
    Number.isFinite(start.getTime());

  const isFuture =
    hasValidStart && start.getTime() > now;

  const busy =
    disabled || isUpdating || isDeleting;

  const canEdit =
    !busy && isFuture;

  const canToggle =
    !busy && isFuture;

  const canDelete =
    !busy &&
    isFuture &&
    availability.is_active;

  const sameDay = isSameDay(
    availability.start_time,
    availability.end_time,
  );

  const statusClassName =
    status === "upcoming"
      ? "bg-success-soft text-success"
      : status === "in_progress"
        ? "bg-info-soft text-info"
        : "bg-surface-secondary text-muted-foreground";

  return (
    <article
      className={cn(
        "min-w-0 overflow-hidden",
        "rounded-panel border border-border",
        "bg-surface shadow-soft",
        "transition-smooth",
        "hover:shadow-card",
      )}
    >
      {/* Schedule header */}

      <div className="flex items-start gap-4 p-4 sm:p-5">
        <div
          className={cn(
            "flex size-16 shrink-0",
            "flex-col items-center justify-center",
            "rounded-panel",
            "bg-primary-soft text-primary",
          )}
        >
          {hasValidStart ? (
            <>
              <span className="text-[11px] font-semibold uppercase">
                {start.toLocaleDateString(
                  undefined,
                  { month: "short" },
                )}
              </span>

              <span className="text-2xl font-bold leading-tight">
                {start.getDate()}
              </span>
            </>
          ) : (
            <CalendarDays size={26} />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "rounded-full px-2.5 py-1",
                "text-[11px] font-semibold",
                statusClassName,
              )}
            >
              {statusLabel}
            </span>

            <span
              className={cn(
                "rounded-full border px-2.5 py-1",
                "text-[11px] font-medium",

                availability.is_active
                  ? "border-success/20 text-success"
                  : "border-border text-muted-foreground",
              )}
            >
              {availability.is_active
                ? "Active"
                : "Inactive"}
            </span>
          </div>

          <h3 className="mt-2 wrap-break-word text-sm font-semibold text-foreground sm:text-base">
            {formatDate(
              availability.start_time,
            )}
          </h3>

          <div className="mt-2 flex items-start gap-2 text-sm text-muted-foreground">
            <Clock
              size={16}
              className="mt-0.5 shrink-0"
              aria-hidden="true"
            />

            <div>
              <p>
                {formatTime(
                  availability.start_time,
                )}
                {" – "}
                {formatTime(
                  availability.end_time,
                )}
              </p>

              {!sameDay && (
                <p className="mt-1 text-xs">
                  Ends{" "}
                  {formatDate(
                    availability.end_time,
                  )}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Duration */}

      <div className="mx-4 mb-4 flex items-center justify-between gap-3 rounded-control bg-surface-secondary px-3.5 py-3 sm:mx-5">
        <span className="text-xs text-muted-foreground">
          Session duration
        </span>

        <span className="text-sm font-semibold text-foreground">
          {formatDuration(
            availability.duration_minutes,
          )}
        </span>
      </div>

      {/* Management actions */}

      <div className="flex flex-wrap gap-2 border-t border-border bg-surface-secondary/30 p-3.5 sm:px-5">
        <button
          type="button"
          disabled={!canEdit}
          onClick={() => onEdit(availability)}
          className={ACTION_CLASS_NAME}
        >
          <Pencil size={14} />
          Edit
        </button>

        <button
          type="button"
          disabled={!canToggle}
          onClick={() =>
            onToggleActive(availability)
          }
          className={cn(
            ACTION_CLASS_NAME,
            availability.is_active
              ? "text-warning"
              : "text-success",
          )}
        >
          {isUpdating ? (
            <Loader2
              size={14}
              className="animate-spin"
            />
          ) : (
            <Power size={14} />
          )}

          {availability.is_active
            ? "Deactivate"
            : "Activate"}
        </button>

        <button
          type="button"
          disabled={!canDelete}
          onClick={() =>
            onDelete(availability)
          }
          className={cn(
            ACTION_CLASS_NAME,
            "text-danger hover:bg-danger-soft",
          )}
        >
          {isDeleting ? (
            <Loader2
              size={14}
              className="animate-spin"
            />
          ) : (
            <Trash2 size={14} />
          )}

          Remove
        </button>
      </div>

      {!isFuture && (
        <p className="border-t border-border px-4 py-3 text-xs text-muted-foreground">
          Past or ongoing time slots cannot be
          modified using these controls.
        </p>
      )}
    </article>
  );
}

export default AvailabilityCard;