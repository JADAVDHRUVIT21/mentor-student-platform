/**
 * Mentor Student Platform
 * Change Password Form
 */

import {
  useId,
  useRef,
  useState,
} from "react";

import {
  LockKeyhole,
  Eye,
  EyeOff,
  CheckCircle2,
  Circle,
  AlertCircle,
  Loader2,
  ShieldCheck,
} from "lucide-react";

import { toast } from "sonner";

import {
  createPasswordFormValues,
  validateChangePassword,
  getPasswordStrength,
  getPasswordByteLength,
  ACCOUNT_SETTINGS_CONFIG,
} from "../../hooks/useAccountSettings";

import type {
  AccountSettingsData,
  ChangePasswordFormValues,
  ChangePasswordFormErrors,
  PasswordStrengthLevel,
} from "../../hooks/useAccountSettings";

import {
  getAuthGeneration,
  isLogoutInProgress,
} from "../../stores/authStore";

import { normalizeApiError } from "../../utils/apiError";

import { cn } from "../../utils/cn";

// ============================================================
// PASSWORD INPUT
// ============================================================

interface PasswordFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
  disabled?: boolean;
  error?: string;
  placeholder?: string;
}

function PasswordField({
  label,
  value,
  onChange,
  autoComplete,
  disabled = false,
  error,
  placeholder,
}: PasswordFieldProps) {
  const id = useId();

  const [visible, setVisible] = useState(false);

  return (
    <div className="min-w-0 space-y-2">
      <label
        htmlFor={id}
        className="text-sm font-medium text-foreground"
      >
        {label}
      </label>

      <div className="relative">
        <LockKeyhole
          size={17}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground"
        />

        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          autoComplete={autoComplete}
          disabled={disabled}
          placeholder={placeholder}
          spellCheck={false}
          autoCapitalize="none"
          aria-invalid={Boolean(error)}
          aria-describedby={
            error ? `${id}-error` : undefined
          }
          onChange={(event) =>
            onChange(event.target.value)
          }
          className={cn(
            "min-h-12 w-full rounded-control border border-border bg-surface-secondary py-3 pl-11 pr-12 text-sm text-foreground outline-none transition-smooth",
            "placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-ring/20",
            "disabled:cursor-not-allowed disabled:opacity-60",
            error && "border-danger focus:border-danger",
          )}
        />

        <button
          type="button"
          disabled={disabled}
          aria-label={
            visible
              ? `Hide ${label.toLowerCase()}`
              : `Show ${label.toLowerCase()}`
          }
          aria-pressed={visible}
          onClick={() =>
            setVisible((previous) => !previous)
          }
          className="absolute right-2 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-control text-muted-foreground transition-smooth hover:bg-surface-hover hover:text-foreground disabled:opacity-50"
        >
          {visible ? (
            <EyeOff size={18} />
          ) : (
            <Eye size={18} />
          )}
        </button>
      </div>

      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="text-xs text-danger"
        >
          {error}
        </p>
      )}
    </div>
  );
}

// ============================================================
// PASSWORD STRENGTH
// ============================================================

const STRENGTH_COLORS: Record<
  PasswordStrengthLevel,
  string
> = {
  empty: "bg-muted",
  weak: "bg-danger",
  fair: "bg-warning",
  good: "bg-primary",
  strong: "bg-success",
};

