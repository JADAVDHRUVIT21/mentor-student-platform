
import {
  useRef,
  useState,
} from "react";

import {
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
  ArrowRight,
  AlertCircle,
  LoaderCircle,
  ShieldCheck,
} from "lucide-react";

import {
  Link,
  Navigate,
} from "react-router-dom";

import { useForm } from "react-hook-form";

import { zodResolver } from "@hookform/resolvers/zod";

import {
  loginSchema,
  LOGIN_DEFAULT_VALUES,
} from "../../schemas/authSchemas";

import type {
  LoginFormValues,
} from "../../schemas/authSchemas";

import {
  useAuthStore,
  selectUser,
  selectAuthStatus,
  selectIsLoading,
  selectAuthError,
} from "../../stores/authStore";

import {
  APP_ROUTES,
  getDashboardPath,
  isNavigationRole,
} from "../../config/navigation";

import { normalizeApiError } from "../../utils/apiError";

import { cn } from "../../utils/cn";

/* ==========================================
   Shared Input Styles
========================================== */

const INPUT_CLASS = cn(
  "block min-h-12 w-full min-w-0",
  "rounded-control",
  "border border-input",
  "bg-background",
  "py-3 pl-11 pr-4",
  "text-sm text-foreground",
  "placeholder:text-muted-foreground",
  "transition-smooth",
  "focus:border-primary",
  "focus:outline-none",
  "focus:ring-2 focus:ring-primary/20",
  "disabled:cursor-not-allowed",
  "disabled:opacity-60",
);

const LABEL_CLASS = cn(
  "block text-sm font-medium",
  "text-foreground",
);

const FIELD_ERROR_CLASS = cn(
  "mt-1.5 text-xs",
  "font-medium text-danger",
);

/* ==========================================
   Login Page
========================================== */

