
import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  Mail,
  KeyRound,
  LockKeyhole,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  Circle,
  Info,
} from "lucide-react";

import {
  Link,
  Navigate,
  useLocation,
} from "react-router-dom";

import { useForm } from "react-hook-form";

import { zodResolver } from "@hookform/resolvers/zod";

import {
  resetPasswordSchema,
  RESET_PASSWORD_DEFAULT_VALUES,
  emailSchema,
  getUtf8ByteLength,
} from "../../schemas/authSchemas";

import type {
  ResetPasswordFormValues,
} from "../../schemas/authSchemas";

import {
  useAuthStore,
  selectUser,
  selectAuthStatus,
  selectIsLoading,
} from "../../stores/authStore";

import {
  APP_ROUTES,
  getDashboardPath,
  isNavigationRole,
} from "../../config/navigation";

import { normalizeApiError } from "../../utils/apiError";

import { cn } from "../../utils/cn";

/* ==========================================
   Recovery Configuration
========================================== */

const RESEND_COOLDOWN_SECONDS = 60;

/* ==========================================
   Shared Form Styles
========================================== */

const INPUT_CLASS = cn(
  "block min-h-12 w-full min-w-0",
  "rounded-control border border-input",
  "bg-background py-3 pl-11 pr-4",
  "text-sm text-foreground",
  "placeholder:text-muted-foreground",
  "transition-smooth",
  "focus:border-primary",
  "focus:outline-none",
  "focus:ring-2 focus:ring-primary/20",
  "disabled:cursor-not-allowed",
  "disabled:opacity-60",
);

const LABEL_CLASS =
  "block text-sm font-medium text-foreground";

const ERROR_CLASS =
  "mt-1.5 text-xs font-medium text-danger";

const INVALID_INPUT_CLASS = cn(
  "border-danger",
  "focus:border-danger",
  "focus:ring-danger/20",
);

const ICON_CLASS = cn(
  "pointer-events-none absolute",
  "left-3.5 top-1/2",
  "size-5 -translate-y-1/2",
  "text-muted-foreground",
);

const PASSWORD_TOGGLE_CLASS = cn(
  "absolute right-1.5 top-1/2",
  "flex size-10 -translate-y-1/2",
  "items-center justify-center",
  "rounded-control",
  "text-muted-foreground",
  "transition-smooth",
  "hover:bg-surface-hover",
  "hover:text-foreground",
  "focus-visible:outline-none",
  "focus-visible:ring-2",
  "focus-visible:ring-ring",
  "disabled:opacity-50",
);

const PRIMARY_BUTTON_CLASS = cn(
  "flex min-h-12 w-full",
  "items-center justify-center gap-2",
  "rounded-control bg-primary",
  "px-5 py-3 text-sm font-semibold",
  "text-primary-foreground shadow-soft",
  "transition-smooth",
  "hover:bg-primary-hover",
  "focus-visible:outline-none",
  "focus-visible:ring-2",
  "focus-visible:ring-ring",
  "disabled:cursor-not-allowed",
  "disabled:opacity-60",
);

const TEXT_LINK_CLASS = cn(
  "rounded-sm text-sm font-semibold",
  "text-primary transition-smooth",
  "hover:underline",
  "focus-visible:outline-none",
  "focus-visible:ring-2",
  "focus-visible:ring-ring",
);

/* ==========================================
   Recovery Navigation State
========================================== */

interface RecoveryNavigationState {
  email: string;

  recoveryRequested: boolean;
}

function getRecoveryNavigationState(
  value: unknown,
): RecoveryNavigationState {
  if (
    typeof value !== "object" ||
    value === null
  ) {
    return {
      email: "",
      recoveryRequested: false,
    };
  }

  const state =
    value as Record<string, unknown>;

  const result =
    emailSchema.safeParse(state.email);

  return {
    email: result.success
      ? result.data
      : "",

    recoveryRequested:
      result.success &&
      state.recoveryRequested === true,
  };
}

/* ==========================================
   Cooldown Helpers
========================================== */

function getRemainingSeconds(
  deadline: number,
): number {
  return Math.max(
    0,
    Math.ceil(
      (deadline - Date.now()) / 1000,
    ),
  );
}

