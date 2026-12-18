/**
 * Mentor Student Platform
 * Student Mentor Discovery Component
 */

import { useState } from "react";

import {
  AlertCircle,
  ArrowRight,
  BriefcaseBusiness,
  Building2,
  Code2,
  GraduationCap,
  RefreshCw,
  Search,
  Users,
} from "lucide-react";

import { Link } from "react-router-dom";

import { APP_ROUTES } from "../../config/navigation";

import type {
  MentorPublicProfileResponse,
} from "../../types/mentor";

import { cn } from "../../utils/cn";

// ============================================================
// COMPONENT PROPS
// ============================================================

export interface StudentMentorDiscoveryProps {
  mentors: readonly MentorPublicProfileResponse[];

  total?: number | null;

  hasMore?: boolean;

  isLoading?: boolean;

  isFetching?: boolean;

  isError?: boolean;

  errorMessage?: string | null;

  onRetry?: () => void | Promise<void>;

  className?: string;
}

// ============================================================
// CONFIGURATION
// ============================================================

const MAX_VISIBLE_SKILLS = 4;

const numberFormatter = new Intl.NumberFormat();

// ============================================================
// AVATAR INITIALS
// ============================================================

function getInitials(fullName: string): string {
  const words = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) {
    return "M";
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
// EXPERIENCE FORMATTER
// ============================================================

function formatExperience(
  years: number | null | undefined,
): string | null {
  if (
    typeof years !== "number" ||
    !Number.isFinite(years) ||
    years < 0
  ) {
    return null;
  }

  if (years === 0) {
    return "Less than 1 year of experience";
  }

  if (years === 1) {
    return "1 year of experience";
  }

  return `${numberFormatter.format(years)} years of experience`;
}

// ============================================================
// SKILL NORMALIZATION
// ============================================================

function normalizeSkills(
  skills: readonly string[] | null | undefined,
): string[] {
  if (!Array.isArray(skills)) {
    return [];
  }

  const uniqueSkills = new Map<string, string>();

  for (const skill of skills) {
    if (typeof skill !== "string") {
      continue;
    }

    const normalizedSkill = skill.trim();

    if (!normalizedSkill) {
      continue;
    }

    const key = normalizedSkill.toLowerCase();

    if (!uniqueSkills.has(key)) {
      uniqueSkills.set(
        key,
        normalizedSkill,
      );
    }
  }

  return Array.from(uniqueSkills.values());
}

// ============================================================
// MENTOR AVATAR PROPS
// ============================================================

interface MentorAvatarProps {
  fullName: string;

  avatarUrl?: string | null;

  isAvailable: boolean;
}

// ============================================================
// MENTOR AVATAR
// ============================================================

function MentorAvatar({
  fullName,
  avatarUrl,
  isAvailable,
}: MentorAvatarProps) {
  const [failedUrl, setFailedUrl] =
    useState<string | null>(null);

  const normalizedUrl =
    avatarUrl?.trim() || null;

  const showImage =
    normalizedUrl !== null &&
    normalizedUrl !== failedUrl;

  return (
    <div className="relative shrink-0">
      <div
        className={cn(
          "flex size-14",
          "items-center justify-center",
          "overflow-hidden rounded-full",
          "border border-border",
          "bg-primary-soft text-primary",
          "sm:size-16",
        )}
      >
        {showImage ? (
          <img
            src={normalizedUrl}
            alt={`${fullName}'s profile`}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => {
              setFailedUrl(normalizedUrl);
            }}
            className="size-full object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="text-lg font-semibold"
          >
            {getInitials(fullName)}
          </span>
        )}
      </div>

      {isAvailable && (
        <span
          aria-hidden="true"
          className={cn(
            "absolute bottom-0 right-0",
            "size-3.5 rounded-full",
            "border-2 border-background",
            "bg-success",
          )}
        />
      )}
    </div>
  );
}

// ============================================================
// MENTOR DISCOVERY CARD PROPS
// ============================================================

export interface StudentMentorCardProps {
  mentor: MentorPublicProfileResponse;
}

// ============================================================
// INDIVIDUAL MENTOR CARD
// ============================================================

