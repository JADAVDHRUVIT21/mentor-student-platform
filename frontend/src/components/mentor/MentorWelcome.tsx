/**
 * Mentor Student Platform
 * Personalized Mentor Dashboard Welcome
 */

import {
  useEffect,
  useState,
} from "react";

import {
  ArrowRight,
  CalendarDays,
  GraduationCap,
  Moon,
  RefreshCw,
  Sparkles,
  Sun,
  Sunrise,
  UserRound,
} from "lucide-react";

import { Link } from "react-router-dom";

import { APP_ROUTES } from "../../config/navigation";

import { cn } from "../../utils/cn";

// ============================================================
// COMPONENT PROPS
// ============================================================

export interface MentorWelcomeProps {
  fullName: string;

  avatarUrl?: string | null;

  hasMentorProfile: boolean;

  isProfileMissing?: boolean;

  isRefreshing?: boolean;

  onRefresh?: () => void | Promise<void>;

  className?: string;
}

// ============================================================
// GREETING CONFIGURATION
// ============================================================

function getGreeting(date: Date) {
  const hour = date.getHours();

  if (hour >= 5 && hour < 12) {
    return {
      title: "Good morning",
      icon: Sunrise,
    };
  }

  if (hour >= 12 && hour < 17) {
    return {
      title: "Good afternoon",
      icon: Sun,
    };
  }

  if (hour >= 17 && hour < 21) {
    return {
      title: "Good evening",
      icon: Moon,
    };
  }

  return {
    title: "Welcome back",
    icon: Sparkles,
  };
}

// ============================================================
// NAME UTILITIES
// ============================================================

function getFirstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] || "Mentor";
}