function PasswordStrengthIndicator({
  password,
}: {
  password: string;
}) {
  const strength = getPasswordStrength(password);

  const requirements = [
    {
      label: "At least 12 characters",
      met: strength.requirements.minimumLength,
    },
    {
      label: "No more than 72 bytes",
      met:
        password.length > 0 &&
        strength.requirements.maximumLength,
    },
    {
      label: "Lowercase letter",
      met: strength.requirements.lowercase,
    },
    {
      label: "Uppercase letter",
      met: strength.requirements.uppercase,
    },
    {
      label: "Number",
      met: strength.requirements.number,
    },
    {
      label: "Special character",
      met: strength.requirements.specialCharacter,
    },
  ];

  return (
    <div className="space-y-4 rounded-panel border border-border bg-surface-secondary p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-foreground">
          Password Strength
        </span>

        <span
          aria-live="polite"
          className={cn(
            "text-xs font-semibold",
            strength.level === "weak" && "text-danger",
            strength.level === "fair" && "text-warning",
            strength.level === "good" && "text-primary",
            strength.level === "strong" && "text-success",
            strength.level === "empty" &&
              "text-muted-foreground",
          )}
        >
          {strength.label}
        </span>
      </div>

      <div
        role="progressbar"
        aria-label="Estimated password strength"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={strength.percentage}
        className="grid grid-cols-4 gap-1.5"
      >
        {[25, 50, 75, 100].map((value) => (
          <div
            key={value}
            className={cn(
              "h-1.5 rounded-full transition-smooth",
              strength.percentage >= value
                ? STRENGTH_COLORS[strength.level]
                : "bg-muted",
            )}
          />
        ))}
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        {requirements.map((requirement) => (
          <div
            key={requirement.label}
            className="flex items-center gap-2"
          >
            {requirement.met ? (
              <CheckCircle2
                size={15}
                className="shrink-0 text-success"
              />
            ) : (
              <Circle
                size={15}
                className="shrink-0 text-muted-foreground"
              />
            )}

            <span
              className={cn(
                "text-xs",
                requirement.met
                  ? "text-success"
                  : "text-muted-foreground",
              )}
            >
              {requirement.label}
            </span>
          </div>
        ))}
      </div>

      <p className="text-xs leading-relaxed text-muted-foreground">
        Mixed character types are recommended.
        Use a long, unique password that you do not
        use for another account.
      </p>

      <div className="border-t border-border pt-3 text-right text-xs tabular-nums text-muted-foreground">
        {getPasswordByteLength(password)} /{" "}
        {ACCOUNT_SETTINGS_CONFIG.PASSWORD_MAX_BYTES} bytes
      </div>
    </div>
  );
}

// ============================================================
// CHANGE PASSWORD FORM
// ============================================================

interface ChangePasswordFormProps {
  settings: AccountSettingsData;
  disabled?: boolean;
}

