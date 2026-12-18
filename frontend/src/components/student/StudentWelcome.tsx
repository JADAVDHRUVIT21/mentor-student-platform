/**
 * Mentor Student Platform
 * Personalized Student Welcome Component
 */

import {
  useEffect,
  useState,
} from "react";

import {
  ArrowRight,
  CalendarDays,
  GraduationCap,
  RefreshCw,
  Sparkles,
  UserRound,
  UserRoundPlus,
} from "lucide-react";

import { Link } from "react-router-dom";

import { APP_ROUTES } from "../../config/navigation";

import { cn } from "../../utils/cn";

// ============================================================
// COMPONENT PROPS
// ============================================================

export interface StudentWelcomeProps {
  fullName: string;

  avatarUrl?: string | null;

  hasStudentProfile: boolean;

  isProfileMissing?: boolean;

  isRefreshing?: boolean;

  onRefresh?: () => void | Promise<void>;

  className?: string;
}

// ============================================================
// GREETING HELPERS
// ============================================================

function getGreeting(date: Date): string {
  const hour = date.getHours();

  if (hour < 12) {
    return "Good morning";
  }

  if (hour < 17) {
    return "Good afternoon";
  }

  return "Good evening";
}

// ============================================================
// FIRST NAME HELPER
// ============================================================

function getFirstName(fullName: string): string {
  return (
    fullName.trim().split(/\s+/)[0] ||
    "Student"
  );
}

// ============================================================
// AVATAR INITIALS
// ============================================================

