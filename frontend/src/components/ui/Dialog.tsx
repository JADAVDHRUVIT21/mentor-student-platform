
import {
  useEffect,
  useId,
  useRef,
} from "react";

import type {
  HTMLAttributes,
  ReactNode,
} from "react";

import { createPortal } from "react-dom";

import {
  X,
  AlertTriangle,
} from "lucide-react";

import { cn } from "../../utils/cn";

import { Button } from "./Button";

/* ==========================================
   Dialog Types
========================================== */

export type DialogSize =
  | "sm"
  | "md"
  | "lg"
  | "xl"
  | "2xl"
  | "full";

export type DialogCloseReason =
  | "escape"
  | "backdrop"
  | "close-button"
  | "native-close";

/* ==========================================
   Dialog Properties
========================================== */

export interface DialogProps {
  open: boolean;

  onClose: (
    reason: DialogCloseReason,
  ) => void;

  children: ReactNode;

  title: string;

  description?: string;

  size?: DialogSize;

  footer?: ReactNode;

  showCloseButton?: boolean;

  closeOnEscape?: boolean;

  closeOnBackdrop?: boolean;

  isBusy?: boolean;

  className?: string;

  contentClassName?: string;
}

/* ==========================================
   Dialog Size Styles
========================================== */

const SIZE_STYLES: Record<
  DialogSize,
  string
> = {
  sm: "max-w-sm",

  md: "max-w-lg",

  lg: "max-w-2xl",

  xl: "max-w-4xl",

  "2xl": "max-w-6xl",

  full: "max-w-[calc(100%-2rem)]",
};

/* ==========================================
   Shared Scroll Lock
========================================== */

let scrollLockCount = 0;

let previousBodyOverflow = "";

function lockBodyScroll(): () => void {
  if (scrollLockCount === 0) {
    previousBodyOverflow =
      document.body.style.overflow;

    document.body.style.overflow =
      "hidden";
  }

  scrollLockCount += 1;

  let released = false;

  return () => {
    if (released) {
      return;
    }

    released = true;

    scrollLockCount = Math.max(
      0,
      scrollLockCount - 1,
    );

    if (scrollLockCount === 0) {
      document.body.style.overflow =
        previousBodyOverflow;
    }
  };
}

/* ==========================================
   Dialog Component
========================================== */

export function Dialog({
  open,
  onClose,
  children,

  title,
  description,

  size = "md",

  footer,

  showCloseButton = true,

  closeOnEscape = true,
  closeOnBackdrop = true,

  isBusy = false,

  className,
  contentClassName,
}: DialogProps) {
  const dialogRef =
    useRef<HTMLDialogElement>(null);

  const titleId = useId();

  const descriptionId = useId();

  const backdropPointerDown =
    useRef(false);

  /* ==========================================
     Native Dialog Lifecycle
  ========================================== */

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog || !open) {
      return;
    }

    const previouslyFocused =
      document.activeElement;

    if (!dialog.open) {
      dialog.showModal();
    }

    const unlockScroll =
      lockBodyScroll();

    return () => {
      if (dialog.open) {
        dialog.close();
      }

      unlockScroll();

      if (
        previouslyFocused instanceof HTMLElement &&
        previouslyFocused.isConnected &&
        !previouslyFocused.closest("[inert]")
      ) {
        previouslyFocused.focus({
          preventScroll: true,
        });
      }
    };
  }, [open]);

  /* ==========================================
     Close Request
  ========================================== */

  function requestClose(
    reason: DialogCloseReason,
  ): void {
    if (!isBusy) {
      onClose(reason);
    }
  }

  /* ==========================================
     Browser Environment Guard
  ========================================== */

  if (
    typeof document === "undefined" ||
    !open
  ) {
    return null;
  }

  /* ==========================================
     Render Dialog
  ========================================== */

  return createPortal(
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={
        description
          ? descriptionId
          : undefined
      }
      aria-modal="true"
      aria-busy={isBusy || undefined}
      onCancel={(event) => {
        event.preventDefault();

        if (closeOnEscape) {
          requestClose("escape");
        }
      }}
      onClose={(event) => {
        // Ignore queued close events from
        // effect cleanup or StrictMode.
        if (
          open &&
          !event.currentTarget.open
        ) {
          onClose("native-close");
        }
      }}
      onPointerDown={(event) => {
        backdropPointerDown.current =
          event.target === event.currentTarget;
      }}
      onPointerCancel={() => {
        backdropPointerDown.current = false;
      }}
      onClick={(event) => {
        const startedOnBackdrop =
          backdropPointerDown.current;

        backdropPointerDown.current = false;

        if (
          closeOnBackdrop &&
          startedOnBackdrop &&
          event.target === event.currentTarget
        ) {
          requestClose("backdrop");
        }
      }}
      className={cn(
        "fixed inset-0 m-auto",
        "w-[calc(100%-2rem)]",

        "max-h-[calc(100dvh-2rem)]",

        "overflow-hidden p-0",
        "rounded-window",

        "border border-border",
        "bg-surface text-foreground",

        "shadow-floating",

        "backdrop:bg-black/45",
        "backdrop:backdrop-blur-sm",

        "open:animate-scale-in",
        "motion-reduce:animate-none",

        SIZE_STYLES[size],

        className,
      )}
    >
      <div
        className="
          flex max-h-[calc(100dvh-2rem)]
          min-w-0 flex-col
        "
      >
        {/* Dialog Header */}

        <div
          className="
            flex shrink-0 items-start
            justify-between gap-4
            border-b border-border
            px-5 py-4 sm:px-6 sm:py-5
          "
        >
          <div className="min-w-0 flex-1">
            <h2
              id={titleId}
              className="
                break-words text-lg
                font-semibold tracking-tight
                text-foreground sm:text-xl
              "
            >
              {title}
            </h2>

            {description && (
              <p
                id={descriptionId}
                className="
                  mt-1.5 text-sm
                  leading-relaxed
                  text-muted-foreground
                "
              >
                {description}
              </p>
            )}
          </div>

          {/* Close Button */}

          {showCloseButton && (
            <button
              type="button"
              disabled={isBusy}
              aria-label="Close dialog"
              title="Close dialog"
              onClick={() => {
                requestClose("close-button");
              }}
              className={cn(
                "flex size-9 shrink-0",
                "items-center justify-center",
                "rounded-full",

                "bg-surface-secondary",
                "text-muted-foreground",

                "transition-smooth",

                "enabled:hover:bg-surface-hover",
                "enabled:hover:text-foreground",

                "focus-visible:outline-none",
                "focus-visible:ring-2",
                "focus-visible:ring-ring",

                "disabled:cursor-not-allowed",
                "disabled:opacity-50",
              )}
            >
              <X
                aria-hidden="true"
                className="size-4"
              />
            </button>
          )}
        </div>

        {/* Scrollable Dialog Content */}

        <div
          className={cn(
            "min-h-0 min-w-0 flex-1",
            "overflow-y-auto overscroll-contain",
            "px-5 py-5 sm:px-6",

            contentClassName,
          )}
        >
          {children}
        </div>

        {/* Dialog Footer */}

        {footer != null && (
          <div
            className="
              shrink-0 border-t border-border
              bg-surface-secondary/40
              px-5 py-4 sm:px-6
            "
          >
            {footer}
          </div>
        )}
      </div>
    </dialog>,

    document.body,
  );
}