function getInitials(fullName: string): string {
  const names = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (names.length === 0) {
    return "M";
  }

  if (names.length === 1) {
    return Array.from(names[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();
  }

  return (
    (Array.from(names[0])[0] ?? "") +
    (Array.from(names[names.length - 1])[0] ?? "")
  ).toUpperCase();
}

// ============================================================
// DATE FORMATTING
// ============================================================

function formatDashboardDate(date: Date): string {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

// ============================================================
// WELCOME AVATAR
// ============================================================

interface WelcomeAvatarProps {
  fullName: string;
  avatarUrl?: string | null;
}

function WelcomeAvatar({
  fullName,
  avatarUrl,
}: WelcomeAvatarProps) {
  const [failedUrl, setFailedUrl] =
    useState<string | null>(null);

  const showImage =
    Boolean(avatarUrl) &&
    avatarUrl !== failedUrl;

  return (
    <div
      className={cn(
        "relative flex shrink-0 items-center",
        "justify-center overflow-hidden rounded-full",
        "size-14 sm:size-16 lg:size-20",
        "border border-white/30",
        "bg-white/20 text-white",
        "shadow-lg backdrop-blur-xl",
      )}
    >
      {showImage ? (
        <img
          src={avatarUrl ?? undefined}
          alt={`${fullName}'s profile`}
          referrerPolicy="no-referrer"
          className="size-full object-cover"
          onError={() =>
            setFailedUrl(avatarUrl ?? null)
          }
        />
      ) : (
        <span
          aria-hidden="true"
          className="text-xl font-semibold sm:text-2xl"
        >
          {getInitials(fullName)}
        </span>
      )}
    </div>
  );
}

// ============================================================
// MENTOR WELCOME COMPONENT
// ============================================================

export function MentorWelcome({
  fullName,
  avatarUrl,
  hasMentorProfile,
  isProfileMissing = false,
  isRefreshing = false,
  onRefresh,
  className,
}: MentorWelcomeProps) {
  const [currentDate, setCurrentDate] = useState(
    () => new Date(),
  );

  // Keep greeting and date updated while dashboard is open.
  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrentDate(new Date());
    }, 60_000);

    return () => {
      window.clearInterval(timer);
    };
  }, []);

  const greeting = getGreeting(currentDate);

  const GreetingIcon = greeting.icon;

  const firstName = getFirstName(fullName);

  return (
    <section
      aria-labelledby="mentor-welcome-title"
      className={cn(
        "relative isolate overflow-hidden",
        "rounded-window",
        "border border-blue-400/20",
        "bg-linear-to-br",
        "from-blue-600 via-blue-600 to-indigo-700",
        "dark:from-blue-700 dark:via-blue-800",
        "dark:to-indigo-950",
        "text-white shadow-card",
        className,
      )}
    >
      {/* Decorative background */}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div
          className={cn(
            "absolute -right-20 -top-28",
            "size-80 rounded-full",
            "bg-white/10 blur-3xl",
          )}
        />

        <div
          className={cn(
            "absolute -bottom-36 right-24",
            "size-80 rounded-full",
            "bg-cyan-300/15 blur-3xl",
          )}
        />

        <div
          className={cn(
            "absolute -right-12 -top-12",
            "size-64 rounded-full",
            "border border-white/10",
          )}
        />

        <div
          className={cn(
            "absolute -right-24 -top-24",
            "size-96 rounded-full",
            "border border-white/10",
          )}
        />

        <div
          className={cn(
            "absolute bottom-6 right-10",
            "hidden lg:block",
            "rotate-[-12deg] opacity-[0.07]",
          )}
        >
          <GraduationCap
            size={180}
            strokeWidth={1}
          />
        </div>
      </div>

      {/* Main content */}

      <div
        className={cn(
          "relative z-10",
          "p-5 sm:p-7 lg:p-8",
        )}
      >
        {/* Top row */}

        <div
          className={cn(
            "mb-6 flex flex-wrap",
            "items-center justify-between gap-3",
          )}
        >
          <div
            className={cn(
              "inline-flex items-center gap-2",
              "rounded-full border border-white/20",
              "bg-white/10 px-3 py-1.5",
              "text-xs font-medium",
              "backdrop-blur-md",
            )}
          >
            <GraduationCap
              size={15}
              aria-hidden="true"
            />

            <span>Mentor Workspace</span>
          </div>

          {onRefresh && (
            <button
              type="button"
              onClick={() => {
                void onRefresh();
              }}
              disabled={isRefreshing}
              aria-label={
                isRefreshing
                  ? "Refreshing dashboard"
                  : "Refresh dashboard"
              }
              className={cn(
                "inline-flex min-h-10",
                "items-center justify-center gap-2",
                "rounded-control",
                "border border-white/20",
                "bg-white/10 px-3",
                "text-sm font-medium",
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
                    "motion-safe:animate-spin",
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

        {/* Personalized greeting */}

        <div
          className={cn(
            "flex flex-col gap-4",
            "sm:flex-row sm:items-center sm:gap-5",
          )}
        >
          <WelcomeAvatar
            fullName={fullName}
            avatarUrl={avatarUrl}
          />

          <div className="min-w-0 flex-1">
            <div
              className={cn(
                "mb-2 flex items-center gap-2",
                "text-sm font-medium text-blue-100",
              )}
            >
              <GreetingIcon
                size={17}
                aria-hidden="true"
              />

              <span>{greeting.title}</span>
            </div>

            <h1
              id="mentor-welcome-title"
              className={cn(
                "wrap-break-word",
                "text-2xl font-bold tracking-tight",
                "sm:text-3xl lg:text-4xl",
              )}
            >
              {greeting.title}, {firstName}!
            </h1>

            <p
              className={cn(
                "mt-3 max-w-xl",
                "text-sm leading-relaxed",
                "text-blue-100 sm:text-base",
              )}
            >
              Manage your mentoring sessions, respond
              to student requests, and organize your
              availability — all from your workspace.
            </p>
          </div>
        </div>

        {/* Date and profile status */}

        <div
          className={cn(
            "mt-6 flex flex-wrap",
            "items-center gap-3",
          )}
        >
          <div
            className={cn(
              "inline-flex items-center gap-2",
              "rounded-control",
              "bg-white/10 px-3 py-2",
              "text-xs font-medium sm:text-sm",
              "backdrop-blur-md",
            )}
          >
            <CalendarDays
              size={16}
              aria-hidden="true"
            />

            <time>
              {formatDashboardDate(currentDate)}
            </time>
          </div>

          {hasMentorProfile && (
            <div
              className={cn(
                "inline-flex items-center gap-2",
                "rounded-control",
                "bg-white/10 px-3 py-2",
                "text-xs font-medium sm:text-sm",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "size-2 rounded-full",
                  "bg-emerald-300",
                )}
              />

              <span>Mentor profile created</span>
            </div>
          )}
        </div>

        {/* Profile completion prompt */}

        {isProfileMissing && (
          <div
            className={cn(
              "mt-6 flex flex-col gap-4",
              "rounded-panel",
              "border border-white/20",
              "bg-white/10 p-4",
              "backdrop-blur-md",
              "sm:flex-row sm:items-center",
              "sm:justify-between",
            )}
          >
            <div className="flex items-start gap-3">
              <div
                className={cn(
                  "flex size-10 shrink-0",
                  "items-center justify-center",
                  "rounded-control bg-white/15",
                )}
              >
                <UserRound
                  size={20}
                  aria-hidden="true"
                />
              </div>

              <div className="min-w-0">
                <h2 className="text-sm font-semibold">
                  Create your mentor profile
                </h2>

                <p
                  className={cn(
                    "mt-1 text-xs leading-relaxed",
                    "text-blue-100 sm:text-sm",
                  )}
                >
                  Add your skills, experience, and
                  specialization so students can
                  discover your profile.
                </p>
              </div>
            </div>

            <Link
              to={APP_ROUTES.PROFILE}
              className={cn(
                "inline-flex min-h-11 shrink-0",
                "items-center justify-center gap-2",
                "rounded-control",
                "bg-white px-4 py-2.5",
                "text-sm font-semibold text-blue-700",
                "transition-smooth",
                "hover:bg-blue-50",
                "focus-visible:outline-none",
                "focus-visible:ring-2",
                "focus-visible:ring-white",
                "focus-visible:ring-offset-2",
                "focus-visible:ring-offset-blue-700",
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
      </div>
    </section>
  );
}

export default MentorWelcome;