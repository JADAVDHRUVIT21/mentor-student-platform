import { useRef, useState } from "react";

import {
  BookOpen,
  GraduationCap,
  Code2,
  Target,
  Globe,
} from "lucide-react";

import { toast } from "sonner";

import {
  createStudentProfileValues,
  validateStudentProfile,
} from "../../hooks/useProfileManagement";

import type {
  ProfileManagementData,
  StudentProfileFormValues,
  ProfileFormErrors,
} from "../../hooks/useProfileManagement";

import { STUDENT_VALIDATION } from "../../types/student";

import {
  getAuthGeneration,
  isLogoutInProgress,
} from "../../stores/authStore";

import { normalizeApiError } from "../../utils/apiError";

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

interface StudentProfileFormProps {
  management: ProfileManagementData;
  disabled?: boolean;
}

// ============================================================
// STUDENT PROFILE FORM
// ============================================================

export function StudentProfileForm({
  management,
  disabled = false,
}: StudentProfileFormProps) {
  const [values, setValues] =
    useState<StudentProfileFormValues>(
      () => management.studentFormValues,
    );

  const [baseline, setBaseline] =
    useState<StudentProfileFormValues>(
      () => management.studentFormValues,
    );

  const [errors, setErrors] = useState<
    ProfileFormErrors<StudentProfileFormValues>
  >({});

  const [error, setError] =
    useState<string | null>(null);

  const [saving, setSaving] = useState(false);

  const lockRef = useRef(false);

  const busy =
    saving ||
    management.isSavingStudentProfile;

  const isCreating =
    management.isRoleProfileMissing;

  const controlsDisabled =
    disabled ||
    !management.isEnabled ||
    !management.isStudent ||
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
    K extends keyof StudentProfileFormValues,
  >(
    field: K,
    value: StudentProfileFormValues[K],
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
      management.studentFormValues;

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
      validateStudentProfile(values);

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
        await management.saveStudentProfile(
          values,
        );

      if (
        getAuthGeneration() !== generation ||
        isLogoutInProgress()
      ) {
        return;
      }

      const updated =
        createStudentProfileValues(profile);

      setValues(updated);
      setBaseline(updated);
      setErrors({});

      toast.success(
        isCreating
          ? "Student profile created successfully."
          : "Student profile updated successfully.",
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
        <div className="flex size-11 shrink-0 items-center justify-center rounded-panel bg-violet-500/10 text-violet-600 dark:text-violet-400">
          <BookOpen size={23} />
        </div>

        <div>
          <h2 className="font-semibold text-foreground">
            Student Profile
          </h2>

          <p className="mt-1 text-xs text-muted-foreground">
            Personalize your learning journey.
          </p>
        </div>
      </div>

      {isCreating && (
        <div className="mt-5 rounded-panel bg-primary-soft p-4 text-sm leading-relaxed text-primary">
          Create your student profile to share your
          academic background, interests and learning
          goals with mentors.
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
        {/* Academic information */}

        <div className="space-y-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <GraduationCap
              size={19}
              className="text-primary"
            />

            Academic Information
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <ProfileField
              label="Education Level"
              value={values.education_level}
              maxLength={
                STUDENT_VALIDATION.EDUCATION_LEVEL_MAX_LENGTH
              }
              placeholder="e.g. Bachelor's Degree"
              disabled={controlsDisabled}
              error={errors.education_level}
              onChange={(value) =>
                updateField(
                  "education_level",
                  value,
                )
              }
            />

            <ProfileField
              label="Field of Study"
              value={values.field_of_study}
              maxLength={
                STUDENT_VALIDATION.FIELD_OF_STUDY_MAX_LENGTH
              }
              placeholder="e.g. Computer Science"
              disabled={controlsDisabled}
              error={errors.field_of_study}
              onChange={(value) =>
                updateField(
                  "field_of_study",
                  value,
                )
              }
            />
          </div>

          <ProfileField
            label="Institution"
            value={values.institution}
            maxLength={
              STUDENT_VALIDATION.INSTITUTION_MAX_LENGTH
            }
            placeholder="College or university name"
            disabled={controlsDisabled}
            error={errors.institution}
            onChange={(value) =>
              updateField("institution", value)
            }
          />
        </div>

        {/* Learning goals */}

        <div className="space-y-5 border-t border-border pt-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Target
              size={18}
              className="text-primary"
            />

            Learning Goals
          </div>

          <ProfileField
            label="What do you want to achieve?"
            value={values.learning_goals}
            maxLength={
              STUDENT_VALIDATION.LEARNING_GOALS_MAX_LENGTH
            }
            multiline
            rows={6}
            placeholder="Describe your learning objectives, career goals and areas where you need guidance..."
            disabled={controlsDisabled}
            error={errors.learning_goals}
            onChange={(value) =>
              updateField(
                "learning_goals",
                value,
              )
            }
          />
        </div>

        {/* Skills and interests */}

        <div className="space-y-6 border-t border-border pt-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Code2
              size={18}
              className="text-primary"
            />

            Skills and Interests
          </div>

          <TagInput
            label="Technical Skills"
            values={values.skills}
            maxTags={
              STUDENT_VALIDATION.MAX_SKILLS
            }
            maxTagLength={
              STUDENT_VALIDATION.SKILL_MAX_LENGTH
            }
            description="Add technologies and programming languages you already know."
            placeholder="e.g. HTML, Python, JavaScript"
            disabled={controlsDisabled}
            error={errors.skills}
            onChange={(skills) =>
              updateField("skills", skills)
            }
          />

          <TagInput
            label="Learning Interests"
            values={values.interests}
            maxTags={
              STUDENT_VALIDATION.MAX_INTERESTS
            }
            maxTagLength={
              STUDENT_VALIDATION.INTEREST_MAX_LENGTH
            }
            description="Add topics and technologies you would like to learn."
            placeholder="e.g. AI, Web Development, Cloud Computing"
            disabled={controlsDisabled}
            error={errors.interests}
            onChange={(interests) =>
              updateField("interests", interests)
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
              STUDENT_VALIDATION.URL_MAX_LENGTH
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
              STUDENT_VALIDATION.URL_MAX_LENGTH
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
              STUDENT_VALIDATION.URL_MAX_LENGTH
            }
            placeholder="https://yourportfolio.com"
            disabled={controlsDisabled}
            error={errors.portfolio_url}
            onChange={(value) =>
              updateField("portfolio_url", value)
            }
          />
        </div>

        <ProfileFormError message={error} />

        <ProfileFormActions
          dirty={dirty || isCreating}
          busy={busy}
          disabled={controlsDisabled}
          onReset={resetForm}
          submitLabel={
            isCreating
              ? "Create Student Profile"
              : "Save Changes"
          }
        />
      </form>
    </section>
  );
}

export default StudentProfileForm;  