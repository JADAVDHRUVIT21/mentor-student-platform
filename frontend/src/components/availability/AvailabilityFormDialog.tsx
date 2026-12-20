/**
 * Mentor Student Platform
 * Availability Create and Edit Dialog
 */

import {
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import type { FormEvent } from "react";

import {
  AlertCircle,
  CalendarDays,
  Clock,
  Loader2,
  Plus,
  Save,
  X,
} from "lucide-react";

import { toast } from "sonner";

import type {
  MentorAvailabilityCreate,
  MentorAvailabilityUpdate,
  MentorAvailabilityResponse,
} from "../../types/availability";

import {
  getAuthGeneration,
  isLogoutInProgress,
} from "../../stores/authStore";

import { normalizeApiError } from "../../utils/apiError";

import {
  AVAILABILITY_SCHEDULE_RULES,
  getAvailabilityRequestErrorMessage,
  getNextAvailabilityRange,
  validateAvailabilitySchedule,
} from "../../utils/availabilitySchedule";

import { cn } from "../../utils/cn";

// ============================================================
// TYPES
// ============================================================

export interface AvailabilityFormDialogProps {
  isOpen: boolean;

  availability?: MentorAvailabilityResponse | null;

  existingAvailabilitySlots: readonly MentorAvailabilityResponse[];

  isSubmitting?: boolean;

  onClose: () => void;

  onCreate: (
    payload: MentorAvailabilityCreate,
  ) => Promise<MentorAvailabilityResponse>;

  onUpdate: (
    availabilityId: string,
    payload: MentorAvailabilityUpdate,
  ) => Promise<MentorAvailabilityResponse>;
}

interface AvailabilityFormValues {
  startTime: string;
  endTime: string;
}

// ============================================================
// DATE UTILITIES
// ============================================================

function toLocalDateTime(value: string | Date): string {
  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return "";
  }

  const pad = (number: number) =>
    String(number).padStart(2, "0");

  return (
    `${date.getFullYear()}-` +
    `${pad(date.getMonth() + 1)}-` +
    `${pad(date.getDate())}T` +
    `${pad(date.getHours())}:` +
    `${pad(date.getMinutes())}`
  );
}

function getDefaultFormValues(
  existingSlots: readonly MentorAvailabilityResponse[],
): AvailabilityFormValues {
  const { start, end } =
    getNextAvailabilityRange(existingSlots);

  return {
    startTime: toLocalDateTime(start),
    endTime: toLocalDateTime(end),
  };
}

function getInitialFormValues(
  availability?: MentorAvailabilityResponse | null,
  existingSlots: readonly MentorAvailabilityResponse[] = [],
): AvailabilityFormValues {
  if (availability) {
    return {
      startTime: toLocalDateTime(
        availability.start_time,
      ),

      endTime: toLocalDateTime(
        availability.end_time,
      ),
    };
  }

  return getDefaultFormValues(existingSlots);
}

function getDurationMinutes(
  startTime: string,
  endTime: string,
): number {
  const start = Date.parse(startTime);
  const end = Date.parse(endTime);

  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    end <= start
  ) {
    return 0;
  }

  return Math.round((end - start) / 60_000);
}

