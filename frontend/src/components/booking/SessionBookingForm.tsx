/**
 * Mentor Student Platform
 * Student Session Booking Form
 */

import { useId } from "react";

import {
  AlertCircle,
  Code2,
  FileText,
  Check,
  Terminal,
} from "lucide-react";

import {
  SESSION_BOOKING_CONFIG,
} from "../../hooks/useSessionBooking";

import type {
  SessionBookingData,
} from "../../hooks/useSessionBooking";

import {
  PROGRAMMING_LANGUAGE,
} from "../../types/session";

import type {
  ProgrammingLanguage,
} from "../../types/session";

import { cn } from "../../utils/cn";

// ============================================================
// COMPONENT PROPS
// ============================================================

export interface SessionBookingFormProps {
  booking: SessionBookingData;
  disabled?: boolean;
  className?: string;
}

// ============================================================
// PROGRAMMING LANGUAGE OPTIONS
// ============================================================

const LANGUAGE_OPTIONS = [
  {
    value: PROGRAMMING_LANGUAGE.PYTHON,
    label: "Python",
    description: "Python programming workspace",
    icon: Terminal,
    color: "text-blue-500",
    background: "bg-blue-500/10",
  },
  {
    value: PROGRAMMING_LANGUAGE.JAVASCRIPT,
    label: "JavaScript",
    description: "JavaScript programming workspace",
    icon: Code2,
    color: "text-yellow-600 dark:text-yellow-400",
    background: "bg-yellow-500/10",
  },
] as const;

// ============================================================
// SHARED STYLES
// ============================================================

const INPUT_CLASS_NAME = cn(
  "w-full min-w-0",
  "rounded-control border border-input",
  "bg-surface-secondary px-3.5 py-3",
  "text-sm text-foreground",
  "placeholder:text-muted-foreground/70",
  "outline-none transition-smooth",
  "focus:border-primary",
  "focus:ring-2 focus:ring-ring/20",
  "disabled:cursor-not-allowed",
  "disabled:opacity-50",
);

// ============================================================
// FIELD ERROR
// ============================================================

function FieldError({
  id,
  message,
}: {
  id: string;
  message?: string;
}) {
  if (!message) {
    return null;
  }

  return (
    <p
      id={id}
      role="alert"
      className="flex items-start gap-1.5 text-xs text-danger"
    >
      <AlertCircle
        size={14}
        className="mt-0.5 shrink-0"
      />

      <span>{message}</span>
    </p>
  );
}

// ============================================================
// PROGRAMMING LANGUAGE BUTTON
// ============================================================

interface LanguageButtonProps {
  option: (typeof LANGUAGE_OPTIONS)[number];

  selected: boolean;

  disabled: boolean;

  onSelect: (
    language: ProgrammingLanguage,
  ) => void;
}

