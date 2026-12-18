import { useId, useState, useRef } from "react";

import {
  UserRound,
  Save,
  RotateCcw,
  Loader2,
  AlertCircle,
  Mail,
} from "lucide-react";

import { toast } from "sonner";

import {
  createPersonalProfileValues,
  validatePersonalProfile,
} from "../../hooks/useProfileManagement";

import type {
  ProfileManagementData,
  PersonalProfileFormValues,
  ProfileFormErrors,
} from "../../hooks/useProfileManagement";

import {
  getAuthGeneration,
  isLogoutInProgress,
} from "../../stores/authStore";

import { normalizeApiError } from "../../utils/apiError";

import { cn } from "../../utils/cn";

// ============================================================
// SHARED FORM STYLES
// ============================================================

export const PROFILE_INPUT_CLASS =
  "min-h-11 w-full rounded-control border border-border bg-surface-secondary px-3.5 py-2.5 text-sm text-foreground outline-none transition-smooth placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-60";

export const PROFILE_SECTION_CLASS =
  "rounded-window border border-border bg-surface p-5 shadow-soft sm:p-6";

// ============================================================
// REUSABLE PROFILE FIELD
// ============================================================

interface ProfileFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  multiline?: boolean;
  rows?: number;
  disabled?: boolean;
  error?: string;
  type?: "text" | "url" | "email" | "number";
  min?: number;
  max?: number;
  description?: string;
}

export function ProfileField({
  label,
  value,
  onChange,
  placeholder,
  maxLength,
  multiline = false,
  rows = 4,
  disabled = false,
  error,
  type = "text",
  min,
  max,
  description,
}: ProfileFieldProps) {
  const id = useId();

  const inputClass = cn(
    PROFILE_INPUT_CLASS,
    error && "border-danger focus:border-danger",
  );

  return (
    <div className="min-w-0 space-y-2">
      <div className="flex items-center justify-between gap-3">
        <label
          htmlFor={id}
          className="text-sm font-medium text-foreground"
        >
          {label}
        </label>

        {maxLength !== undefined && (
          <span className="text-xs tabular-nums text-muted-foreground">
            {Array.from(value).length}/{maxLength}
          </span>
        )}
      </div>

      {multiline ? (
        <textarea
          id={id}
          value={value}
          rows={rows}
          disabled={disabled}
          maxLength={maxLength}
          placeholder={placeholder}
          aria-invalid={Boolean(error)}
          aria-describedby={
            error ? `${id}-error` : undefined
          }
          onChange={(event) =>
            onChange(event.target.value)
          }
          className={cn(
            inputClass,
            "resize-y leading-relaxed",
          )}
        />
      ) : (
        <input
          id={id}
          type={type}
          value={value}
          min={min}
          max={max}
          step={type === "number" ? 1 : undefined}
          disabled={disabled}
          maxLength={maxLength}
          placeholder={placeholder}
          aria-invalid={Boolean(error)}
          aria-describedby={
            error ? `${id}-error` : undefined
          }
          onChange={(event) =>
            onChange(event.target.value)
          }
          className={inputClass}
        />
      )}

      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="text-xs text-danger"
        >
          {error}
        </p>
      ) : (
        description && (
          <p className="text-xs leading-relaxed text-muted-foreground">
            {description}
          </p>
        )
      )}
    </div>
  );
}

// ============================================================
// REUSABLE FORM ERROR
// ============================================================

export function ProfileFormError({
  message,
}: {
  message?: string | null;
}) {
  if (!message) {
    return null;
  }

  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-control bg-danger-soft p-3 text-sm text-danger"
    >
      <AlertCircle
        size={17}
        className="mt-0.5 shrink-0"
      />

      <span>{message}</span>
    </div>
  );
}

// ============================================================
// REUSABLE FORM ACTIONS
// ============================================================

interface ProfileFormActionsProps {
  dirty: boolean;
  busy: boolean;
  disabled?: boolean;
  onReset: () => void;
  submitLabel?: string;
}

export function ProfileFormActions({
  dirty,
  busy,
  disabled = false,
  onReset,
  submitLabel = "Save Changes",
}: ProfileFormActionsProps) {
  return (
    <div className="flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center">
      <p className="flex-1 text-xs text-muted-foreground">
        {dirty
          ? "You have unsaved changes."
          : "No unsaved changes."}
      </p>

      <button
        type="button"
        disabled={disabled || busy || !dirty}
        onClick={onReset}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control border border-border bg-surface px-4 py-2 text-sm font-medium text-foreground transition-smooth hover:bg-surface-hover disabled:opacity-50"
      >
        <RotateCcw size={16} />
        Reset
      </button>

      <button
        type="submit"
        disabled={disabled || busy || !dirty}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground transition-smooth hover:bg-primary-hover disabled:opacity-50"
      >
        {busy ? (
          <Loader2
            size={17}
            className="animate-spin"
          />
        ) : (
          <Save size={17} />
        )}

        {busy ? "Saving..." : submitLabel}
      </button>
    </div>
  );
}

