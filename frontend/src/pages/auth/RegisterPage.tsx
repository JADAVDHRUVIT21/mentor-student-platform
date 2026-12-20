import {
  useRef,
  useState,
} from "react";

import {
  UserRound,
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
  GraduationCap,
  Users,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  LoaderCircle,
  Circle,
  UserPlus,
} from "lucide-react";

import {
  Link,
  Navigate,
} from "react-router-dom";

import { useForm } from "react-hook-form";

import { zodResolver } from "@hookform/resolvers/zod";

import {
  registerSchema,
  REGISTER_DEFAULT_VALUES,
  getUtf8ByteLength,
} from "../../schemas/authSchemas";

import type {
  RegisterFormValues,
} from "../../schemas/authSchemas";

import type {
  RegisterResponse,
} from "../../types/auth";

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

import {
  EmailConfirmation,
} from "../../components/auth/EmailConfirmation";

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

/* ==========================================
   Registration Role Options
========================================== */

const ROLE_OPTIONS = [
  {
    value: "student",

    label: "Student",

    description: "Learn from experienced mentors.",

    icon: GraduationCap,
  },

  {
    value: "mentor",

    label: "Mentor",

    description: "Guide and support students.",

    icon: Users,
  },
] as const;

/* ==========================================
   Password Requirements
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
      id="register-password-requirements"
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
   Registration Page
========================================== */

