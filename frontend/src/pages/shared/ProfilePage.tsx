/**
 * Mentor Student Platform
 * Shared Profile Management Page
 */

import {
  ArrowLeft,
  AlertCircle,
  RefreshCw,
  ShieldCheck,
  Loader2,
} from "lucide-react";

import { Link, Navigate } from "react-router-dom";

import { toast } from "sonner";

import ProfileHeader from "../../components/profile/ProfileHeader";

import AvatarUploader from "../../components/profile/AvatarUploader";

import PersonalInformationForm from "../../components/profile/PersonalInformationForm";

import MentorProfileForm from "../../components/profile/MentorProfileForm";

import StudentProfileForm from "../../components/profile/StudentProfileForm";

import useProfileManagement from "../../hooks/useProfileManagement";

import {
  useAuthStore,
  selectAuthStatus,
  getAuthGeneration,
  isLogoutInProgress,
} from "../../stores/authStore";

import {
  APP_ROUTES,
  getDashboardPath,
} from "../../config/navigation";

import { normalizeApiError } from "../../utils/apiError";

// ============================================================
// PROFILE PAGE SKELETON
// ============================================================

export function ProfilePageSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading profile"
      className="mx-auto max-w-7xl space-y-6"
    >
      <div className="h-10 w-40 animate-pulse rounded-control bg-surface-secondary" />

      <div className="overflow-hidden rounded-window border border-border bg-surface">
        <div className="h-44 animate-pulse bg-surface-secondary" />

        <div className="space-y-4 p-6">
          <div className="-mt-16 size-28 animate-pulse rounded-full border-4 border-surface bg-muted" />

          <div className="h-7 w-48 animate-pulse rounded-control bg-surface-secondary" />

          <div className="h-4 w-64 max-w-full animate-pulse rounded-control bg-surface-secondary" />

          <div className="h-16 animate-pulse rounded-panel bg-surface-secondary" />
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        {[0, 1].map((item) => (
          <div
            key={item}
            className="space-y-5 rounded-window border border-border bg-surface p-6"
          >
            <div className="h-7 w-40 animate-pulse rounded-control bg-surface-secondary" />

            {[0, 1, 2, 3].map((field) => (
              <div key={field} className="space-y-2">
                <div className="h-4 w-24 animate-pulse rounded-control bg-surface-secondary" />

                <div className="h-11 animate-pulse rounded-control bg-surface-secondary" />
              </div>
            ))}
          </div>
        ))}
      </div>

      <span className="sr-only">
        Loading your profile information...
      </span>
    </div>
  );
}

// ============================================================
// PROFILE ERROR PANEL
// ============================================================

interface ProfileErrorPanelProps {
  title: string;
  message: string;
  isFetching?: boolean;
  disabled?: boolean;
  onRetry: () => void | Promise<void>;
}

function ProfileErrorPanel({
  title,
  message,
  isFetching = false,
  disabled = false,
  onRetry,
}: ProfileErrorPanelProps) {
  return (
    <section
      role="alert"
      className="rounded-window border border-danger/20 bg-surface p-6 shadow-soft"
    >
      <div className="flex items-start gap-4">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-panel bg-danger-soft text-danger">
          <AlertCircle size={22} />
        </div>

        <div className="min-w-0 flex-1">
          <h2 className="font-semibold text-foreground">
            {title}
          </h2>

          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {message}
          </p>

          <button
            type="button"
            disabled={disabled || isFetching}
            onClick={() => void onRetry()}
            className="mt-4 inline-flex min-h-10 items-center justify-center gap-2 rounded-control border border-border bg-surface px-4 py-2 text-sm font-medium text-foreground transition-smooth hover:bg-surface-hover disabled:opacity-50"
          >
            {isFetching ? (
              <Loader2
                size={16}
                className="animate-spin"
              />
            ) : (
              <RefreshCw size={16} />
            )}

            {isFetching ? "Retrying..." : "Try Again"}
          </button>
        </div>
      </div>
    </section>
  );
}