function LanguageButton({
  option,
  selected,
  disabled,
  onSelect,
}: LanguageButtonProps) {
  const Icon = option.icon;

  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={() => onSelect(option.value)}
      className={cn(
        "relative min-w-0 rounded-panel",
        "border p-4 text-left",
        "transition-smooth",
        "focus-visible:outline-none",
        "focus-visible:ring-2 focus-visible:ring-ring",
        "disabled:cursor-not-allowed",
        "disabled:opacity-50",

        selected
          ? "border-primary bg-primary-soft ring-1 ring-primary"
          : "border-border bg-surface hover:border-primary/40 hover:bg-surface-hover",
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <div
          className={cn(
            "flex size-11 items-center",
            "justify-center rounded-xl",
            option.background,
            option.color,
          )}
        >
          <Icon size={23} />
        </div>

        <span
          aria-hidden="true"
          className={cn(
            "flex size-5 shrink-0",
            "items-center justify-center",
            "rounded-full border",

            selected
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border",
          )}
        >
          {selected && (
            <Check
              size={13}
              strokeWidth={3}
            />
          )}
        </span>
      </div>

      <p className="mt-3 text-sm font-semibold text-foreground">
        {option.label}
      </p>

      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        {option.description}
      </p>
    </button>
  );
}

// ============================================================
// MAIN SESSION BOOKING FORM
// ============================================================

export function SessionBookingForm({
  booking,
  disabled = false,
  className,
}: SessionBookingFormProps) {
  const titleId = useId();
  const descriptionId = useId();
  const languageId = useId();

  const titleErrorId = `${titleId}-error`;

  const descriptionErrorId =
    `${descriptionId}-error`;

  const languageErrorId =
    `${languageId}-error`;

  const controlsDisabled =
    disabled ||
    !booking.isEnabled ||
    booking.isSubmitting ||
    booking.isSuccess;

  const titleLength = Array.from(
    booking.formValues.title,
  ).length;

  const descriptionLength = Array.from(
    booking.formValues.description,
  ).length;

  return (
    <section
      aria-label="Session details"
      className={cn(
        "min-w-0 space-y-6",
        className,
      )}
    >
      {/* Section header */}

      <div className="flex items-start gap-3">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
          <FileText size={22} />
        </div>

        <div>
          <h3 className="text-base font-semibold text-foreground">
            Session Details
          </h3>

          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Tell your mentor what you would like
            to learn during the session.
          </p>
        </div>
      </div>

      {/* Session title */}

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={titleId}
            className="text-sm font-medium text-foreground"
          >
            Session Title{" "}
            <span className="text-danger">*</span>
          </label>

          <span
            className={cn(
              "text-xs tabular-nums",

              titleLength >
                SESSION_BOOKING_CONFIG.TITLE_MAX_LENGTH
                ? "text-danger"
                : "text-muted-foreground",
            )}
          >
            {titleLength}/
            {SESSION_BOOKING_CONFIG.TITLE_MAX_LENGTH}
          </span>
        </div>

        <input
          id={titleId}
          type="text"
          required
          autoComplete="off"
          disabled={controlsDisabled}
          value={booking.formValues.title}
          placeholder="e.g. Python Object-Oriented Programming"
          aria-invalid={
            Boolean(booking.formErrors.title)
          }
          aria-describedby={
            booking.formErrors.title
              ? titleErrorId
              : undefined
          }
          onChange={(event) =>
            booking.setTitle(event.target.value)
          }
          className={cn(
            INPUT_CLASS_NAME,

            booking.formErrors.title &&
              "border-danger focus:border-danger",
          )}
        />

        <FieldError
          id={titleErrorId}
          message={booking.formErrors.title}
        />

        <p className="text-xs text-muted-foreground">
          Enter a clear title containing at least{" "}
          {SESSION_BOOKING_CONFIG.TITLE_MIN_LENGTH}{" "}
          characters.
        </p>
      </div>

      {/* Session description */}

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={descriptionId}
            className="text-sm font-medium text-foreground"
          >
            Description{" "}
            <span className="text-xs font-normal text-muted-foreground">
              (Optional)
            </span>
          </label>

          <span
            className={cn(
              "text-xs tabular-nums",

              descriptionLength >
                SESSION_BOOKING_CONFIG.DESCRIPTION_MAX_LENGTH
                ? "text-danger"
                : "text-muted-foreground",
            )}
          >
            {descriptionLength}/
            {SESSION_BOOKING_CONFIG.DESCRIPTION_MAX_LENGTH}
          </span>
        </div>

        <textarea
          id={descriptionId}
          rows={5}
          disabled={controlsDisabled}
          value={booking.formValues.description}
          placeholder="Describe your learning goals, questions or topics you want to discuss..."
          aria-invalid={
            Boolean(
              booking.formErrors.description,
            )
          }
          aria-describedby={
            booking.formErrors.description
              ? descriptionErrorId
              : undefined
          }
          onChange={(event) =>
            booking.setDescription(
              event.target.value,
            )
          }
          className={cn(
            INPUT_CLASS_NAME,
            "min-h-32 resize-y",

            booking.formErrors.description &&
              "border-danger focus:border-danger",
          )}
        />

        <FieldError
          id={descriptionErrorId}
          message={
            booking.formErrors.description
          }
        />

        <p className="text-xs leading-relaxed text-muted-foreground">
          Additional context helps your mentor
          prepare for the session.
        </p>
      </div>

      {/* Programming language */}

      <fieldset
        disabled={controlsDisabled}
        aria-describedby={
          booking.formErrors.programmingLanguage
            ? languageErrorId
            : undefined
        }
        className="min-w-0 space-y-3"
      >
        <legend
          id={languageId}
          className="text-sm font-medium text-foreground"
        >
          Programming Language{" "}
          <span className="text-danger">*</span>
        </legend>

        <p className="text-xs leading-relaxed text-muted-foreground">
          Select the programming language for
          your collaborative coding workspace.
        </p>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {LANGUAGE_OPTIONS.map((option) => (
            <LanguageButton
              key={option.value}
              option={option}
              selected={
                booking.formValues
                  .programmingLanguage ===
                option.value
              }
              disabled={controlsDisabled}
              onSelect={
                booking.setProgrammingLanguage
              }
            />
          ))}
        </div>

        <FieldError
          id={languageErrorId}
          message={
            booking.formErrors.programmingLanguage
          }
        />
      </fieldset>

      {/* Information */}

      <div className="flex items-start gap-3 rounded-panel border border-primary/10 bg-primary-soft p-4">
        <AlertCircle
          size={19}
          className="mt-0.5 shrink-0 text-primary"
        />

        <div>
          <p className="text-xs font-semibold text-primary">
            Before your session
          </p>

          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Your selected programming language
            will configure the shared code editor.
            The session must be approved by your
            mentor before it is confirmed.
          </p>
        </div>
      </div>
    </section>
  );
}

export default SessionBookingForm;