export function RegisterPage() {
  const user =
    useAuthStore(selectUser);

  const authStatus =
    useAuthStore(selectAuthStatus);

  const isAuthLoading =
    useAuthStore(selectIsLoading);

  const registerAccount =
    useAuthStore(
      (state) => state.register,
    );

  const loginAccount =
    useAuthStore(
      (state) => state.login,
    );

  const clearAuthError =
    useAuthStore(
      (state) => state.clearError,
    );

  /* ==========================================
     Local State
  ========================================== */

  const [showPassword, setShowPassword] =
    useState(false);

  const [
    showConfirmPassword,
    setShowConfirmPassword,
  ] = useState(false);

  const [submitError, setSubmitError] =
    useState<string | null>(null);

  const [
    automaticLoginFailed,
    setAutomaticLoginFailed,
  ] = useState(false);

  const [
    registrationResult,
    setRegistrationResult,
  ] = useState<RegisterResponse | null>(
    null,
  );

  const submissionRef =
    useRef(false);

  /* ==========================================
     React Hook Form
  ========================================== */

  const {
    register,
    handleSubmit,
    watch,
    reset,
    setError,

    formState: {
      errors,
      isSubmitting,
    },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),

    defaultValues: REGISTER_DEFAULT_VALUES,

    mode: "onTouched",

    reValidateMode: "onChange",

    shouldFocusError: true,
  });

  const selectedRole = watch("role");

  const password = watch("password");

  const confirmPassword =
    watch("confirm_password");

  const isBusy =
    isSubmitting || isAuthLoading;

  const passwordsMatch =
    password.length > 0 &&
    password === confirmPassword;

  /* ==========================================
     Clear Previous Errors
  ========================================== */

  function clearSubmissionError(): void {
    setSubmitError(null);

    clearAuthError();
  }

  /* ==========================================
     Registration Submission
  ========================================== */

  async function onSubmit(
    values: RegisterFormValues,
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
       * Send only the fields required by
       * the actual backend registration API.
       *
       * confirm_password remains frontend-only.
       */

      const response =
        await registerAccount({
          full_name: values.full_name,

          email: values.email,

          password: values.password,

          role: values.role,
        });

      if (response.email_confirmation_required) {
        setRegistrationResult(response);
      } else {
        try {
          await loginAccount({
            email: values.email,
            password: values.password,
          });
        } catch {
          setAutomaticLoginFailed(true);
          setRegistrationResult(response);
        }
      }

      /*
       * Remove credentials from the form
       * after successful registration.
       */

      reset({
        ...REGISTER_DEFAULT_VALUES,
      });

      setShowPassword(false);

      setShowConfirmPassword(false);
    } catch (error: unknown) {
      const normalizedError =
        normalizeApiError(error);

      if (normalizedError.isCancelled) {
        return;
      }

      if (normalizedError.status === 409) {
        setSubmitError(
          "An account with this email already exists in your development project. Use a different email or remove the old test account in Supabase.",
        );
        return;
      }

      if (
        normalizedError.status === 422 &&
        normalizedError.fieldErrors.length === 0
      ) {
        setSubmitError(
          "Supabase rejected these account details. If this email was used before, use a fresh email or remove its old test account; otherwise try a stronger password.",
        );
        return;
      }

      /* Backend Field Validation */

      for (
        const fieldError of
        normalizedError.fieldErrors
      ) {
        const field = fieldError.field;

        if (
          field === "full_name" ||
          field === "email" ||
          field === "password" ||
          field === "role"
        ) {
          setError(field, {
            type: "server",

            message:
              "Please check this field.",
          });
        }
      }

      /* Safe Registration Error */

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
     Registration Success
  ========================================== */

  if (registrationResult) {
    return (
      <EmailConfirmation
        email={registrationResult.email}
        confirmationRequired={
          registrationResult.email_confirmation_required
        }
        automaticLoginFailed={automaticLoginFailed}
      />
    );
  }

  /* ==========================================
     Registration Interface
  ========================================== */

  return (
    <section
      aria-labelledby="register-heading"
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
          <UserPlus
            aria-hidden="true"
            className="size-7"
            strokeWidth={1.8}
          />
        </div>

        <h1
          id="register-heading"
          className="
            text-2xl font-semibold
            tracking-tight text-foreground
            sm:text-3xl
          "
        >
          Create your account
        </h1>

        <p
          className="
            mt-2 text-sm leading-relaxed
            text-muted-foreground
          "
        >
          Join our learning community as
          a mentor or student.
        </p>
      </div>

      {/* Registration Error */}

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
              Unable to create account
            </p>

            <p className="mt-1 break-words text-xs">
              {submitError}
            </p>
          </div>
        </div>
      )}

      {/* Registration Form */}

      <form
        noValidate
        aria-busy={isBusy}
        onSubmit={handleSubmit(onSubmit)}
        className="space-y-5"
      >
        {/* =====================================
            Role Selection
        ===================================== */}

        <fieldset
          disabled={isBusy}
          aria-describedby={
            errors.role
              ? "register-role-error"
              : undefined
          }
        >
          <legend className={LABEL_CLASS}>
            I want to join as
          </legend>

          <div className="mt-2 grid grid-cols-2 gap-3">
            {ROLE_OPTIONS.map((option) => {
              const Icon = option.icon;

              const selected =
                selectedRole === option.value;

              return (
                <label
                  key={option.value}
                  className="relative min-w-0"
                >
                  <input
                    {...register("role", {
                      onChange:
                        clearSubmissionError,
                    })}
                    type="radio"
                    value={option.value}
                    className="peer sr-only"
                  />

                  <span
                    className={cn(
                      "flex h-full min-w-0",
                      "cursor-pointer flex-col",
                      "rounded-panel border p-3",
                      "transition-smooth",
                      "peer-focus-visible:ring-2",
                      "peer-focus-visible:ring-ring",
                      "peer-disabled:cursor-not-allowed",
                      "peer-disabled:opacity-60",

                      selected
                        ? [
                            "border-primary",
                            "bg-primary-soft",
                          ]
                        : [
                            "border-border",
                            "bg-surface",
                            "hover:bg-surface-hover",
                          ],
                    )}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          "flex size-10",
                          "items-center justify-center",
                          "rounded-xl",

                          selected
                            ? "bg-primary text-primary-foreground"
                            : "bg-surface-secondary text-muted-foreground",
                        )}
                      >
                        <Icon
                          aria-hidden="true"
                          className="size-5"
                        />
                      </span>

                      {selected && (
                        <CheckCircle2
                          aria-hidden="true"
                          className="size-4 shrink-0 text-primary"
                        />
                      )}
                    </span>

                    <span className="mt-3 text-sm font-semibold">
                      {option.label}
                    </span>

                    <span className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      {option.description}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>

          {errors.role && (
            <p
              id="register-role-error"
              role="alert"
              className={ERROR_CLASS}
            >
              {errors.role.message}
            </p>
          )}
        </fieldset>

        {/* =====================================
            Full Name
        ===================================== */}

        <div>
          <label
            htmlFor="register-full-name"
            className={LABEL_CLASS}
          >
            Full name
          </label>

          <div className="relative mt-2">
            <UserRound
              aria-hidden="true"
              className={ICON_CLASS}
            />

            <input
              {...register("full_name", {
                onChange:
                  clearSubmissionError,
              })}
              id="register-full-name"
              type="text"
              autoComplete="name"
              placeholder="Enter your full name"
              maxLength={120}
              disabled={isBusy}
              aria-required="true"
              aria-invalid={
                Boolean(errors.full_name)
              }
              aria-describedby={
                errors.full_name
                  ? "register-name-error"
                  : undefined
              }
              className={cn(
                INPUT_CLASS,

                errors.full_name &&
                  INVALID_INPUT_CLASS,
              )}
            />
          </div>

          {errors.full_name && (
            <p
              id="register-name-error"
              role="alert"
              className={ERROR_CLASS}
            >
              {errors.full_name.message}
            </p>
          )}
        </div>

        {/* =====================================
            Email Address
        ===================================== */}

        <div>
          <label
            htmlFor="register-email"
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
                onChange:
                  clearSubmissionError,
              })}
              id="register-email"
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
                  ? "register-email-error"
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
              id="register-email-error"
              role="alert"
              className={ERROR_CLASS}
            >
              {errors.email.message}
            </p>
          )}
        </div>

        {/* =====================================
            Password
        ===================================== */}

        <div>
          <label
            htmlFor="register-password"
            className={LABEL_CLASS}
          >
            Password
          </label>

          <div className="relative mt-2">
            <LockKeyhole
              aria-hidden="true"
              className={ICON_CLASS}
            />

            <input
              {...register("password", {
                onChange:
                  clearSubmissionError,
              })}
              id="register-password"
              type={
                showPassword
                  ? "text"
                  : "password"
              }
              autoComplete="new-password"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="Create a password"
              disabled={isBusy}
              aria-required="true"
              aria-invalid={
                Boolean(errors.password)
              }
              aria-describedby={
                errors.password
                  ? "register-password-requirements register-password-error"
                  : "register-password-requirements"
              }
              className={cn(
                INPUT_CLASS,
                "pr-12",

                errors.password &&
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
              aria-controls="register-password"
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

          {errors.password && (
            <p
              id="register-password-error"
              role="alert"
              className={ERROR_CLASS}
            >
              {errors.password.message}
            </p>
          )}

          <PasswordRequirements
            password={password}
          />
        </div>

        {/* =====================================
            Confirm Password
        ===================================== */}

        <div>
          <label
            htmlFor="register-confirm-password"
            className={LABEL_CLASS}
          >
            Confirm password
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
              id="register-confirm-password"
              type={
                showConfirmPassword
                  ? "text"
                  : "password"
              }
              autoComplete="new-password"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="Confirm your password"
              disabled={isBusy}
              aria-required="true"
              aria-invalid={
                Boolean(errors.confirm_password)
              }
              aria-describedby={
                errors.confirm_password
                  ? "register-confirm-error"
                  : passwordsMatch
                    ? "register-password-match"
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
              aria-controls="register-confirm-password"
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
              id="register-confirm-error"
              role="alert"
              className={ERROR_CLASS}
            >
              {errors.confirm_password.message}
            </p>
          ) : (
            passwordsMatch && (
              <p
                id="register-password-match"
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

        {/* =====================================
            Registration Submit Button
        ===================================== */}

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

              Creating account...
            </>
          ) : (
            <>
              Create {selectedRole} account

              <ArrowRight
                aria-hidden="true"
                className="size-4"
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
        <p className="text-sm text-muted-foreground">
          Already have an account?{" "}

          <Link
            to={APP_ROUTES.LOGIN}
            className="
              rounded-sm font-semibold
              text-primary transition-smooth
              hover:underline
              focus-visible:outline-none
              focus-visible:ring-2
              focus-visible:ring-ring
            "
          >
            Sign in
          </Link>
        </p>
      </div>
    </section>
  );
}

/* ==========================================
   Default Export
========================================== */

export default RegisterPage;