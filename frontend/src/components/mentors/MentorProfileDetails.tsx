/**
 * Mentor Student Platform
 * Mentor Profile Details Dialog
 */

import {
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import {
  AlertCircle,
  ArrowUpRight,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  Code2,
  Globe,
  GraduationCap,
  LoaderCircle,
  RefreshCw,
  UserRound,
  X,
} from "lucide-react";

import type { LucideIcon } from "lucide-react";

import type {
  MentorPublicProfileResponse,
} from "../../types/mentor";

import { cn } from "../../utils/cn";

// ============================================================
// COMPONENT PROPS
// ============================================================

export interface MentorProfileDetailsProps {
  isOpen: boolean;

  mentor: MentorPublicProfileResponse | null;

  isLoading?: boolean;

  isFetching?: boolean;

  isError?: boolean;

  errorMessage?: string | null;

  onClose: () => void;

  onRetry: () => void | Promise<void>;

  onBookSession?: (
    mentor: MentorPublicProfileResponse,
  ) => void;

  bookingEnabled?: boolean;

  className?: string;
}

// ============================================================
// SHARED BUTTON STYLES
// ============================================================

const SECONDARY_BUTTON_CLASS_NAME = cn(
  "inline-flex min-h-11",
  "items-center justify-center gap-2",
  "rounded-control",
  "border border-border",
  "bg-surface px-4 py-2",
  "text-sm font-medium text-foreground",
  "transition-smooth",
  "hover:bg-surface-hover",
  "focus-visible:outline-none",
  "focus-visible:ring-2",
  "focus-visible:ring-ring",
  "disabled:cursor-not-allowed",
  "disabled:opacity-50",
);

const PRIMARY_BUTTON_CLASS_NAME = cn(
  "inline-flex min-h-11",
  "items-center justify-center gap-2",
  "rounded-control",
  "bg-primary px-4 py-2.5",
  "text-sm font-semibold",
  "text-primary-foreground",
  "transition-smooth",
  "hover:bg-primary-hover",
  "focus-visible:outline-none",
  "focus-visible:ring-2",
  "focus-visible:ring-ring",
  "disabled:cursor-not-allowed",
  "disabled:opacity-50",
);

// ============================================================
// SAFE EXTERNAL URL
// ============================================================

function getSafeExternalUrl(
  value?: string | null,
): string | null {
  if (!value?.trim()) {
    return null;
  }

  try {
    const url = new URL(value.trim());

    if (
      url.protocol !== "https:" &&
      url.protocol !== "http:"
    ) {
      return null;
    }

    if (url.username || url.password) {
      return null;
    }

    return url.href;
  } catch {
    return null;
  }
}

// ============================================================
// AVATAR INITIALS
// ============================================================

function getInitials(fullName: string): string {
  return (
    fullName
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) =>
        Array.from(part)[0]?.toUpperCase() ?? "",
      )
      .join("") || "M"
  );
}

// ============================================================
// EXPERIENCE FORMATTER
// ============================================================

function formatExperience(
  years?: number | null,
): string | null {
  if (
    typeof years !== "number" ||
    !Number.isFinite(years) ||
    years < 0
  ) {
    return null;
  }

  if (years === 0) {
    return "Less than 1 year";
  }

  return `${years} ${
    years === 1 ? "year" : "years"
  }`;
}

// ============================================================
// PROFILE AVATAR
// ============================================================

interface ProfileAvatarProps {
  fullName: string;

  avatarUrl?: string | null;
}

function ProfileAvatar({
  fullName,
  avatarUrl,
}: ProfileAvatarProps) {
  const [failedUrl, setFailedUrl] =
    useState<string | null>(null);

  const safeUrl =
    getSafeExternalUrl(avatarUrl);

  const showImage =
    safeUrl !== null &&
    failedUrl !== safeUrl;

  return (
    <div
      className={cn(
        "flex size-24 shrink-0",
        "items-center justify-center",
        "overflow-hidden rounded-full",
        "border-4 border-surface",
        "bg-primary-soft text-primary",
        "shadow-card",
        "sm:size-28",
      )}
    >
      {showImage && safeUrl ? (
        <img
          src={safeUrl}
          alt={`${fullName}'s profile`}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => {
            setFailedUrl(safeUrl);
          }}
          className="size-full object-cover"
        />
      ) : (
        <span
          aria-hidden="true"
          className="text-3xl font-semibold sm:text-4xl"
        >
          {getInitials(fullName)}
        </span>
      )}
    </div>
  );
}

