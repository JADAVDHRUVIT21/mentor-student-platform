/**
 * Mentor Student Platform
 * Shared Account Settings Page
 */

import {
  ArrowLeft,
  Settings,
  ShieldCheck,
  LockKeyhole,
  Palette,
  UserRound,
  Loader2,
} from "lucide-react";

import {
  Link,
  Navigate,
} from "react-router-dom";

import AccountInformation from "../../components/settings/AccountInformation";

import ChangePasswordForm from "../../components/settings/ChangePasswordForm";

import AppearanceSettings from "../../components/settings/AppearanceSettings";

import SecuritySettings from "../../components/settings/SecuritySettings";

import useAccountSettings from "../../hooks/useAccountSettings";

import {
  getAuthGeneration,
} from "../../stores/authStore";

import {
  APP_ROUTES,
  getDashboardPath,
} from "../../config/navigation";

// ============================================================
// SETTINGS PAGE SKELETON
// ============================================================

export function SettingsPageSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading account settings"
      className="app-container space-y-6 py-5 sm:py-8"
    >
      <div className="h-5 w-36 animate-pulse rounded-lg bg-surface-secondary" />

      <div className="h-44 animate-pulse rounded-window border border-border bg-surface-secondary" />

      <div className="grid gap-6 xl:grid-cols-2">
        {[0, 1, 2, 3].map((item) => (
          <div
            key={item}
            className="min-h-72 animate-pulse space-y-5 rounded-window border border-border bg-surface p-6"
          >
            <div className="flex items-center gap-3">
              <div className="size-11 rounded-panel bg-surface-secondary" />

              <div className="flex-1 space-y-2">
                <div className="h-5 w-40 rounded-md bg-surface-secondary" />

                <div className="h-3 w-3/4 rounded-md bg-surface-secondary" />
              </div>
            </div>

            <div className="h-16 rounded-panel bg-surface-secondary" />

            <div className="h-12 rounded-panel bg-surface-secondary" />

            <div className="h-12 rounded-panel bg-surface-secondary" />
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================
// SETTINGS NAVIGATION CONFIGURATION
// ============================================================

const SETTINGS_SECTIONS = [
  {
    id: "account-information",
    label: "Account",
    icon: UserRound,
  },
  {
    id: "change-password",
    label: "Password",
    icon: LockKeyhole,
  },
  {
    id: "appearance-settings",
    label: "Appearance",
    icon: Palette,
  },
  {
    id: "security-settings",
    label: "Security",
    icon: ShieldCheck,
  },
] as const;

// ============================================================
// SETTINGS PAGE
// ============================================================

export function SettingsPage() {
  const settings = useAccountSettings();

  const user = settings.user;

  // Authentication initialization

  if (settings.authStatus === "initializing") {
    return <SettingsPageSkeleton />;
  }

  // Authentication protection

  if (
    settings.authStatus === "unauthenticated" ||
    !user
  ) {
    return (
      <Navigate
        to={APP_ROUTES.LOGIN}
        replace
      />
    );
  }

  // Role and account protection

  if (
    !user.is_active ||
    (
      user.role !== "mentor" &&
      user.role !== "student"
    )
  ) {
    return (
      <Navigate
        to={APP_ROUTES.FORBIDDEN}
        replace
      />
    );
  }

  const controlsDisabled =
    !settings.isEnabled ||
    settings.isBusy;

  const dashboardPath =
    getDashboardPath(user.role);

  const accountKey =
    `${user.id}:${getAuthGeneration()}`;

  // ==========================================================
  // PAGE RENDER
  // ==========================================================

  return (
    <main
      key={accountKey}
      className="app-container min-w-0 space-y-6 py-5 sm:space-y-8 sm:py-8"
    >
      {/* Dashboard navigation */}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={dashboardPath}
          className="inline-flex min-h-10 items-center gap-2 rounded-control px-2 text-sm font-medium text-muted-foreground transition-smooth hover:bg-surface-hover hover:text-foreground"
        >
          <ArrowLeft size={17} />

          Back to Dashboard
        </Link>

        <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium capitalize text-muted-foreground">
          <span className="size-2 rounded-full bg-success" />

          {user.role} Account
        </span>
      </div>

      {/* Settings header */}

      <header className="relative isolate overflow-hidden rounded-window border border-border bg-surface p-6 shadow-soft sm:p-8">
        {/* Decorative background */}

        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-24 size-72 rounded-full bg-primary/10 blur-3xl"
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-1/3 size-56 rounded-full bg-primary/5 blur-3xl"
        />

        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="flex size-16 shrink-0 items-center justify-center rounded-[20px] bg-primary text-primary-foreground shadow-card">
            <Settings
              size={32}
              strokeWidth={1.8}
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-2.5 py-1 text-xs font-medium text-primary">
              <ShieldCheck size={14} />

              Personal Settings
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Account Settings
            </h1>

            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Manage your account information,
              update your password, customize
              your appearance and control your
              authentication session.
            </p>
          </div>
        </div>
      </header>

      {/* Settings section navigation */}

      <nav
        aria-label="Settings sections"
        className="grid grid-cols-2 gap-2 rounded-panel border border-border bg-surface p-2 shadow-soft sm:grid-cols-4"
      >
        {SETTINGS_SECTIONS.map((section) => {
          const Icon = section.icon;

          return (
            <a
              key={section.id}
              href={`#${section.id}`}
              className="flex min-h-11 items-center justify-center gap-2 rounded-control px-3 py-2.5 text-sm font-medium text-muted-foreground transition-smooth hover:bg-primary-soft hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Icon
                size={17}
                className="shrink-0"
              />

              {section.label}
            </a>
          );
        })}
      </nav>

      {/* Authentication operation indicator */}

      {settings.isBusy && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-panel border border-border bg-surface p-3.5 text-sm text-muted-foreground"
        >
          <Loader2
            size={18}
            className="shrink-0 animate-spin text-primary"
          />

          {settings.isLoggingOut ||
          settings.isSigningOut
            ? "Signing out securely..."
            : settings.isChangingPassword
              ? "Updating your account password..."
              : "Synchronizing your authentication session..."}
        </div>
      )}

      {/* Settings content */}

      <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* Left column */}

        <div className="min-w-0 space-y-6">
          <div
            id="account-information"
            className="scroll-mt-24"
          >
            <AccountInformation
              settings={settings}
            />
          </div>

          <div
            id="appearance-settings"
            className="scroll-mt-24"
          >
            <AppearanceSettings
              settings={settings}
              disabled={controlsDisabled}
            />
          </div>
        </div>

        {/* Right column */}

        <div className="min-w-0 space-y-6">
          <div
            id="change-password"
            className="scroll-mt-24"
          >
            <ChangePasswordForm
              settings={settings}
              disabled={controlsDisabled}
            />
          </div>

          <div
            id="security-settings"
            className="scroll-mt-24"
          >
            <SecuritySettings
              settings={settings}
              disabled={controlsDisabled}
            />
          </div>
        </div>
      </div>

      {/* Settings footer */}

      <footer className="flex flex-col items-center justify-between gap-3 border-t border-border px-2 py-5 text-center sm:flex-row sm:text-left">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck
            size={16}
            className="shrink-0 text-success"
          />

          Your account settings are protected
          by authenticated access.
        </div>

        <p className="text-xs text-muted-foreground">
          Mentor Student Platform
        </p>
      </footer>
    </main>
  );
}

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default SettingsPage;