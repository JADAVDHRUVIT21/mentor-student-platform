/**
 * Mentor Student Platform
 * Student Pending Booking Requests
 */

import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  CalendarClock,
  Clock3,
  Code2,
  LoaderCircle,
  RefreshCw,
  X,
  XCircle,
} from "lucide-react";

import { Link } from "react-router-dom";

import { toast } from "sonner";

import { APP_ROUTES } from "../../config/navigation";

import { sessionApi } from "../../api/session";

import {
  SESSION_STATUS,
  SESSION_VALIDATION,
  getProgrammingLanguageLabel,
} from "../../types/session";

import type {
  SessionDetailResponse,
  SessionCancelRequest,
  SessionActionResponse,
} from "../../types/session";

import {
  useAuthStore,
  getAuthGeneration,
  isLogoutInProgress,
} from "../../stores/authStore";

import {
  normalizeApiError,
} from "../../utils/apiError";

import { cn } from "../../utils/cn";

// ============================================================
// COMPONENT PROPS
// ============================================================

export interface StudentPendingRequestsProps {
  requests: readonly SessionDetailResponse[];

  total?: number | null;

  hasMore?: boolean;

  isLoading?: boolean;

  isFetching?: boolean;

  isError?: boolean;

  errorMessage?: string | null;

  isCancellingSession?: boolean;

  cancellingSessionId?: string | null;

  onCancel: (
    sessionId: string,
    payload?: SessionCancelRequest | null,
  ) => Promise<SessionActionResponse>;

  onRetry?: () => void | Promise<void>;

  className?: string;
}

// ============================================================
// CONSTANTS
// ============================================================

const MAX_REASON_LENGTH =
  SESSION_VALIDATION.REASON_MAX_LENGTH;

const dateFormatter = new Intl.DateTimeFormat(
  undefined,
  {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  },
);

const timeFormatter = new Intl.DateTimeFormat(
  undefined,
  {
    hour: "numeric",
    minute: "2-digit",
  },
);

const numberFormatter = new Intl.NumberFormat();

// ============================================================
// DATE HELPERS
// ============================================================

function formatDate(value: string): string {
  const date = new Date(value);

  return Number.isFinite(date.getTime())
    ? dateFormatter.format(date)
    : "Date unavailable";
}

function formatTimeRange(
  startValue: string,
  endValue: string,
): string {
  const start = new Date(startValue);
  const end = new Date(endValue);

  if (
    !Number.isFinite(start.getTime()) ||
    !Number.isFinite(end.getTime())
  ) {
    return "Time unavailable";
  }

  const startTime = timeFormatter.format(start);
  const endTime = timeFormatter.format(end);

  if (
    start.toDateString() === end.toDateString()
  ) {
    return `${startTime} – ${endTime}`;
  }

  return (
    `${startTime} – ` +
    `${dateFormatter.format(end)}, ${endTime}`
  );
}

// ============================================================
// AVATAR INITIALS
// ============================================================

function getInitials(fullName: string): string {
  const words = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) {
    return "M";
  }

  if (words.length === 1) {
    return Array.from(words[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();
  }

  return (
    Array.from(words[0])[0] +
    Array.from(words[words.length - 1])[0]
  ).toUpperCase();
}

// ============================================================
// AUTHENTICATION CONTEXT
// ============================================================

interface CancellationContext {
  userId: string;
  authGeneration: number;
}

function isCurrentContext(
  context: CancellationContext,
): boolean {
  const state = useAuthStore.getState();

  return (
    !isLogoutInProgress() &&
    state.status === "authenticated" &&
    state.user !== null &&
    state.user.is_active &&
    state.user.role === "student" &&
    state.user.id === context.userId &&
    getAuthGeneration() === context.authGeneration
  );
}

// ============================================================
// MENTOR AVATAR
// ============================================================

function MentorAvatar({
  fullName,
  avatarUrl,
}: {
  fullName: string;
  avatarUrl?: string | null;
}) {
  const [failedUrl, setFailedUrl] =
    useState<string | null>(null);

  const normalizedUrl =
    avatarUrl?.trim() || null;

  const showImage =
    normalizedUrl !== null &&
    normalizedUrl !== failedUrl;

  return (
    <div
      className={cn(
        "flex size-12 shrink-0",
        "items-center justify-center",
        "overflow-hidden rounded-full",
        "border border-border",
        "bg-primary-soft text-primary",
      )}
    >
      {showImage ? (
        <img
          src={normalizedUrl}
          alt={`${fullName}'s profile`}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => {
            setFailedUrl(normalizedUrl);
          }}
          className="size-full object-cover"
        />
      ) : (
        <span
          aria-hidden="true"
          className="text-sm font-semibold"
        >
          {getInitials(fullName)}
        </span>
      )}
    </div>
  );
}