// ============================================================
// AVAILABILITY STATUS
// ============================================================

function ProfileAvailability({
  isAvailable,
}: {
  isAvailable?: boolean | null;
}) {
  const available =
    isAvailable === true;

  const label =
    available
      ? "Available for mentoring"
      : isAvailable === false
        ? "Currently unavailable"
        : "Availability not specified";

  return (
    <span
      className={cn(
        "inline-flex max-w-full",
        "items-center gap-2",
        "rounded-full border",
        "px-3 py-1.5",
        "text-xs font-semibold",

        available
          ? "border-success/20 bg-success-soft text-success"
          : "border-border bg-surface-secondary text-muted-foreground",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-2 shrink-0 rounded-full",

          available
            ? "bg-success"
            : "bg-muted-foreground",
        )}
      />

      {label}
    </span>
  );
}

// ============================================================
// PROFESSIONAL INFORMATION ITEM
// ============================================================

interface ProfileInformationItemProps {
  label: string;

  value: string;

  icon: typeof BriefcaseBusiness;
}

function ProfileInformationItem({
  label,
  value,
  icon: Icon,
}: ProfileInformationItemProps) {
  return (
    <div
      className={cn(
        "flex min-w-0 items-start gap-3",
        "rounded-panel",
        "border border-border",
        "bg-surface-secondary/50",
        "p-3.5 sm:p-4",
      )}
    >
      <div
        className={cn(
          "flex size-10 shrink-0",
          "items-center justify-center",
          "rounded-control",
          "bg-primary-soft text-primary",
        )}
      >
        <Icon
          size={19}
          strokeWidth={1.8}
          aria-hidden="true"
        />
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">
          {label}
        </p>

        <p className="mt-1 wrap-break-word text-sm font-semibold text-foreground">
          {value}
        </p>
      </div>
    </div>
  );
}

// ============================================================
// SOCIAL PROFILE LINK
// ============================================================

interface ProfileSocialLinkProps {
  label: string;

  description: string;

  url: string;

  icon: LucideIcon;
}