function formatDuration(minutes: number): string {
  if (minutes <= 0) {
    return "Select a valid time range";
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

function parseLocalDateTime(value: string): Date {
  const date = new Date(value);

  if (
    !Number.isFinite(date.getTime()) ||
    toLocalDateTime(date) !== value
  ) {
    throw new Error(
      "Please select a valid local date and time.",
    );
  }

  return date;
}

// ============================================================
// SHARED STYLES
// ============================================================

const INPUT_CLASS_NAME = cn(
  "w-full min-w-0",
  "rounded-control border border-input",
  "bg-surface-secondary",
  "px-3.5 py-3",
  "text-sm text-foreground",
  "outline-none transition-smooth",
  "focus:border-primary",
  "focus:ring-2 focus:ring-ring/20",
  "disabled:cursor-not-allowed",
  "disabled:opacity-60",
  "dark:[color-scheme:dark]",
);

const SECONDARY_BUTTON_CLASS_NAME = cn(
  "inline-flex items-center justify-center gap-2",
  "rounded-control border border-border",
  "bg-surface px-4 py-2.5",
  "text-sm font-medium text-foreground",
  "transition-smooth",
  "hover:bg-surface-hover",
  "focus-visible:outline-none",
  "focus-visible:ring-2 focus-visible:ring-ring",
  "disabled:cursor-not-allowed disabled:opacity-50",
);

// ============================================================
// INNER AVAILABILITY FORM
// ============================================================

function AvailabilityFormContent({
  availability,
  existingAvailabilitySlots,
  isSubmitting = false,
  onClose,
  onCreate,
  onUpdate,
}: AvailabilityFormDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const startId = useId();
  const endId = useId();
  const errorId = useId();

  const dialogRef = useRef<HTMLDialogElement>(null);

  const submittingRef = useRef(false);
  const mountedRef = useRef(false);

  const isEditing = Boolean(availability);

  const [values, setValues] =
    useState<AvailabilityFormValues>(() =>
      getInitialFormValues(
        availability,
        existingAvailabilitySlots,
      ),
    );

  const [error, setError] =
    useState<string | null>(null);

  const [isSaving, setIsSaving] = useState(false);

  const busy = isSaving || isSubmitting;

  const duration = getDurationMinutes(
    values.startTime,
    values.endTime,
  );

  const timezone =
    Intl.DateTimeFormat()
      .resolvedOptions()
      .timeZone;

  const maximumScheduleTime = toLocalDateTime(
    new Date(
      new Date().getTime() +
        AVAILABILITY_SCHEDULE_RULES.MAX_ADVANCE_DAYS *
          24 *
          60 *
          60_000,
    ),
  );

  // ==========================================================
  // NATIVE DIALOG LIFECYCLE
  // ==========================================================

  useEffect(() => {
    mountedRef.current = true;

    const dialog = dialogRef.current;

    const previousFocus =
      document.activeElement;

    const previousOverflow =
      document.body.style.overflow;

    if (dialog && !dialog.open) {
      dialog.showModal();
    }

    document.body.style.overflow = "hidden";

    return () => {
      mountedRef.current = false;

      if (dialog?.open) {
        dialog.close();
      }

      document.body.style.overflow =
        previousOverflow;

      if (
        previousFocus instanceof HTMLElement &&
        previousFocus.isConnected
      ) {
        previousFocus.focus();
      }
    };
  }, []);

  // ==========================================================
  // CLOSE HANDLER
  // ==========================================================

  function handleClose(): void {
    if (busy || submittingRef.current) {
      return;
    }

    onClose();
  }

  // ==========================================================
  // INPUT HANDLERS
  // ==========================================================

  function handleStartChange(value: string): void {
    setError(null);

    setValues((previous) => {
      const start = Date.parse(value);
      const end = Date.parse(previous.endTime);

      if (
        Number.isFinite(start) &&
        (!Number.isFinite(end) || end <= start)
      ) {
        return {
          startTime: value,

          endTime: toLocalDateTime(
            new Date(start + 60 * 60_000),
          ),
        };
      }

      return {
        ...previous,
        startTime: value,
      };
    });
  }

  function handleEndChange(value: string): void {
    setError(null);

    setValues((previous) => ({
      ...previous,
      endTime: value,
    }));
  }

  function applyDuration(minutes: number): void {
    const start = Date.parse(values.startTime);

    if (!Number.isFinite(start)) {
      setError("Please select a start time first.");
      return;
    }

    setError(null);

    setValues((previous) => ({
      ...previous,

      endTime: toLocalDateTime(
        new Date(start + minutes * 60_000),
      ),
    }));
  }

  // ==========================================================
  // FORM SUBMISSION
  // ==========================================================

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();

    if (busy || submittingRef.current) {
      return;
    }

    setError(null);

    let start: Date;
    let end: Date;

    try {
      start = parseLocalDateTime(
        values.startTime,
      );

      end = parseLocalDateTime(
        values.endTime,
      );

      validateAvailabilitySchedule(
        start.toISOString(),
        end.toISOString(),
      );
    } catch (validationError) {
      setError(
        validationError instanceof Error
          ? validationError.message
          : "Please check the selected time range.",
      );

      return;
    }

    const generation = getAuthGeneration();

    submittingRef.current = true;
    setIsSaving(true);

    try {
      if (availability) {
        await onUpdate(availability.id, {
          start_time: start.toISOString(),
          end_time: end.toISOString(),
        });
      } else {
        await onCreate({
          start_time: start.toISOString(),
          end_time: end.toISOString(),
        });
      }

      if (
        !mountedRef.current ||
        isLogoutInProgress() ||
        generation !== getAuthGeneration()
      ) {
        return;
      }

      toast.success(
        isEditing
          ? "Availability updated successfully."
          : "Availability created successfully.",
      );

      onClose();
    } catch (requestError) {
      if (
        !mountedRef.current ||
        isLogoutInProgress() ||
        generation !== getAuthGeneration()
      ) {
        return;
      }

      const normalized =
        normalizeApiError(requestError);

      setError(
        getAvailabilityRequestErrorMessage(
          requestError,
          normalized.status,
          normalized.message ||
            "Unable to save availability.",
        ),
      );
    } finally {
      submittingRef.current = false;

      if (mountedRef.current) {
        setIsSaving(false);
      }
    }
  }

  // ==========================================================
  // DIALOG RENDER
  // ==========================================================

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        handleClose();
      }}
      className={cn(
        "fixed inset-0 m-auto",
        "w-[calc(100%-2rem)] max-w-lg",
        "max-h-[calc(100dvh-2rem)]",
        "overflow-y-auto",
        "rounded-window",
        "border border-border",
        "bg-surface text-foreground",
        "p-0 shadow-floating",
        "backdrop:bg-black/45",
        "backdrop:backdrop-blur-sm",
        "animate-scale-in",
        "motion-reduce:animate-none",
      )}
    >
      {/* Dialog header */}

      <header className="flex items-start gap-4 border-b border-border p-5 sm:p-6">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-panel bg-primary-soft text-primary">
          <CalendarDays size={24} />
        </div>

        <div className="min-w-0 flex-1">
          <h2
            id={titleId}
            className="text-xl font-semibold tracking-tight"
          >
            {isEditing
              ? "Edit Availability"
              : "Add Availability"}
          </h2>

          <p
            id={descriptionId}
            className="mt-1 text-sm leading-relaxed text-muted-foreground"
          >
            {isEditing
              ? "Update your mentoring schedule."
              : "Choose when you are available for mentoring sessions."}
          </p>
        </div>

        <button
          type="button"
          aria-label="Close dialog"
          disabled={busy}
          onClick={handleClose}
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-secondary text-muted-foreground transition-smooth hover:bg-surface-hover hover:text-foreground disabled:opacity-50"
        >
          <X size={19} />
        </button>
      </header>

      <form
        onSubmit={handleSubmit}
        aria-busy={busy}
      >
        <div className="space-y-5 p-5 sm:p-6">
          {/* Start date and time */}

          <div className="space-y-2">
            <label
              htmlFor={startId}
              className="flex items-center gap-2 text-sm font-medium"
            >
              <CalendarDays
                size={16}
                className="text-primary"
              />

              Start date and time
            </label>

            <input
              id={startId}
              type="datetime-local"
              value={values.startTime}
              onChange={(event) =>
                handleStartChange(event.target.value)
              }
              min={toLocalDateTime(new Date())}
              max={maximumScheduleTime}
              step={60}
              required
              disabled={busy}
              className={INPUT_CLASS_NAME}
            />
          </div>

          {/* End date and time */}

          <div className="space-y-2">
            <label
              htmlFor={endId}
              className="flex items-center gap-2 text-sm font-medium"
            >
              <Clock
                size={16}
                className="text-primary"
              />

              End date and time
            </label>

            <input
              id={endId}
              type="datetime-local"
              value={values.endTime}
              onChange={(event) =>
                handleEndChange(event.target.value)
              }
              min={values.startTime || undefined}
              max={maximumScheduleTime}
              step={60}
              required
              disabled={busy}
              className={INPUT_CLASS_NAME}
            />
          </div>

          {/* Quick duration selection */}

          <div className="space-y-2.5">
            <p className="text-sm font-medium">
              Quick duration
            </p>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[30, 60, 90, 120].map((minutes) => (
                <button
                  key={minutes}
                  type="button"
                  disabled={busy}
                  aria-pressed={duration === minutes}
                  onClick={() => applyDuration(minutes)}
                  className={cn(
                    "rounded-control border px-3 py-2.5",
                    "text-xs font-medium",
                    "transition-smooth",
                    "focus-visible:outline-none",
                    "focus-visible:ring-2 focus-visible:ring-ring",
                    "disabled:opacity-50",

                    duration === minutes
                      ? "border-primary bg-primary-soft text-primary"
                      : "border-border bg-surface-secondary text-muted-foreground hover:bg-surface-hover",
                  )}
                >
                  {formatDuration(minutes)}
                </button>
              ))}
            </div>
          </div>

          {/* Schedule summary */}

          <div className="space-y-3 rounded-panel border border-border bg-surface-secondary p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-sm text-muted-foreground">
                <Clock size={16} />

                Total duration
              </span>

              <span
                aria-live="polite"
                className="text-right text-sm font-semibold text-primary"
              >
                {formatDuration(duration)}
              </span>
            </div>

            <div className="border-t border-border" />

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-muted-foreground">
                Time zone
              </span>

              <span className="font-medium text-foreground">
                {timezone}
              </span>
            </div>
          </div>

          {/* Backend scheduling information */}

          <div className="flex items-start gap-2.5 rounded-panel bg-primary-soft p-3.5 text-primary">
            <AlertCircle
              size={17}
              className="mt-0.5 shrink-0"
            />

            <p className="text-xs leading-relaxed">
              Times are displayed in your local time
              zone. Slots must last 15 to 120 minutes,
              be within the next 30 days and not overlap
              another slot or session.
            </p>
          </div>

          {/* Validation and backend errors */}

          {error && (
            <div
              id={errorId}
              role="alert"
              className="flex items-start gap-2.5 rounded-panel border border-danger/20 bg-danger-soft p-3.5 text-danger"
            >
              <AlertCircle
                size={18}
                className="mt-0.5 shrink-0"
              />

              <p className="text-sm leading-relaxed">
                {error}
              </p>
            </div>
          )}
        </div>

        {/* Dialog footer */}

        <footer className="flex flex-col-reverse gap-2.5 border-t border-border bg-surface-secondary/50 p-5 sm:flex-row sm:justify-end sm:p-6">
          <button
            type="button"
            disabled={busy}
            onClick={handleClose}
            className={SECONDARY_BUTTON_CLASS_NAME}
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={busy || duration <= 0}
            className={cn(
              "inline-flex items-center justify-center gap-2",
              "rounded-control bg-primary",
              "px-5 py-2.5",
              "text-sm font-semibold text-primary-foreground",
              "shadow-soft transition-smooth",
              "hover:bg-primary-hover",
              "focus-visible:outline-none",
              "focus-visible:ring-2 focus-visible:ring-ring",
              "disabled:cursor-not-allowed",
              "disabled:opacity-50",
            )}
          >
            {busy ? (
              <Loader2
                size={17}
                className="animate-spin"
              />
            ) : isEditing ? (
              <Save size={17} />
            ) : (
              <Plus size={18} />
            )}

            {busy
              ? "Saving..."
              : isEditing
                ? "Save Changes"
                : "Create Availability"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}

// ============================================================
// PUBLIC COMPONENT
// ============================================================

export function AvailabilityFormDialog(
  props: AvailabilityFormDialogProps,
) {
  if (!props.isOpen) {
    return null;
  }

  return (
    <AvailabilityFormContent
      key={props.availability?.id ?? "create"}
      {...props}
    />
  );
}

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default AvailabilityFormDialog;