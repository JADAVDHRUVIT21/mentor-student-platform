
import {
  Mail,
  CheckCircle2,
  ArrowRight,
  Info,
  Inbox,
  ShieldCheck,
} from "lucide-react";

import { Link } from "react-router-dom";

import { APP_ROUTES } from "../../config/navigation";

import { cn } from "../../utils/cn";

/* ==========================================
   Email Confirmation Properties
========================================== */

export interface EmailConfirmationProps {
  email: string;

  confirmationRequired: boolean;

  automaticLoginFailed?: boolean;

  className?: string;
}

/* ==========================================
   Email Confirmation Instructions
========================================== */

const CONFIRMATION_STEPS = [
  {
    id: 1,

    title: "Open your email inbox",

    description:
      "Look for the confirmation email sent to your registered email address.",
  },

  {
    id: 2,

    title: "Confirm your email address",

    description:
      "Follow the confirmation instructions provided in the email.",
  },

  {
    id: 3,

    title: "Sign in to your account",

    description:
      "Return to the platform after confirming your email address.",
  },
] as const;

/* ==========================================
   Email Confirmation Component
========================================== */

export function EmailConfirmation({
  email,
  confirmationRequired,
  automaticLoginFailed = false,
  className,
}: EmailConfirmationProps) {
  const StatusIcon =
    confirmationRequired
      ? Mail
      : CheckCircle2;

  return (
    <section
      aria-labelledby="email-confirmation-heading"
      className={cn(
        "w-full min-w-0",
        "animate-fade-in",
        "motion-reduce:animate-none",

        className,
      )}
    >
      {/* =====================================
          Confirmation Status
      ===================================== */}

      <div className="text-center">
        <div
          className={cn(
            "mx-auto mb-6 flex size-20",
            "items-center justify-center",
            "rounded-3xl",

            confirmationRequired
              ? "bg-primary-soft text-primary"
              : "bg-success-soft text-success",
          )}
        >
          <StatusIcon
            aria-hidden="true"
            className="size-9"
            strokeWidth={1.8}
          />
        </div>

        <h1
          id="email-confirmation-heading"
          className="
            text-2xl font-semibold
            tracking-tight text-foreground
            sm:text-3xl
          "
        >
          {confirmationRequired
            ? "Check your email"
            : "Registration successful"}
        </h1>

        <p
          role="status"
          className="
            mt-3 text-sm leading-relaxed
            text-muted-foreground
          "
        >
          {confirmationRequired
            ? "Please confirm your email address before signing in to your account."
            : automaticLoginFailed
              ? "Your account was created, but automatic sign-in failed. Please continue to sign in."
              : "Your account is ready. You can now proceed to sign in."}
        </p>
      </div>

      {/* =====================================
          Registered Email Address
      ===================================== */}

      <div
        className="
          mt-6 flex items-center gap-3
          rounded-panel border border-border
          bg-surface-secondary p-4
        "
      >
        <span
          className="
            flex size-11 shrink-0
            items-center justify-center
            rounded-xl
            bg-primary-soft text-primary
          "
        >
          <Mail
            aria-hidden="true"
            className="size-5"
            strokeWidth={1.8}
          />
        </span>

        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">
            Registered email address
          </p>

          <p
            className="
              mt-1 break-all text-sm
              font-semibold text-foreground
            "
          >
            {email}
          </p>
        </div>
      </div>

      {/* =====================================
          Email Confirmation Instructions
      ===================================== */}

      {confirmationRequired && (
        <>
          <div className="mt-7">
            <h2
              className="
                text-sm font-semibold
                text-foreground
              "
            >
              What happens next?
            </h2>

            <ol className="mt-4 space-y-5">
              {CONFIRMATION_STEPS.map(
                (step) => (
                  <li
                    key={step.id}
                    className="
                      flex items-start gap-3
                    "
                  >
                    <span
                      aria-hidden="true"
                      className="
                        flex size-8 shrink-0
                        items-center justify-center
                        rounded-full
                        bg-primary-soft text-primary
                        text-xs font-semibold
                      "
                    >
                      {step.id}
                    </span>

                    <div className="min-w-0 flex-1">
                      <p
                        className="
                          text-sm font-medium
                          text-foreground
                        "
                      >
                        {step.title}
                      </p>

                      <p
                        className="
                          mt-1 text-xs
                          leading-relaxed
                          text-muted-foreground
                        "
                      >
                        {step.description}
                      </p>
                    </div>
                  </li>
                ),
              )}
            </ol>
          </div>

          {/* Email Troubleshooting */}

          <div
            className="
              mt-6 rounded-panel
              border border-border
              bg-surface-secondary p-4
            "
          >
            <div className="flex items-start gap-3">
              <Inbox
                aria-hidden="true"
                className="
                  mt-0.5 size-5 shrink-0
                  text-muted-foreground
                "
                strokeWidth={1.8}
              />

              <div className="min-w-0">
                <h3
                  className="
                    text-sm font-semibold
                    text-foreground
                  "
                >
                  Didn't receive the email?
                </h3>

                <ul
                  className="
                    mt-2 list-disc space-y-1.5
                    pl-4 text-xs leading-relaxed
                    text-muted-foreground
                  "
                >
                  <li>
                    Check your spam or junk folder.
                  </li>

                  <li>
                    Verify that your registered
                    email address is correct.
                  </li>

                  <li>
                    Allow a few minutes for
                    email delivery.
                  </li>
                </ul>
              </div>
            </div>
          </div>

          {/* Confirmation Information */}

          <div
            className="
              mt-4 flex items-start gap-2
              rounded-control
              bg-info-soft p-3 text-info
            "
          >
            <Info
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0"
            />

            <p className="text-xs leading-relaxed">
              Email confirmation must be completed
              before signing in when required by
              the authentication service.
            </p>
          </div>
        </>
      )}

      {/* =====================================
          Continue To Login
      ===================================== */}

      <Link
        to={APP_ROUTES.LOGIN}
        replace
        className="
          mt-7 flex min-h-12 w-full
          items-center justify-center gap-2
          rounded-control
          bg-primary px-5 py-3
          text-sm font-semibold
          text-primary-foreground
          shadow-soft transition-smooth
          hover:bg-primary-hover
          focus-visible:outline-none
          focus-visible:ring-2
          focus-visible:ring-ring
          focus-visible:ring-offset-2
          focus-visible:ring-offset-surface
        "
      >
        Continue to sign in

        <ArrowRight
          aria-hidden="true"
          className="size-4"
          strokeWidth={2}
        />
      </Link>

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

export default EmailConfirmation;