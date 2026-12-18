/**
 * Mentor Student Platform
 * Shared Profile Header
 */

import { useState } from "react";

import {
  UserRound,
  GraduationCap,
  BookOpen,
  Mail,
  ShieldCheck,
  CalendarDays,
  CheckCircle2,
  RefreshCw,
} from "lucide-react";

import type {
  UserProfileResponse,
} from "../../types/user";

import { cn } from "../../utils/cn";

interface ProfileHeaderProps {
  profile: UserProfileResponse;
  hasRoleProfile: boolean;
  isFetching?: boolean;
  disabled?: boolean;
  onRefresh: () => void | Promise<void>;
}

export function ProfileHeader({
  profile,
  hasRoleProfile,
  isFetching = false,
  disabled = false,
  onRefresh,
}: ProfileHeaderProps) {
  const [failedUrl, setFailedUrl] =
    useState<string | null>(null);

  const isMentor = profile.role === "mentor";

  const RoleIcon = isMentor
    ? GraduationCap
    : BookOpen;

  const initials = profile.full_name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((name) => name.charAt(0).toUpperCase())
    .join("");

  const avatarUrl = profile.avatar_url;

  const showAvatar =
    Boolean(avatarUrl) &&
    failedUrl !== avatarUrl;

  const createdAt = new Date(profile.created_at);

  const memberSince = Number.isNaN(
    createdAt.getTime(),
  )
    ? null
    : createdAt.toLocaleDateString(undefined, {
        month: "long",
        year: "numeric",
      });

  return (
    <section className="relative overflow-hidden rounded-window border border-border bg-surface shadow-card">
      {/* Profile cover */}

      <div className="relative h-36 overflow-hidden bg-linear-to-br from-blue-600 via-indigo-600 to-violet-700 sm:h-48">
        <div
          aria-hidden="true"
          className="absolute -right-16 -top-40 size-96 rounded-full border border-white/20 bg-white/5"
        />

        <div
          aria-hidden="true"
          className="absolute -bottom-40 right-20 size-80 rounded-full border border-white/15"
        />

        <div className="absolute left-5 top-5 flex items-center gap-2 rounded-full bg-white/15 px-3 py-2 text-xs font-medium text-white backdrop-blur-md sm:left-8">
          <UserRound size={15} />
          My Profile
        </div>

        <button
          type="button"
          aria-label="Refresh profile"
          disabled={disabled || isFetching}
          onClick={() => void onRefresh()}
          className="absolute right-5 top-5 flex size-10 items-center justify-center rounded-control border border-white/20 bg-white/10 text-white transition-smooth hover:bg-white/20 disabled:opacity-50 sm:right-8"
        >
          <RefreshCw
            size={17}
            className={cn(
              isFetching &&
                "animate-spin motion-reduce:animate-none",
            )}
          />
        </button>
      </div>

      {/* Profile information */}

      <div className="relative px-5 pb-6 sm:px-8 sm:pb-8">
        <div className="-mt-12 flex flex-col gap-4 sm:-mt-14 sm:flex-row sm:items-end">
          <div className="relative flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-surface bg-linear-to-br from-blue-500 to-violet-600 text-3xl font-bold text-white shadow-card sm:size-28">
            {showAvatar ? (
              <img
                src={avatarUrl ?? undefined}
                alt={`${profile.full_name}'s profile`}
                onError={() =>
                  setFailedUrl(avatarUrl ?? null)
                }
                className="size-full object-cover"
              />
            ) : (
              initials || <UserRound size={38} />
            )}
          </div>

          <div className="min-w-0 flex-1 sm:pb-1">
            <h1 className="wrap-break-word text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {profile.full_name}
            </h1>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1.5 text-xs font-semibold text-primary">
                <RoleIcon size={14} />
                {isMentor ? "Mentor" : "Student"}
              </span>

              {profile.is_active && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-3 py-1.5 text-xs font-medium text-success">
                  <ShieldCheck size={14} />
                  Active Account
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3 text-sm text-muted-foreground">
          <div className="flex min-w-0 items-center gap-2">
            <Mail size={16} className="shrink-0" />

            <span className="wrap-break-word">
              {profile.email}
            </span>
          </div>

          {memberSince && (
            <div className="flex items-center gap-2">
              <CalendarDays size={16} />

              Member since {memberSince}
            </div>
          )}
        </div>

        {profile.bio && (
          <p className="mt-5 whitespace-pre-wrap wrap-break-word text-sm leading-relaxed text-muted-foreground">
            {profile.bio}
          </p>
        )}

        <div
          className={cn(
            "mt-6 flex items-start gap-3 rounded-panel p-4",
            hasRoleProfile
              ? "bg-success-soft text-success"
              : "bg-primary-soft text-primary",
          )}
        >
          {hasRoleProfile ? (
            <CheckCircle2
              size={20}
              className="mt-0.5 shrink-0"
            />
          ) : (
            <RoleIcon
              size={20}
              className="mt-0.5 shrink-0"
            />
          )}

          <div>
            <p className="text-sm font-semibold">
              {hasRoleProfile
                ? "Profile Created"
                : "Complete Your Profile"}
            </p>

            <p className="mt-1 text-xs leading-relaxed opacity-80">
              {hasRoleProfile
                ? "Keep your profile information up to date."
                : isMentor
                  ? "Add your professional information and skills to help students discover you."
                  : "Add your academic information and learning interests to personalize your mentoring experience."}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

export default ProfileHeader;