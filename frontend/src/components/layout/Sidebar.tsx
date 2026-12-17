
import {
  GraduationCap,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronRight,
} from "lucide-react";

import {
  Link,
  useLocation,
} from "react-router-dom";

import {
  getNavigationGroups,
  getDashboardPath,
  getNavigationItemClassName,
  getNavigationIconClassName,
  isNavigationItemActive,
  isNavigationRole,
  ROLE_CONFIG,
} from "../../config/navigation";

import type {
  NavigationItem,
  NavigationRole,
} from "../../config/navigation";

import {
  useLayoutStore,
  selectIsSidebarCollapsed,
  selectSidebarWidth,
  selectToggleSidebar,
} from "../../stores/layoutStore";

import {
  useAuthStore,
  selectUser,
} from "../../stores/authStore";

import { Tooltip } from "../ui/Tooltip";

import { cn } from "../../utils/cn";

/* ==========================================
   Sidebar Properties
========================================== */

export interface SidebarProps {
  className?: string;
}

/* ==========================================
   Sidebar Brand Properties
========================================== */

interface SidebarBrandProps {
  role: NavigationRole;

  collapsed: boolean;
}

/* ==========================================
   Sidebar Brand
========================================== */

function SidebarBrand({
  role,
  collapsed,
}: SidebarBrandProps) {
  return (
    <Link
      to={getDashboardPath(role)}
      aria-label="Mentor Student Platform dashboard"
      className={cn(
        "flex min-w-0 items-center gap-3",
        "rounded-control",
        "focus-visible:outline-none",
        "focus-visible:ring-2",
        "focus-visible:ring-ring",

        collapsed
          ? "justify-center"
          : "px-1",
      )}
    >
      <div
        className="
          flex size-10 shrink-0
          items-center justify-center
          rounded-xl
          bg-linear-to-br
          from-primary to-blue-600
          text-white shadow-soft
        "
      >
        <GraduationCap
          aria-hidden="true"
          className="size-6"
          strokeWidth={1.8}
        />
      </div>

      {!collapsed && (
        <div className="min-w-0 flex-1">
          <p
            className="
              truncate text-sm
              font-semibold tracking-tight
              text-foreground
            "
          >
            Mentor Student
          </p>

          <p
            className="
              truncate text-xs
              text-muted-foreground
            "
          >
            {ROLE_CONFIG[role].workspaceLabel}
          </p>
        </div>
      )}
    </Link>
  );
}

/* ==========================================
   Sidebar Navigation Item Properties
========================================== */

interface SidebarNavigationItemProps {
  item: NavigationItem;

  pathname: string;

  collapsed: boolean;
}

/* ==========================================
   Sidebar Navigation Item
========================================== */

function SidebarNavigationItem({
  item,
  pathname,
  collapsed,
}: SidebarNavigationItemProps) {
  const active =
    isNavigationItemActive(
      item,
      pathname,
    );

  const Icon = item.icon;

  return (
    <Tooltip
      content={item.label}
      side="right"
      align="center"
      disabled={!collapsed}
      className="w-full"
    >
      <Link
        to={item.path}
        aria-label={item.label}
        aria-current={
          active
            ? "page"
            : undefined
        }
        className={
          getNavigationItemClassName(
            active,
            collapsed,
            "w-full",
          )
        }
      >
        <Icon
          aria-hidden="true"
          strokeWidth={1.8}
          className={
            getNavigationIconClassName(
              active,
            )
          }
        />

        {!collapsed && (
          <>
            <span className="min-w-0 flex-1 truncate">
              {item.label}
            </span>

            {active && (
              <ChevronRight
                aria-hidden="true"
                className="
                  size-3.5 shrink-0
                  opacity-60
                "
              />
            )}
          </>
        )}
      </Link>
    </Tooltip>
  );
}

/* ==========================================
   Sidebar User Properties
========================================== */

interface SidebarUserProps {
  fullName: string;

  email: string;

  avatarUrl: string | null;

  role: NavigationRole;

  collapsed: boolean;
}

/* ==========================================
   User Initials
========================================== */

function getUserInitials(
  fullName: string,
): string {
  const names = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (names.length === 0) {
    return "U";
  }

  if (names.length === 1) {
    return names[0]
      .slice(0, 2)
      .toUpperCase();
  }

  return (
    names[0].charAt(0) +
    names[names.length - 1].charAt(0)
  ).toUpperCase();
}

/* ==========================================
   Sidebar User
========================================== */