function ProfileSocialLink({
  label,
  description,
  url,
  icon: Icon,
}: ProfileSocialLinkProps) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${label}, opens in a new tab`}
      className={cn(
        "group flex min-w-0",
        "items-center gap-3",
        "rounded-panel",
        "border border-border",
        "bg-surface p-3.5",
        "transition-smooth",
        "hover:border-primary/30",
        "hover:bg-surface-hover",
        "focus-visible:outline-none",
        "focus-visible:ring-2",
        "focus-visible:ring-ring",
      )}
    >
      <div
        className={cn(
          "flex size-10 shrink-0",
          "items-center justify-center",
          "rounded-control",
          "bg-surface-secondary",
          "text-foreground",
        )}
      >
        <Icon
          size={21}
          strokeWidth={1.8}
          aria-hidden="true"
        />
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-foreground">
          {label}
        </p>

        <p className="mt-0.5 text-xs text-muted-foreground">
          {description}
        </p>
      </div>

      <ArrowUpRight
        size={17}
        aria-hidden="true"
        className="shrink-0 text-muted-foreground group-hover:text-primary"
      />
    </a>
  );
}

// ============================================================
// PROFILE LOADING SKELETON
// ============================================================

export function MentorProfileDetailsSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading mentor profile"
      className="space-y-6"
    >
      <span className="sr-only">
        Loading mentor profile...
      </span>

      <div
        aria-hidden="true"
        className="animate-pulse space-y-6 motion-reduce:animate-none"
      >
        <div className="h-32 rounded-panel bg-surface-secondary" />

        <div className="flex items-center gap-4">
          <div className="size-24 shrink-0 rounded-full bg-surface-secondary" />

          <div className="flex-1 space-y-3">
            <div className="h-6 w-2/3 rounded bg-surface-secondary" />

            <div className="h-4 w-full rounded bg-surface-secondary" />

            <div className="h-6 w-36 rounded-full bg-surface-secondary" />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {Array.from(
            { length: 4 },
            (_, index) => (
              <div
                key={index}
                className="h-20 rounded-panel bg-surface-secondary"
              />
            ),
          )}
        </div>

        <div className="space-y-3">
          <div className="h-5 w-24 rounded bg-surface-secondary" />

          <div className="h-4 w-full rounded bg-surface-secondary" />

          <div className="h-4 w-full rounded bg-surface-secondary" />

          <div className="h-4 w-3/4 rounded bg-surface-secondary" />
        </div>

        <div className="flex flex-wrap gap-2">
          {[20, 24, 16, 28].map(
            (width, index) => (
              <div
                key={index}
                style={{
                  width: `${width * 4}px`,
                }}
                className="h-7 rounded-full bg-surface-secondary"
              />
            ),
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================
// PROFILE ERROR STATE
// ============================================================

interface ProfileErrorProps {
  message?: string | null;

  isFetching?: boolean;

  onRetry: () => void | Promise<void>;
}

function ProfileError({
  message,
  isFetching = false,
  onRetry,
}: ProfileErrorProps) {
  return (
    <div
      role="alert"
      className="flex min-h-72 flex-col items-center justify-center px-4 py-10 text-center"
    >
      <div className="flex size-20 items-center justify-center rounded-3xl bg-danger-soft text-danger">
        <AlertCircle
          size={36}
          strokeWidth={1.5}
          aria-hidden="true"
        />
      </div>

      <h3 className="mt-5 text-xl font-semibold text-foreground">
        Unable to load mentor profile
      </h3>

      <p className="mt-2 max-w-sm wrap-break-word text-sm leading-relaxed text-muted-foreground">
        {message?.trim() ||
          "The mentor profile could not be retrieved. Please try again."}
      </p>

      <button
        type="button"
        disabled={isFetching}
        onClick={() => {
          void onRetry();
        }}
        className={cn(
          PRIMARY_BUTTON_CLASS_NAME,
          "mt-5",
        )}
      >
        <RefreshCw
          size={16}
          aria-hidden="true"
          className={cn(
            isFetching &&
              "animate-spin motion-reduce:animate-none",
          )}
        />

        {isFetching
          ? "Retrying..."
          : "Try Again"}
      </button>
    </div>
  );
}

// ============================================================
// MENTOR PROFILE CONTENT
// ============================================================

function MentorProfileContent({
  mentor,
}: {
  mentor: MentorPublicProfileResponse;
}) {
  const fullName =
    mentor.user.full_name.trim() || "Mentor";

  const headline =
    mentor.headline?.trim() || "";

  const specialization =
    mentor.specialization?.trim() || "";

  const jobTitle =
    mentor.job_title?.trim() || "";

  const company =
    mentor.company?.trim() || "";

  const bio =
    mentor.user.bio?.trim() || "";

  const experience =
    formatExperience(mentor.experience_years);

  const skills = Array.from(
    new Set(
      (mentor.skills ?? [])
        .map((skill) => skill.trim())
        .filter(Boolean),
    ),
  );

  const githubUrl =
    getSafeExternalUrl(mentor.github_url);

  const linkedinUrl =
    getSafeExternalUrl(mentor.linkedin_url);

  const portfolioUrl =
    getSafeExternalUrl(mentor.portfolio_url);

  const hasProfessionalInformation =
    Boolean(
      specialization ||
      jobTitle ||
      company ||
      experience,
    );

  const hasSocialLinks =
    Boolean(
      githubUrl ||
      linkedinUrl ||
      portfolioUrl,
    );

  return (
    <div className="min-w-0 space-y-7">
      {/* ================================================ */}
      {/* PROFILE COVER                                    */}
      {/* ================================================ */}

      <div>
        <div
          aria-hidden="true"
          className={cn(
            "relative h-32 overflow-hidden",
            "rounded-panel",
            "bg-linear-to-br",
            "from-blue-500/20",
            "via-indigo-500/15",
            "to-violet-500/25",
            "sm:h-40",
          )}
        >
          <div className="absolute -right-10 -top-20 size-64 rounded-full border border-primary/15 bg-primary/5" />

          <div className="absolute -bottom-20 right-24 size-48 rounded-full border border-primary/10" />

          <GraduationCap
            size={64}
            strokeWidth={1.2}
            className="absolute right-7 top-7 text-primary/25"
          />
        </div>

        <div className="relative -mt-12 px-3 sm:-mt-14 sm:px-5">
          <ProfileAvatar
            fullName={fullName}
            avatarUrl={mentor.user.avatar_url}
          />

          <div className="mt-4 space-y-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                Mentor Profile
              </p>

              <h3 className="mt-1 wrap-break-word text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                {fullName}
              </h3>

              {headline && (
                <p className="mt-2 wrap-break-word text-sm leading-relaxed text-muted-foreground sm:text-base">
                  {headline}
                </p>
              )}
            </div>

            <ProfileAvailability
              isAvailable={mentor.is_available}
            />
          </div>
        </div>
      </div>

      {/* ================================================ */}
      {/* PROFESSIONAL INFORMATION                         */}
      {/* ================================================ */}

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <BriefcaseBusiness
            size={19}
            aria-hidden="true"
            className="text-primary"
          />

          <h4 className="text-base font-semibold text-foreground">
            Professional Information
          </h4>
        </div>

        {hasProfessionalInformation ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {specialization && (
              <ProfileInformationItem
                label="Specialization"
                value={specialization}
                icon={GraduationCap}
              />
            )}

            {jobTitle && (
              <ProfileInformationItem
                label="Professional Role"
                value={jobTitle}
                icon={BriefcaseBusiness}
              />
            )}

            {company && (
              <ProfileInformationItem
                label="Company"
                value={company}
                icon={Building2}
              />
            )}

            {experience && (
              <ProfileInformationItem
                label="Experience"
                value={experience}
                icon={Clock}
              />
            )}
          </div>
        ) : (
          <p className="rounded-panel border border-border bg-surface-secondary p-4 text-sm text-muted-foreground">
            No professional information has been provided.
          </p>
        )}
      </section>

      {/* ================================================ */}
      {/* BIOGRAPHY                                        */}
      {/* ================================================ */}

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <UserRound
            size={19}
            aria-hidden="true"
            className="text-primary"
          />

          <h4 className="text-base font-semibold text-foreground">
            About the Mentor
          </h4>
        </div>

        <div className="rounded-panel border border-border bg-surface-secondary/50 p-4 sm:p-5">
          <p className="whitespace-pre-wrap wrap-break-word text-sm leading-7 text-muted-foreground">
            {bio ||
              "This mentor has not added a biography yet."}
          </p>
        </div>
      </section>

      {/* ================================================ */}
      {/* TECHNICAL SKILLS                                 */}
      {/* ================================================ */}

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Code2
            size={19}
            aria-hidden="true"
            className="text-primary"
          />

          <h4 className="text-base font-semibold text-foreground">
            Technical Skills
          </h4>

          {skills.length > 0 && (
            <span className="text-xs text-muted-foreground">
              ({skills.length})
            </span>
          )}
        </div>

        {skills.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {skills.map((skill) => (
              <span
                key={skill}
                className={cn(
                  "max-w-full wrap-break-word",
                  "rounded-full",
                  "border border-primary/15",
                  "bg-primary-soft",
                  "px-3 py-1.5",
                  "text-xs font-medium",
                  "text-primary",
                )}
              >
                {skill}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            No technical skills have been listed.
          </p>
        )}
      </section>

      {/* ================================================ */}
      {/* SOCIAL AND PROFESSIONAL LINKS                    */}
      {/* ================================================ */}

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Globe
            size={19}
            aria-hidden="true"
            className="text-primary"
          />

          <h4 className="text-base font-semibold text-foreground">
            Professional Links
          </h4>
        </div>

        {hasSocialLinks ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {githubUrl && (
              <ProfileSocialLink
                label="GitHub"
                description="View repositories"
                url={githubUrl}
                icon={Code2}
              />
            )}

            {linkedinUrl && (
              <ProfileSocialLink
                label="LinkedIn"
                description="Professional profile"
                url={linkedinUrl}
                icon={BriefcaseBusiness}
              />
            )}

            {portfolioUrl && (
              <ProfileSocialLink
                label="Portfolio"
                description="Explore professional work"
                url={portfolioUrl}
                icon={Globe}
              />
            )}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            No professional links have been provided.
          </p>
        )}
      </section>

      {/* ================================================ */}
      {/* MENTORING AVAILABILITY                           */}
      {/* ================================================ */}

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <CalendarDays
            size={19}
            aria-hidden="true"
            className="text-primary"
          />

          <h4 className="text-base font-semibold text-foreground">
            Mentoring Availability
          </h4>
        </div>

        <div
          className={cn(
            "flex items-start gap-3",
            "rounded-panel border p-4",

            mentor.is_available === true
              ? "border-success/20 bg-success-soft"
              : "border-border bg-surface-secondary",
          )}
        >
          {mentor.is_available === true ? (
            <CheckCircle2
              size={21}
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-success"
            />
          ) : (
            <Clock
              size={21}
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-muted-foreground"
            />
          )}

          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">
              {mentor.is_available === true
                ? "Accepting mentoring requests"
                : mentor.is_available === false
                  ? "Not currently accepting requests"
                  : "Availability not specified"}
            </p>

            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {mentor.is_available === true
                ? "Session booking depends on the mentor's actual available time slots."
                : "Check this profile again later for updated mentoring availability."}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

// ============================================================
// COMPLETE MENTOR PROFILE DETAILS DIALOG
// ============================================================

export function MentorProfileDetails({
  isOpen,

  mentor,

  isLoading = false,

  isFetching = false,

  isError = false,

  errorMessage = null,

  onClose,

  onRetry,

  onBookSession,

  bookingEnabled = false,

  className,
}: MentorProfileDetailsProps) {
  const dialogRef =
    useRef<HTMLDialogElement>(null);

  const closeButtonRef =
    useRef<HTMLButtonElement>(null);

  const scrollContainerRef =
    useRef<HTMLDivElement>(null);

  const titleId = useId();

  const descriptionId = useId();

  // ==========================================================
  // DIALOG LIFECYCLE
  // ==========================================================

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog || !isOpen) {
      return;
    }

    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const previousOverflow =
      document.body.style.overflow;

    if (!dialog.open) {
      dialog.showModal();
    }

    document.body.style.overflow = "hidden";

    closeButtonRef.current?.focus();

    return () => {
      if (dialog.open) {
        dialog.close();
      }

      document.body.style.overflow =
        previousOverflow;

      if (
        previousFocus &&
        previousFocus.isConnected
      ) {
        previousFocus.focus();
      }
    };
  }, [isOpen]);

  // ==========================================================
  // RESET SCROLL POSITION WHEN PROFILE CHANGES
  // ==========================================================

  useEffect(() => {
    if (isOpen) {
      scrollContainerRef.current?.scrollTo({
        top: 0,
        behavior: "instant",
      });
    }
  }, [isOpen, mentor?.id]);

  // ==========================================================
  // DERIVED DIALOG STATE
  // ==========================================================

  const hasMentor = mentor !== null;

  const showSkeleton =
    !hasMentor &&
    !isError &&
    (isLoading || isFetching);

  const showError =
    !hasMentor && isError;

  const showCachedError =
    hasMentor && isError;

  const canBookSession =
    bookingEnabled &&
    typeof onBookSession === "function" &&
    mentor?.is_available === true &&
    !isError &&
    !isLoading &&
    !isFetching;

  // ==========================================================
  // BOOK SESSION HANDLER
  // ==========================================================

  function handleBookSession(): void {
    if (
      !canBookSession ||
      !mentor ||
      !onBookSession
    ) {
      return;
    }

    onBookSession(mentor);
  }

  // ==========================================================
  // BOOKING BUTTON LABEL
  // ==========================================================

  function getBookingLabel(): string {
    if (!bookingEnabled || !onBookSession) {
      return "Booking Coming Soon";
    }

    if (isError) {
      return "Refresh Profile to Continue";
    }

    if (isLoading || isFetching) {
      return "Checking Availability...";
    }

    if (mentor?.is_available !== true) {
      return "Currently Unavailable";
    }

    return "Book a Session";
  }

  // ==========================================================
  // COMPONENT RENDER
  // ==========================================================

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();

        onClose();
      }}
      className={cn(
        "fixed inset-0 m-auto",
        "max-h-[100dvh]",
        "w-full max-w-none",
        "overflow-hidden",
        "border-0",
        "bg-surface text-foreground",
        "shadow-floating",
        "backdrop:bg-black/45",
        "backdrop:backdrop-blur-sm",
        "sm:max-h-[90dvh]",
        "sm:w-[calc(100%-2rem)]",
        "sm:max-w-3xl",
        "sm:rounded-window",
        "sm:border sm:border-border",
        className,
      )}
    >
      <div className="flex max-h-[100dvh] flex-col sm:max-h-[90dvh]">
        {/* ============================================== */}
        {/* DIALOG HEADER                                  */}
        {/* ============================================== */}

        <header
          className={cn(
            "flex shrink-0",
            "items-center justify-between",
            "gap-3",
            "border-b border-border",
            "bg-surface",
            "px-4 py-4 sm:px-6",
          )}
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-panel bg-primary-soft text-primary">
              <UserRound
                size={22}
                strokeWidth={1.8}
                aria-hidden="true"
              />
            </div>

            <div className="min-w-0">
              <h2
                id={titleId}
                className="text-base font-semibold tracking-tight text-foreground sm:text-lg"
              >
                Mentor Details
              </h2>

              <p
                id={descriptionId}
                className="mt-0.5 text-xs text-muted-foreground"
              >
                Explore the mentor's professional profile.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={isFetching || isLoading}
              aria-label="Refresh mentor profile"
              title="Refresh profile"
              onClick={() => {
                void onRetry();
              }}
              className={cn(
                "inline-flex size-10",
                "items-center justify-center",
                "rounded-control",
                "text-muted-foreground",
                "transition-smooth",
                "hover:bg-surface-hover",
                "hover:text-foreground",
                "focus-visible:outline-none",
                "focus-visible:ring-2",
                "focus-visible:ring-ring",
                "disabled:opacity-50",
              )}
            >
              <RefreshCw
                size={18}
                aria-hidden="true"
                className={cn(
                  isFetching &&
                    "animate-spin motion-reduce:animate-none",
                )}
              />
            </button>

            <button
              ref={closeButtonRef}
              type="button"
              aria-label="Close mentor details"
              title="Close"
              onClick={onClose}
              className={cn(
                "inline-flex size-10",
                "items-center justify-center",
                "rounded-full",
                "bg-surface-secondary",
                "text-muted-foreground",
                "transition-smooth",
                "hover:bg-surface-hover",
                "hover:text-foreground",
                "focus-visible:outline-none",
                "focus-visible:ring-2",
                "focus-visible:ring-ring",
              )}
            >
              <X
                size={19}
                strokeWidth={2}
                aria-hidden="true"
              />
            </button>
          </div>
        </header>

        {/* ============================================== */}
        {/* SCROLLABLE PROFILE CONTENT                     */}
        {/* ============================================== */}

        <div
          ref={scrollContainerRef}
          aria-busy={isLoading || isFetching}
          className={cn(
            "min-h-0 flex-1",
            "overflow-y-auto",
            "overscroll-contain",
            "p-4 sm:p-6",
          )}
        >
          {/* Loading */}

          {showSkeleton && (
            <MentorProfileDetailsSkeleton />
          )}

          {/* Complete error */}

          {showError && (
            <ProfileError
              message={errorMessage}
              isFetching={isFetching}
              onRetry={onRetry}
            />
          )}

          {/* Cached profile warning */}

          {showCachedError && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-3 rounded-panel border border-warning/20 bg-warning-soft p-4"
            >
              <AlertCircle
                size={20}
                aria-hidden="true"
                className="shrink-0 text-warning"
              />

              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">
                  Unable to refresh profile
                </p>

                <p className="mt-1 wrap-break-word text-xs leading-relaxed text-muted-foreground">
                  {errorMessage ||
                    "Showing previously loaded profile information."}
                </p>
              </div>
            </div>
          )}

          {/* Background refresh */}

          {hasMentor &&
            isFetching &&
            !isError && (
              <div
                role="status"
                className="mb-4 flex items-center gap-2 rounded-control bg-primary-soft px-3 py-2.5 text-xs font-medium text-primary"
              >
                <LoaderCircle
                  size={16}
                  aria-hidden="true"
                  className="animate-spin motion-reduce:animate-none"
                />

                Refreshing mentor profile...
              </div>
            )}

          {/* Actual mentor information */}

          {mentor && (
            <MentorProfileContent
              mentor={mentor}
            />
          )}

          {/* No profile data */}

          {!hasMentor &&
            !showSkeleton &&
            !showError && (
              <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-center">
                <UserRound
                  size={40}
                  aria-hidden="true"
                  className="text-muted-foreground"
                />

                <p className="text-sm text-muted-foreground">
                  No mentor profile information available.
                </p>
              </div>
            )}
        </div>

        {/* ============================================== */}
        {/* DIALOG FOOTER                                  */}
        {/* ============================================== */}

        <footer
          className={cn(
            "shrink-0",
            "border-t border-border",
            "bg-surface",
            "px-4 py-4 sm:px-6",
            "safe-bottom",
          )}
        >
          {mentor && (
            <p className="mb-3 text-xs leading-relaxed text-muted-foreground">
              {!bookingEnabled || !onBookSession
                ? "Session booking will be available when the booking module is completed."
                : "Choose an available time slot before submitting a mentoring request."}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className={SECONDARY_BUTTON_CLASS_NAME}
            >
              Close Profile
            </button>

            {mentor && (
              <button
                type="button"
                disabled={!canBookSession}
                onClick={handleBookSession}
                className={PRIMARY_BUTTON_CLASS_NAME}
              >
                <CalendarDays
                  size={17}
                  aria-hidden="true"
                />

                {getBookingLabel()}
              </button>
            )}
          </div>
        </footer>
      </div>
    </dialog>
  );
}

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default MentorProfileDetails;