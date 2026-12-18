/**
 * Mentor Student Platform
 * Account Security Settings
 */

import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  ShieldCheck,
  Shield,
  Monitor,
  LogOut,
  Loader2,
  AlertCircle,
  X,
} from "lucide-react";

import { toast } from "sonner";

import {
  useAuthStore,
  selectAuthStatus,
} from "../../stores/authStore";

import type {
  AccountSettingsData,
} from "../../hooks/useAccountSettings";

import { normalizeApiError } from "../../utils/apiError";

// ============================================================
// LOGOUT CONFIRMATION
// ============================================================

interface LogoutDialogProps {
  busy: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: () => void;
}

function LogoutDialog({
  busy,
  error,
  onClose,
  onConfirm,
}: LogoutDialogProps) {
  const dialogRef =
    useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    const previousOverflow =
      document.body.style.overflow;

    const previousFocus =
      document.activeElement;

    if (!dialog.open) {
      dialog.showModal();
    }

    document.body.style.overflow = "hidden";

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

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="logout-dialog-title"
      aria-describedby="logout-dialog-description"
      onCancel={(event) => {
        event.preventDefault();

        if (!busy) {
          onClose();
        }
      }}
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-window border border-border bg-surface p-0 text-foreground shadow-floating backdrop:bg-black/45 backdrop:backdrop-blur-sm"
    >
      <div className="p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex size-14 items-center justify-center rounded-panel bg-danger-soft text-danger">
            <LogOut size={26} />
          </div>

          <button
            type="button"
            disabled={busy}
            aria-label="Close confirmation"
            onClick={onClose}
            className="flex size-9 items-center justify-center rounded-control text-muted-foreground transition-smooth hover:bg-surface-hover disabled:opacity-50"
          >
            <X size={20} />
          </button>
        </div>

        <h2
          id="logout-dialog-title"
          className="mt-5 text-xl font-semibold"
        >
          Sign Out?
        </h2>

        <p
          id="logout-dialog-description"
          className="mt-2 text-sm leading-relaxed text-muted-foreground"
        >
          You will be signed out of your current
          session. You can sign in again using
          your registered email and password.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-control bg-danger-soft p-3 text-sm text-danger"
          >
            <AlertCircle
              size={17}
              className="mt-0.5 shrink-0"
            />

            <span>{error}</span>
          </div>
        )}

        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            autoFocus
            disabled={busy}
            onClick={onClose}
            className="inline-flex min-h-11 items-center justify-center rounded-control border border-border bg-surface px-4 py-2 text-sm font-medium transition-smooth hover:bg-surface-hover disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-danger px-4 py-2 text-sm font-semibold text-white transition-smooth hover:opacity-90 disabled:opacity-50"
          >
            {busy ? (
              <Loader2
                size={17}
                className="animate-spin"
              />
            ) : (
              <LogOut size={17} />
            )}

            {busy ? "Signing Out..." : "Sign Out"}
          </button>
        </div>
      </div>
    </dialog>
  );
}

// ============================================================
// SECURITY SETTINGS
// ============================================================

interface SecuritySettingsProps {
  settings: AccountSettingsData;
  disabled?: boolean;
}

