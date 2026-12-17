
import {
  useRef,
  useState,
} from "react";

import {
  Mail,
  KeyRound,
  ArrowLeft,
  ArrowRight,
  AlertCircle,
  LoaderCircle,
  ShieldCheck,
  Info,
} from "lucide-react";

import {
  Link,
  Navigate,
  useNavigate,
} from "react-router-dom";

import { useForm } from "react-hook-form";

import { zodResolver } from "@hookform/resolvers/zod";

import {
  forgotPasswordSchema,
  FORGOT_PASSWORD_DEFAULT_VALUES,
} from "../../schemas/authSchemas";

import type {
  ForgotPasswordFormValues,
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

const PRIMARY_BUTTON_CLASS = cn(
  "flex min-h-12 w-full",
  "items-center justify-center gap-2",
  "rounded-control bg-primary",
  "px-5 py-3 text-sm font-semibold",
  "text-primary-foreground shadow-soft",
  "transition-smooth",
  "hover:bg-primary-hover",
  "active:scale-[0.99]",
  "focus-visible:outline-none",
  "focus-visible:ring-2",
  "focus-visible:ring-ring",
  "disabled:cursor-not-allowed",
  "disabled:opacity-60",
  "motion-reduce:transform-none",
);

/* ==========================================
   Forgot Password Page
========================================== */

export function ForgotPasswordPage() {
  const navigate = useNavigate();

  /* ==========================================
     Authentication Store
  ========================================== */

  const user =
    useAuthStore(selectUser);

  const authStatus =
    useAuthStore(selectAuthStatus);

  const isAuthLoading =
    useAuthStore(selectIsLoading);

  const forgotPassword =
    useAuthStore(
      (state) => state.forgotPassword,
    );

  const clearAuthError =
    useAuthStore(
      (state) => state.clearError,
    );

  /* ==========================================
     Local State
  ========================================== */

  const [submitError, setSubmitError] =
    useState<string | null>(null);

  const submissionRef =
    useRef(false);

  /* ==========================================
     React Hook Form
  ========================================== */

  const {
    register,
    handleSubmit,
    setError,

    formState: {
      errors,
      isSubmitting,
    },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(
      forgotPasswordSchema,
    ),

    defaultValues:
      FORGOT_PASSWORD_DEFAULT_VALUES,

    mode: "onTouched",

    reValidateMode: "onChange",

    shouldFocusError: true,
  });

  const isBusy =
    isSubmitting || isAuthLoading;

  /* ==========================================
     Clear Previous Errors
  ========================================== */

  function clearSubmissionError(): void {
    setSubmitError(null);

    clearAuthError();
  }

  /* ==========================================
     Forgot Password Submission
  ========================================== */

  async function onSubmit(
    values: ForgotPasswordFormValues,
  ): Promise<void> {
    if (
      submissionRef.current ||
      isAuthLoading ||
      authStatus !== "unauthenticated"
    ) {
      return;
    }

    submissionRef.current = true;

    clearSubmissionError();

    try {
      /*
       * Send the password recovery request
       * through the existing authentication
       * store and actual backend API.
       */

      await forgotPassword({
        email: values.email,
      });

      /*
       * Continue to the reset password page.
       *
       * Only the email address is passed
       * through React Router navigation state.
       *
       * No password or OTP is stored here.
       */

      navigate(
        APP_ROUTES.RESET_PASSWORD,
        {
          state: {
            email: values.email,

            recoveryRequested: true,
          },
        },
      );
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
        if (fieldError.field === "email") {
          setError("email", {
            type: "server",

            message:
              "Please check your email address.",
          });
        }
      }

      /*
       * Avoid exposing whether an email
       * address belongs to an existing account.
       */

      if (normalizedError.status === 404) {
        clearAuthError();

        navigate(
          APP_ROUTES.RESET_PASSWORD,
          {
            state: {
              email: values.email,

              recoveryRequested: true,
            },
          },
        );

        return;
      }

      if (normalizedError.status === 429) {
        setSubmitError(
          "Too many recovery requests. Please wait before trying again.",
        );

        return;
      }

      /* Safe Recovery Error */

      setSubmitError(
        "Unable to process your password recovery request right now. Please try again.",
      );
    } finally {
      submissionRef.current = false;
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
     Forgot Password Interface
  ========================================== */

  return (
    <section
      aria-labelledby="forgot-password-heading"
      className="w-full min-w-0"
    >
      {/* =====================================
          Page Heading
      ===================================== */}

      <div className="mb-7">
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
          id="forgot-password-heading"
          className="
            text-2xl font-semibold
            tracking-tight text-foreground
            sm:text-3xl
          "
        >
          Forgot password?
        </h1>

        <p
          className="
            mt-2 text-sm leading-relaxed
            text-muted-foreground
          "
        >
          Enter your registered email address
          to receive a password recovery code.
        </p>
      </div>

      {/* =====================================
          Recovery Error
      ===================================== */}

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
            className="
              mt-0.5 size-5 shrink-0
            "
          />

          <div className="min-w-0">
            <p className="text-sm font-semibold">
              Unable to send recovery code
            </p>

            <p
              className="
                mt-1 break-words
                text-xs leading-relaxed
              "
            >
              {submitError}
            </p>
          </div>
        </div>
      )}

      {/* =====================================
          Password Recovery Form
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
            htmlFor="forgot-password-email"
            className="
              block text-sm font-medium
              text-foreground
            "
          >
            Email address
          </label>

          <div className="relative mt-2">
            <Mail
              aria-hidden="true"
              className="
                pointer-events-none
                absolute left-3.5 top-1/2
                size-5 -translate-y-1/2
                text-muted-foreground
              "
              strokeWidth={1.8}
            />

            <input
              {...register("email", {
                onChange:
                  clearSubmissionError,
              })}
              id="forgot-password-email"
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
                  ? "forgot-password-email-error forgot-password-info"
                  : "forgot-password-info"
              }
              className={cn(
                INPUT_CLASS,

                errors.email && [
                  "border-danger",
                  "focus:border-danger",
                  "focus:ring-danger/20",
                ],
              )}
            />
          </div>

          {errors.email && (
            <p
              id="forgot-password-email-error"
              role="alert"
              className="
                mt-1.5 text-xs
                font-medium text-danger
              "
            >
              {errors.email.message}
            </p>
          )}
        </div>

        {/* Recovery Information */}

        <div
          id="forgot-password-info"
          className="
            flex items-start gap-3
            rounded-control
            bg-info-soft p-3 text-info
          "
        >
          <Info
            aria-hidden="true"
            className="
              mt-0.5 size-4 shrink-0
            "
          />

          <p className="text-xs leading-relaxed">
            If an eligible account exists
            for this email address, you will
            receive an 8-digit verification
            code to reset your password.
          </p>
        </div>

        {/* Submit Button */}

        <button
          type="submit"
          disabled={isBusy}
          className={PRIMARY_BUTTON_CLASS}
        >
          {isBusy ? (
            <>
              <LoaderCircle
                aria-hidden="true"
                className="
                  size-5 animate-spin
                  motion-reduce:animate-none
                "
              />

              Sending recovery request...
            </>
          ) : (
            <>
              Send recovery code

              <ArrowRight
                aria-hidden="true"
                className="size-4"
                strokeWidth={2}
              />
            </>
          )}
        </button>
      </form>

      {/* =====================================
          Login Navigation
      ===================================== */}

      <div
        className="
          mt-7 border-t border-border
          pt-6 text-center
        "
      >
        <Link
          to={APP_ROUTES.LOGIN}
          className="
            inline-flex items-center
            justify-center gap-2
            rounded-sm text-sm
            font-semibold text-primary
            transition-smooth
            hover:underline
            focus-visible:outline-none
            focus-visible:ring-2
            focus-visible:ring-ring
          "
        >
          <ArrowLeft
            aria-hidden="true"
            className="size-4"
            strokeWidth={2}
          />

          Back to sign in
        </Link>
      </div>

      {/* =====================================
          Authentication Information
      ===================================== */}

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

export default ForgotPasswordPage;