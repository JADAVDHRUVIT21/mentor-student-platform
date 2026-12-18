/**
 * Mentor Student Platform
 * Student Session Booking Dialog
 */

import {
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  FileText,
  GraduationCap,
  Loader2,
  ShieldCheck,
  UserRound,
  X,
} from "lucide-react";

import { toast } from "sonner";

import AvailabilitySlotPicker from "./AvailabilitySlotPicker";

import SessionBookingForm from "./SessionBookingForm";

import {
  useSessionBooking,
} from "../../hooks/useSessionBooking";

import type {
  SessionBookingData,
} from "../../hooks/useSessionBooking";

import type {
  MentorPublicProfileResponse,
} from "../../types/mentor";

import type {
  SessionDetailResponse,
} from "../../types/session";

import {
  getProgrammingLanguageLabel,
  getSessionStatusLabel,
} from "../../types/session";

import {
  getAuthGeneration,
  isLogoutInProgress,
} from "../../stores/authStore";

import { normalizeApiError } from "../../utils/apiError";

import { cn } from "../../utils/cn";

// ============================================================
// COMPONENT PROPS
// ============================================================

export interface SessionBookingDialogProps {
  isOpen: boolean;

  mentor: MentorPublicProfileResponse | null;

  onClose: () => void;

  onSuccess?: (
    session: SessionDetailResponse,
  ) => void;
}

interface SessionBookingDialogContentProps {
  mentor: MentorPublicProfileResponse;

  onClose: () => void;

  onSuccess?: (
    session: SessionDetailResponse,
  ) => void;
}

// ============================================================
// BOOKING STEPS
// ============================================================

type BookingStep = 1 | 2 | 3;

const BOOKING_STEPS = [
  {
    id: 1,
    label: "Time Slot",
    icon: CalendarDays,
  },
  {
    id: 2,
    label: "Details",
    icon: FileText,
  },
  {
    id: 3,
    label: "Review",
    icon: ShieldCheck,
  },
] as const;

// ============================================================
// SHARED STYLES
// ============================================================

const BUTTON_CLASS_NAME = cn(
  "inline-flex min-h-11",
  "items-center justify-center gap-2",
  "rounded-control border border-border",
  "bg-surface px-4 py-2.5",
  "text-sm font-medium text-foreground",
  "transition-smooth hover:bg-surface-hover",
  "focus-visible:outline-none",
  "focus-visible:ring-2 focus-visible:ring-ring",
  "disabled:cursor-not-allowed",
  "disabled:opacity-50",
);

const PRIMARY_BUTTON_CLASS_NAME = cn(
  "inline-flex min-h-11",
  "items-center justify-center gap-2",
  "rounded-control bg-primary",
  "px-5 py-2.5",
  "text-sm font-semibold text-primary-foreground",
  "shadow-soft transition-smooth",
  "hover:bg-primary-hover",
  "focus-visible:outline-none",
  "focus-visible:ring-2 focus-visible:ring-ring",
  "disabled:cursor-not-allowed",
  "disabled:opacity-50",
);

// ============================================================
// DATE FORMATTING
// ============================================================

function formatDateTime(value: string): string {
  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return "Unknown date";
  }

  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

// ============================================================
// MENTOR SUMMARY
// ============================================================