export function StudentMentorCard({
  mentor,
}: StudentMentorCardProps) {
  const fullName =
    mentor.user.full_name.trim() ||
    "Mentor";

  const headline =
    mentor.headline?.trim() || null;

  const specialization =
    mentor.specialization?.trim() || null;

  const company =
    mentor.company?.trim() || null;

  const jobTitle =
    mentor.job_title?.trim() || null;

  const experience =
    formatExperience(
      mentor.experience_years,
    );

  const skills =
    normalizeSkills(mentor.skills);

  const visibleSkills =
    skills.slice(0, MAX_VISIBLE_SKILLS);

  const remainingSkills =
    Math.max(
      0,
      skills.length - MAX_VISIBLE_SKILLS,
    );

  const isAvailable =
    mentor.is_available === true;

  const professionalTitle =
    jobTitle || headline;

  return (
    <article
      className={cn(
        "group flex h-full min-w-0 flex-col",
        "rounded-panel",
        "border border-border",
        "bg-background",
        "p-4 sm:p-5",
        "transition-smooth",
        "hover:border-primary/30",
        "hover:shadow-card",
      )}
    >
      {/* ================================================== */}
      {/* MENTOR PROFILE HEADER                              */}
      {/* ================================================== */}

      <div className="flex items-start gap-3">
        <MentorAvatar
          fullName={fullName}
          avatarUrl={mentor.user.avatar_url}
          isAvailable={isAvailable}
        />

        <div className="min-w-0 flex-1">
          <h3
            className={cn(
              "wrap-break-word",
              "text-base font-semibold",
              "tracking-tight",
              "text-foreground",
            )}
          >
            {fullName}
          </h3>

          {professionalTitle && (
            <p
              className={cn(
                "mt-1 line-clamp-2",
                "wrap-break-word",
                "text-sm leading-relaxed",
                "text-muted-foreground",
              )}
            >
              {professionalTitle}
            </p>
          )}

          {specialization && (
            <div
              className={cn(
                "mt-2 flex items-start gap-1.5",
                "text-xs font-medium",
                "text-primary",
              )}
            >
              <GraduationCap
                size={15}
                aria-hidden="true"
                className="shrink-0"
              />

              <span className="min-w-0 wrap-break-word">
                {specialization}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* ================================================== */}
      {/* AVAILABILITY STATUS                                */}
      {/* ================================================== */}

      <div className="mt-4">
        <span
          className={cn(
            "inline-flex items-center gap-1.5",
            "rounded-full",
            "px-2.5 py-1",
            "text-xs font-medium",
            isAvailable
              ? "bg-success-soft text-success"
              : "bg-surface-secondary text-muted-foreground",
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "size-1.5 rounded-full",
              isAvailable
                ? "bg-success"
                : "bg-muted-foreground",
            )}
          />

          {isAvailable
            ? "Available for mentoring"
            : "Currently unavailable"}
        </span>
      </div>

      {/* ================================================== */}
      {/* PROFESSIONAL HEADLINE                              */}
      {/* ================================================== */}

      {headline &&
        headline !== professionalTitle && (
          <p
            className={cn(
              "mt-4 line-clamp-2",
              "wrap-break-word",
              "text-sm leading-relaxed",
              "text-muted-foreground",
            )}
          >
            {headline}
          </p>
        )}

      {/* ================================================== */}
      {/* PROFESSIONAL INFORMATION                           */}
      {/* ================================================== */}

      {(company || experience) && (
        <div
          className={cn(
            "mt-4 space-y-3",
            "rounded-control",
            "bg-surface-secondary",
            "p-3",
          )}
        >
          {company && (
            <div className="flex items-start gap-2.5">
              <Building2
                size={16}
                aria-hidden="true"
                className="mt-0.5 shrink-0 text-muted-foreground"
              />

              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">
                  Company
                </p>

                <p className="mt-0.5 wrap-break-word text-sm font-medium text-foreground">
                  {company}
                </p>
              </div>
            </div>
          )}

          {experience && (
            <div className="flex items-start gap-2.5">
              <BriefcaseBusiness
                size={16}
                aria-hidden="true"
                className="mt-0.5 shrink-0 text-muted-foreground"
              />

              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">
                  Experience
                </p>

                <p className="mt-0.5 text-sm font-medium text-foreground">
                  {experience}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================== */}
      {/* MENTOR BIOGRAPHY                                   */}
      {/* ================================================== */}

      {mentor.user.bio?.trim() && (
        <p
          className={cn(
            "mt-4 line-clamp-3",
            "wrap-break-word",
            "text-sm leading-relaxed",
            "text-muted-foreground",
          )}
        >
          {mentor.user.bio}
        </p>
      )}

      {/* ================================================== */}
      {/* TECHNICAL SKILLS                                   */}
      {/* ================================================== */}

      <div className="mt-auto pt-5">
        <div className="mb-2.5 flex items-center gap-2">
          <Code2
            size={15}
            aria-hidden="true"
            className="text-muted-foreground"
          />

          <h4 className="text-xs font-medium text-muted-foreground">
            Technical Skills
          </h4>
        </div>

        {visibleSkills.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {visibleSkills.map((skill) => (
              <span
                key={skill.toLowerCase()}
                title={skill}
                className={cn(
                  "max-w-full truncate",
                  "rounded-full",
                  "border border-border",
                  "bg-surface",
                  "px-2.5 py-1",
                  "text-xs font-medium",
                  "text-foreground",
                )}
              >
                {skill}
              </span>
            ))}

            {remainingSkills > 0 && (
              <span
                className={cn(
                  "rounded-full",
                  "bg-primary-soft",
                  "px-2.5 py-1",
                  "text-xs font-medium",
                  "text-primary",
                )}
              >
                +{remainingSkills} more
              </span>
            )}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            No technical skills listed.
          </p>
        )}
      </div>
    </article>
  );
}

// ============================================================
// MENTOR CARD SKELETON
// ============================================================

function MentorDiscoverySkeleton() {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "rounded-panel",
        "border border-border",
        "bg-background",
        "p-4 sm:p-5",
      )}
    >
      <div className="animate-pulse space-y-4 motion-reduce:animate-none">
        <div className="flex items-center gap-3">
          <div className="size-14 shrink-0 rounded-full bg-surface-secondary" />

          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-4 w-32 max-w-full rounded-full bg-surface-secondary" />

            <div className="h-3 w-full rounded-full bg-surface-secondary" />

            <div className="h-3 w-24 rounded-full bg-surface-secondary" />
          </div>
        </div>

        <div className="h-6 w-36 max-w-full rounded-full bg-surface-secondary" />

        <div className="space-y-3 rounded-control bg-surface-secondary p-3">
          <div className="h-3 w-24 rounded-full bg-muted" />

          <div className="h-4 w-full max-w-36 rounded-full bg-muted" />

          <div className="h-3 w-28 rounded-full bg-muted" />
        </div>

        <div className="h-3 w-full rounded-full bg-surface-secondary" />

        <div className="h-3 w-2/3 rounded-full bg-surface-secondary" />

        <div className="flex flex-wrap gap-2">
          <div className="h-6 w-14 rounded-full bg-surface-secondary" />

          <div className="h-6 w-20 rounded-full bg-surface-secondary" />

          <div className="h-6 w-16 rounded-full bg-surface-secondary" />
        </div>
      </div>
    </div>
  );
}