// ============================================================
// PERSONAL INFORMATION FORM
// ============================================================

interface PersonalInformationFormProps {
  management: ProfileManagementData;
  disabled?: boolean;
}

export function PersonalInformationForm({
  management,
  disabled = false,
}: PersonalInformationFormProps) {
  const [values, setValues] =
    useState<PersonalProfileFormValues>(
      () => management.personalFormValues,
    );

  const [baseline, setBaseline] =
    useState<PersonalProfileFormValues>(
      () => management.personalFormValues,
    );

  const [errors, setErrors] = useState<
    ProfileFormErrors<PersonalProfileFormValues>
  >({});

  const [error, setError] =
    useState<string | null>(null);

  const [saving, setSaving] = useState(false);

  const lockRef = useRef(false);

  const busy =
    saving ||
    management.isSavingPersonalProfile;

  const controlsDisabled =
    disabled ||
    !management.isEnabled ||
    management.isMutating ||
    management.isPersonalProfileError ||
    management.isPersonalProfileLoading ||
    busy;

  const dirty =
    JSON.stringify(values) !==
    JSON.stringify(baseline);

  function updateField(
    field: keyof PersonalProfileFormValues,
    value: string,
  ): void {
    setValues((previous) => ({
      ...previous,
      [field]: value,
    }));

    setErrors((previous) => ({
      ...previous,
      [field]: undefined,
    }));

    setError(null);
  }

  function resetForm(): void {
    const latest =
      management.personalFormValues;

    setValues(latest);
    setBaseline(latest);
    setErrors({});
    setError(null);
  }

  async function handleSubmit(): Promise<void> {
    if (
      controlsDisabled ||
      !dirty ||
      lockRef.current
    ) {
      return;
    }

    const validation =
      validatePersonalProfile(values);

    setErrors(validation);

    if (Object.keys(validation).length > 0) {
      return;
    }

    lockRef.current = true;

    const generation = getAuthGeneration();

    setSaving(true);
    setError(null);

    try {
      const profile =
        await management.savePersonalProfile(
          values,
        );

      if (
        getAuthGeneration() !== generation ||
        isLogoutInProgress()
      ) {
        return;
      }

      const updated =
        createPersonalProfileValues(profile);

      setValues(updated);
      setBaseline(updated);
      setErrors({});

      toast.success(
        "Personal information updated.",
      );
    } catch (error) {
      if (
        getAuthGeneration() === generation &&
        !isLogoutInProgress()
      ) {
        setError(
          normalizeApiError(error).message,
        );
      }
    } finally {
      lockRef.current = false;
      setSaving(false);
    }
  }

  return (
    <section className={PROFILE_SECTION_CLASS}>
      <div className="flex items-center gap-3">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-panel bg-primary-soft text-primary">
          <UserRound size={22} />
        </div>

        <div>
          <h2 className="font-semibold text-foreground">
            Personal Information
          </h2>

          <p className="mt-1 text-xs text-muted-foreground">
            Manage your basic account information.
          </p>
        </div>
      </div>

      <form
        noValidate
        className="mt-6 space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          void handleSubmit();
        }}
      >
        <ProfileField
          label="Full Name"
          value={values.full_name}
          maxLength={120}
          placeholder="Enter your full name"
          disabled={controlsDisabled}
          error={errors.full_name}
          onChange={(value) =>
            updateField("full_name", value)
          }
        />

        <div className="space-y-2">
          <p className="text-sm font-medium text-foreground">
            Email Address
          </p>

          <div className="flex min-h-11 items-center gap-3 rounded-control border border-border bg-surface-secondary px-3.5 py-2.5">
            <Mail
              size={17}
              className="shrink-0 text-muted-foreground"
            />

            <span className="min-w-0 wrap-break-word text-sm text-muted-foreground">
              {management.personalProfile?.email ??
                management.user?.email ??
                ""}
            </span>
          </div>

          <p className="text-xs text-muted-foreground">
            Your registered email cannot be changed here.
          </p>
        </div>

        <ProfileField
          label="Biography"
          value={values.bio}
          maxLength={1000}
          multiline
          rows={5}
          placeholder="Tell us a little about yourself..."
          disabled={controlsDisabled}
          error={errors.bio}
          onChange={(value) =>
            updateField("bio", value)
          }
        />

        <ProfileFormError message={error} />

        <ProfileFormActions
          dirty={dirty}
          busy={busy}
          disabled={controlsDisabled}
          onReset={resetForm}
        />
      </form>
    </section>
  );
}

export default PersonalInformationForm;