// ============================================================
// PROFILE PAGE
// ============================================================

export function ProfilePage() {
  const management = useProfileManagement();

  const authStatus =
    useAuthStore(selectAuthStatus);

  const generation = getAuthGeneration();

  const {
    user,
    userId,
    personalProfile,
    isMentor,
    isStudent,
  } = management;

  // ==========================================================
  // AUTHENTICATION GUARDS
  // ==========================================================

  if (authStatus === "initializing") {
    return <ProfilePageSkeleton />;
  }

  if (
    authStatus !== "authenticated" ||
    !user
  ) {
    return (
      <Navigate
        to={APP_ROUTES.LOGIN}
        replace
      />
    );
  }

  if (
    !user.is_active ||
    (!isMentor && !isStudent)
  ) {
    return (
      <Navigate
        to={APP_ROUTES.FORBIDDEN}
        replace
      />
    );
  }

  if (
    !management.isEnabled ||
    management.isLoading
  ) {
    return <ProfilePageSkeleton />;
  }

  const dashboardPath =
    getDashboardPath(user.role);

  const controlsDisabled =
    !management.isEnabled ||
    management.isMutating;

  const personalControlsDisabled =
    controlsDisabled ||
    management.isPersonalProfileError;

  // ==========================================================
  // SAFE REFRESH HANDLERS
  // ==========================================================

  async function runRefresh(
    operation: () => Promise<void>,
  ): Promise<void> {
    if (
      controlsDisabled ||
      isLogoutInProgress()
    ) {
      return;
    }

    const currentGeneration =
      getAuthGeneration();

    try {
      await operation();
    } catch (error) {
      if (
        getAuthGeneration() ===
          currentGeneration &&
        !isLogoutInProgress()
      ) {
        toast.error(
          normalizeApiError(error).message,
        );
      }
    }
  }

  // ==========================================================
  // MISSING PERSONAL PROFILE
  // ==========================================================

  if (!personalProfile) {
    return (
      <div className="mx-auto max-w-7xl space-y-6">
        <Link
          to={dashboardPath}
          className="inline-flex items-center gap-2 text-sm font-medium text-primary"
        >
          <ArrowLeft size={17} />
          Back to Dashboard
        </Link>

        <ProfileErrorPanel
          title="Unable to Load Profile"
          message={
            management.personalProfileError?.message ??
            "Your profile information is currently unavailable."
          }
          isFetching={
            management.isPersonalProfileFetching
          }
          disabled={controlsDisabled}
          onRetry={() =>
            runRefresh(
              management.refreshPersonalProfile,
            )
          }
        />
      </div>
    );
  }

  // ==========================================================
  // PAGE CONTENT
  // ==========================================================

  return (
    <div
      key={`${userId}:${generation}`}
      className="mx-auto max-w-7xl space-y-6 pb-8"
    >
      {/* Page navigation */}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={dashboardPath}
          className="inline-flex min-h-10 items-center gap-2 rounded-control border border-border bg-surface px-3.5 py-2 text-sm font-medium text-foreground transition-smooth hover:bg-surface-hover"
        >
          <ArrowLeft size={17} />

          Back to Dashboard
        </Link>

        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck
            size={16}
            className="text-success"
          />

          Secure Profile Management
        </div>
      </div>

      {/* Profile header */}

      <ProfileHeader
        profile={personalProfile}
        hasRoleProfile={
          management.hasRoleProfile
        }
        isFetching={management.isFetching}
        disabled={controlsDisabled}
        onRefresh={() =>
          runRefresh(management.refreshProfile)
        }
      />

      {/* Background refresh indicator */}

      {management.isFetching &&
        !management.isMutating && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-control border border-border bg-surface px-4 py-3 text-xs text-muted-foreground"
          >
            <Loader2
              size={15}
              className="animate-spin text-primary"
            />

            Refreshing your profile information...
          </div>
        )}

      {/* Personal profile error */}

      {management.isPersonalProfileError && (
        <ProfileErrorPanel
          title="Personal Information Unavailable"
          message={
            management.personalProfileError?.message ??
            "Unable to retrieve your latest personal information."
          }
          isFetching={
            management.isPersonalProfileFetching
          }
          disabled={controlsDisabled}
          onRetry={() =>
            runRefresh(
              management.refreshPersonalProfile,
            )
          }
        />
      )}

      {/* Responsive profile layout */}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        {/* Personal information column */}

        <div className="min-w-0 space-y-6">
          <AvatarUploader
            key={`avatar:${userId}:${generation}`}
            fullName={personalProfile.full_name}
            avatarUrl={personalProfile.avatar_url}
            disabled={personalControlsDisabled}
            isUploading={
              management.isUploadingAvatar
            }
            isDeleting={
              management.isDeletingAvatar
            }
            onUpload={management.uploadAvatar}
            onDelete={management.deleteAvatar}
          />

          {!management.isPersonalProfileLoading &&
            !management.isPersonalProfileError && (
              <PersonalInformationForm
                key={`personal:${userId}:${generation}`}
                management={management}
                disabled={controlsDisabled}
              />
            )}

          {/* Account information */}

          <section className="rounded-window border border-border bg-surface p-5 shadow-soft sm:p-6">
            <div className="flex items-center gap-3">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-panel bg-success-soft text-success">
                <ShieldCheck size={22} />
              </div>

              <div>
                <h2 className="font-semibold text-foreground">
                  Account Information
                </h2>

                <p className="mt-1 text-xs text-muted-foreground">
                  Manage your account preferences.
                </p>
              </div>
            </div>

            <div className="mt-5 divide-y divide-border">
              <div className="flex items-center justify-between gap-3 py-3">
                <span className="text-sm text-muted-foreground">
                  Account Type
                </span>

                <span className="text-sm font-medium capitalize text-foreground">
                  {personalProfile.role}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 py-3">
                <span className="text-sm text-muted-foreground">
                  Account Status
                </span>

                <span className="rounded-full bg-success-soft px-3 py-1 text-xs font-medium text-success">
                  Active
                </span>
              </div>
            </div>

            <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
              Password and security preferences will
              be available from Account Settings.
            </p>
          </section>
        </div>

        {/* Role-specific profile column */}

        <div className="min-w-0 space-y-6">
          {management.isRoleProfileError ? (
            <ProfileErrorPanel
              title={
                isMentor
                  ? "Professional Profile Unavailable"
                  : "Student Profile Unavailable"
              }
              message={
                management.roleProfileError?.message ??
                "Unable to retrieve your profile."
              }
              isFetching={
                management.isRoleProfileFetching
              }
              disabled={controlsDisabled}
              onRetry={() =>
                runRefresh(
                  management.refreshRoleProfile,
                )
              }
            />
          ) : management.isRoleProfileLoading ? (
            <div
              role="status"
              className="flex min-h-48 items-center justify-center gap-3 rounded-window border border-border bg-surface text-sm text-muted-foreground"
            >
              <Loader2
                size={20}
                className="animate-spin text-primary"
              />

              Loading profile...
            </div>
          ) : isMentor ? (
            <MentorProfileForm
              key={`mentor:${userId}:${generation}`}
              management={management}
              disabled={controlsDisabled}
            />
          ) : (
            <StudentProfileForm
              key={`student:${userId}:${generation}`}
              management={management}
              disabled={controlsDisabled}
            />
          )}
        </div>
      </div>

      {/* Profile footer */}

      <footer className="flex flex-col items-center justify-center gap-2 border-t border-border px-4 pt-6 text-center text-xs text-muted-foreground sm:flex-row">
        <ShieldCheck
          size={16}
          className="shrink-0 text-success"
        />

        Your profile changes are securely saved to
        your account.
      </footer>
    </div>
  );
}

export default ProfilePage;