// ============================================================
// LOADING STATE
// ============================================================

function MentorDiscoveryLoading() {
  return (
    <div
      role="status"
      aria-label="Loading available mentors"
      className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4"
    >
      {Array.from(
        { length: 4 },
        (_, index) => (
          <MentorDiscoverySkeleton
            key={index}
          />
        ),
      )}

      <span className="sr-only">
        Loading available mentors
      </span>
    </div>
  );
}

// ============================================================
// EMPTY STATE
// ============================================================

function MentorDiscoveryEmpty() {
  return (
    <div
      className={cn(
        "flex flex-col",
        "items-center justify-center",
        "rounded-panel",
        "border border-dashed border-border",
        "bg-background",
        "px-4 py-12",
        "text-center",
      )}
    >
      <div
        className={cn(
          "mb-4 flex size-16",
          "items-center justify-center",
          "rounded-window",
          "bg-primary-soft text-primary",
        )}
      >
        <Users
          size={30}
          strokeWidth={1.6}
          aria-hidden="true"
        />
      </div>

      <h3 className="text-base font-semibold text-foreground">
        No available mentors
      </h3>

      <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
        There are currently no mentor profiles
        marked as available. Refresh the dashboard
        later to check for new mentors.
      </p>
    </div>
  );
}

// ============================================================
// ERROR STATE PROPS
// ============================================================

