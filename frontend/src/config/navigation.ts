
import {
  LayoutDashboard,
  CalendarDays,
  CalendarClock,
  Users,
  UserRound,
  Settings,
  Search,
} from "lucide-react";

import type { LucideIcon } from "lucide-react";

import { cn } from "../utils/cn";

/* ==========================================
   Navigation Types
========================================== */

export type NavigationRole =
  | "mentor"
  | "student";

export type NavigationMatch =
  | "exact"
  | "prefix";

export interface NavigationItem {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly path: string;
  readonly icon: LucideIcon;
  readonly match: NavigationMatch;
}

export interface NavigationGroup {
  readonly id: string;
  readonly label: string;
  readonly items: readonly NavigationItem[];
}

/* ==========================================
   Application Routes
========================================== */

export const APP_ROUTES = Object.freeze({
  HOME: "/",

  LOGIN: "/login",

  REGISTER: "/register",

  FORGOT_PASSWORD: "/forgot-password",

  RESET_PASSWORD: "/reset-password",

  MENTOR: Object.freeze({
    DASHBOARD: "/mentor/dashboard",

    SESSIONS: "/mentor/sessions",

    AVAILABILITY: "/mentor/availability",
  }),

  STUDENT: Object.freeze({
    DASHBOARD: "/student/dashboard",

    DISCOVER_MENTORS: "/student/mentors",

    SESSIONS: "/student/sessions",
  }),

  PROFILE: "/profile",

  SETTINGS: "/settings",

  SESSION_WORKSPACE: "/sessions/:sessionId/workspace",

  FORBIDDEN: "/403",

  NOT_FOUND: "/404",
});

/* ==========================================
   Session Workspace Path
========================================== */

export function getSessionWorkspacePath(
  sessionId: string,
): string {
  return APP_ROUTES.SESSION_WORKSPACE.replace(
    ":sessionId",
    encodeURIComponent(sessionId),
  );
}

/* ==========================================
   Mentor Navigation
========================================== */

export const MENTOR_NAVIGATION:
  readonly NavigationGroup[] = [
    {
      id: "workspace",

      label: "Workspace",

      items: [
        {
          id: "mentor-dashboard",

          label: "Dashboard",

          description:
            "Overview of your mentorship workspace",

          path: APP_ROUTES.MENTOR.DASHBOARD,

          icon: LayoutDashboard,

          match: "exact",
        },

        {
          id: "mentor-sessions",

          label: "My Sessions",

          description:
            "Manage your mentorship sessions",

          path: APP_ROUTES.MENTOR.SESSIONS,

          icon: CalendarDays,

          match: "prefix",
        },

        {
          id: "mentor-availability",

          label: "Availability",

          description:
            "Manage your available time slots",

          path: APP_ROUTES.MENTOR.AVAILABILITY,

          icon: CalendarClock,

          match: "prefix",
        },
      ],
    },
  ];

/* ==========================================
   Student Navigation
========================================== */

export const STUDENT_NAVIGATION:
  readonly NavigationGroup[] = [
    {
      id: "workspace",

      label: "Workspace",

      items: [
        {
          id: "student-dashboard",

          label: "Dashboard",

          description:
            "Overview of your learning workspace",

          path: APP_ROUTES.STUDENT.DASHBOARD,

          icon: LayoutDashboard,

          match: "exact",
        },

        {
          id: "student-mentors",

          label: "Find Mentors",

          description:
            "Discover and connect with mentors",

          path: APP_ROUTES.STUDENT.DISCOVER_MENTORS,

          icon: Search,

          match: "prefix",
        },

        {
          id: "student-sessions",

          label: "My Sessions",

          description:
            "View and manage your mentorship sessions",

          path: APP_ROUTES.STUDENT.SESSIONS,

          icon: CalendarDays,

          match: "prefix",
        },
      ],
    },
  ];

/* ==========================================
   Shared Account Navigation
========================================== */

export const ACCOUNT_NAVIGATION:
  readonly NavigationGroup[] = [
    {
      id: "account",

      label: "Account",

      items: [
        {
          id: "profile",

          label: "My Profile",

          description:
            "View and manage your personal profile",

          path: APP_ROUTES.PROFILE,

          icon: UserRound,

          match: "prefix",
        },

        {
          id: "settings",

          label: "Settings",

          description:
            "Manage your account and preferences",

          path: APP_ROUTES.SETTINGS,

          icon: Settings,

          match: "prefix",
        },
      ],
    },
  ];

