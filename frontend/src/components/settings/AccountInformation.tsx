/**
 * Mentor Student Platform
 * Account Information Component
 */

import {
  UserRound,
  Mail,
  ShieldCheck,
  CalendarDays,
  ArrowUpRight,
} from "lucide-react";

import { Link } from "react-router-dom";

import { APP_ROUTES } from "../../config/navigation";

import type {
  AccountSettingsData,
} from "../../hooks/useAccountSettings";

interface AccountInformationProps {
  settings: AccountSettingsData;
}

export function AccountInformation({
  settings,
}: AccountInformationProps) {
  const user = settings.user;

  if (!user) {
    return null;
  }

  const createdAt = new Date(user.created_at);

  const memberSince = Number.isNaN(
    createdAt.getTime(),
  )
    ? "Unavailable"
    : createdAt.toLocaleDateString(undefined, {
        day: "numeric",
        month: "long",
        year: "numeric",
      });

  const initials = user.full_name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((name) => name.charAt(0).toUpperCase())
    .join("");

  return (
    <section className="min-w-0 rounded-window border border-border bg-surface p-5 shadow-soft sm:p-6">
      {/* Section header */}

      <div className="flex items-center gap-3">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-panel bg-primary-soft text-primary">
          <UserRound size={22} />
        </div>

        <div>
          <h2 className="text-lg font-semibold text-foreground">
            Account Information
          </h2>

          <p className="mt-1 text-xs text-muted-foreground">
            Your registered account details.
          </p>
        </div>
      </div>

      {/* Account identity */}

      <div className="mt-6 flex items-center gap-4 rounded-panel border border-border bg-surface-secondary p-4">
        <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-soft text-xl font-semibold text-primary">
          {user.avatar_url ? (
            <img
              src={user.avatar_url}
              alt={user.full_name}
              className="size-full object-cover"
            />
          ) : (
            initials || "U"
          )}
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="wrap-break-word font-semibold text-foreground">
            {user.full_name}
          </h3>

          <p className="mt-1 wrap-break-word text-sm text-muted-foreground">
            {user.email}
          </p>

          <span className="mt-2 inline-flex rounded-full bg-primary-soft px-2.5 py-1 text-xs font-medium capitalize text-primary">
            {user.role}
          </span>
        </div>
      </div>

      {/* Account details */}

      <div className="mt-5 divide-y divide-border">
        <div className="flex items-center gap-3 py-4">
          <Mail
            size={19}
            className="shrink-0 text-muted-foreground"
          />

          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">
              Email Address
            </p>

            <p className="mt-1 wrap-break-word text-sm font-medium text-foreground">
              {user.email}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 py-4">
          <ShieldCheck
            size={19}
            className="shrink-0 text-muted-foreground"
          />

          <div className="flex-1">
            <p className="text-sm font-medium text-foreground">
              Account Status
            </p>
          </div>

          <span
            className={
              user.is_active
                ? "rounded-full bg-success-soft px-3 py-1 text-xs font-medium text-success"
                : "rounded-full bg-danger-soft px-3 py-1 text-xs font-medium text-danger"
            }
          >
            {user.is_active ? "Active" : "Inactive"}
          </span>
        </div>

        <div className="flex items-center gap-3 py-4">
          <CalendarDays
            size={19}
            className="shrink-0 text-muted-foreground"
          />

          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">
              Member Since
            </p>

            <p className="mt-1 text-sm font-medium text-foreground">
              {memberSince}
            </p>
          </div>
        </div>
      </div>

      {/* Profile navigation */}

      <div className="border-t border-border pt-4">
        <Link
          to={APP_ROUTES.PROFILE}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-control border border-border bg-surface px-4 py-2 text-sm font-medium text-foreground transition-smooth hover:bg-surface-hover"
        >
          Edit My Profile

          <ArrowUpRight size={16} />
        </Link>
      </div>
    </section>
  );
}

export default AccountInformation;