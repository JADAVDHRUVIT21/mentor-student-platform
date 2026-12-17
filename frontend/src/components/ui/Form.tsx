
import {
  forwardRef,
  useId,
} from "react";

import type {
  FormHTMLAttributes,
  FieldsetHTMLAttributes,
  HTMLAttributes,
  ReactNode,
} from "react";

import {
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  Info,
  X,
} from "lucide-react";

import { cn } from "../../utils/cn";

/* ==========================================
   Form Component
========================================== */

export interface FormProps
  extends FormHTMLAttributes<HTMLFormElement> {
  isSubmitting?: boolean;
}

export const Form = forwardRef<
  HTMLFormElement,
  FormProps
>(function Form(
  {
    children,
    className,
    isSubmitting = false,
    noValidate = true,
    ...props
  },
  ref,
) {
  return (
    <form
      {...props}
      ref={ref}
      noValidate={noValidate}
      aria-busy={isSubmitting || undefined}
      className={cn(
        "flex w-full min-w-0 flex-col gap-5",
        className,
      )}
    >
      {children}
    </form>
  );
});

/* ==========================================
   Form Section
========================================== */

export interface FormSectionProps
  extends FieldsetHTMLAttributes<HTMLFieldSetElement> {
  title?: string;

  description?: string;
}

export function FormSection({
  children,
  title,
  description,
  className,
  disabled = false,
  "aria-describedby": externalDescription,
  ...props
}: FormSectionProps) {
  const generatedId = useId();

  const descriptionId =
    `${generatedId}-description`;

  const describedBy = [
    externalDescription,
    description ? descriptionId : undefined,
  ]
    .filter(Boolean)
    .join(" ") || undefined;

  return (
    <fieldset
      {...props}
      disabled={disabled}
      aria-describedby={describedBy}
      className={cn(
        "m-0 flex min-w-0 flex-col",
        "gap-4 border-0 p-0",
        disabled && "opacity-60",
        className,
      )}
    >
      {title && (
        <legend
          className="
            mb-2 text-base font-semibold
            text-foreground
          "
        >
          {title}
        </legend>
      )}

      {description && (
        <p
          id={descriptionId}
          className="
            text-sm leading-relaxed
            text-muted-foreground
          "
        >
          {description}
        </p>
      )}

      {children}
    </fieldset>
  );
}

/* ==========================================
   Form Field
========================================== */

export interface FormFieldProps
  extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
}

export function FormField({
  children,
  className,
  ...props
}: FormFieldProps) {
  return (
    <div
      {...props}
      className={cn(
        "flex w-full min-w-0 flex-col gap-1.5",
        className,
      )}
    >
      {children}
    </div>
  );
}

/* ==========================================
   Form Message Types
========================================== */

export type FormMessageVariant =
  | "error"
  | "success"
  | "warning"
  | "info";

export interface FormMessageProps
  extends HTMLAttributes<HTMLDivElement> {
  variant?: FormMessageVariant;

  title?: string;

  message?: string;

  messages?: readonly string[];

  showIcon?: boolean;

  onDismiss?: () => void;
}

/* ==========================================
   Form Message Styles
========================================== */

const MESSAGE_STYLES: Record<
  FormMessageVariant,
  string
> = {
  error: [
    "border-danger/25",
    "bg-danger/10",
    "text-danger",
  ].join(" "),

  success: [
    "border-success/25",
    "bg-success/10",
    "text-success",
  ].join(" "),

  warning: [
    "border-warning/25",
    "bg-warning/10",
    "text-warning",
  ].join(" "),

  info: [
    "border-info/25",
    "bg-info/10",
    "text-info",
  ].join(" "),
};

/* ==========================================
   Form Message Icons
========================================== */

const MESSAGE_ICONS = {
  error: AlertCircle,

  success: CheckCircle2,

  warning: AlertTriangle,

  info: Info,
} as const;

/* ==========================================
   Form Message Component
========================================== */