function getInitials(fullName: string): string {
  const words = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) {
    return "S";
  }

  if (words.length === 1) {
    return Array.from(words[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();
  }

  return (
    Array.from(words[0])[0] +
    Array.from(words[words.length - 1])[0]
  ).toUpperCase();
}

// ============================================================
// DATE FORMATTING
// ============================================================

function formatCurrentDate(date: Date): string {
  return new Intl.DateTimeFormat(
    undefined,
    {
      weekday: "long",

      month: "long",

      day: "numeric",

      year: "numeric",
    },
  ).format(date);
}

// ============================================================
// STUDENT WELCOME COMPONENT
// ============================================================

export function StudentWelcome({
  fullName,

  avatarUrl,

  hasStudentProfile,

  isProfileMissing = false,

  isRefreshing = false,

  onRefresh,

  className,
}: StudentWelcomeProps) {
  // ----------------------------------------------------------
  // Local state
  // ----------------------------------------------------------

  const [currentDate, setCurrentDate] =
    useState(() => new Date());

  const [failedAvatarUrl, setFailedAvatarUrl] =
    useState<string | null>(null);

  // ----------------------------------------------------------
  // Update greeting and current date
  // ----------------------------------------------------------

  useEffect(() => {
    const intervalId = window.setInterval(
      () => {
        setCurrentDate(new Date());
      },
      60_000,
    );

    return () => {
      window.clearInterval(intervalId);
    };
  }, []);

  // ----------------------------------------------------------
  // Derived values
  // ----------------------------------------------------------

  const firstName = getFirstName(fullName);

  const initials = getInitials(fullName);

  const greeting = getGreeting(currentDate);

  const formattedDate =
    formatCurrentDate(currentDate);

  const normalizedAvatarUrl =
    avatarUrl?.trim() || null;

  const showAvatarImage =
    normalizedAvatarUrl !== null &&
    normalizedAvatarUrl !== failedAvatarUrl;

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <section
      aria-labelledby="student-welcome-title"
      className={cn(
        "space-y-4",

        "animate-fade-in",

        "motion-reduce:animate-none",

        className,
      )}
    >
      {/* ================================================== */}
      {/* WELCOME HERO                                       */}
      {/* ================================================== */}

      <div
        className={cn(
          "relative isolate overflow-hidden",

          "rounded-window",

          "border border-white/10",

          "bg-linear-to-br",

          "from-blue-700",

          "via-blue-600",

          "to-indigo-700",

          "dark:from-blue-950",

          "dark:via-blue-900",

          "dark:to-indigo-950",

          "px-5 py-6",

          "sm:px-7 sm:py-8",

          "lg:px-9 lg:py-9",

          "text-white",

          "shadow-card",
        )}
      >
        {/* Decorative background */}

        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none",

            "absolute -right-20 -top-28",

            "size-80 rounded-full",

            "bg-white/10",

            "blur-3xl",
          )}
        />

        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none",

            "absolute -bottom-32 left-1/3",

            "size-72 rounded-full",

            "bg-indigo-300/20",

            "blur-3xl",
          )}
        />

        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none",

            "absolute bottom-0 right-0",

            "hidden translate-x-8 translate-y-8",

            "text-white/5",

            "lg:block",
          )}
        >
          <GraduationCap
            size={240}
            strokeWidth={0.8}
          />
        </div>

        {/* Main hero content */}

        <div className="relative z-10">
          {/* Top row */}

          <div
            className={cn(
              "mb-7 flex flex-wrap",

              "items-center justify-between",

              "gap-3",
            )}
          >
            {/* Workspace label */}

            <div
              className={cn(
                "inline-flex items-center gap-2",

                "rounded-full",

                "border border-white/20",

                "bg-white/10",

                "px-3 py-1.5",

                "backdrop-blur-md",
              )}
            >
              <GraduationCap
                size={15}
                aria-hidden="true"
              />

              <span
                className={cn(
                  "text-xs font-medium",

                  "tracking-wide",
                )}
              >
                Student Workspace
              </span>
            </div>

            {/* Refresh button */}

            {onRefresh && (
              <button
                type="button"
                disabled={isRefreshing}
                aria-label={
                  isRefreshing
                    ? "Refreshing dashboard"
                    : "Refresh dashboard"
                }
                aria-busy={isRefreshing}
                onClick={() => {
                  void onRefresh();
                }}
                className={cn(
                  "inline-flex min-h-10",

                  "items-center justify-center gap-2",

                  "rounded-control",

                  "border border-white/20",

                  "bg-white/10",

                  "px-3 py-2",

                  "text-sm font-medium",

                  "text-white",

                  "backdrop-blur-md",

                  "transition-smooth",

                  "hover:bg-white/20",

                  "focus-visible:outline-none",

                  "focus-visible:ring-2",

                  "focus-visible:ring-white",

                  "disabled:cursor-not-allowed",

                  "disabled:opacity-60",
                )}
              >
                <RefreshCw
                  size={16}
                  aria-hidden="true"
                  className={cn(
                    isRefreshing &&
                      "animate-spin motion-reduce:animate-none",
                  )}
                />

                <span className="hidden sm:inline">
                  {isRefreshing
                    ? "Refreshing..."
                    : "Refresh"}
                </span>
              </button>
            )}
          </div>

          {/* Profile and welcome message */}

          <div
            className={cn(
              "flex flex-col gap-5",

              "sm:flex-row sm:items-center",

              "sm:gap-6",
            )}
          >
            {/* Student avatar */}

            <div
              className={cn(
                "relative flex size-20",

                "shrink-0",

                "items-center justify-center",

                "overflow-hidden",

                "rounded-full",

                "border-2 border-white/30",

                "bg-white/15",

                "shadow-lg",

                "backdrop-blur-md",

                "sm:size-24",
              )}
            >
              {showAvatarImage ? (
                <img
                  src={normalizedAvatarUrl}
                  alt={`${fullName}'s profile`}
                  referrerPolicy="no-referrer"
                  onError={() => {
                    setFailedAvatarUrl(
                      normalizedAvatarUrl,
                    );
                  }}
                  className={cn(
                    "size-full",

                    "object-cover",
                  )}
                />
              ) : (
                <span
                  aria-hidden="true"
                  className={cn(
                    "text-2xl font-semibold",

                    "tracking-tight",

                    "text-white",

                    "sm:text-3xl",
                  )}
                >
                  {initials}
                </span>
              )}
            </div>

            {/* Welcome text */}

            <div className="min-w-0 flex-1">
              <div
                className={cn(
                  "mb-2 flex items-center gap-2",

                  "text-sm text-blue-100",
                )}
              >
                <Sparkles
                  size={16}
                  aria-hidden="true"
                />

                <span>
                  Your learning journey
                </span>
              </div>

              <h1
                id="student-welcome-title"
                className={cn(
                  "wrap-break-word",

                  "text-2xl font-semibold",

                  "tracking-tight",

                  "sm:text-3xl",

                  "lg:text-4xl",
                )}
              >
                {greeting}, {firstName}!
              </h1>

              <p
                className={cn(
                  "mt-3 max-w-xl",

                  "text-sm leading-relaxed",

                  "text-blue-100",

                  "sm:text-base",
                )}
              >
                Connect with experienced mentors,
                build your skills, and continue
                working toward your learning goals.
              </p>

              {/* Current local date */}

              <div
                className={cn(
                  "mt-4 inline-flex",

                  "items-center gap-2",

                  "text-xs text-blue-100",

                  "sm:text-sm",
                )}
              >
                <CalendarDays
                  size={15}
                  aria-hidden="true"
                />

                <time>
                  {formattedDate}
                </time>
              </div>
            </div>
          </div>

          {/* Profile status */}

          {hasStudentProfile && (
            <div className="mt-6">
              <div
                className={cn(
                  "inline-flex items-center gap-2",

                  "rounded-full",

                  "border border-white/15",

                  "bg-white/10",

                  "px-3 py-1.5",

                  "text-xs font-medium",

                  "text-blue-50",
                )}
              >
                <UserRound
                  size={14}
                  aria-hidden="true"
                />

                <span>
                  Student profile created
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ================================================== */}
      {/* MISSING STUDENT PROFILE NOTICE                     */}
      {/* ================================================== */}

      {isProfileMissing &&
        !hasStudentProfile && (
          <div
            className={cn(
              "flex flex-col gap-4",

              "rounded-panel",

              "border border-border",

              "bg-surface",

              "p-4 sm:p-5",

              "shadow-soft",

              "sm:flex-row sm:items-center",
            )}
          >
            {/* Profile icon */}

            <div
              className={cn(
                "flex size-12 shrink-0",

                "items-center justify-center",

                "rounded-control",

                "bg-primary-soft",

                "text-primary",
              )}
            >
              <UserRoundPlus
                size={23}
                strokeWidth={1.8}
                aria-hidden="true"
              />
            </div>

            {/* Profile notice */}

            <div className="min-w-0 flex-1">
              <h2
                className={cn(
                  "text-sm font-semibold",

                  "text-foreground",

                  "sm:text-base",
                )}
              >
                Create your student profile
              </h2>

              <p
                className={cn(
                  "mt-1 text-sm",

                  "leading-relaxed",

                  "text-muted-foreground",
                )}
              >
                Add your education, skills,
                interests, and learning goals
                to help mentors understand
                your requirements.
              </p>
            </div>

            {/* Profile action */}

            <Link
              to={APP_ROUTES.PROFILE}
              className={cn(
                "inline-flex min-h-11",

                "shrink-0",

                "items-center justify-center",

                "gap-2",

                "rounded-control",

                "bg-primary px-4 py-2",

                "text-sm font-medium",

                "text-primary-foreground",

                "transition-smooth",

                "hover:bg-primary-hover",

                "focus-visible:outline-none",

                "focus-visible:ring-2",

                "focus-visible:ring-ring",

                "focus-visible:ring-offset-2",
              )}
            >
              Create Profile

              <ArrowRight
                size={16}
                aria-hidden="true"
              />
            </Link>
          </div>
        )}
    </section>
  );
}

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default StudentWelcome;