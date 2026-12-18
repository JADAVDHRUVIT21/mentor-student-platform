import { useRef, useState } from "react";

import {
  GraduationCap,
  BriefcaseBusiness,
  Code2,
  Globe,
  CalendarCheck,
} from "lucide-react";

import { toast } from "sonner";

import {
  createMentorProfileValues,
  validateMentorProfile,
} from "../../hooks/useProfileManagement";

import type {
  ProfileManagementData,
  MentorProfileFormValues,
  ProfileFormErrors,
} from "../../hooks/useProfileManagement";

import { MENTOR_VALIDATION } from "../../types/mentor";

import {
  getAuthGeneration,
  isLogoutInProgress,
} from "../../stores/authStore";

import { normalizeApiError } from "../../utils/apiError";

import { cn } from "../../utils/cn";

import TagInput from "./TagInput";

import {
  ProfileField,
  ProfileFormError,
  ProfileFormActions,
  PROFILE_SECTION_CLASS,
} from "./PersonalInformationForm";

// ============================================================
// COMPONENT PROPS
// ============================================================

interface MentorProfileFormProps {
  management: ProfileManagementData;
  disabled?: boolean;
}

// ============================================================
// MENTOR PROFILE FORM
// ============================================================

export function MentorProfileForm({
  management,
  disabled = false,
}: MentorProfileFormProps) {
  const [values, setValues] =
    useState<MentorProfileFormValues>(
      () => management.mentorFormValues,
    );

  const [baseline, setBaseline] =
    useState<MentorProfileFormValues>(
      () => management.mentorFormValues,
    );

  const [errors, setErrors] = useState<
    ProfileFormErrors<MentorProfileFormValues>
  >({});

  const [error, setError] =
    useState<string | null>(null);

  const [saving, setSaving] = useState(false);

  const lockRef = useRef(false);

  const busy =
    saving ||
    management.isSavingMentorProfile;

  const isCreating =
    management.isRoleProfileMissing;

  const controlsDisabled =
    disabled ||
    !management.isEnabled ||
    !management.isMentor ||
    management.isMutating ||
    management.isRoleProfileLoading ||
    management.isRoleProfileError ||
    busy;

  const dirty =
    JSON.stringify(values) !==
    JSON.stringify(baseline);

  // ==========================================================
  // FIELD UPDATE
  // ==========================================================

  function updateField<
    K extends keyof MentorProfileFormValues,
  >(
    field: K,
    value: MentorProfileFormValues[K],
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

  // ==========================================================
  // RESET FORM
  // ==========================================================

  function resetForm(): void {
    const latest =
      management.mentorFormValues;

    setValues(latest);
    setBaseline(latest);
    setErrors({});
    setError(null);
  }

  // ==========================================================
  // SAVE PROFILE
  // ==========================================================

  async function handleSubmit(): Promise<void> {
    if (
      controlsDisabled ||
      (!dirty && !isCreating) ||
      lockRef.current
    ) {
      return;
    }

    const validation =
      validateMentorProfile(values);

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
        await management.saveMentorProfile(
          values,
        );

      if (
        getAuthGeneration() !== generation ||
        isLogoutInProgress()
      ) {
        return;
      }

      const updated =
        createMentorProfileValues(profile);

      setValues(updated);
      setBaseline(updated);
      setErrors({});

      toast.success(
        isCreating
          ? "Mentor profile created successfully."
          : "Mentor profile updated successfully.",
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

  // ==========================================================
  // COMPONENT UI
  // ==========================================================

  return (
    <section className={PROFILE_SECTION_CLASS}>
      <div className="flex items-center gap-3">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-panel bg-primary-soft text-primary">
          <GraduationCap size={23} />
        </div>

        <div>
          <h2 className="font-semibold text-foreground">
            Professional Profile
          </h2>

          <p className="mt-1 text-xs text-muted-foreground">
            Help students discover your expertise.
          </p>
        </div>
      </div>

      {isCreating && (
        <div className="mt-5 rounded-panel bg-primary-soft p-4 text-sm leading-relaxed text-primary">
          Create your mentor profile to showcase your
          experience, technical skills and mentoring
          preferences.
        </div>
      )}

      <form
        noValidate
        className="mt-6 space-y-7"
        onSubmit={(event) => {
          event.preventDefault();
          void handleSubmit();
        }}
      >
        {/* Professional information */}

        <div className="space-y-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <BriefcaseBusiness
              size={18}
              className="text-primary"
            />

            Professional Information
          </div>

          <ProfileField
            label="Professional Headline"
            value={values.headline}
            maxLength={
              MENTOR_VALIDATION.HEADLINE_MAX_LENGTH
            }
            placeholder="e.g. Senior Full Stack Developer"
            disabled={controlsDisabled}
            error={errors.headline}
            onChange={(value) =>
              updateField("headline", value)
            }
          />

          <div className="grid gap-5 sm:grid-cols-2">
            <ProfileField
              label="Specialization"
              value={values.specialization}
              maxLength={
                MENTOR_VALIDATION.SPECIALIZATION_MAX_LENGTH
              }
              placeholder="e.g. Web Development"
              disabled={controlsDisabled}
              error={errors.specialization}
              onChange={(value) =>
                updateField("specialization", value)
              }
            />

            <ProfileField
              label="Years of Experience"
              type="number"
              value={
                Number.isNaN(values.experience_years)
                  ? ""
                  : String(values.experience_years)
              }
              min={0}
              max={70}
              disabled={controlsDisabled}
              error={errors.experience_years}
              onChange={(value) =>
                updateField(
                  "experience_years",
                  value.trim() === ""
                    ? Number.NaN
                    : Number(value),
                )
              }
            />

            <ProfileField
              label="Company"
              value={values.company}
              maxLength={
                MENTOR_VALIDATION.COMPANY_MAX_LENGTH
              }
              placeholder="Company or organization"
              disabled={controlsDisabled}
              error={errors.company}
              onChange={(value) =>
                updateField("company", value)
              }
            />

            <ProfileField
              label="Job Title"
              value={values.job_title}
              maxLength={
                MENTOR_VALIDATION.JOB_TITLE_MAX_LENGTH
              }
              placeholder="e.g. Software Engineer"
              disabled={controlsDisabled}
              error={errors.job_title}
              onChange={(value) =>
                updateField("job_title", value)
              }
            />
          </div>
        </div>

        {/* Technical skills */}

        <div className="space-y-5 border-t border-border pt-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Code2
              size={18}
              className="text-primary"
            />

            Technical Expertise
          </div>

          <TagInput
            label="Technical Skills"
            values={values.skills}
            maxTags={MENTOR_VALIDATION.MAX_SKILLS}
            maxTagLength={
              MENTOR_VALIDATION.SKILL_MAX_LENGTH
            }
            description="Add programming languages, frameworks and technologies you can teach."
            placeholder="e.g. Python, React, FastAPI"
            disabled={controlsDisabled}
            error={errors.skills}
            onChange={(skills) =>
              updateField("skills", skills)
            }
          />
        </div>

        {/* Social links */}

        <div className="space-y-5 border-t border-border pt-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Globe
              size={18}
              className="text-primary"
            />

            Social and Professional Links
          </div>

          <ProfileField
            label="GitHub Profile"
            type="url"
            value={values.github_url}
            maxLength={
              MENTOR_VALIDATION.URL_MAX_LENGTH
            }
            placeholder="https://github.com/username"
            disabled={controlsDisabled}
            error={errors.github_url}
            onChange={(value) =>
              updateField("github_url", value)
            }
          />

          <ProfileField
            label="LinkedIn Profile"
            type="url"
            value={values.linkedin_url}
            maxLength={
              MENTOR_VALIDATION.URL_MAX_LENGTH
            }
            placeholder="https://linkedin.com/in/username"
            disabled={controlsDisabled}
            error={errors.linkedin_url}
            onChange={(value) =>
              updateField("linkedin_url", value)
            }
          />

          <ProfileField
            label="Portfolio Website"
            type="url"
            value={values.portfolio_url}
            maxLength={
              MENTOR_VALIDATION.URL_MAX_LENGTH
            }
            placeholder="https://yourportfolio.com"
            disabled={controlsDisabled}
            error={errors.portfolio_url}
            onChange={(value) =>
              updateField("portfolio_url", value)
            }
          />
        </div>

        {/* Availability preference */}

        <div className="space-y-4 border-t border-border pt-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <CalendarCheck
              size={18}
              className="text-primary"
            />

            Mentoring Preferences
          </div>

          <div className="flex items-center gap-4 rounded-panel border border-border bg-surface-secondary p-4">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground">
                Available for Mentoring
              </p>

              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Let students know that you are accepting
                mentoring requests.
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-label="Available for mentoring"
              aria-checked={values.is_available}
              disabled={controlsDisabled}
              onClick={() =>
                updateField(
                  "is_available",
                  !values.is_available,
                )
              }
              className={cn(
                "relative h-8 w-14 shrink-0 rounded-full transition-smooth disabled:opacity-50",
                values.is_available
                  ? "bg-success"
                  : "bg-muted",
              )}
            >
              <span
                className={cn(
                  "absolute left-1 top-1 size-6 rounded-full bg-white shadow-sm transition-transform duration-200",
                  values.is_available &&
                    "translate-x-6",
                )}
              />
            </button>
          </div>

          <p className="text-xs leading-relaxed text-muted-foreground">
            Manage your actual bookable time slots from
            the Availability page.
          </p>
        </div>

        <ProfileFormError message={error} />

        <ProfileFormActions
          dirty={dirty || isCreating}
          busy={busy}
          disabled={controlsDisabled}
          onReset={resetForm}
          submitLabel={
            isCreating
              ? "Create Mentor Profile"
              : "Save Changes"
          }
        />
      </form>
    </section>
  );
}

export default MentorProfileForm;