/* ==========================================
   Role Display Configuration
========================================== */

export const ROLE_CONFIG = Object.freeze({
  mentor: {
    label: "Mentor",

    workspaceLabel: "Mentor Workspace",

    description:
      "Manage your mentorship and guide students.",

    icon: Users,

    dashboardPath:
      APP_ROUTES.MENTOR.DASHBOARD,
  },

  student: {
    label: "Student",

    workspaceLabel: "Student Workspace",

    description:
      "Learn, collaborate and connect with mentors.",

    icon: Users,

    dashboardPath:
      APP_ROUTES.STUDENT.DASHBOARD,
  },
});

/* ==========================================
   Role Validation
========================================== */

export function isNavigationRole(
  role: unknown,
): role is NavigationRole {
  return (
    role === "mentor" ||
    role === "student"
  );
}

/* ==========================================
   Get Navigation Groups
========================================== */

export function getNavigationGroups(
  role: NavigationRole,
): readonly NavigationGroup[] {
  switch (role) {
    case "mentor":
      return [
        ...MENTOR_NAVIGATION,
        ...ACCOUNT_NAVIGATION,
      ];

    case "student":
      return [
        ...STUDENT_NAVIGATION,
        ...ACCOUNT_NAVIGATION,
      ];

    default:
      return [];
  }
}

/* ==========================================
   Get All Navigation Items
========================================== */

export function getNavigationItems(
  role: NavigationRole,
): NavigationItem[] {
  return getNavigationGroups(role).flatMap(
    (group) => group.items,
  );
}

/* ==========================================
   Get Dashboard Path
========================================== */

export function getDashboardPath(
  role: NavigationRole,
): string {
  switch (role) {
    case "mentor":
      return APP_ROUTES.MENTOR.DASHBOARD;

    case "student":
      return APP_ROUTES.STUDENT.DASHBOARD;

    default:
      return APP_ROUTES.LOGIN;
  }
}

/* ==========================================
   Normalize Navigation Path
========================================== */

export function normalizeNavigationPath(
  pathname: string,
): string {
  const pathOnly =
    pathname.split(/[?#]/, 1)[0] ?? "";

  const normalized =
    pathOnly.trim().replace(/\/+$/, "");

  return normalized || "/";
}

/* ==========================================
   Check Active Navigation Item
========================================== */

export function isNavigationItemActive(
  item: NavigationItem,

  pathname: string,
): boolean {
  const currentPath =
    normalizeNavigationPath(pathname);

  const itemPath =
    normalizeNavigationPath(item.path);

  if (currentPath === itemPath) {
    return true;
  }

  if (
    item.match === "exact" ||
    itemPath === "/"
  ) {
    return false;
  }

  return currentPath.startsWith(
    `${itemPath}/`,
  );
}

/* ==========================================
   Find Active Navigation Item
========================================== */

export function getActiveNavigationItem(
  role: NavigationRole,

  pathname: string,
): NavigationItem | undefined {
  return getNavigationItems(role)
    .filter((item) =>
      isNavigationItemActive(
        item,
        pathname,
      ),
    )
    .sort(
      (first, second) =>
        second.path.length -
        first.path.length,
    )[0];
}

/* ==========================================
   Get Navigation Page Title
========================================== */

export function getNavigationPageTitle(
  role: NavigationRole,

  pathname: string,

  fallback = "Workspace",
): string {
  return (
    getActiveNavigationItem(
      role,
      pathname,
    )?.label ?? fallback
  );
}

/* ==========================================
   Shared Navigation Item Styles
========================================== */

export function getNavigationItemClassName(
  active: boolean,

  collapsed = false,

  className?: string,
): string {
  return cn(
    "relative flex min-w-0",
    "items-center gap-3",
    "rounded-control",
    "text-sm font-medium",
    "transition-smooth",
    "min-h-11",

    collapsed
      ? "justify-center px-2"
      : "w-full px-3",

    active
      ? "bg-primary-soft text-primary"
      : [
          "text-muted-foreground",
          "hover:bg-surface-hover",
          "hover:text-foreground",
        ],

    "focus-visible:outline-none",
    "focus-visible:ring-2",
    "focus-visible:ring-ring",

    className,
  );
}

/* ==========================================
   Shared Navigation Icon Styles
========================================== */

export function getNavigationIconClassName(
  active: boolean,
): string {
  return cn(
    "size-5 shrink-0",

    active
      ? "text-primary"
      : "text-current",
  );
}