function formatCooldown(
  seconds: number,
): string {
  const minutes =
    Math.floor(seconds / 60);

  const remainingSeconds =
    seconds % 60;

  return `${minutes}:${String(
    remainingSeconds,
  ).padStart(2, "0")}`;
}

/* ==========================================
   Password Requirements Component
========================================== */

interface PasswordRequirementsProps {
  password: string;
}

function PasswordRequirements({
  password,
}: PasswordRequirementsProps) {
  const requirements = [
    {
      label: "At least 12 characters",

      satisfied: password.length >= 12,
    },

    {
      label: "No more than 72 characters",

      satisfied:
        password.length > 0 &&
        password.length <= 72,
    },

    {
      label: "No more than 72 UTF-8 bytes",

      satisfied:
        password.length > 0 &&
        getUtf8ByteLength(password) <= 72,
    },
  ];

  return (
    <div
      id="reset-password-requirements"
      className="
        mt-3 rounded-control
        bg-surface-secondary p-3
      "
    >
      <p
        className="
          mb-2 text-xs font-semibold
          text-foreground
        "
      >
        Password requirements
      </p>

      <ul className="space-y-1.5">
        {requirements.map((requirement) => {
          const Icon =
            requirement.satisfied
              ? CheckCircle2
              : Circle;

          return (
            <li
              key={requirement.label}
              className={cn(
                "flex items-center gap-2 text-xs",

                requirement.satisfied
                  ? "text-success"
                  : "text-muted-foreground",
              )}
            >
              <Icon
                aria-hidden="true"
                className="size-3.5 shrink-0"
              />

              <span>
                {requirement.label}

                <span className="sr-only">
                  {requirement.satisfied
                    ? " — satisfied"
                    : " — not satisfied"}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ==========================================
   Reset Password Page
========================================== */

export function ResetPasswordPage() {
  const location = useLocation();

  /* ==========================================
     Authentication Store
  ========================================== */

  const user =
    useAuthStore(selectUser);

  const authStatus =
    useAuthStore(selectAuthStatus);

  const isAuthLoading =
    useAuthStore(selectIsLoading);

  const resetPassword =
    useAuthStore(
      (state) => state.resetPassword,
    );

  const forgotPassword =
    useAuthStore(
      (state) => state.forgotPassword,
    );

  const clearAuthError =
    useAuthStore(
      (state) => state.clearError,
    );

  /* ==========================================
     Initial Recovery State
  ========================================== */

  const [recoveryState] = useState(
    () =>
      getRecoveryNavigationState(
        location.state,
      ),
  );

  /* ==========================================
     Local Page State
  ========================================== */

  const [showPassword, setShowPassword] =
    useState(false);

  const [
    showConfirmPassword,
    setShowConfirmPassword,
  ] = useState(false);

  const [submitError, setSubmitError] =
    useState<string | null>(null);

  const [recoveryMessage, setRecoveryMessage] =
    useState<string | null>(
      recoveryState.recoveryRequested
        ? "If an eligible account exists, a recovery code has been requested."
        : null,
    );

  const [isResending, setIsResending] =
    useState(false);

  const [isResetSuccessful, setIsResetSuccessful] =
    useState(false);

  const [cooldownDeadline, setCooldownDeadline] =
    useState(
      () =>
        recoveryState.recoveryRequested
          ? Date.now() +
            RESEND_COOLDOWN_SECONDS * 1000
          : 0,
    );

  const [remainingSeconds, setRemainingSeconds] =
    useState(
      () =>
        getRemainingSeconds(
          cooldownDeadline,
        ),
    );

  /*
   * Prevent simultaneous reset and resend
   * requests, including rapid button clicks.
   */

  const requestRef = useRef(false);

  /* ==========================================
     React Hook Form
  ========================================== */

  const {
    register,
    handleSubmit,
    watch,
    getValues,
    setValue,
    setError,
    clearErrors,
    reset,

    formState: {
      errors,
      isSubmitting,
    },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(
      resetPasswordSchema,
    ),

    defaultValues: {
      ...RESET_PASSWORD_DEFAULT_VALUES,

      email: recoveryState.email,
    },

    mode: "onTouched",

    reValidateMode: "onChange",

    shouldFocusError: true,
  });

  const password =
    watch("new_password");

  const confirmPassword =
    watch("confirm_password");

  const passwordsMatch =
    password.length > 0 &&
    password === confirmPassword;

  const isBusy =
    isSubmitting ||
    isResending ||
    isAuthLoading;

  /* ==========================================
     Resend Cooldown Timer
  ========================================== */

  useEffect(() => {
    function updateCooldown(): void {
      setRemainingSeconds(
        getRemainingSeconds(
          cooldownDeadline,
        ),
      );
    }

    updateCooldown();

    if (
      getRemainingSeconds(
        cooldownDeadline,
      ) === 0
    ) {
      return;
    }

    const intervalId =
      window.setInterval(
        updateCooldown,
        1000,
      );

    return () => {
      window.clearInterval(intervalId);
    };
  }, [cooldownDeadline]);

  /* ==========================================
     Start Resend Cooldown
  ========================================== */

  function startCooldown(
    seconds: number =
      RESEND_COOLDOWN_SECONDS,
  ): void {
    const safeSeconds =
      Number.isFinite(seconds)
        ? Math.max(
            RESEND_COOLDOWN_SECONDS,
            Math.ceil(seconds),
          )
        : RESEND_COOLDOWN_SECONDS;

    setCooldownDeadline(
      Date.now() + safeSeconds * 1000,
    );

    setRemainingSeconds(safeSeconds);
  }

  /* ==========================================
     Clear Previous Errors
  ========================================== */

  function clearSubmissionError(): void {
    setSubmitError(null);

    clearAuthError();
  }

  /* ==========================================
     Reset Password Submission
  ========================================== */

  async function onSubmit(
    values: ResetPasswordFormValues,
  ): Promise<void> {
    if (
      requestRef.current ||
      isAuthLoading ||
      authStatus !== "unauthenticated"
    ) {
      return;
    }

    requestRef.current = true;

    clearSubmissionError();

    setRecoveryMessage(null);

    try {
      /*
       * Send the OTP and new password
       * to the actual backend.
       *
       * confirm_password is frontend-only.
       */

      await resetPassword({
        email: values.email,

        otp: values.otp,

        new_password:
          values.new_password,
      });

      /*
       * Remove sensitive values after
       * successful password reset.
       */

      reset({
        ...RESET_PASSWORD_DEFAULT_VALUES,
      });

      setShowPassword(false);

      setShowConfirmPassword(false);

      setIsResetSuccessful(true);
    } catch (error: unknown) {
      const normalizedError =
        normalizeApiError(error);

      if (normalizedError.isCancelled) {
        return;
      }

      /* Backend Field Validation */

      for (
        const fieldError of
        normalizedError.fieldErrors
      ) {
        const field = fieldError.field;

        if (
          field === "email" ||
          field === "otp" ||
          field === "new_password"
        ) {
          setError(field, {
            type: "server",

            message:
              field === "otp"
                ? "Please check your verification code."
                : "Please check this field.",
          });
        }
      }

      /* Rate Limit Handling */

      if (normalizedError.status === 429) {
        startCooldown(
          normalizedError.retryAfter ??
            RESEND_COOLDOWN_SECONDS,
        );

        setSubmitError(
          "Too many requests. Please wait before trying again.",
        );

        return;
      }

      /* Invalid Or Expired Recovery Code */

      if (
        normalizedError.status === 400 ||
        normalizedError.status === 401 ||
        normalizedError.status === 403
      ) {
        setSubmitError(
          "The recovery request could not be verified. Check your email and verification code, or request a new code.",
        );

        return;
      }

      setSubmitError(
        "Unable to reset your password. Please check your details and try again.",
      );
    } finally {
      requestRef.current = false;
    }
  }

  /* ==========================================
     Resend Recovery Code
  ========================================== */

  async function handleResendCode(): Promise<void> {
    if (
      requestRef.current ||
      isBusy ||
      authStatus !== "unauthenticated" ||
      getRemainingSeconds(
        cooldownDeadline,
      ) > 0
    ) {
      return;
    }

    const emailResult =
      emailSchema.safeParse(
        getValues("email"),
      );

    if (!emailResult.success) {
      setError(
        "email",
        {
          type: "manual",

          message:
            "Please enter a valid email address.",
        },
        {
          shouldFocus: true,
        },
      );

      return;
    }

    requestRef.current = true;

    setIsResending(true);

    clearSubmissionError();

    setRecoveryMessage(null);

    try {
      await forgotPassword({
        email: emailResult.data,
      });

      setValue(
        "email",
        emailResult.data,
      );

      setValue("otp", "");

      clearErrors("otp");

      startCooldown();

      setRecoveryMessage(
        "If an eligible account exists, a new recovery code has been requested. Please check your inbox.",
      );
    } catch (error: unknown) {
      const normalizedError =
        normalizeApiError(error);

      if (normalizedError.isCancelled) {
        return;
      }

      /*
       * Match the generic recovery behavior
       * of the forgot password page.
       */

      if (normalizedError.status === 404) {
        clearAuthError();

        setValue("otp", "");

        clearErrors("otp");

        startCooldown();

        setRecoveryMessage(
          "If an eligible account exists, a new recovery code has been requested. Please check your inbox.",
        );

        return;
      }

      if (normalizedError.status === 429) {
        startCooldown(
          normalizedError.retryAfter ??
            RESEND_COOLDOWN_SECONDS,
        );

        setSubmitError(
          "Too many recovery requests. Please wait before requesting another code.",
        );

        return;
      }

      setSubmitError(
        "Unable to request another recovery code right now. Please try again.",
      );
    } finally {
      requestRef.current = false;

      setIsResending(false);
    }
  }

  /* ==========================================
     Authentication Initialization
  ========================================== */

  if (authStatus === "initializing") {
    return (
      <div
        role="status"
        aria-live="polite"
        className="
          flex min-h-64 flex-col
          items-center justify-center
          gap-4 text-center
        "
      >
        <LoaderCircle
          aria-hidden="true"
          className="
            size-8 animate-spin
            text-primary
            motion-reduce:animate-none
          "
        />

        <p className="text-sm text-muted-foreground">
          Checking your session...
        </p>
      </div>
    );
  }

  /* ==========================================
     Authenticated User Redirection
  ========================================== */

  if (authStatus === "authenticated") {
    if (
      !user ||
      !user.is_active ||
      !isNavigationRole(user.role)
    ) {
      return (
        <Navigate
          to={APP_ROUTES.FORBIDDEN}
          replace
        />
      );
    }

    return (
      <Navigate
        to={getDashboardPath(user.role)}
        replace
      />
    );
  }

  /* ==========================================
     Password Reset Success Screen
  ========================================== */

  if (isResetSuccessful) {
    return (
      <section
        aria-labelledby="reset-success-heading"
        className="
          w-full text-center
          animate-fade-in
          motion-reduce:animate-none
        "
      >
        <div
          className="
            mx-auto mb-6 flex size-20
            items-center justify-center
            rounded-3xl
            bg-success-soft text-success
          "
        >
          <CheckCircle2
            aria-hidden="true"
            className="size-10"
            strokeWidth={1.8}
          />
        </div>

        <h1
          id="reset-success-heading"
          className="
            text-2xl font-semibold
            tracking-tight text-foreground
            sm:text-3xl
          "
        >
          Password updated
        </h1>

        <p
          role="status"
          className="
            mt-3 text-sm leading-relaxed
            text-muted-foreground
          "
        >
          Your password has been successfully
          reset. You can now sign in using
          your new password.
        </p>

        <div
          className="
            mt-6 flex items-start gap-3
            rounded-panel border border-border
            bg-surface-secondary p-4
            text-left
          "
        >
          <ShieldCheck
            aria-hidden="true"
            className="
              mt-0.5 size-5 shrink-0
              text-success
            "
          />

          <div>
            <p className="text-sm font-semibold">
              Password reset completed
            </p>

            <p
              className="
                mt-1 text-xs leading-relaxed
                text-muted-foreground
              "
            >
              Keep your new password secure
              and do not share it with anyone.
            </p>
          </div>
        </div>

        <Link
          to={APP_ROUTES.LOGIN}
          replace
          className={cn(
            PRIMARY_BUTTON_CLASS,
            "mt-7",
          )}
        >
          Continue to sign in

          <ArrowRight
            aria-hidden="true"
            className="size-4"
          />
        </Link>
      </section>
    );
  }

  /* ==========================================
     Reset Password Interface
  ========================================== */

  return (
    <section
      aria-labelledby="reset-password-heading"
      className="w-full min-w-0"
    >
      {/* Page Heading */}

      <div className="mb-6">
        <div
          className="
            mb-5 flex size-14
            items-center justify-center
            rounded-2xl
            bg-primary-soft text-primary
          "
        >
          <KeyRound
            aria-hidden="true"
            className="size-7"
            strokeWidth={1.8}
          />
        </div>

        <h1
          id="reset-password-heading"
          className="
            text-2xl font-semibold
            tracking-tight text-foreground
            sm:text-3xl
          "
        >
          Reset your password
        </h1>

        <p
          className="
            mt-2 text-sm leading-relaxed
            text-muted-foreground
          "
        >
          Enter your email, verification code
          and a new password to recover
          your account.
        </p>
      </div>

      {/* Recovery Information */}

      {recoveryMessage && (
        <div
          role="status"
          className="
            mb-5 flex items-start gap-3
            rounded-control
            bg-info-soft p-3 text-info
          "
        >
          <Mail
            aria-hidden="true"
            className="mt-0.5 size-5 shrink-0"
          />

          <p className="text-xs leading-relaxed">
            {recoveryMessage}
          </p>
        </div>
      )}

      {/* Reset Error */}

      {submitError && (
        <div
          role="alert"
          className="
            mb-5 flex items-start gap-3
            rounded-control
            border border-danger/20
            bg-danger-soft p-3 text-danger
          "
        >
          <AlertCircle
            aria-hidden="true"
            className="mt-0.5 size-5 shrink-0"
          />

          <div className="min-w-0">
            <p className="text-sm font-semibold">
              Unable to complete request
            </p>

            <p
              className="
                mt-1 break-words text-xs
                leading-relaxed
              "
            >
              {submitError}
            </p>
          </div>
        </div>
      )}

      {/* =====================================
          Reset Password Form
      ===================================== */}

      <form
        noValidate
        aria-busy={isBusy}
        onSubmit={handleSubmit(onSubmit)}
        className="space-y-5"
      >
        {/* Email Address */}

        <div>
          <label
            htmlFor="reset-email"
            className={LABEL_CLASS}
          >
            Email address
          </label>

          <div className="relative mt-2">
            <Mail
              aria-hidden="true"
              className={ICON_CLASS}
            />

            <input
              {...register("email", {
                onChange: () => {
                  clearSubmissionError();

                  setRecoveryMessage(null);

                  setValue("otp", "");

                  clearErrors("otp");
                },
              })}
              id="reset-email"
              type="email"
              autoComplete="email"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="Enter your email"
              maxLength={255}
              disabled={isBusy}
              aria-required="true"
              aria-invalid={
                Boolean(errors.email)
              }
              aria-describedby={
                errors.email
                  ? "reset-email-error"
                  : undefined
              }
              className={cn(
                INPUT_CLASS,

                errors.email &&
                  INVALID_INPUT_CLASS,
              )}
            />
          </div>

          {errors.email && (
            <p
              id="reset-email-error"
              role="alert"
              className={ERROR_CLASS}
            >
              {errors.email.message}
            </p>
          )}
        </div>

        {/* =====================================
            OTP Verification Code
        ===================================== */}

        <div>
          <label
            htmlFor="reset-otp"
            className={LABEL_CLASS}
          >
            Verification code
          </label>

          <div className="relative mt-2">
            <ShieldCheck
              aria-hidden="true"
              className={ICON_CLASS}
            />

            <input
              {...register("otp", {
                onChange: (event) => {
                  clearSubmissionError();

                  const digits =
                    event.target.value
                      .replace(/[^0-9]/g, "")
                      .slice(0, 8);

                  setValue(
                    "otp",
                    digits,
                    {
                      shouldDirty: true,

                      shouldValidate:
                        Boolean(errors.otp),
                    },
                  );
                },
              })}
              id="reset-otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{8}"
              placeholder="00000000"
              maxLength={8}
              disabled={isBusy}
              aria-required="true"
              aria-invalid={
                Boolean(errors.otp)
              }
              aria-describedby={
                errors.otp
                  ? "reset-otp-error reset-otp-help"
                  : "reset-otp-help"
              }
              className={cn(
                INPUT_CLASS,

                "font-mono text-lg",
                "tracking-[0.2em]",

                errors.otp &&
                  INVALID_INPUT_CLASS,
              )}
            />
          </div>

          {errors.otp && (
            <p
              id="reset-otp-error"
              role="alert"
              className={ERROR_CLASS}
            >
              {errors.otp.message}
            </p>
          )}

          <p
            id="reset-otp-help"
            className="
              mt-2 text-xs leading-relaxed
              text-muted-foreground
            "
          >
            Enter the 8-digit code sent
            to your email address.
          </p>

          {/* Resend Recovery Code */}

          <div
            className="
              mt-3 flex flex-wrap
              items-center justify-between
              gap-2
            "
          >
            <span className="text-xs text-muted-foreground">
              Didn't receive the code?
            </span>

            <button
              type="button"
              disabled={
                isBusy ||
                remainingSeconds > 0
              }
              onClick={() => {
                void handleResendCode();
              }}
              className="
                inline-flex items-center
                gap-1.5 rounded-sm
                text-xs font-semibold
                text-primary transition-smooth
                hover:underline
                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-ring
                disabled:cursor-not-allowed
                disabled:opacity-50
              "
            >
              {isResending ? (
                <>
                  <LoaderCircle
                    aria-hidden="true"
                    className="
                      size-3.5 animate-spin
                      motion-reduce:animate-none
                    "
                  />

                  Sending...
                </>
              ) : remainingSeconds > 0 ? (
                <>
                  <RefreshCw
                    aria-hidden="true"
                    className="size-3.5"
                  />

                  Resend in{" "}
                  {formatCooldown(
                    remainingSeconds,
                  )}
                </>
              ) : (
                <>
                  <RefreshCw
                    aria-hidden="true"
                    className="size-3.5"
                  />

                  Resend code
                </>
              )}
            </button>
          </div>
        </div>

        {/* =====================================
            New Password
        ===================================== */}

        <div>
          <label
            htmlFor="reset-new-password"
            className={LABEL_CLASS}
          >
            New password
          </label>

          <div className="relative mt-2">
            <LockKeyhole
              aria-hidden="true"
              className={ICON_CLASS}
            />

            <input
              {...register("new_password", {
                onChange:
                  clearSubmissionError,
              })}
              id="reset-new-password"
              type={
                showPassword
                  ? "text"
                  : "password"
              }
              autoComplete="new-password"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="Create a new password"
              disabled={isBusy}
              aria-required="true"
              aria-invalid={
                Boolean(errors.new_password)
              }
              aria-describedby={
                errors.new_password
                  ? "reset-new-password-error reset-password-requirements"
                  : "reset-password-requirements"
              }
              className={cn(
                INPUT_CLASS,

                "pr-12",

                errors.new_password &&
                  INVALID_INPUT_CLASS,
              )}
            />

            <button
              type="button"
              aria-label={
                showPassword
                  ? "Hide password"
                  : "Show password"
              }
              aria-controls="reset-new-password"
              disabled={isBusy}
              onClick={() => {
                setShowPassword(
                  (previous) => !previous,
                );
              }}
              className={PASSWORD_TOGGLE_CLASS}
            >
              {showPassword ? (
                <EyeOff
                  aria-hidden="true"
                  className="size-5"
                />
              ) : (
                <Eye
                  aria-hidden="true"
                  className="size-5"
                />
              )}
            </button>
          </div>

          {errors.new_password && (
            <p
              id="reset-new-password-error"
              role="alert"
              className={ERROR_CLASS}
            >
              {errors.new_password.message}
            </p>
          )}

          <PasswordRequirements
            password={password}
          />
        </div>

        {/* =====================================
            Confirm New Password
        ===================================== */}

        <div>
          <label
            htmlFor="reset-confirm-password"
            className={LABEL_CLASS}
          >
            Confirm new password
          </label>

          <div className="relative mt-2">
            <LockKeyhole
              aria-hidden="true"
              className={ICON_CLASS}
            />

            <input
              {...register("confirm_password", {
                onChange:
                  clearSubmissionError,
              })}
              id="reset-confirm-password"
              type={
                showConfirmPassword
                  ? "text"
                  : "password"
              }
              autoComplete="new-password"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="Confirm your new password"
              disabled={isBusy}
              aria-required="true"
              aria-invalid={
                Boolean(errors.confirm_password)
              }
              aria-describedby={
                errors.confirm_password
                  ? "reset-confirm-password-error"
                  : passwordsMatch
                    ? "reset-password-match"
                    : undefined
              }
              className={cn(
                INPUT_CLASS,

                "pr-12",

                errors.confirm_password &&
                  INVALID_INPUT_CLASS,
              )}
            />

            <button
              type="button"
              aria-label={
                showConfirmPassword
                  ? "Hide confirmation password"
                  : "Show confirmation password"
              }
              aria-controls="reset-confirm-password"
              disabled={isBusy}
              onClick={() => {
                setShowConfirmPassword(
                  (previous) => !previous,
                );
              }}
              className={PASSWORD_TOGGLE_CLASS}
            >
              {showConfirmPassword ? (
                <EyeOff
                  aria-hidden="true"
                  className="size-5"
                />
              ) : (
                <Eye
                  aria-hidden="true"
                  className="size-5"
                />
              )}
            </button>
          </div>

          {errors.confirm_password ? (
            <p
              id="reset-confirm-password-error"
              role="alert"
              className={ERROR_CLASS}
            >
              {errors.confirm_password.message}
            </p>
          ) : (
            passwordsMatch && (
              <p
                id="reset-password-match"
                className="
                  mt-2 flex items-center gap-1.5
                  text-xs font-medium text-success
                "
              >
                <CheckCircle2
                  aria-hidden="true"
                  className="size-3.5"
                />

                Passwords match
              </p>
            )
          )}
        </div>

        {/* Security Information */}

        <div
          className="
            flex items-start gap-2
            rounded-control
            bg-surface-secondary p-3
            text-muted-foreground
          "
        >
          <Info
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0"
          />

          <p className="text-xs leading-relaxed">
            Verification codes are temporary.
            If your code has expired, request
            a new recovery code.
          </p>
        </div>

        {/* =====================================
            Reset Password Submit Button
        ===================================== */}

        <button
          type="submit"
          disabled={isBusy}
          className={PRIMARY_BUTTON_CLASS}
        >
          {isSubmitting ||
          (isAuthLoading && !isResending) ? (
            <>
              <LoaderCircle
                aria-hidden="true"
                className="
                  size-5 animate-spin
                  motion-reduce:animate-none
                "
              />

              Resetting password...
            </>
          ) : (
            <>
              Reset password

              <ArrowRight
                aria-hidden="true"
                className="size-4"
              />
            </>
          )}
        </button>
      </form>

      {/* =====================================
          Authentication Navigation
      ===================================== */}

      <div
        className="
          mt-7 flex flex-col
          items-center gap-4
          border-t border-border pt-6
          text-center
        "
      >
        <Link
          to={APP_ROUTES.FORGOT_PASSWORD}
          className={cn(
            TEXT_LINK_CLASS,
            "inline-flex items-center gap-2",
          )}
        >
          <ArrowLeft
            aria-hidden="true"
            className="size-4"
          />

          Request a recovery code
        </Link>

        <Link
          to={APP_ROUTES.LOGIN}
          className={TEXT_LINK_CLASS}
        >
          Back to sign in
        </Link>
      </div>

      {/* Authentication Information */}

      <div
        className="
          mt-6 flex items-center
          justify-center gap-2
          text-muted-foreground
        "
      >
        <ShieldCheck
          aria-hidden="true"
          className="size-4 shrink-0"
          strokeWidth={1.8}
        />

        <p className="text-xs">
          Secure password recovery
        </p>
      </div>
    </section>
  );
}

/* ==========================================
   Default Export
========================================== */

export default ResetPasswordPage;