export function LoginPage() {
  /* ==========================================
     Authentication Store
  ========================================== */

  const user =
    useAuthStore(selectUser);

  const authStatus =
    useAuthStore(selectAuthStatus);

  const isAuthLoading =
    useAuthStore(selectIsLoading);

  const authError =
    useAuthStore(selectAuthError);

  const login =
    useAuthStore(
      (state) => state.login,
    );

  const clearError =
    useAuthStore(
      (state) => state.clearError,
    );

  /* ==========================================
     Local Page State
  ========================================== */

  const [showPassword, setShowPassword] =
    useState(false);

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
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),

    defaultValues: LOGIN_DEFAULT_VALUES,

    mode: "onTouched",

    reValidateMode: "onChange",

    shouldFocusError: true,
  });

  const isBusy =
    isSubmitting || isAuthLoading;

  const displayedError =
    submitError ?? authError;

  /* ==========================================
     Clear Previous Authentication Errors
  ========================================== */

  function clearSubmissionError(): void {
    setSubmitError(null);

    clearError();
  }

  /* ==========================================
     Login Submission
  ========================================== */

  async function onSubmit(
    values: LoginFormValues,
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
      /* Send Actual Backend Request */

      await login({
        email: values.email,

        password: values.password,
      });

      /*
       * Successful authentication updates
       * the Zustand authentication store.
       *
       * Dashboard redirection is handled
       * by the authenticated render below.
       */
    } catch (error: unknown) {
      const normalizedError =
        normalizeApiError(error);

      if (normalizedError.isCancelled) {
        return;
      }

      /* Backend Field Validation Errors */

      for (
        const fieldError of
        normalizedError.fieldErrors
      ) {
        const field = fieldError.field;

        if (
          field === "email" ||
          field === "password"
        ) {
          setError(field, {
            type: "server",

            message:
              field === "email"
                ? "Please check your email address."
                : "Please check your password.",
          });
        }
      }

      /* Safe Authentication Error */

      const currentAuthError =
        useAuthStore.getState().error;

      setSubmitError(
        currentAuthError ??
          normalizedError.message,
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
     Render Login Page
  ========================================== */

  return (
    <section
      aria-labelledby="login-heading"
      className="w-full min-w-0"
    >
      {/* =====================================
          Login Page Heading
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
          <LockKeyhole
            aria-hidden="true"
            className="size-7"
            strokeWidth={1.8}
          />
        </div>

        <h1
          id="login-heading"
          className="
            text-2xl font-semibold
            tracking-tight text-foreground
            sm:text-3xl
          "
        >
          Welcome back
        </h1>

        <p
          className="
            mt-2 text-sm
            leading-relaxed
            text-muted-foreground
          "
        >
          Sign in to your account to continue
          your learning journey.
        </p>
      </div>

      {/* =====================================
          Authentication Error
      ===================================== */}

      {displayedError && (
        <div
          role="alert"
          className="
            mb-5 flex items-start gap-3
            rounded-control
            border border-danger/20
            bg-danger-soft p-3
            text-danger
          "
        >
          <AlertCircle
            aria-hidden="true"
            className="mt-0.5 size-5 shrink-0"
          />

          <div className="min-w-0">
            <p className="text-sm font-semibold">
              Unable to sign in
            </p>

            <p className="mt-1 break-words text-xs leading-relaxed">
              {displayedError}
            </p>
          </div>
        </div>
      )}

      {/* =====================================
          Login Form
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
            htmlFor="login-email"
            className={LABEL_CLASS}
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
              id="login-email"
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
                  ? "login-email-error"
                  : undefined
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
              id="login-email-error"
              role="alert"
              className={FIELD_ERROR_CLASS}
            >
              {errors.email.message}
            </p>
          )}
        </div>

        {/* Password */}

        <div>
          <div className="flex items-center justify-between gap-3">
            <label
              htmlFor="login-password"
              className={LABEL_CLASS}
            >
              Password
            </label>

            <Link
              to={APP_ROUTES.FORGOT_PASSWORD}
              className="
                rounded-sm text-xs
                font-medium text-primary
                transition-smooth
                hover:underline
                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-ring
              "
            >
              Forgot password?
            </Link>
          </div>

          <div className="relative mt-2">
            <LockKeyhole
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
              {...register("password", {
                onChange:
                  clearSubmissionError,
              })}
              id="login-password"
              type={
                showPassword
                  ? "text"
                  : "password"
              }
              autoComplete="current-password"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="Enter your password"
              disabled={isBusy}
              aria-required="true"
              aria-invalid={
                Boolean(errors.password)
              }
              aria-describedby={
                errors.password
                  ? "login-password-error"
                  : undefined
              }
              className={cn(
                INPUT_CLASS,

                "pr-12",

                errors.password && [
                  "border-danger",
                  "focus:border-danger",
                  "focus:ring-danger/20",
                ],
              )}
            />

            {/* Password Visibility Toggle */}

            <button
              type="button"
              aria-label={
                showPassword
                  ? "Hide password"
                  : "Show password"
              }
              aria-controls="login-password"
              disabled={isBusy}
              onClick={() => {
                setShowPassword(
                  (previous) => !previous,
                );
              }}
              className="
                absolute right-1.5 top-1/2
                flex size-10
                -translate-y-1/2
                items-center justify-center
                rounded-control
                text-muted-foreground
                transition-smooth
                hover:bg-surface-hover
                hover:text-foreground
                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-ring
                disabled:opacity-50
              "
            >
              {showPassword ? (
                <EyeOff
                  aria-hidden="true"
                  className="size-5"
                  strokeWidth={1.8}
                />
              ) : (
                <Eye
                  aria-hidden="true"
                  className="size-5"
                  strokeWidth={1.8}
                />
              )}
            </button>
          </div>

          {errors.password && (
            <p
              id="login-password-error"
              role="alert"
              className={FIELD_ERROR_CLASS}
            >
              {errors.password.message}
            </p>
          )}
        </div>

        {/* Login Submit Button */}

        <button
          type="submit"
          disabled={isBusy}
          className="
            flex min-h-12 w-full
            items-center justify-center
            gap-2 rounded-control
            bg-primary px-5 py-3
            text-sm font-semibold
            text-primary-foreground
            shadow-soft
            transition-smooth
            hover:bg-primary-hover
            active:scale-[0.99]
            focus-visible:outline-none
            focus-visible:ring-2
            focus-visible:ring-ring
            focus-visible:ring-offset-2
            focus-visible:ring-offset-surface
            disabled:cursor-not-allowed
            disabled:opacity-60
            motion-reduce:transform-none
          "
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

              Signing in...
            </>
          ) : (
            <>
              Sign in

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
          Registration Navigation
      ===================================== */}

      <div
        className="
          mt-7 border-t
          border-border pt-6
          text-center
        "
      >
        <p className="text-sm text-muted-foreground">
          Don't have an account?{" "}

          <Link
            to={APP_ROUTES.REGISTER}
            className="
              rounded-sm font-semibold
              text-primary
              transition-smooth
              hover:underline
              focus-visible:outline-none
              focus-visible:ring-2
              focus-visible:ring-ring
            "
          >
            Create an account
          </Link>
        </p>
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
          Authentication powered by Supabase
        </p>
      </div>
    </section>
  );
}

/* ==========================================
   Default Export
========================================== */

export default LoginPage;