// ============================================================
// PENDING REQUEST CARD PROPS
// ============================================================

interface PendingRequestCardProps {
  request: SessionDetailResponse;

  isDisabled: boolean;

  isCancelling: boolean;

  onCancel: (
    request: SessionDetailResponse,
  ) => void;
}

// ============================================================
// PENDING REQUEST CARD
// ============================================================

function PendingRequestCard({
  request,
  isDisabled,
  isCancelling,
  onCancel,
}: PendingRequestCardProps) {
  const mentorName =
    request.mentor.full_name.trim() ||
    "Mentor";

  return (
    <article
      className={cn(
        "min-w-0 rounded-panel",
        "border border-border",
        "bg-background",
        "p-4 sm:p-5",
        "transition-smooth",
        "hover:shadow-soft",
      )}
    >
      {/* Mentor and booking status */}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <MentorAvatar
            fullName={mentorName}
            avatarUrl={request.mentor.avatar_url}
          />

          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">
              Requested Mentor
            </p>

            <h3 className="mt-0.5 wrap-break-word text-sm font-semibold text-foreground sm:text-base">
              {mentorName}
            </h3>
          </div>
        </div>

        <span
          className={cn(
            "inline-flex shrink-0",
            "items-center gap-1.5",
            "rounded-full",
            "bg-warning-soft",
            "px-2.5 py-1",
            "text-xs font-medium",
            "text-warning",
          )}
        >
          <Clock3
            size={13}
            aria-hidden="true"
          />

          Pending
        </span>
      </div>

      {/* Session information */}

      <div className="mt-4">
        <h4 className="wrap-break-word text-base font-semibold text-foreground">
          {request.title}
        </h4>

        {request.description?.trim() && (
          <p className="mt-2 line-clamp-3 wrap-break-word text-sm leading-relaxed text-muted-foreground">
            {request.description}
          </p>
        )}
      </div>

      {/* Schedule */}

      <div
        className={cn(
          "mt-4 grid grid-cols-1 gap-3",
          "rounded-control",
          "bg-surface-secondary p-3",
          "sm:grid-cols-2",
        )}
      >
        <div className="flex min-w-0 items-start gap-2.5">
          <CalendarDays
            size={17}
            aria-hidden="true"
            className="mt-0.5 shrink-0 text-primary"
          />

          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">
              Requested Date
            </p>

            <p className="mt-0.5 text-sm font-medium text-foreground">
              {formatDate(
                request.scheduled_start,
              )}
            </p>
          </div>
        </div>

        <div className="flex min-w-0 items-start gap-2.5">
          <Clock3
            size={17}
            aria-hidden="true"
            className="mt-0.5 shrink-0 text-primary"
          />

          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">
              Local Time
            </p>

            <p className="mt-0.5 text-sm font-medium text-foreground">
              {formatTimeRange(
                request.scheduled_start,
                request.scheduled_end,
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Session metadata */}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {Number.isFinite(
          request.duration_minutes,
        ) &&
          request.duration_minutes > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-1 text-xs text-muted-foreground">
              <CalendarClock
                size={14}
                aria-hidden="true"
              />

              {request.duration_minutes} min
            </span>
          )}

        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-2.5 py-1 text-xs font-medium text-primary">
          <Code2
            size={14}
            aria-hidden="true"
          />

          {getProgrammingLanguageLabel(
            request.programming_language,
          )}
        </span>
      </div>

      {/* Request status and action */}

      <div className="mt-4 space-y-3 border-t border-border pt-4">
        <p className="text-xs leading-relaxed text-muted-foreground">
          Waiting for the mentor to accept
          your booking request.
        </p>

        <button
          type="button"
          disabled={isDisabled || isCancelling}
          onClick={() => {
            onCancel(request);
          }}
          className={cn(
            "inline-flex min-h-10 w-full",
            "items-center justify-center gap-2",
            "rounded-control",
            "border border-danger/25",
            "bg-danger-soft",
            "px-4 py-2",
            "text-sm font-medium text-danger",
            "transition-smooth",
            "hover:bg-danger/15",
            "focus-visible:outline-none",
            "focus-visible:ring-2",
            "focus-visible:ring-danger",
            "disabled:cursor-not-allowed",
            "disabled:opacity-50",
          )}
        >
          {isCancelling ? (
            <LoaderCircle
              size={16}
              aria-hidden="true"
              className="animate-spin motion-reduce:animate-none"
            />
          ) : (
            <XCircle
              size={16}
              aria-hidden="true"
            />
          )}

          {isCancelling
            ? "Cancelling..."
            : "Cancel Request"}
        </button>
      </div>
    </article>
  );
}