/* ==========================================
   Dialog Actions
========================================== */

export interface DialogActionsProps
  extends HTMLAttributes<HTMLDivElement> {
  align?: "start" | "center" | "end" | "between";

  stackedOnMobile?: boolean;
}

const ACTION_ALIGNMENT = {
  start: "justify-start",

  center: "justify-center",

  end: "justify-end",

  between: "justify-between",
} as const;

export function DialogActions({
  children,

  align = "end",

  stackedOnMobile = true,

  className,

  ...props
}: DialogActionsProps) {
  return (
    <div
      {...props}
      className={cn(
        "flex w-full min-w-0 gap-3",

        stackedOnMobile
          ? [
              "flex-col-reverse",
              "sm:flex-row sm:items-center",
              "[&>button]:w-full",
              "sm:[&>button]:w-auto",
            ]
          : "flex-row flex-wrap items-center",

        ACTION_ALIGNMENT[align],

        className,
      )}
    >
      {children}
    </div>
  );
}

/* ==========================================
   Confirmation Dialog Properties
========================================== */

export interface ConfirmDialogProps {
  open: boolean;

  onClose: () => void;

  onConfirm: () => void;

  title: string;

  description: string;

  confirmText?: string;

  cancelText?: string;

  loadingText?: string;

  destructive?: boolean;

  isLoading?: boolean;

  error?: string;
}

/* ==========================================
   Confirmation Dialog
========================================== */

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,

  title,
  description,

  confirmText = "Confirm",
  cancelText = "Cancel",
  loadingText = "Please wait...",

  destructive = false,

  isLoading = false,

  error,
}: ConfirmDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size="sm"
      showCloseButton={false}
      closeOnBackdrop={false}
      closeOnEscape={!isLoading}
      isBusy={isLoading}
      footer={
        <DialogActions>
          <Button
            type="button"
            variant="secondary"
            disabled={isLoading}
            autoFocus
            onClick={onClose}
          >
            {cancelText}
          </Button>

          <Button
            type="button"
            variant={
              destructive
                ? "destructive"
                : "primary"
            }
            isLoading={isLoading}
            loadingText={loadingText}
            onClick={onConfirm}
          >
            {confirmText}
          </Button>
        </DialogActions>
      }
    >
      <div className="flex flex-col gap-4">
        {destructive && (
          <div
            className="
              flex items-start gap-3
              rounded-control
              border border-danger/20
              bg-danger-soft p-3
              text-danger
            "
          >
            <AlertTriangle
              aria-hidden="true"
              className="mt-0.5 size-5 shrink-0"
            />

            <p className="text-sm leading-relaxed">
              Please confirm that you want to
              proceed with this action.
            </p>
          </div>
        )}

        {!destructive && !error && (
          <p className="text-sm text-muted-foreground">
            Select Confirm to continue or Cancel
            to return.
          </p>
        )}

        {error && (
          <p
            role="alert"
            className="
              rounded-control
              border border-danger/20
              bg-danger-soft p-3
              text-sm leading-relaxed
              text-danger
            "
          >
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}

/* ==========================================
   Default Export
========================================== */

export default Dialog;