interface MentorDiscoveryErrorProps {
  message?: string | null;

  hasCachedData: boolean;

  isFetching: boolean;

  onRetry?: () => void | Promise<void>;
}

// ============================================================
// ERROR STATE
// ============================================================

function MentorDiscoveryError({
  message,
  hasCachedData,
  isFetching,
  onRetry,
}: MentorDiscoveryErrorProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col gap-3",
        "rounded-panel border p-4",
        "sm:flex-row sm:items-start",
        hasCachedData
          ? "border-warning/20 bg-warning-soft"
          : "border-danger/20 bg-danger-soft",
      )}
    >
      <AlertCircle
        size={21}
        aria-hidden="true"
        className={cn(
          "shrink-0",
          hasCachedData
            ? "text-warning"
            : "text-danger",
        )}
      />

      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-semibold text-foreground">
          {hasCachedData
            ? "Could not refresh mentors"
            : "Unable to load mentors"}
        </h3>

        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          {message ||
            "Something went wrong while loading mentors. Please try again."}
        </p>

        {hasCachedData && (
          <p className="mt-2 text-xs text-muted-foreground">
            Previously loaded mentor profiles
            are displayed below. Availability
            information may be outdated.
          </p>
        )}
      </div>

      {onRetry && (
        <button
          type="button"
          disabled={isFetching}
          onClick={() => {
            void onRetry();
          }}
          className={cn(
            "inline-flex min-h-9 shrink-0",
            "items-center justify-center gap-2",
            "rounded-control",
            "border border-border",
            "bg-surface px-3 py-2",
            "text-xs font-medium",
            "text-foreground",
            "transition-smooth",
            "hover:bg-surface-hover",
            "focus-visible:outline-none",
            "focus-visible:ring-2",
            "focus-visible:ring-ring",
            "disabled:cursor-not-allowed",
            "disabled:opacity-50",
          )}
        >
          <RefreshCw
            size={14}
            aria-hidden="true"
            className={cn(
              isFetching &&
                "animate-spin motion-reduce:animate-none",
            )}
          />

          Retry
        </button>
      )}
    </div>
  );
}

// ============================================================
// STUDENT MENTOR DISCOVERY COMPONENT
// ============================================================