export function FormMessage({
  variant = "error",
  title,
  message,
  messages = [],
  children,
  showIcon = true,
  onDismiss,
  className,
  ...props
}: FormMessageProps) {
  const Icon = MESSAGE_ICONS[variant];

  const uniqueMessages = Array.from(
    new Set(
      messages
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ).filter(
    (item) => item !== message?.trim(),
  );

  const hasContent =
    Boolean(title) ||
    Boolean(message) ||
    uniqueMessages.length > 0 ||
    children != null;

  if (!hasContent) {
    return null;
  }

  const isUrgent =
    variant === "error" ||
    variant === "warning";

  return (
    <div
      {...props}
      role={isUrgent ? "alert" : "status"}
      aria-atomic="true"
      className={cn(
        "flex w-full min-w-0",
        "items-start gap-3",
        "rounded-control border p-3.5",
        "sm:p-4",

        MESSAGE_STYLES[variant],

        className,
      )}
    >
      {/* Message Icon */}

      {showIcon && (
        <Icon
          aria-hidden="true"
          className="mt-0.5 size-5 shrink-0"
        />
      )}

      {/* Message Content */}

      <div
        className="
          min-w-0 flex-1 space-y-1.5
          break-words
        "
      >
        {title && (
          <p className="text-sm font-semibold">
            {title}
          </p>
        )}

        {message && (
          <p className="text-sm leading-relaxed">
            {message}
          </p>
        )}

        {uniqueMessages.length > 0 && (
          <ul
            className="
              list-disc space-y-1 pl-4
              text-sm leading-relaxed
            "
          >
            {uniqueMessages.map((item) => (
              <li key={item}>
                {item}
              </li>
            ))}
          </ul>
        )}

        {children}
      </div>

      {/* Dismiss Button */}

      {onDismiss && (
        <button
          type="button"
          aria-label="Dismiss message"
          title="Dismiss message"
          onClick={onDismiss}
          className={cn(
            "flex size-8 shrink-0",
            "items-center justify-center",
            "rounded-lg",
            "transition-smooth",

            "hover:bg-current/5",

            "focus-visible:outline-none",
            "focus-visible:ring-2",
            "focus-visible:ring-current",
          )}
        >
          <X
            aria-hidden="true"
            className="size-4"
          />
        </button>
      )}
    </div>
  );
}

/* ==========================================
   Form Error Component
========================================== */

export type FormStatusMessageProps =
  Omit<FormMessageProps, "variant">;

export function FormError(
  props: FormStatusMessageProps,
) {
  return (
    <FormMessage
      {...props}
      variant="error"
    />
  );
}

/* ==========================================
   Form Success Component
========================================== */

export function FormSuccess(
  props: FormStatusMessageProps,
) {
  return (
    <FormMessage
      {...props}
      variant="success"
    />
  );
}

/* ==========================================
   Form Warning Component
========================================== */

export function FormWarning(
  props: FormStatusMessageProps,
) {
  return (
    <FormMessage
      {...props}
      variant="warning"
    />
  );
}

/* ==========================================
   Form Information Component
========================================== */

export function FormInfo(
  props: FormStatusMessageProps,
) {
  return (
    <FormMessage
      {...props}
      variant="info"
    />
  );
}

/* ==========================================
   Form Actions
========================================== */

export interface FormActionsProps
  extends HTMLAttributes<HTMLDivElement> {
  align?: "start" | "center" | "end" | "between";

  stackedOnMobile?: boolean;
}

const ACTION_ALIGNMENT = {
  start: "justify-start",

  center: "justify-center",

  end: "justify-end",

  between: "justify-between",
} as const;

export function FormActions({
  children,
  align = "end",
  stackedOnMobile = true,
  className,
  ...props
}: FormActionsProps) {
  return (
    <div
      {...props}
      className={cn(
        "flex w-full min-w-0 gap-3 pt-2",

        stackedOnMobile
          ? [
              "flex-col",
              "sm:flex-row sm:items-center",
              "[&>button]:w-full",
              "sm:[&>button]:w-auto",
            ]
          : "flex-row flex-wrap items-center",

        ACTION_ALIGNMENT[align],

        className,
      )}
    >
      {children}
    </div>
  );
}

/* ==========================================
   Default Export
========================================== */

export default Form;