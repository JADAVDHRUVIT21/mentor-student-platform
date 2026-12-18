/**
 * Mentor Student Platform
 * Mentor Discovery Profile Card
 */

import { useState } from "react";

import {
  ArrowUpRight,
  BriefcaseBusiness,
  Building2,
  CalendarCheck,
  Clock,
  Code2,
  GraduationCap,
  UserRound,
} from "lucide-react";

import type {
  MentorPublicProfileResponse,
} from "../../types/mentor";

import { cn } from "../../utils/cn";

// ============================================================
// CONFIGURATION
// ============================================================

const MAX_VISIBLE_SKILLS = 5;

// ============================================================
// COMPONENT PROPS
// ============================================================

export interface MentorCardProps {
  mentor: MentorPublicProfileResponse;

  onViewProfile: (mentorId: string) => void;

  disabled?: boolean;

  className?: string;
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
// MENTOR AVATAR
// ============================================================

interface MentorAvatarProps {
  fullName: string;

  avatarUrl?: string | null;
}

function MentorAvatar({
  fullName,
  avatarUrl,
}: MentorAvatarProps) {
  const [failedUrl, setFailedUrl] =
    useState<string | null>(null);

  const canDisplayImage =
    Boolean(avatarUrl) &&
    failedUrl !== avatarUrl;

  return (
    <div
      className={cn(
        "relative flex size-20",
        "shrink-0 items-center justify-center",
        "overflow-hidden rounded-full",
        "border-4 border-surface",
        "bg-primary-soft",
        "text-primary",
        "shadow-soft",
        "sm:size-24",
      )}
    >
      {canDisplayImage && avatarUrl ? (
        <img
          src={avatarUrl}
          alt={`${fullName}'s profile`}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => {
            setFailedUrl(avatarUrl);
          }}
          className="size-full object-cover"
        />
      ) : (
        <span
          aria-hidden="true"
          className="text-2xl font-semibold tracking-tight sm:text-3xl"
        >
          {getInitials(fullName)}
        </span>
      )}
    </div>
  );
}

// ============================================================
// AVAILABILITY BADGE
// ============================================================

interface AvailabilityBadgeProps {
  isAvailable?: boolean | null;
}