function SidebarUser({
  fullName,
  email,
  avatarUrl,
  role,
  collapsed,
}: SidebarUserProps) {
  return (
    <Tooltip
      content={`${fullName} · ${ROLE_CONFIG[role].label}`}
      side="right"
      disabled={!collapsed}
      className="w-full"
    >
      <Link
        to="/profile"
        aria-label={`View profile for ${fullName}`}
        className={cn(
          "flex w-full min-w-0",
          "items-center gap-3",
          "rounded-control p-2",
          "transition-smooth",
          "hover:bg-surface-hover",
          "focus-visible:outline-none",
          "focus-visible:ring-2",
          "focus-visible:ring-ring",

          collapsed && "justify-center",
        )}
      >
        {/* User Avatar */}

        <div
          className="
            relative flex size-10 shrink-0
            items-center justify-center
            overflow-hidden rounded-full
            bg-primary-soft text-primary
            text-sm font-semibold
          "
        >
          <span aria-hidden="true">
            {getUserInitials(fullName)}
          </span>

          {avatarUrl && (
            <img
              src={avatarUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="
                absolute inset-0
                size-full object-cover
              "
              onError={(event) => {
                event.currentTarget.hidden = true;
              }}
            />
          )}
        </div>

        {/* User Information */}

        {!collapsed && (
          <div className="min-w-0 flex-1">
            <p
              className="
                truncate text-sm
                font-semibold text-foreground
              "
            >
              {fullName}
            </p>

            <p
              className="
                truncate text-xs
                text-muted-foreground
              "
            >
              {email}
            </p>

            <span
              className="
                mt-1 inline-flex
                rounded-full
                bg-primary-soft
                px-2 py-0.5
                text-[10px] font-medium
                text-primary
              "
            >
              {ROLE_CONFIG[role].label}
            </span>
          </div>
        )}
      </Link>
    </Tooltip>
  );
}

/* ==========================================
   Sidebar Component
========================================== */

export function Sidebar({
  className,
}: SidebarProps) {
  const location = useLocation();

  const user =
    useAuthStore(selectUser);

  const collapsed =
    useLayoutStore(
      selectIsSidebarCollapsed,
    );

  const sidebarWidth =
    useLayoutStore(
      selectSidebarWidth,
    );

  const toggleSidebar =
    useLayoutStore(
      selectToggleSidebar,
    );

  /* ==========================================
     Validate Authenticated User
  ========================================== */

  if (
    !user ||
    !isNavigationRole(user.role)
  ) {
    return null;
  }

  const navigationGroups =
    getNavigationGroups(user.role);

  const ToggleIcon = collapsed
    ? PanelLeftOpen
    : PanelLeftClose;

  const toggleLabel = collapsed
    ? "Expand sidebar"
    : "Collapse sidebar";

  /* ==========================================
     Render Sidebar
  ========================================== */

  return (
    <aside
      id="desktop-sidebar"
      aria-label="Application sidebar"
      style={{
        width: sidebarWidth,
      }}
      className={cn(
        "sticky top-0",
        "hidden h-dvh shrink-0",
        "flex-col",
        "border-r border-border",
        "bg-surface/95",
        "backdrop-blur-xl",

        "transition-[width]",
        "duration-200 ease-in-out",
        "motion-reduce:transition-none",

        "lg:flex",

        className,
      )}
    >
      {/* =====================================
          Brand Header
      ===================================== */}

      <div
        className={cn(
          "flex min-h-16 shrink-0",
          "items-center border-b border-border",

          collapsed
            ? "justify-center px-2"
            : "px-4",
        )}
      >
        <SidebarBrand
          role={user.role}
          collapsed={collapsed}
        />
      </div>

      {/* =====================================
          Sidebar Toggle
      ===================================== */}

      <div
        className={cn(
          "flex shrink-0 items-center py-3",

          collapsed
            ? "justify-center px-2"
            : "justify-end px-4",
        )}
      >
        <Tooltip
          content={toggleLabel}
          side="right"
        >
          <button
            type="button"
            aria-label={toggleLabel}
            aria-expanded={!collapsed}
            aria-controls="desktop-sidebar-navigation"
            onClick={toggleSidebar}
            className="
              flex size-9
              items-center justify-center
              rounded-control
              text-muted-foreground
              transition-smooth
              hover:bg-surface-hover
              hover:text-foreground
              focus-visible:outline-none
              focus-visible:ring-2
              focus-visible:ring-ring
            "
          >
            <ToggleIcon
              aria-hidden="true"
              className="size-5"
              strokeWidth={1.8}
            />
          </button>
        </Tooltip>
      </div>

      {/* =====================================
          Role-Based Navigation
      ===================================== */}

      <nav
        id="desktop-sidebar-navigation"
        aria-label="Main navigation"
        className={cn(
          "min-h-0 flex-1",
          "overflow-y-auto overflow-x-hidden",

          collapsed
            ? "px-2"
            : "px-3",
        )}
      >
        {navigationGroups.map(
          (group, index) => (
            <div
              key={group.id}
              className={cn(
                "space-y-1",

                index > 0 && [
                  "mt-5 border-t",
                  "border-border pt-5",
                ],
              )}
            >
              <p
                className={cn(
                  "px-3 pb-2",
                  "text-[11px] font-semibold",
                  "uppercase tracking-wider",
                  "text-muted-foreground",

                  collapsed && "sr-only",
                )}
              >
                {group.label}
              </p>

              <ul className="space-y-1">
                {group.items.map((item) => (
                  <li key={item.id}>
                    <SidebarNavigationItem
                      item={item}
                      pathname={location.pathname}
                      collapsed={collapsed}
                    />
                  </li>
                ))}
              </ul>
            </div>
          ),
        )}
      </nav>

      {/* =====================================
          Sidebar Footer
      ===================================== */}

      <div
        className={cn(
          "shrink-0 border-t border-border",
          "safe-bottom",

          collapsed
            ? "p-2"
            : "p-3",
        )}
      >
        <SidebarUser
          fullName={user.full_name}
          email={user.email}
          avatarUrl={user.avatar_url}
          role={user.role}
          collapsed={collapsed}
        />
      </div>
    </aside>
  );
}

/* ==========================================
   Default Export
========================================== */

export default Sidebar;