// ============================================================
// CANCELLATION DIALOG PROPS
// ============================================================

interface CancellationDialogProps {
  request: SessionDetailResponse;

  onClose: () => void;

  onConfirm: (
    reason: string | null,
  ) => Promise<void>;

  isCancelling: boolean;

  isRequestValid: boolean;

  errorMessage: string | null;
}

// ============================================================
// CANCELLATION CONFIRMATION DIALOG
// ============================================================

function CancellationDialog({
  request,
  onClose,
  onConfirm,
  isCancelling,
  isRequestValid,
  errorMessage,
}: CancellationDialogProps) {
  const dialogRef =
    useRef<HTMLDialogElement>(null);

  const submittingRef = useRef(false);

  const [reason, setReason] = useState("");

  const reasonLength =
    Array.from(reason).length;

  const isReasonValid =
    reasonLength <= MAX_REASON_LENGTH;

  // ----------------------------------------------------------
  // Open native accessible modal
  // ----------------------------------------------------------

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    const previousFocus =
      document.activeElement;

    const previousOverflow =
      document.body.style.overflow;

    document.body.style.overflow =
      "hidden";

    if (!dialog.open) {
      dialog.showModal();
    }

    return () => {
      if (dialog.open) {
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

  // ----------------------------------------------------------
  // Safe close handler
  // ----------------------------------------------------------

  function handleClose() {
    if (
      isCancelling ||
      submittingRef.current
    ) {
      return;
    }

    onClose();
  }

  // ----------------------------------------------------------
  // Confirm cancellation
  // ----------------------------------------------------------

  async function handleConfirm() {
    if (
      isCancelling ||
      submittingRef.current ||
      !isReasonValid ||
      !isRequestValid
    ) {
      return;
    }

    submittingRef.current = true;

    try {
      await onConfirm(
        reason.trim() || null,
      );
    } finally {
      submittingRef.current = false;
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="cancel-request-title"
      aria-describedby="cancel-request-description"
      onCancel={(event) => {
        event.preventDefault();
        handleClose();
      }}
      className={cn(
        "fixed inset-0 m-auto",
        "w-[calc(100%-2rem)]",
        "max-w-md",
        "max-h-[90dvh]",
        "overflow-y-auto",
        "rounded-window",
        "border border-border",
        "bg-surface text-foreground",
        "p-0 shadow-floating",
        "backdrop:bg-black/50",
        "backdrop:backdrop-blur-sm",
      )}
    >
      <div className="p-5 sm:p-6">
        {/* Dialog header */}

        <div className="flex items-start justify-between gap-4">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-control bg-danger-soft text-danger">
            <XCircle
              size={26}
              strokeWidth={1.7}
              aria-hidden="true"
            />
          </div>

          <button
            type="button"
            aria-label="Close confirmation dialog"
            disabled={isCancelling}
            onClick={handleClose}
            className={cn(
              "flex size-9",
              "items-center justify-center",
              "rounded-control",
              "text-muted-foreground",
              "hover:bg-surface-hover",
              "focus-visible:outline-none",
              "focus-visible:ring-2",
              "focus-visible:ring-ring",
              "disabled:opacity-50",
            )}
          >
            <X
              size={19}
              aria-hidden="true"
            />
          </button>
        </div>

        <h2
          id="cancel-request-title"
          className="mt-4 text-xl font-semibold tracking-tight"
        >
          Cancel booking request?
        </h2>

        <p
          id="cancel-request-description"
          className="mt-2 text-sm leading-relaxed text-muted-foreground"
        >
          Your pending request will be cancelled.
          You will need to submit a new booking
          request if you want to schedule another
          session.
        </p>

        {/* Selected session */}

        <div className="mt-4 rounded-control border border-border bg-surface-secondary p-3">
          <p className="wrap-break-word text-sm font-semibold">
            {request.title}
          </p>

          <p className="mt-1 wrap-break-word text-xs text-muted-foreground">
            Mentor: {request.mentor.full_name}
          </p>

          <p className="mt-1 text-xs text-muted-foreground">
            {formatDate(
              request.scheduled_start,
            )}
          </p>
        </div>

        {/* Cancellation reason */}

        <div className="mt-5">
          <label
            htmlFor="student-cancellation-reason"
            className="text-sm font-medium"
          >
            Cancellation reason
            <span className="ml-1 font-normal text-muted-foreground">
              (optional)
            </span>
          </label>

          <textarea
            id="student-cancellation-reason"
            value={reason}
            disabled={isCancelling}
            rows={4}
            aria-invalid={!isReasonValid}
            aria-describedby="cancellation-reason-count"
            placeholder="Tell us why you are cancelling..."
            onChange={(event) => {
              const nextValue =
                event.target.value;

              setReason(
                Array.from(nextValue)
                  .slice(0, MAX_REASON_LENGTH)
                  .join(""),
              );
            }}
            className={cn(
              "mt-2 w-full resize-y",
              "rounded-control",
              "border border-input",
              "bg-background",
              "px-3 py-3",
              "text-sm text-foreground",
              "placeholder:text-muted-foreground",
              "focus-visible:outline-none",
              "focus-visible:ring-2",
              "focus-visible:ring-ring",
              "disabled:opacity-60",
            )}
          />

          <p
            id="cancellation-reason-count"
            className="mt-1 text-right text-xs tabular-nums text-muted-foreground"
          >
            {reasonLength}/{MAX_REASON_LENGTH}
          </p>
        </div>

        {/* Request changed while dialog was open */}

        {!isRequestValid && (
          <div
            role="alert"
            className="mt-4 rounded-control bg-warning-soft p-3 text-sm text-warning"
          >
            This request is no longer available
            for cancellation from the dashboard.
            Close this dialog and refresh your
            session information.
          </div>
        )}

        {/* Backend error */}

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-control bg-danger-soft p-3 text-sm text-danger"
          >
            <AlertCircle
              size={17}
              aria-hidden="true"
              className="mt-0.5 shrink-0"
            />

            <span className="min-w-0 wrap-break-word">
              {errorMessage}
            </span>
          </div>
        )}

        {/* Dialog actions */}

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row">
          <button
            type="button"
            autoFocus
            disabled={isCancelling}
            onClick={handleClose}
            className={cn(
              "inline-flex min-h-11 flex-1",
              "items-center justify-center",
              "rounded-control",
              "border border-border",
              "bg-surface-secondary",
              "px-4 py-2",
              "text-sm font-medium",
              "transition-smooth",
              "hover:bg-surface-hover",
              "focus-visible:outline-none",
              "focus-visible:ring-2",
              "focus-visible:ring-ring",
              "disabled:opacity-50",
            )}
          >
            Keep Request
          </button>

          <button
            type="button"
            disabled={
              isCancelling ||
              !isReasonValid ||
              !isRequestValid
            }
            onClick={() => {
              void handleConfirm();
            }}
            className={cn(
              "inline-flex min-h-11 flex-1",
              "items-center justify-center gap-2",
              "rounded-control",
              "bg-danger px-4 py-2",
              "text-sm font-medium text-white",
              "transition-smooth",
              "hover:bg-danger/90",
              "focus-visible:outline-none",
              "focus-visible:ring-2",
              "focus-visible:ring-danger",
              "disabled:cursor-not-allowed",
              "disabled:opacity-50",
            )}
          >
            {isCancelling && (
              <LoaderCircle
                size={16}
                aria-hidden="true"
                className="animate-spin motion-reduce:animate-none"
              />
            )}

            {isCancelling
              ? "Cancelling..."
              : "Cancel Request"}
          </button>
        </div>
      </div>
    </dialog>
  );
}

// ============================================================
// LOADING SKELETON
// ============================================================

function PendingRequestSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="rounded-panel border border-border bg-background p-4 sm:p-5"
    >
      <div className="animate-pulse space-y-4 motion-reduce:animate-none">
        <div className="flex items-center gap-3">
          <div className="size-12 shrink-0 rounded-full bg-surface-secondary" />

          <div className="flex-1 space-y-2">
            <div className="h-3 w-20 rounded-full bg-surface-secondary" />

            <div className="h-4 w-32 max-w-full rounded-full bg-surface-secondary" />
          </div>

          <div className="h-6 w-16 rounded-full bg-surface-secondary" />
        </div>

        <div className="h-5 w-3/4 rounded-control bg-surface-secondary" />

        <div className="h-3 w-full rounded-full bg-surface-secondary" />

        <div className="h-16 rounded-control bg-surface-secondary" />

        <div className="flex gap-2">
          <div className="h-6 w-16 rounded-full bg-surface-secondary" />

          <div className="h-6 w-20 rounded-full bg-surface-secondary" />
        </div>

        <div className="h-10 rounded-control bg-surface-secondary" />
      </div>
    </div>
  );
}