function AvailabilityBadge({
  isAvailable,
}: AvailabilityBadgeProps) {
  const isKnown =
    typeof isAvailable === "boolean";

  const available =
    isAvailable === true;

  const label = !isKnown
    ? "Not specified"
    : available
      ? "Available"
      : "Unavailable";

  return (
    <span
      title={
        available
          ? "Accepting mentoring requests. Time slots are subject to availability."
          : label
      }
      className={cn(
        "inline-flex shrink-0",
        "items-center gap-1.5",
        "rounded-full",
        "border px-2.5 py-1.5",
        "text-[11px] font-semibold",

        available
          ? "border-success/15 bg-success-soft text-success"
          : "border-border bg-surface-secondary text-muted-foreground",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 shrink-0 rounded-full",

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
// EXPERIENCE LABEL
// ============================================================

function getExperienceLabel(
  experience?: number | null,
): string | null {
  if (
    typeof experience !== "number" ||
    !Number.isFinite(experience) ||
    experience < 0
  ) {
    return null;
  }

  if (experience === 0) {
    return "Less than 1 year";
  }

  return `${experience} ${
    experience === 1 ? "year" : "years"
  } experience`;
}

// ============================================================
// COMPLETE MENTOR PROFILE CARD
// ============================================================

export function MentorCard({
  mentor,

  onViewProfile,

  disabled = false,

  className,
}: MentorCardProps) {
  // ----------------------------------------------------------
  // Actual mentor information
  // ----------------------------------------------------------

  const fullName =
    mentor.user.full_name.trim() || "Mentor";

  const headline =
    mentor.headline?.trim() || "";

  const specialization =
    mentor.specialization?.trim() || "";

  const company =
    mentor.company?.trim() || "";

  const jobTitle =
    mentor.job_title?.trim() || "";

  const bio =
    mentor.user.bio?.trim() || "";

  const experienceLabel =
    getExperienceLabel(
      mentor.experience_years,
    );

  const isAvailable =
    mentor.is_available === true;

  // ----------------------------------------------------------
  // Actual mentor skills
  // ----------------------------------------------------------

  const skills = Array.from(
    new Set(
      (mentor.skills ?? [])
        .map((skill) => skill.trim())
        .filter(Boolean),
    ),
  );

  const visibleSkills =
    skills.slice(0, MAX_VISIBLE_SKILLS);

  const remainingSkills =
    Math.max(
      0,
      skills.length - MAX_VISIBLE_SKILLS,
    );

  const hasProfessionalInformation =
    Boolean(
      company ||
      jobTitle ||
      specialization ||
      experienceLabel,
    );

  // ==========================================================
  // VIEW PROFILE HANDLER
  // ==========================================================

  function handleViewProfile(): void {
    if (disabled) {
      return;
    }

    // The detail endpoint expects the mentor
    // profile UUID, not the mentor user UUID.

    onViewProfile(mentor.id);
  }

  // ==========================================================
  // COMPONENT RENDER
  // ==========================================================

  return (
    <article
      aria-label={`${fullName}'s mentor profile`}
      className={cn(
        "group relative",
        "flex h-full min-w-0 flex-col",
        "overflow-hidden",
        "rounded-window",
        "border border-border",
        "bg-surface",
        "shadow-soft",
        "transition-smooth",
        "hover:border-primary/25",
        "hover:shadow-card",
        className,
      )}
    >
      {/* ================================================== */}
      {/* DECORATIVE PROFILE COVER                           */}
      {/* ================================================== */}

      <div
        aria-hidden="true"
        className={cn(
          "relative h-24 shrink-0",
          "overflow-hidden",
          "bg-linear-to-br",
          "from-blue-500/15",
          "via-indigo-500/10",
          "to-violet-500/20",
          "dark:from-blue-500/20",
          "dark:via-indigo-500/15",
          "dark:to-violet-500/25",
        )}
      >
        <div
          className={cn(
            "absolute -right-8 -top-16",
            "size-40 rounded-full",
            "border border-primary/10",
            "bg-primary/5",
          )}
        />

        <div
          className={cn(
            "absolute -bottom-16 right-12",
            "size-32 rounded-full",
            "border border-primary/10",
          )}
        />

        <GraduationCap
          size={42}
          strokeWidth={1.2}
          className="absolute right-5 top-5 text-primary/25"
        />
      </div>

      {/* ================================================== */}
      {/* PROFILE CONTENT                                    */}
      {/* ================================================== */}

      <div className="relative flex flex-1 flex-col px-4 pb-5 sm:px-5">
        {/* Avatar and availability */}

        <div className="-mt-10 flex items-end justify-between gap-2 sm:-mt-12">
          <MentorAvatar
            fullName={fullName}
            avatarUrl={mentor.user.avatar_url}
          />

          <div className="mb-1">
            <AvailabilityBadge
              isAvailable={mentor.is_available}
            />
          </div>
        </div>

        {/* ================================================ */}
        {/* MENTOR NAME AND HEADLINE                         */}
        {/* ================================================ */}

        <div className="mt-4 min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
            Mentor
          </p>

          <h3
            title={fullName}
            className={cn(
              "mt-1",
              "line-clamp-2",
              "wrap-break-word",
              "text-lg font-semibold",
              "tracking-tight",
              "text-foreground",
              "sm:text-xl",
            )}
          >
            {fullName}
          </h3>

          {headline && (
            <p
              title={headline}
              className={cn(
                "mt-1.5",
                "line-clamp-2",
                "wrap-break-word",
                "text-sm font-medium",
                "leading-relaxed",
                "text-muted-foreground",
              )}
            >
              {headline}
            </p>
          )}
        </div>

        {/* ================================================ */}
        {/* PROFESSIONAL INFORMATION                         */}
        {/* ================================================ */}

        {hasProfessionalInformation && (
          <div
            className={cn(
              "mt-4 space-y-3",
              "rounded-panel",
              "border border-border",
              "bg-surface-secondary/50",
              "p-3",
            )}
          >
            {/* Specialization */}

            {specialization && (
              <div className="flex items-start gap-2.5">
                <GraduationCap
                  size={17}
                  strokeWidth={1.8}
                  aria-hidden="true"
                  className="mt-0.5 shrink-0 text-primary"
                />

                <div className="min-w-0">
                  <p className="text-[11px] text-muted-foreground">
                    Specialization
                  </p>

                  <p className="mt-0.5 wrap-break-word text-xs font-medium text-foreground sm:text-sm">
                    {specialization}
                  </p>
                </div>
              </div>
            )}

            {/* Job title */}

            {jobTitle && (
              <div className="flex items-start gap-2.5">
                <BriefcaseBusiness
                  size={16}
                  strokeWidth={1.8}
                  aria-hidden="true"
                  className="mt-0.5 shrink-0 text-primary"
                />

                <div className="min-w-0">
                  <p className="text-[11px] text-muted-foreground">
                    Professional Role
                  </p>

                  <p className="mt-0.5 wrap-break-word text-xs font-medium text-foreground sm:text-sm">
                    {jobTitle}
                  </p>
                </div>
              </div>
            )}

            {/* Company */}

            {company && (
              <div className="flex items-start gap-2.5">
                <Building2
                  size={16}
                  strokeWidth={1.8}
                  aria-hidden="true"
                  className="mt-0.5 shrink-0 text-primary"
                />

                <div className="min-w-0">
                  <p className="text-[11px] text-muted-foreground">
                    Company
                  </p>

                  <p className="mt-0.5 wrap-break-word text-xs font-medium text-foreground sm:text-sm">
                    {company}
                  </p>
                </div>
              </div>
            )}

            {/* Experience */}

            {experienceLabel && (
              <div className="flex items-center gap-2.5">
                <Clock
                  size={16}
                  strokeWidth={1.8}
                  aria-hidden="true"
                  className="shrink-0 text-primary"
                />

                <p className="text-xs font-medium text-foreground sm:text-sm">
                  {experienceLabel}
                </p>
              </div>
            )}
          </div>
        )}

        {/* ================================================ */}
        {/* MENTOR BIOGRAPHY                                 */}
        {/* ================================================ */}

        {bio && (
          <div className="mt-4">
            <h4 className="text-xs font-semibold text-foreground">
              About
            </h4>

            <p
              className={cn(
                "mt-1.5",
                "line-clamp-3",
                "wrap-break-word",
                "text-sm",
                "leading-relaxed",
                "text-muted-foreground",
              )}
            >
              {bio}
            </p>
          </div>
        )}

        {/* ================================================ */}
        {/* TECHNICAL SKILLS                                 */}
        {/* ================================================ */}

        <div className="mt-5">
          <div className="flex items-center gap-2">
            <Code2
              size={16}
              strokeWidth={1.8}
              aria-hidden="true"
              className="shrink-0 text-primary"
            />

            <h4 className="text-xs font-semibold text-foreground">
              Technical Skills
            </h4>
          </div>

          {visibleSkills.length > 0 ? (
            <div
              aria-label="Mentor technical skills"
              className="mt-2.5 flex flex-wrap gap-1.5"
            >
              {visibleSkills.map((skill) => (
                <span
                  key={skill}
                  title={skill}
                  className={cn(
                    "inline-flex max-w-full",
                    "items-center",
                    "rounded-full",
                    "border border-primary/10",
                    "bg-primary-soft",
                    "px-2.5 py-1",
                    "text-[11px] font-medium",
                    "wrap-break-word",
                    "text-primary",
                  )}
                >
                  {skill}
                </span>
              ))}

              {remainingSkills > 0 && (
                <span
                  title={`${remainingSkills} additional skills`}
                  className={cn(
                    "inline-flex items-center",
                    "rounded-full",
                    "border border-border",
                    "bg-surface-secondary",
                    "px-2.5 py-1",
                    "text-[11px] font-medium",
                    "text-muted-foreground",
                  )}
                >
                  +{remainingSkills} more
                </span>
              )}
            </div>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">
              No technical skills listed.
            </p>
          )}
        </div>

        {/* ================================================ */}
        {/* CARD FOOTER                                      */}
        {/* ================================================ */}

        <div className="mt-auto pt-5">
          <div className="border-t border-border pt-4">
            {/* Availability information */}

            <div className="mb-3 flex items-start gap-2">
              <CalendarCheck
                size={15}
                strokeWidth={1.8}
                aria-hidden="true"
                className={cn(
                  "mt-0.5 shrink-0",

                  isAvailable
                    ? "text-success"
                    : "text-muted-foreground",
                )}
              />

              <p className="text-xs leading-relaxed text-muted-foreground">
                {isAvailable
                  ? "Accepting mentoring requests"
                  : mentor.is_available === false
                    ? "Not currently accepting requests"
                    : "Availability not specified"}
              </p>
            </div>

            {/* View Profile button */}

            <button
              type="button"
              disabled={disabled}
              onClick={handleViewProfile}
              aria-label={`View ${fullName}'s mentor profile`}
              className={cn(
                "inline-flex min-h-11 w-full",
                "items-center justify-center",
                "gap-2",
                "rounded-control",
                "bg-primary",
                "px-4 py-2.5",
                "text-sm font-semibold",
                "text-primary-foreground",
                "transition-smooth",
                "hover:bg-primary-hover",
                "active:scale-[0.98]",
                "focus-visible:outline-none",
                "focus-visible:ring-2",
                "focus-visible:ring-ring",
                "focus-visible:ring-offset-2",
                "focus-visible:ring-offset-surface",
                "disabled:cursor-not-allowed",
                "disabled:opacity-50",
                "motion-reduce:transform-none",
              )}
            >
              <UserRound
                size={16}
                strokeWidth={1.8}
                aria-hidden="true"
              />

              <span>View Profile</span>

              <ArrowUpRight
                size={16}
                strokeWidth={2}
                aria-hidden="true"
                className={cn(
                  "transition-transform",
                  "group-hover:translate-x-0.5",
                  "group-hover:-translate-y-0.5",
                  "motion-reduce:transform-none",
                )}
              />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default MentorCard;