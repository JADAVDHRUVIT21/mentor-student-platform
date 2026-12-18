/**
 * Mentor Student Platform
 * Session Action Confirmation
 */

import { useRef, useState } from "react";

import {
  CheckCircle2,
  XCircle,
  Ban,
  AlertCircle,
  Loader2,
  ArrowLeft,
} from "lucide-react";

import { toast } from "sonner";

import type {
  SessionManagementAction,
  SessionActionInput,
} from "../../hooks/useSessionManagement";

import type {
  SessionDetailResponse,
  SessionActionResponse,
} from "../../types/session";

import {
  SESSION_VALIDATION,
} from "../../types/session";

import {
  getAuthGeneration,
  isLogoutInProgress,
} from "../../stores/authStore";

import { normalizeApiError } from "../../utils/apiError";

import { cn } from "../../utils/cn";

// ============================================================
// TYPES
// ============================================================

interface SessionActionDialogProps {
  session: SessionDetailResponse;

  action: SessionManagementAction;

  isSubmitting?: boolean;

  onClose: () => void;

  onConfirm: (
    input: SessionActionInput,
  ) => Promise<SessionActionResponse>;

  onSuccess?: (
    response: SessionActionResponse,
  ) => void;
}

// ============================================================
// ACTION CONFIGURATION
// ============================================================

const ACTION_CONFIG = {
  accept: {
    title: "Accept Session Request",

    description:
      "Accept this booking request and confirm the scheduled mentoring session.",

    buttonLabel: "Accept Session",

    successMessage:
      "Session accepted successfully.",

    icon: CheckCircle2,

    iconClass:
      "bg-success-soft text-success",

    buttonClass:
      "bg-emerald-600 text-white hover:bg-emerald-700",
  },

  reject: {
    title: "Reject Session Request",

    description:
      "Reject this booking request. The student will be able to view the updated session status.",

    buttonLabel: "Reject Session",

    successMessage:
      "Session rejected successfully.",

    icon: XCircle,

    iconClass:
      "bg-danger-soft text-danger",

    buttonClass:
      "bg-red-600 text-white hover:bg-red-700",
  },

  cancel: {
    title: "Cancel Session",

    description:
      "Cancel this mentoring session. This action cannot be undone.",

    buttonLabel: "Cancel Session",

    successMessage:
      "Session cancelled successfully.",

    icon: Ban,

    iconClass:
      "bg-danger-soft text-danger",

    buttonClass:
      "bg-red-600 text-white hover:bg-red-700",
  },
};

// ============================================================
// ACTION CONFIRMATION COMPONENT
// ============================================================