export function SecuritySettings({
  settings,
  disabled = false,
}: SecuritySettingsProps) {
  const [showLogout, setShowLogout] =
    useState(false);

  const [submitting, setSubmitting] =
    useState(false);

  const [localError, setLocalError] =
    useState<string | null>(null);

  const lockRef = useRef(false);

  const busy =
    submitting ||
    settings.isSigningOut ||
    settings.isLoggingOut;

  const controlsDisabled =
    disabled ||
    !settings.isEnabled ||
    settings.isBusy ||
    busy;

  function openLogout(): void {
    if (controlsDisabled) {
      return;
    }

    setLocalError(null);
    settings.clearLogoutError();

    setShowLogout(true);
  }

  function closeLogout(): void {
    if (busy || lockRef.current) {
      return;
    }

    setShowLogout(false);
    setLocalError(null);

    settings.clearLogoutError();
  }

  async function handleLogout(): Promise<void> {
    if (
      controlsDisabled ||
      lockRef.current
    ) {
      return;
    }

    lockRef.current = true;

    setSubmitting(true);
    setLocalError(null);

    try {
      await settings.logout();

      const current = useAuthStore.getState();

      if (
        selectAuthStatus(current) !==
        "unauthenticated"
      ) {
        throw new Error(
          "Unable to complete sign out. Please try again.",
        );
      }

      setShowLogout(false);

      if (current.error) {
        toast.warning(current.error);
      } else {
        toast.success(
          "Signed out successfully.",
        );
      }
    } catch (error: unknown) {
      setLocalError(
        normalizeApiError(error).message,
      );
    } finally {
      lockRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <>
      <section className="min-w-0 rounded-window border border-border bg-surface p-5 shadow-soft sm:p-6">
        {/* Section header */}

        <div className="flex items-center gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-panel bg-success-soft text-success">
            <ShieldCheck size={22} />
          </div>

          <div>
            <h2 className="text-lg font-semibold text-foreground">
              Account Security
            </h2>

            <p className="mt-1 text-xs text-muted-foreground">
              Manage your authentication session.
            </p>
          </div>
        </div>

        {/* Current session */}

        <div className="mt-6 rounded-panel border border-border bg-surface-secondary p-4">
          <div className="flex items-center gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-control bg-primary-soft text-primary">
              <Monitor size={22} />
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground">
                Current Browser
              </p>

              <p className="mt-1 text-xs text-muted-foreground">
                Your current application session.
              </p>
            </div>

            <span className="rounded-full bg-success-soft px-2.5 py-1 text-xs font-medium text-success">
              {settings.isAuthenticated
                ? "Active"
                : "Inactive"}
            </span>
          </div>
        </div>

        {/* Authentication information */}

        <div className="mt-4 flex items-start gap-3 rounded-panel bg-success-soft p-4">
          <Shield
            size={20}
            className="mt-0.5 shrink-0 text-success"
          />

          <div>
            <p className="text-sm font-semibold text-success">
              Protected Account
            </p>

            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Account access requires authentication.
              Your permissions are determined by
              your registered account role.
            </p>
          </div>
        </div>

        {/* Security recommendations */}

        <div className="mt-6 space-y-3">
          <h3 className="text-sm font-semibold text-foreground">
            Security Recommendations
          </h3>

          {[
            "Use a strong and unique password.",
            "Never share your login credentials.",
            "Sign out when using a shared computer.",
            "Keep your browser and device updated.",
          ].map((recommendation) => (
            <div
              key={recommendation}
              className="flex items-start gap-2.5"
            >
              <ShieldCheck
                size={15}
                className="mt-0.5 shrink-0 text-success"
              />

              <p className="text-xs leading-relaxed text-muted-foreground">
                {recommendation}
              </p>
            </div>
          ))}
        </div>

        {/* Sign out section */}

        <div className="mt-6 border-t border-border pt-5">
          <div className="flex flex-col gap-4 rounded-panel border border-danger/20 bg-danger-soft p-4 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-semibold text-danger">
                Sign Out
              </h3>

              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                End your current authentication
                session on this browser.
              </p>
            </div>

            <button
              type="button"
              disabled={controlsDisabled}
              onClick={openLogout}
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-control bg-danger px-4 py-2 text-sm font-semibold text-white transition-smooth hover:opacity-90 disabled:opacity-50"
            >
              <LogOut size={17} />

              Sign Out
            </button>
          </div>
        </div>
      </section>

      {showLogout && (
        <LogoutDialog
          busy={busy}
          error={
            settings.logoutError ?? localError
          }
          onClose={closeLogout}
          onConfirm={() => {
            void handleLogout();
          }}
        />
      )}
    </>
  );
}

export default SecuritySettings;