export function StudentMentorDiscovery({
  mentors,

  total = null,

  hasMore = false,

  isLoading = false,

  isFetching = false,

  isError = false,

  errorMessage,

  onRetry,

  className,
}: StudentMentorDiscoveryProps) {
  // ----------------------------------------------------------
  // Available mentor profiles
  // ----------------------------------------------------------

  const availableMentors = mentors.filter(
    (mentor) =>
      mentor.is_available === true,
  );

  const hasMentors =
    availableMentors.length > 0;

  const showLoading =
    isLoading &&
    !hasMentors &&
    !isError;

  const showEmpty =
    !isLoading &&
    !isFetching &&
    !isError &&
    !hasMentors;

  const showRefreshing =
    isFetching && !showLoading;

  const hasValidTotal =
    total !== null &&
    Number.isFinite(total) &&
    total >= 0;

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <section
      aria-labelledby="student-mentor-discovery-title"
      aria-busy={isFetching}
      className={cn(
        "min-w-0 rounded-window",
        "border border-border",
        "bg-surface",
        "p-4 sm:p-5 lg:p-6",
        "shadow-soft",
        "animate-fade-in",
        "motion-reduce:animate-none",
        className,
      )}
    >
      {/* ================================================== */}
      {/* SECTION HEADER                                     */}
      {/* ================================================== */}

      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id="student-mentor-discovery-title"
              className={cn(
                "text-lg font-semibold",
                "tracking-tight",
                "text-foreground",
                "sm:text-xl",
              )}
            >
              Discover Mentors
            </h2>

            {hasValidTotal && (
              <span
                className={cn(
                  "rounded-full",
                  "bg-primary-soft",
                  "px-2.5 py-1",
                  "text-xs font-medium",
                  "tabular-nums text-primary",
                )}
              >
                {numberFormatter.format(total)}
              </span>
            )}
          </div>

          <p className="mt-1 text-sm text-muted-foreground">
            Explore mentors who are available
            for mentoring.
          </p>
        </div>

        <Link
          to={APP_ROUTES.STUDENT.DISCOVER_MENTORS}
          className={cn(
            "inline-flex min-h-9",
            "items-center justify-center gap-2",
            "rounded-control",
            "px-2 py-1",
            "text-sm font-medium",
            "text-primary",
            "transition-smooth",
            "hover:bg-primary-soft",
            "focus-visible:outline-none",
            "focus-visible:ring-2",
            "focus-visible:ring-ring",
          )}
        >
          <Search
            size={15}
            aria-hidden="true"
          />

          Find Mentors

          <ArrowRight
            size={15}
            aria-hidden="true"
          />
        </Link>
      </div>

      {/* ================================================== */}
      {/* BACKGROUND REFRESH                                 */}
      {/* ================================================== */}

      {showRefreshing && (
        <div
          role="status"
          className="mb-3 flex items-center gap-2 text-xs text-muted-foreground"
        >
          <RefreshCw
            size={13}
            aria-hidden="true"
            className="animate-spin motion-reduce:animate-none"
          />

          Updating mentors...
        </div>
      )}

      {/* ================================================== */}
      {/* ERROR STATE                                        */}
      {/* ================================================== */}

      {isError && (
        <div className={cn(hasMentors && "mb-4")}>
          <MentorDiscoveryError
            message={errorMessage}
            hasCachedData={hasMentors}
            isFetching={isFetching}
            onRetry={onRetry}
          />
        </div>
      )}

      {/* ================================================== */}
      {/* LOADING STATE                                      */}
      {/* ================================================== */}

      {showLoading && (
        <MentorDiscoveryLoading />
      )}

      {/* ================================================== */}
      {/* EMPTY STATE                                        */}
      {/* ================================================== */}

      {showEmpty && (
        <MentorDiscoveryEmpty />
      )}

      {/* ================================================== */}
      {/* ACTUAL MENTOR PROFILES                             */}
      {/* ================================================== */}

      {hasMentors && (
        <div
          className={cn(
            "grid grid-cols-1 gap-3",
            "sm:grid-cols-2 sm:gap-4",
          )}
        >
          {availableMentors.map((mentor) => (
            <StudentMentorCard
              key={mentor.id}
              mentor={mentor}
            />
          ))}
        </div>
      )}

      {/* ================================================== */}
      {/* AVAILABILITY INFORMATION                           */}
      {/* ================================================== */}

      {hasMentors && (
        <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
          Mentor availability indicates willingness
          to accept mentoring requests. Individual
          booking time slots must be checked before
          scheduling a session.
        </p>
      )}

      {/* ================================================== */}
      {/* PAGINATION FOOTER                                  */}
      {/* ================================================== */}

      {hasMentors && hasMore && (
        <div
          className={cn(
            "mt-4 flex flex-wrap",
            "items-center justify-between gap-3",
            "border-t border-border pt-4",
          )}
        >
          <p className="text-xs text-muted-foreground">
            {hasValidTotal
              ? `Showing ${availableMentors.length} of ${numberFormatter.format(total)} available mentors`
              : `Showing ${availableMentors.length} available mentors`}
          </p>

          <Link
            to={APP_ROUTES.STUDENT.DISCOVER_MENTORS}
            className={cn(
              "inline-flex items-center gap-1.5",
              "rounded-control px-2 py-1",
              "text-sm font-medium text-primary",
              "transition-smooth",
              "hover:bg-primary-soft",
              "focus-visible:outline-none",
              "focus-visible:ring-2",
              "focus-visible:ring-ring",
            )}
          >
            Explore All Mentors

            <ArrowRight
              size={15}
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

export default StudentMentorDiscovery;