// ============================================================
// EMPTY STATE
// ============================================================

function PendingRequestsEmpty() {
  return (
    <div className="flex flex-col items-center justify-center rounded-panel border border-dashed border-border bg-background px-4 py-10 text-center">
      <div className="mb-4 flex size-16 items-center justify-center rounded-window bg-warning-soft text-warning">
        <Clock3
          size={30}
          strokeWidth={1.6}
          aria-hidden="true"
        />
      </div>

      <h3 className="text-base font-semibold text-foreground">
        No pending requests
      </h3>

      <p className="mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">
        Your new booking requests will appear
        here while you wait for mentor
        confirmation.
      </p>
    </div>
  );
}

// ============================================================
// STUDENT PENDING REQUESTS COMPONENT
// ============================================================

export function StudentPendingRequests({
  requests,
  total = null,
  hasMore = false,
  isLoading = false,
  isFetching = false,
  isError = false,
  errorMessage,
  isCancellingSession = false,
  cancellingSessionId = null,
  onCancel,
  onRetry,
  className,
}: StudentPendingRequestsProps) {
  // ----------------------------------------------------------
  // Local state
  // ----------------------------------------------------------

  const [
    selectedRequest,
    setSelectedRequest,
  ] = useState<SessionDetailResponse | null>(
    null,
  );

  const [
    cancellationError,
    setCancellationError,
  ] = useState<string | null>(null);

  const [
    isSubmitting,
    setIsSubmitting,
  ] = useState(false);

  const submittingRef = useRef(false);

  const mountedRef = useRef(false);

  const accessControllerRef =
    useRef<AbortController | null>(null);

  // ----------------------------------------------------------
  // Component lifecycle
  // ----------------------------------------------------------

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;

      accessControllerRef.current?.abort();
    };
  }, []);

  // ----------------------------------------------------------
  // Derived request information
  // ----------------------------------------------------------

  const pendingRequests = requests.filter(
    (request) =>
      request.status === SESSION_STATUS.PENDING,
  );

  const hasRequests =
    pendingRequests.length > 0;

  const isBusy =
    isSubmitting || isCancellingSession;

  const showLoading =
    isLoading && !hasRequests && !isError;

  const showEmpty =
    !isLoading &&
    !isFetching &&
    !isError &&
    !hasRequests;

  const hasValidTotal =
    total !== null &&
    Number.isFinite(total) &&
    total >= 0;

  const isSelectedRequestValid =
    selectedRequest !== null &&
    !isError &&
    pendingRequests.some(
      (request) =>
        request.id === selectedRequest.id,
    );

  // ----------------------------------------------------------
  // Open cancellation dialog
  // ----------------------------------------------------------

  function handleOpenCancellation(
    request: SessionDetailResponse,
  ) {
    if (
      isBusy ||
      isError ||
      submittingRef.current ||
      request.status !== SESSION_STATUS.PENDING
    ) {
      return;
    }

    setCancellationError(null);

    setSelectedRequest(request);
  }

  // ----------------------------------------------------------
  // Close cancellation dialog
  // ----------------------------------------------------------

  function handleCloseCancellation() {
    if (
      isBusy ||
      submittingRef.current
    ) {
      return;
    }

    setSelectedRequest(null);

    setCancellationError(null);
  }

  // ----------------------------------------------------------
  // Confirm cancellation
  // ----------------------------------------------------------

  async function handleConfirmCancellation(
    reason: string | null,
  ): Promise<void> {
    if (
      !selectedRequest ||
      !isSelectedRequestValid ||
      isBusy ||
      submittingRef.current
    ) {
      return;
    }

    const state = useAuthStore.getState();

    if (!state.user) {
      setCancellationError(
        "Please sign in again.",
      );

      return;
    }

    const context: CancellationContext = {
      userId: state.user.id,

      authGeneration: getAuthGeneration(),
    };

    if (!isCurrentContext(context)) {
      setCancellationError(
        "Your authentication session has changed.",
      );

      return;
    }

    const requestId = selectedRequest.id;

    const normalizedReason =
      reason?.trim() || null;

    if (
      normalizedReason &&
      Array.from(normalizedReason).length >
        MAX_REASON_LENGTH
    ) {
      setCancellationError(
        `The cancellation reason must not exceed ${MAX_REASON_LENGTH} characters.`,
      );

      return;
    }

    submittingRef.current = true;

    setIsSubmitting(true);

    setCancellationError(null);

    const controller =
      new AbortController();

    accessControllerRef.current =
      controller;

    try {
      // Check current backend permissions
      // before submitting cancellation.

      const access =
        await sessionApi.getSessionAccess(
          requestId,
          {
            signal: controller.signal,
          },
        );

      if (
        !mountedRef.current ||
        controller.signal.aborted ||
        !isCurrentContext(context)
      ) {
        return;
      }

      if (
        access.session_id !== requestId ||
        access.role !== "student" ||
        access.status !== SESSION_STATUS.PENDING ||
        access.permissions.can_cancel !== true
      ) {
        setCancellationError(
          "This request can no longer be cancelled. Its status or permissions may have changed.",
        );

        if (onRetry) {
          await onRetry();
        }

        return;
      }

      // Submit actual cancellation mutation.

      const payload: SessionCancelRequest = {
        reason: normalizedReason,
      };

      await onCancel(
        requestId,
        payload,
      );

      if (
        !mountedRef.current ||
        !isCurrentContext(context)
      ) {
        return;
      }

      setSelectedRequest(null);

      setCancellationError(null);

      toast.success(
        "Booking request cancelled successfully.",
      );
    } catch (error) {
      if (
        !mountedRef.current ||
        !isCurrentContext(context)
      ) {
        return;
      }

      const normalized =
        normalizeApiError(error);

      if (normalized.isCancelled) {
        return;
      }

      if (normalized.status === 409) {
        setCancellationError(
          "This request has changed. Refresh your sessions before trying again.",
        );
      } else {
        setCancellationError(
          normalized.message ||
            "Unable to cancel this request. Please try again.",
        );
      }

      if (
        normalized.status === 403 ||
        normalized.status === 404 ||
        normalized.status === 409
      ) {
        if (onRetry) {
          try {
            await onRetry();
          } catch {
            // Query error state handles
            // unsuccessful refreshes.
          }
        }
      }
    } finally {
      submittingRef.current = false;

      if (
        accessControllerRef.current ===
        controller
      ) {
        accessControllerRef.current = null;
      }

      if (mountedRef.current) {
        setIsSubmitting(false);
      }
    }
  }

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <section
      aria-labelledby="student-pending-requests-title"
      aria-busy={isFetching || isBusy}
      className={cn(
        "min-w-0 rounded-window",
        "border border-border",
        "bg-surface",
        "p-4 sm:p-5 lg:p-6",
        "shadow-soft",
        "animate-fade-in",
        "motion-reduce:animate-none",
        className,
      )}
    >
      {/* Section header */}

      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id="student-pending-requests-title"
              className="text-lg font-semibold tracking-tight text-foreground sm:text-xl"
            >
              Pending Requests
            </h2>

            {hasValidTotal && (
              <span className="rounded-full bg-warning-soft px-2.5 py-1 text-xs font-medium tabular-nums text-warning">
                {numberFormatter.format(total)}
              </span>
            )}
          </div>

          <p className="mt-1 text-sm text-muted-foreground">
            Booking requests awaiting mentor
            confirmation.
          </p>
        </div>

        <Link
          to={APP_ROUTES.STUDENT.SESSIONS}
          className={cn(
            "inline-flex min-h-9",
            "items-center gap-1.5",
            "rounded-control",
            "px-2 py-1",
            "text-sm font-medium text-primary",
            "transition-smooth",
            "hover:bg-primary-soft",
            "focus-visible:outline-none",
            "focus-visible:ring-2",
            "focus-visible:ring-ring",
          )}
        >
          View All

          <ArrowRight
            size={15}
            aria-hidden="true"
          />
        </Link>
      </div>

      {/* Refresh indicator */}

      {isFetching && !showLoading && (
        <div
          role="status"
          className="mb-3 flex items-center gap-2 text-xs text-muted-foreground"
        >
          <RefreshCw
            size={13}
            aria-hidden="true"
            className="animate-spin motion-reduce:animate-none"
          />

          Updating requests...
        </div>
      )}

      {/* Error state */}

      {isError && (
        <div
          role="alert"
          className={cn(
            "mb-4 flex flex-col gap-3",
            "rounded-panel border p-4",
            "sm:flex-row sm:items-start",
            hasRequests
              ? "border-warning/20 bg-warning-soft"
              : "border-danger/20 bg-danger-soft",
          )}
        >
          <AlertCircle
            size={21}
            aria-hidden="true"
            className={cn(
              "shrink-0",
              hasRequests
                ? "text-warning"
                : "text-danger",
            )}
          />

          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-foreground">
              {hasRequests
                ? "Could not refresh requests"
                : "Unable to load pending requests"}
            </h3>

            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              {errorMessage ||
                "Something went wrong. Please try again."}
            </p>

            {hasRequests && (
              <p className="mt-2 text-xs text-muted-foreground">
                Previously loaded requests are
                displayed below. Cancellation
                is disabled until the data
                is refreshed.
              </p>
            )}
          </div>

          {onRetry && (
            <button
              type="button"
              disabled={isFetching || isBusy}
              onClick={() => {
                void onRetry();
              }}
              className={cn(
                "inline-flex min-h-9 shrink-0",
                "items-center justify-center gap-2",
                "rounded-control",
                "border border-border",
                "bg-surface px-3 py-2",
                "text-xs font-medium",
                "text-foreground",
                "hover:bg-surface-hover",
                "focus-visible:outline-none",
                "focus-visible:ring-2",
                "focus-visible:ring-ring",
                "disabled:opacity-50",
              )}
            >
              <RefreshCw
                size={14}
                aria-hidden="true"
                className={cn(
                  isFetching &&
                    "animate-spin motion-reduce:animate-none",
                )}
              />

              Retry
            </button>
          )}
        </div>
      )}

      {/* Loading state */}

      {showLoading && (
        <div
          role="status"
          aria-label="Loading pending requests"
          className="space-y-3"
        >
          <PendingRequestSkeleton />

          <PendingRequestSkeleton />

          <span className="sr-only">
            Loading pending requests
          </span>
        </div>
      )}

      {/* Empty state */}

      {showEmpty && (
        <PendingRequestsEmpty />
      )}

      {/* Actual booking requests */}

      {hasRequests && (
        <div className="space-y-3">
          {pendingRequests.map((request) => (
            <PendingRequestCard
              key={request.id}
              request={request}
              isDisabled={
                isBusy ||
                isError ||
                selectedRequest !== null
              }
              isCancelling={
                cancellingSessionId ===
                  request.id ||
                (
                  isSubmitting &&
                  selectedRequest?.id ===
                    request.id
                )
              }
              onCancel={
                handleOpenCancellation
              }
            />
          ))}
        </div>
      )}

      {/* Pagination footer */}

      {hasRequests && hasMore && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <p className="text-xs text-muted-foreground">
            {hasValidTotal
              ? `Showing ${pendingRequests.length} of ${numberFormatter.format(total)} requests`
              : `Showing ${pendingRequests.length} requests`}
          </p>

          <Link
            to={APP_ROUTES.STUDENT.SESSIONS}
            className={cn(
              "inline-flex items-center gap-1.5",
              "rounded-control px-2 py-1",
              "text-sm font-medium text-primary",
              "hover:bg-primary-soft",
              "focus-visible:outline-none",
              "focus-visible:ring-2",
              "focus-visible:ring-ring",
            )}
          >
            See More

            <ArrowRight
              size={15}
              aria-hidden="true"
            />
          </Link>
        </div>
      )}

      {/* Cancellation confirmation dialog */}

      {selectedRequest && (
        <CancellationDialog
          key={selectedRequest.id}
          request={selectedRequest}
          onClose={
            handleCloseCancellation
          }
          onConfirm={
            handleConfirmCancellation
          }
          isCancelling={isBusy}
          isRequestValid={
            isSelectedRequestValid
          }
          errorMessage={
            cancellationError
          }
        />
      )}
    </section>
  );
}

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default StudentPendingRequests;