export function ChangePasswordForm({
  settings,
  disabled = false,
}: ChangePasswordFormProps) {
  const [values, setValues] =
    useState<ChangePasswordFormValues>(
      createPasswordFormValues,
    );

  const [errors, setErrors] =
    useState<ChangePasswordFormErrors>({});

  const [localError, setLocalError] =
    useState<string | null>(null);

  const [success, setSuccess] =
    useState<string | null>(null);

  const [submitting, setSubmitting] =
    useState(false);

  const [formVersion, setFormVersion] =
    useState(0);

  const lockRef = useRef(false);

  const busy =
    submitting ||
    settings.isChangingPassword;

  const controlsDisabled =
    disabled ||
    !settings.isEnabled ||
    settings.isBusy ||
    busy;

  const hasValues = Boolean(
    values.currentPassword ||
      values.newPassword ||
      values.confirmPassword,
  );

  function updateField(
    field: keyof ChangePasswordFormValues,
    value: string,
  ): void {
    setValues((previous) => ({
      ...previous,
      [field]: value,
    }));

    setErrors((previous) => ({
      ...previous,
      [field]: undefined,
      ...(field === "newPassword"
        ? { confirmPassword: undefined }
        : {}),
    }));

    setLocalError(null);
    setSuccess(null);

    settings.clearPasswordError();
  }

  function clearForm(): void {
    setValues(createPasswordFormValues());
    setErrors({});
    setLocalError(null);
    setSuccess(null);
    setFormVersion((previous) => previous + 1);

    settings.clearPasswordError();
  }

  async function handleSubmit(): Promise<void> {
    if (
      controlsDisabled ||
      lockRef.current
    ) {
      return;
    }

    const validation =
      validateChangePassword(values);

    setErrors(validation);
    setSuccess(null);
    setLocalError(null);

    if (Object.keys(validation).length > 0) {
      return;
    }

    lockRef.current = true;

    const generation = getAuthGeneration();

    setSubmitting(true);

    try {
      await settings.changePassword(values);

      if (
        getAuthGeneration() !== generation ||
        isLogoutInProgress()
      ) {
        return;
      }

      clearForm();

      setSuccess(
        "Your password has been changed successfully.",
      );

      toast.success(
        "Password changed successfully.",
      );
    } catch (error: unknown) {
      if (
        getAuthGeneration() === generation &&
        !isLogoutInProgress()
      ) {
        setLocalError(
          normalizeApiError(error).message,
        );
      }
    } finally {
      lockRef.current = false;
      setSubmitting(false);
    }
  }

  const errorMessage =
    settings.passwordError ?? localError;

  return (
    <section className="min-w-0 rounded-window border border-border bg-surface p-5 shadow-soft sm:p-6">
      {/* Section header */}

      <div className="flex items-center gap-3">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-panel bg-primary-soft text-primary">
          <LockKeyhole size={22} />
        </div>

        <div>
          <h2 className="text-lg font-semibold text-foreground">
            Change Password
          </h2>

          <p className="mt-1 text-xs text-muted-foreground">
            Update your account password securely.
          </p>
        </div>
      </div>

      {/* Password form */}

      <form
        noValidate
        className="mt-6 space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          void handleSubmit();
        }}
      >
        <PasswordField
          key={`current:${formVersion}`}
          label="Current Password"
          value={values.currentPassword}
          autoComplete="current-password"
          placeholder="Enter current password"
          disabled={controlsDisabled}
          error={errors.currentPassword}
          onChange={(value) =>
            updateField("currentPassword", value)
          }
        />

        <PasswordField
          key={`new:${formVersion}`}
          label="New Password"
          value={values.newPassword}
          autoComplete="new-password"
          placeholder="Enter new password"
          disabled={controlsDisabled}
          error={errors.newPassword}
          onChange={(value) =>
            updateField("newPassword", value)
          }
        />

        <PasswordStrengthIndicator
          password={values.newPassword}
        />

        <PasswordField
          key={`confirm:${formVersion}`}
          label="Confirm New Password"
          value={values.confirmPassword}
          autoComplete="new-password"
          placeholder="Confirm new password"
          disabled={controlsDisabled}
          error={errors.confirmPassword}
          onChange={(value) =>
            updateField("confirmPassword", value)
          }
        />

        {values.confirmPassword &&
          values.newPassword ===
            values.confirmPassword && (
            <div className="flex items-center gap-2 text-xs text-success">
              <CheckCircle2 size={16} />

              Passwords match
            </div>
          )}

        {/* Error feedback */}

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-control bg-danger-soft p-3.5 text-sm text-danger"
          >
            <AlertCircle
              size={18}
              className="mt-0.5 shrink-0"
            />

            <span>{errorMessage}</span>
          </div>
        )}

        {/* Success feedback */}

        {success && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-control bg-success-soft p-3.5 text-sm text-success"
          >
            <ShieldCheck
              size={18}
              className="mt-0.5 shrink-0"
            />

            <span>{success}</span>
          </div>
        )}

        {/* Form actions */}

        <div className="flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={
              controlsDisabled || !hasValues
            }
            onClick={clearForm}
            className="inline-flex min-h-11 items-center justify-center rounded-control border border-border bg-surface px-5 py-2 text-sm font-medium text-foreground transition-smooth hover:bg-surface-hover disabled:opacity-50"
          >
            Clear
          </button>

          <button
            type="submit"
            disabled={
              controlsDisabled || !hasValues
            }
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground transition-smooth hover:bg-primary-hover disabled:opacity-50"
          >
            {busy ? (
              <Loader2
                size={17}
                className="animate-spin"
              />
            ) : (
              <LockKeyhole size={17} />
            )}

            {busy
              ? "Updating Password..."
              : "Change Password"}
          </button>
        </div>
      </form>
    </section>
  );
}

export default ChangePasswordForm;