export function SessionActionDialog({
  session,
  action,
  isSubmitting = false,
  onClose,
  onConfirm,
  onSuccess,
}: SessionActionDialogProps) {
  const [reason, setReason] =
    useState("");

  const [error, setError] =
    useState<string | null>(null);

  const [isSaving, setIsSaving] =
    useState(false);

  const savingRef = useRef(false);

  const config = ACTION_CONFIG[action];

  const Icon = config.icon;

  const busy =
    isSubmitting || isSaving;

  const showReason =
    action === "reject" ||
    action === "cancel";

  const reasonLength =
    Array.from(reason).length;

  const maxLength =
    SESSION_VALIDATION.REASON_MAX_LENGTH;

  const isReasonValid =
    reasonLength <= maxLength;

  // ==========================================================
  // SUBMIT ACTION
  // ==========================================================

  async function handleConfirm():
    Promise<void> {
    if (
      busy ||
      savingRef.current ||
      !isReasonValid ||
      isLogoutInProgress()
    ) {
      return;
    }

    const generation =
      getAuthGeneration();

    savingRef.current = true;

    setIsSaving(true);

    setError(null);

    try {
      const response = await onConfirm({
        sessionId: session.id,

        action,

        reason: showReason
          ? reason.trim() || null
          : null,
      });

      if (
        generation !== getAuthGeneration() ||
        isLogoutInProgress()
      ) {
        return;
      }

      toast.success(
        response.message ||
          config.successMessage,
      );

      onSuccess?.(response);

      onClose();
    } catch (cause) {
      if (
        generation !== getAuthGeneration() ||
        isLogoutInProgress()
      ) {
        return;
      }

      setError(
        normalizeApiError(cause).message,
      );
    } finally {
      savingRef.current = false;

      setIsSaving(false);
    }
  }

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <section
      aria-label={config.title}
      className="space-y-5"
    >
      <button
        type="button"
        disabled={busy}
        onClick={onClose}
        className={cn(
          "inline-flex items-center gap-2",
          "rounded-control px-2 py-2",
          "text-sm font-medium text-primary",
          "transition-smooth hover:bg-primary-soft",
          "disabled:opacity-50",
        )}
      >
        <ArrowLeft size={17} />

        Back to Session Details
      </button>

      <div className="flex flex-col items-center text-center">
        <div
          className={cn(
            "flex size-20 items-center justify-center",
            "rounded-window",
            config.iconClass,
          )}
        >
          <Icon
            size={38}
            strokeWidth={1.6}
          />
        </div>

        <h2 className="mt-5 text-xl font-semibold tracking-tight text-foreground">
          {config.title}
        </h2>

        <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
          {config.description}
        </p>
      </div>

      {/* Session summary */}

      <div className="rounded-panel border border-border bg-surface-secondary/50 p-4">
        <p className="text-xs font-medium text-muted-foreground">
          Selected Session
        </p>

        <p className="mt-1 break-words font-semibold text-foreground">
          {session.title}
        </p>

        <p className="mt-2 text-sm text-muted-foreground">
          {new Date(
            session.scheduled_start,
          ).toLocaleString()}
        </p>
      </div>

      {/* Optional reason */}

      {showReason && (
        <div>
          <label
            htmlFor="session-action-reason"
            className="mb-2 block text-sm font-medium text-foreground"
          >
            Reason (Optional)
          </label>

          <textarea
            id="session-action-reason"
            value={reason}
            disabled={busy}
            maxLength={maxLength}
            rows={4}
            placeholder="Enter a reason..."
            onChange={(event) => {
              setReason(event.target.value);

              setError(null);
            }}
            className={cn(
              "w-full resize-y rounded-panel",
              "border border-border bg-background",
              "p-3 text-sm text-foreground",
              "focus:border-primary focus:outline-none",
              "focus:ring-2 focus:ring-primary/20",
              "disabled:opacity-50",
            )}
          />

          <p className="mt-1 text-right text-xs text-muted-foreground">
            {reasonLength}/{maxLength}
          </p>
        </div>
      )}

      {/* Error message */}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-panel border border-danger/20 bg-danger-soft p-4 text-sm text-danger"
        >
          <AlertCircle
            size={18}
            className="mt-0.5 shrink-0"
          />

          <span className="break-words">
            {error}
          </span>
        </div>
      )}

      {/* Confirmation actions */}

      <div className="flex flex-col-reverse gap-3 border-t border-border pt-5 sm:flex-row">
        <button
          type="button"
          disabled={busy}
          onClick={onClose}
          className={cn(
            "min-h-11 flex-1 rounded-control",
            "border border-border px-4 py-2.5",
            "text-sm font-medium text-foreground",
            "transition-smooth hover:bg-surface-hover",
            "disabled:opacity-50",
          )}
        >
          Go Back
        </button>

        <button
          type="button"
          disabled={busy || !isReasonValid}
          onClick={() => void handleConfirm()}
          className={cn(
            "inline-flex min-h-11 flex-1",
            "items-center justify-center gap-2",
            "rounded-control px-4 py-2.5",
            "text-sm font-semibold transition-smooth",
            "disabled:cursor-not-allowed disabled:opacity-50",
            config.buttonClass,
          )}
        >
          {busy ? (
            <Loader2
              size={17}
              className="animate-spin motion-reduce:animate-none"
            />
          ) : (
            <Icon size={17} />
          )}

          {busy
            ? "Processing..."
            : config.buttonLabel}
        </button>
      </div>
    </section>
  );
}

export default SessionActionDialog;