function BookingMentorSummary({
  mentor,
}: {
  mentor: MentorPublicProfileResponse;
}) {
  const avatarUrl =
    mentor.user.avatar_url;

  const [failedUrl, setFailedUrl] =
    useState<string | null>(null);

  const initials = mentor.user.full_name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase();

  const showAvatar =
    Boolean(avatarUrl) &&
    avatarUrl !== failedUrl;

  return (
    <div className="flex items-center gap-3 rounded-panel border border-border bg-surface-secondary p-4">
      <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-primary-soft font-semibold text-primary">
        {showAvatar ? (
          <img
            src={avatarUrl ?? undefined}
            alt=""
            onError={() =>
              setFailedUrl(avatarUrl ?? null)
            }
            className="size-full object-cover"
          />
        ) : (
          initials || <UserRound size={23} />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">
          Booking with
        </p>

        <p className="mt-0.5 wrap-break-word text-sm font-semibold text-foreground">
          {mentor.user.full_name}
        </p>

        <p className="mt-1 wrap-break-word text-xs text-muted-foreground">
          {mentor.headline ||
            mentor.specialization ||
            "Mentor"}
        </p>
      </div>

      <GraduationCap
        size={23}
        className="shrink-0 text-primary"
      />
    </div>
  );
}

// ============================================================
// BOOKING PROGRESS INDICATOR
// ============================================================

function BookingProgress({
  step,
}: {
  step: BookingStep;
}) {
  return (
    <nav aria-label="Booking progress">
      <ol className="flex items-start">
        {BOOKING_STEPS.map((item, index) => {
          const Icon = item.icon;

          const completed =
            item.id < step;

          const active =
            item.id === step;

          return (
            <li
              key={item.id}
              aria-current={
                active ? "step" : undefined
              }
              className="relative flex flex-1 flex-col items-center gap-2"
            >
              {index <
                BOOKING_STEPS.length - 1 && (
                <div
                  aria-hidden="true"
                  className={cn(
                    "absolute left-[calc(50%+20px)]",
                    "right-[calc(-50%+20px)]",
                    "top-5 h-0.5",

                    completed
                      ? "bg-primary"
                      : "bg-border",
                  )}
                />
              )}

              <div
                className={cn(
                  "relative z-10 flex size-10",
                  "items-center justify-center",
                  "rounded-full border",
                  "transition-smooth",

                  completed || active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-surface-secondary text-muted-foreground",
                )}
              >
                {completed ? (
                  <Check
                    size={19}
                    strokeWidth={2.5}
                  />
                ) : (
                  <Icon size={18} />
                )}
              </div>

              <span
                className={cn(
                  "text-center text-xs font-medium",

                  active || completed
                    ? "text-primary"
                    : "text-muted-foreground",
                )}
              >
                {item.label}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

// ============================================================
// REVIEW ROW
// ============================================================

function ReviewRow({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-[140px_1fr] sm:gap-4">
      <dt className="text-xs font-medium text-muted-foreground">
        {label}
      </dt>

      <dd className="min-w-0 whitespace-pre-wrap wrap-break-word text-sm font-medium text-foreground">
        {value}
      </dd>
    </div>
  );
}

// ============================================================
// BOOKING REVIEW
// ============================================================

function BookingReview({
  booking,
}: {
  booking: SessionBookingData;
}) {
  const slot = booking.selectedSlot;

  if (!slot) {
    return (
      <div
        role="alert"
        className="flex items-start gap-3 rounded-panel bg-warning-soft p-4 text-warning"
      >
        <AlertCircle
          size={20}
          className="shrink-0"
        />

        <p className="text-sm leading-relaxed">
          Your selected time slot is no longer
          available. Go back and choose another
          time slot.
        </p>
      </div>
    );
  }

  return (
    <section className="space-y-5">
      <div className="flex items-start gap-3">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
          <ShieldCheck size={23} />
        </div>

        <div>
          <h3 className="text-base font-semibold text-foreground">
            Review Your Booking
          </h3>

          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Verify your session details before
            sending the booking request.
          </p>
        </div>
      </div>

      {/* Schedule */}

      <div className="rounded-panel border border-border bg-surface p-4 sm:p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <CalendarDays
            size={18}
            className="text-primary"
          />

          Session Schedule
        </div>

        <dl className="mt-3 divide-y divide-border">
          <ReviewRow
            label="Start time"
            value={formatDateTime(
              slot.start_time,
            )}
          />

          <ReviewRow
            label="End time"
            value={formatDateTime(
              slot.end_time,
            )}
          />

          <ReviewRow
            label="Duration"
            value={`${slot.duration_minutes} minutes`}
          />

          <ReviewRow
            label="Time zone"
            value={
              Intl.DateTimeFormat()
                .resolvedOptions()
                .timeZone
            }
          />
        </dl>
      </div>

      {/* Session details */}

      <div className="rounded-panel border border-border bg-surface p-4 sm:p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Code2
            size={18}
            className="text-primary"
          />

          Session Information
        </div>

        <dl className="mt-3 divide-y divide-border">
          <ReviewRow
            label="Title"
            value={
              booking.formValues.title.trim()
            }
          />

          <ReviewRow
            label="Description"
            value={
              booking.formValues
                .description.trim() ||
              "No description provided"
            }
          />

          <ReviewRow
            label="Language"
            value={getProgrammingLanguageLabel(
              booking.formValues
                .programmingLanguage,
            )}
          />
        </dl>
      </div>

      {/* Approval information */}

      <div className="flex items-start gap-3 rounded-panel border border-warning/20 bg-warning-soft p-4">
        <Clock
          size={20}
          className="mt-0.5 shrink-0 text-warning"
        />

        <div>
          <p className="text-sm font-semibold text-foreground">
            Mentor approval required
          </p>

          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Submitting this request does not
            immediately confirm your session.
            Your mentor must accept the request.
            Availability will be checked again
            before submission.
          </p>
        </div>
      </div>
    </section>
  );
}

// ============================================================
// BOOKING SUCCESS SCREEN
// ============================================================

function BookingSuccess({
  session,
}: {
  session: SessionDetailResponse;
}) {
  return (
    <section className="space-y-6 py-3">
      <div className="flex flex-col items-center text-center">
        <div className="flex size-24 items-center justify-center rounded-full bg-success-soft text-success">
          <CheckCircle2
            size={49}
            strokeWidth={1.7}
          />
        </div>

        <h3 className="mt-5 text-2xl font-bold tracking-tight text-foreground">
          Booking Request Submitted!
        </h3>

        <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
          Your session request has been sent
          successfully to your mentor.
        </p>

        <span className="mt-4 inline-flex items-center gap-2 rounded-full bg-warning-soft px-4 py-2 text-xs font-semibold text-warning">
          <Clock size={15} />

          {getSessionStatusLabel(
            session.status,
          )}
        </span>
      </div>

      <div className="rounded-panel border border-border bg-surface-secondary p-4 sm:p-5">
        <dl className="divide-y divide-border">
          <ReviewRow
            label="Session"
            value={session.title}
          />

          <ReviewRow
            label="Mentor"
            value={session.mentor.full_name}
          />

          <ReviewRow
            label="Scheduled start"
            value={formatDateTime(
              session.scheduled_start,
            )}
          />

          <ReviewRow
            label="Scheduled end"
            value={formatDateTime(
              session.scheduled_end,
            )}
          />

          <ReviewRow
            label="Duration"
            value={`${session.duration_minutes} minutes`}
          />

          <ReviewRow
            label="Language"
            value={getProgrammingLanguageLabel(
              session.programming_language,
            )}
          />
        </dl>
      </div>

      <div className="flex items-start gap-3 rounded-panel bg-primary-soft p-4">
        <AlertCircle
          size={19}
          className="shrink-0 text-primary"
        />

        <p className="text-xs leading-relaxed text-muted-foreground">
          You can track your request from the
          Student Dashboard. Once your mentor
          accepts it, the session will be
          confirmed.
        </p>
      </div>
    </section>
  );
}

// ============================================================
// MAIN DIALOG CONTENT
// ============================================================

function SessionBookingDialogContent({
  mentor,
  onClose,
  onSuccess,
}: SessionBookingDialogContentProps) {
  const dialogRef =
    useRef<HTMLDialogElement>(null);

  const contentRef =
    useRef<HTMLDivElement>(null);

  const mountedRef = useRef(false);

  const submittingRef = useRef(false);

  const titleId = useId();

  const descriptionId = useId();

  const booking = useSessionBooking({
    mentor,
    isOpen: true,
  });

  const [step, setStep] =
    useState<BookingStep>(1);

  const [isProcessing, setIsProcessing] =
    useState(false);

  const [localError, setLocalError] =
    useState<string | null>(null);

  const busy =
    isProcessing ||
    booking.isSubmitting;

  const errorMessage =
    localError ||
    booking.submissionError;

  // ==========================================================
  // DIALOG LIFECYCLE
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

    document.body.style.overflow =
      "hidden";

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

  // Reset scroll when moving between steps.

  useEffect(() => {
    contentRef.current?.scrollTo({
      top: 0,
      behavior: "instant",
    });
  }, [step, booking.isSuccess]);

  // ==========================================================
  // CLOSE DIALOG
  // ==========================================================

  function handleClose(): void {
    if (
      busy ||
      submittingRef.current
    ) {
      return;
    }

    onClose();
  }

  // ==========================================================
  // PREVIOUS STEP
  // ==========================================================

  function handleBack(): void {
    if (
      busy ||
      submittingRef.current
    ) {
      return;
    }

    setLocalError(null);

    booking.resetErrors();

    setStep((previous) =>
      previous === 3 ? 2 : 1,
    );
  }

  // ==========================================================
  // NEXT STEP
  // ==========================================================

  function handleNext(): void {
    if (
      busy ||
      submittingRef.current ||
      !booking.isEnabled
    ) {
      return;
    }

    setLocalError(null);

    if (step === 1) {
      if (
        !booking.selectedSlot ||
        booking.isFetching ||
        booking.isError ||
        Date.parse(
          booking.selectedSlot.start_time,
        ) <= Date.now()
      ) {
        setLocalError(
          "Please select a valid available time slot.",
        );

        return;
      }

      booking.resetErrors();

      setStep(2);

      return;
    }

    if (step === 2) {
      if (!booking.selectedSlot) {
        setStep(1);

        setLocalError(
          "Your selected slot is no longer available.",
        );

        return;
      }

      if (!booking.validateForm()) {
        setLocalError(
          "Please correct the highlighted form fields.",
        );

        return;
      }

      setStep(3);
    }
  }

  // ==========================================================
  // CONFIRM BOOKING
  // ==========================================================

  async function handleSubmit(): Promise<void> {
    if (
      busy ||
      submittingRef.current ||
      booking.isSuccess ||
      step !== 3
    ) {
      return;
    }

    if (!booking.selectedSlot) {
      setStep(1);

      setLocalError(
        "Please select another available time slot.",
      );

      return;
    }

    if (!booking.validateForm()) {
      setStep(2);

      setLocalError(
        "Please review your session details.",
      );

      return;
    }

    if (!booking.canSubmit) {
      setLocalError(
        "Please wait for availability to finish refreshing.",
      );

      return;
    }

    const generation =
      getAuthGeneration();

    submittingRef.current = true;

    setIsProcessing(true);

    setLocalError(null);

    let session: SessionDetailResponse;

    try {
      session =
        await booking.submitBooking();
    } catch (requestError) {
      if (
        mountedRef.current &&
        generation === getAuthGeneration() &&
        !isLogoutInProgress()
      ) {
        const normalized =
          normalizeApiError(requestError);

        setLocalError(
          normalized.message ||
            "Unable to submit your booking.",
        );
      }

      return;
    } finally {
      submittingRef.current = false;

      if (mountedRef.current) {
        setIsProcessing(false);
      }
    }

    if (
      !mountedRef.current ||
      generation !== getAuthGeneration() ||
      isLogoutInProgress()
    ) {
      return;
    }

    toast.success(
      "Session booking request submitted successfully.",
    );

    onSuccess?.(session);
  }

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      aria-busy={busy}
      onCancel={(event) => {
        event.preventDefault();

        handleClose();
      }}
      className={cn(
        "fixed inset-0 m-auto",
        "w-[calc(100%-1rem)]",
        "max-w-3xl",
        "max-h-[calc(100dvh-1rem)]",
        "overflow-hidden",
        "rounded-window border border-border",
        "bg-surface p-0 text-foreground",
        "shadow-floating",
        "backdrop:bg-black/50",
        "backdrop:backdrop-blur-sm",
        "animate-scale-in",
        "motion-reduce:animate-none",
        "sm:w-[calc(100%-2rem)]",
        "sm:max-h-[calc(100dvh-2rem)]",
      )}
    >
      <div className="flex max-h-[calc(100dvh-1rem)] min-h-0 flex-col sm:max-h-[calc(100dvh-2rem)]">
        {/* Dialog header */}

        <header className="shrink-0 border-b border-border bg-surface px-4 py-4 sm:px-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <CalendarDays size={23} />
              </div>

              <div className="min-w-0">
                <h2
                  id={titleId}
                  className="text-lg font-bold tracking-tight text-foreground"
                >
                  {booking.isSuccess
                    ? "Booking Successful"
                    : "Book a Mentoring Session"}
                </h2>

                <p
                  id={descriptionId}
                  className="mt-1 text-xs leading-relaxed text-muted-foreground"
                >
                  {booking.isSuccess
                    ? "Your session request has been created."
                    : "Schedule your personalized learning session."}
                </p>
              </div>
            </div>

            <button
              type="button"
              aria-label="Close booking dialog"
              disabled={busy}
              onClick={handleClose}
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-secondary text-muted-foreground transition-smooth hover:text-foreground disabled:opacity-50"
            >
              <X size={18} />
            </button>
          </div>
        </header>

        {/* Scrollable content */}

        <div
          ref={contentRef}
          className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain p-4 sm:p-6"
        >
          {booking.isSuccess &&
          booking.createdSession ? (
            <BookingSuccess
              session={booking.createdSession}
            />
          ) : (
            <>
              <BookingMentorSummary
                mentor={mentor}
              />

              <BookingProgress step={step} />

              {!booking.isEnabled && (
                <div
                  role="alert"
                  className="rounded-panel bg-danger-soft p-4 text-sm text-danger"
                >
                  Session booking is currently
                  unavailable. Please sign in
                  using an active student account.
                </div>
              )}

              {step === 1 && (
                <AvailabilitySlotPicker
                  booking={booking}
                  disabled={busy}
                />
              )}

              {step === 2 && (
                <SessionBookingForm
                  booking={booking}
                  disabled={busy}
                />
              )}

              {step === 3 && (
                <BookingReview
                  booking={booking}
                />
              )}

              {errorMessage && (
                <div
                  role="alert"
                  className="flex items-start gap-3 rounded-panel border border-danger/20 bg-danger-soft p-4"
                >
                  <AlertCircle
                    size={20}
                    className="shrink-0 text-danger"
                  />

                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-danger">
                      Unable to continue
                    </p>

                    <p className="mt-1 wrap-break-word text-xs leading-relaxed text-danger">
                      {errorMessage}
                    </p>

                    {!booking.selectedSlot &&
                      step !== 1 && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setStep(1);

                            setLocalError(null);

                            booking.resetErrors();
                          }}
                          className="mt-3 text-xs font-semibold text-primary hover:underline"
                        >
                          Select another time slot
                        </button>
                      )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Dialog footer */}

        <footer className="shrink-0 border-t border-border bg-surface-secondary/50 px-4 py-4 sm:px-6">
          {booking.isSuccess ? (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleClose}
                className={cn(
                  PRIMARY_BUTTON_CLASS_NAME,
                  "w-full sm:w-auto",
                )}
              >
                <Check size={18} />

                Done
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={
                  step === 1
                    ? handleClose
                    : handleBack
                }
                className={BUTTON_CLASS_NAME}
              >
                {step !== 1 && (
                  <ArrowLeft size={16} />
                )}

                {step === 1
                  ? "Cancel"
                  : "Back"}
              </button>

              <span className="hidden text-xs text-muted-foreground sm:block">
                Step {step} of 3
              </span>

              {step < 3 ? (
                <button
                  type="button"
                  disabled={
                    busy ||
                    !booking.isEnabled ||
                    (step === 1 &&
                      (!booking.selectedSlot ||
                        booking.isFetching ||
                        booking.isError))
                  }
                  onClick={handleNext}
                  className={PRIMARY_BUTTON_CLASS_NAME}
                >
                  {step === 1
                    ? "Continue"
                    : "Review Booking"}

                  <ArrowRight size={17} />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={
                    busy ||
                    !booking.canSubmit
                  }
                  onClick={() =>
                    void handleSubmit()
                  }
                  className={PRIMARY_BUTTON_CLASS_NAME}
                >
                  {busy ? (
                    <Loader2
                      size={17}
                      className="animate-spin"
                    />
                  ) : (
                    <CheckCircle2 size={17} />
                  )}

                  {busy
                    ? "Submitting..."
                    : "Confirm Booking"}
                </button>
              )}
            </div>
          )}
        </footer>
      </div>
    </dialog>
  );
}

// ============================================================
// PUBLIC DIALOG COMPONENT
// ============================================================

export function SessionBookingDialog({
  isOpen,
  mentor,
  onClose,
  onSuccess,
}: SessionBookingDialogProps) {
  if (!isOpen || !mentor) {
    return null;
  }

  return (
    <SessionBookingDialogContent
      key={mentor.user_id}
      mentor={mentor}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  );
}

export default SessionBookingDialog;