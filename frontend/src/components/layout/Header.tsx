
import {
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import {
  Menu,
  Sun,
  Moon,
  ChevronDown,
  UserRound,
  Settings,
  LogOut,
  LoaderCircle,
} from "lucide-react";

import {
  Link,
  useLocation,
  useNavigate,
} from "react-router-dom";

import {
  APP_ROUTES,
  ROLE_CONFIG,
  getNavigationPageTitle,
  isNavigationRole,
} from "../../config/navigation";

import {
  useAuthStore,
  selectUser,
} from "../../stores/authStore";

import {
  useThemeStore,
  selectIsDarkMode,
  selectToggleTheme,
} from "../../stores/themeStore";

import {
  useLayoutStore,
  selectIsMobileDrawerOpen,
  selectOpenMobileDrawer,
} from "../../stores/layoutStore";

import { Tooltip } from "../ui/Tooltip";

import { cn } from "../../utils/cn";

/* ==========================================
   Header Properties
========================================== */

export interface HeaderProps {
  className?: string;

  title?: string;

  description?: string;
}

/* ==========================================
   User Avatar Properties
========================================== */

interface HeaderAvatarProps {
  fullName: string;

  avatarUrl: string | null;

  className?: string;
}

/* ==========================================
   User Initials
========================================== */

function getInitials(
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
    return Array.from(names[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();
  }

  return (
    (Array.from(names[0])[0] ?? "") +
    (Array.from(
      names[names.length - 1],
    )[0] ?? "")
  ).toUpperCase();
}

/* ==========================================
   Header Avatar
========================================== */

function HeaderAvatar({
  fullName,
  avatarUrl,
  className,
}: HeaderAvatarProps) {
  const [failedUrl, setFailedUrl] =
    useState<string | null>(null);

  const showImage =
    Boolean(avatarUrl) &&
    failedUrl !== avatarUrl;

  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative flex size-9 shrink-0",
        "items-center justify-center",
        "overflow-hidden rounded-full",
        "bg-primary-soft text-primary",
        "text-xs font-semibold",

        className,
      )}
    >
      {getInitials(fullName)}

      {showImage && avatarUrl && (
        <img
          key={avatarUrl}
          src={avatarUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="
            absolute inset-0
            size-full object-cover
          "
          onError={() => {
            setFailedUrl(avatarUrl);
          }}
        />
      )}
    </span>
  );
}

/* ==========================================
   Shared Header Button Styles
========================================== */

const HEADER_BUTTON_CLASS = cn(
  "inline-flex size-10 shrink-0",
  "items-center justify-center",
  "rounded-control",
  "text-muted-foreground",
  "transition-smooth",
  "hover:bg-surface-hover",
  "hover:text-foreground",
  "focus-visible:outline-none",
  "focus-visible:ring-2",
  "focus-visible:ring-ring",
  "disabled:pointer-events-none",
  "disabled:opacity-50",
);

/* ==========================================
   User Account Menu
========================================== */

function HeaderUserMenu() {
  const user =
    useAuthStore(selectUser);

  const logout =
    useAuthStore(
      (state) => state.logout,
    );

  const navigate = useNavigate();

  const location = useLocation();

  const menuId = useId();

  const containerRef =
    useRef<HTMLDivElement>(null);

  const triggerRef =
    useRef<HTMLButtonElement>(null);

  const logoutInProgressRef =
    useRef(false);

  const [openedAtLocation, setOpenedAtLocation] =
    useState<string | null>(null);

  const [isLoggingOut, setIsLoggingOut] =
    useState(false);

  const [logoutError, setLogoutError] =
    useState<string | null>(null);

  const isOpen =
    openedAtLocation === location.key;

  /* ==========================================
     Close Account Menu
  ========================================== */

  function closeMenu(
    restoreFocus = false,
  ): void {
    setOpenedAtLocation(null);

    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  }

  /* ==========================================
     Outside Click and Escape Handling
  ========================================== */

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    function handlePointerDown(
      event: PointerEvent,
    ): void {
      if (
        event.target instanceof Node &&
        !containerRef.current?.contains(
          event.target,
        )
      ) {
        setOpenedAtLocation(null);
      }
    }

    function handleKeyDown(
      event: KeyboardEvent,
    ): void {
      if (event.key !== "Escape") {
        return;
      }

      event.preventDefault();

      setOpenedAtLocation(null);

      triggerRef.current?.focus();
    }

    document.addEventListener(
      "pointerdown",
      handlePointerDown,
    );

    document.addEventListener(
      "keydown",
      handleKeyDown,
    );

    return () => {
      document.removeEventListener(
        "pointerdown",
        handlePointerDown,
      );

      document.removeEventListener(
        "keydown",
        handleKeyDown,
      );
    };
  }, [isOpen]);

  /* ==========================================
     Secure Logout
  ========================================== */

  async function handleLogout(): Promise<void> {
    if (logoutInProgressRef.current) {
      return;
    }

    logoutInProgressRef.current = true;

    setIsLoggingOut(true);

    setLogoutError(null);

    try {
      await logout();

      closeMenu();

      navigate(
        APP_ROUTES.LOGIN,
        {
          replace: true,
        },
      );
    } catch {
      setLogoutError(
        "Unable to complete sign out. Please try again.",
      );
    } finally {
      logoutInProgressRef.current = false;

      setIsLoggingOut(false);
    }
  }

  /* ==========================================
     Validate User
  ========================================== */

  if (
    !user ||
    !isNavigationRole(user.role)
  ) {
    return null;
  }

  const roleLabel =
    ROLE_CONFIG[user.role].label;

  const menuItemClassName = cn(
    "flex w-full min-w-0",
    "items-center gap-3",
    "rounded-control px-3 py-2.5",
    "text-left text-sm font-medium",
    "text-foreground",
    "transition-smooth",
    "hover:bg-surface-hover",
    "focus-visible:outline-none",
    "focus-visible:ring-2",
    "focus-visible:ring-ring",
  );

  /* ==========================================
     Render User Menu
  ========================================== */

  return (
    <div
      ref={containerRef}
      className="relative shrink-0"
      onBlurCapture={(event) => {
        if (
          event.relatedTarget instanceof Node &&
          event.currentTarget.contains(
            event.relatedTarget,
          )
        ) {
          return;
        }

        closeMenu();
      }}
    >
      {/* Account Menu Trigger */}

      <button
        ref={triggerRef}
        type="button"
        aria-label={`Account options for ${user.full_name}`}
        aria-expanded={isOpen}
        aria-controls={
          isOpen ? menuId : undefined
        }
        disabled={isLoggingOut}
        onClick={() => {
          setLogoutError(null);

          setOpenedAtLocation(
            isOpen
              ? null
              : location.key,
          );
        }}
        className={cn(
          "flex min-w-0 items-center gap-2.5",
          "rounded-control p-1.5",
          "transition-smooth",
          "hover:bg-surface-hover",
          "focus-visible:outline-none",
          "focus-visible:ring-2",
          "focus-visible:ring-ring",

          isOpen && "bg-surface-hover",
        )}
      >
        <HeaderAvatar
          fullName={user.full_name}
          avatarUrl={user.avatar_url}
        />

        <span className="hidden min-w-0 text-left sm:block">
          <span
            className="
              block max-w-36 truncate
              text-sm font-semibold
              text-foreground
            "
          >
            {user.full_name}
          </span>

          <span
            className="
              block text-xs
              text-muted-foreground
            "
          >
            {roleLabel}
          </span>
        </span>

        <ChevronDown
          aria-hidden="true"
          className={cn(
            "hidden size-4 shrink-0",
            "text-muted-foreground",
            "transition-transform",
            "motion-reduce:transition-none",
            "sm:block",

            isOpen && "rotate-180",
          )}
        />
      </button>

      {/* Account Dropdown */}

      {isOpen && (
        <div
          id={menuId}
          aria-label="Account options"
          className="
            absolute right-0 top-full
            z-50 mt-2
            w-72 max-w-[calc(100vw-2rem)]
            overflow-hidden
            rounded-panel
            border border-border
            bg-surface
            shadow-floating
            animate-fade-in
            motion-reduce:animate-none
          "
        >
          {/* Authenticated User Details */}

          <div
            className="
              flex items-center gap-3
              border-b border-border p-4
            "
          >
            <HeaderAvatar
              fullName={user.full_name}
              avatarUrl={user.avatar_url}
              className="size-12 text-sm"
            />

            <div className="min-w-0 flex-1">
              <p
                className="
                  truncate text-sm
                  font-semibold text-foreground
                "
              >
                {user.full_name}
              </p>

              <p
                className="
                  truncate text-xs
                  text-muted-foreground
                "
              >
                {user.email}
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
                {roleLabel}
              </span>
            </div>
          </div>

          {/* Account Navigation */}

          <nav
            aria-label="Account navigation"
            className="space-y-1 p-2"
          >
            <Link
              to={APP_ROUTES.PROFILE}
              onClick={() => closeMenu()}
              className={menuItemClassName}
            >
              <UserRound
                aria-hidden="true"
                className="
                  size-4 shrink-0
                  text-muted-foreground
                "
              />

              My Profile
            </Link>

            <Link
              to={APP_ROUTES.SETTINGS}
              onClick={() => closeMenu()}
              className={menuItemClassName}
            >
              <Settings
                aria-hidden="true"
                className="
                  size-4 shrink-0
                  text-muted-foreground
                "
              />

              Settings
            </Link>
          </nav>

          {/* Logout Section */}

          <div className="border-t border-border p-2">
            {logoutError && (
              <p
                role="alert"
                className="
                  mb-2 rounded-control
                  bg-danger-soft p-2
                  text-xs text-danger
                "
              >
                {logoutError}
              </p>
            )}

            <button
              type="button"
              disabled={isLoggingOut}
              aria-busy={isLoggingOut}
              onClick={() => {
                void handleLogout();
              }}
              className={cn(
                menuItemClassName,

                "text-danger",
                "hover:bg-danger-soft",

                "disabled:cursor-not-allowed",
                "disabled:opacity-60",
              )}
            >
              {isLoggingOut ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="
                    size-4 shrink-0
                    animate-spin
                    motion-reduce:animate-none
                  "
                />
              ) : (
                <LogOut
                  aria-hidden="true"
                  className="size-4 shrink-0"
                />
              )}

              {isLoggingOut
                ? "Signing out..."
                : "Sign out"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==========================================
   Application Header
========================================== */

export function Header({
  className,
  title,
  description,
}: HeaderProps) {
  const location = useLocation();

  const user =
    useAuthStore(selectUser);

  const isDarkMode =
    useThemeStore(selectIsDarkMode);

  const toggleTheme =
    useThemeStore(selectToggleTheme);

  const isMobileDrawerOpen =
    useLayoutStore(
      selectIsMobileDrawerOpen,
    );

  const openMobileDrawer =
    useLayoutStore(
      selectOpenMobileDrawer,
    );

  /* ==========================================
     Resolve Current Page Title
  ========================================== */

  const pageTitle =
    title ??
    (
      user &&
      isNavigationRole(user.role)
        ? getNavigationPageTitle(
            user.role,
            location.pathname,
          )
        : "Workspace"
    );

  const ThemeIcon =
    isDarkMode ? Sun : Moon;

  const themeLabel =
    isDarkMode
      ? "Switch to light mode"
      : "Switch to dark mode";

  /* ==========================================
     Render Header
  ========================================== */

  return (
    <header
      className={cn(
        "sticky top-0 z-30",
        "w-full min-w-0 shrink-0",
        "border-b border-border",
        "bg-surface/85 backdrop-blur-xl",

        className,
      )}
    >
      <div
        className="
          flex min-w-0
          min-h-(--app-header-height)
          items-center justify-between
          gap-3 px-3
          sm:px-5 lg:px-6
        "
      >
        {/* Left Section */}

        <div className="flex min-w-0 flex-1 items-center gap-3">
          {/* Mobile Navigation Toggle */}

          <button
            type="button"
            aria-label="Open navigation"
            aria-expanded={isMobileDrawerOpen}
            onClick={openMobileDrawer}
            className={cn(
              HEADER_BUTTON_CLASS,

              "lg:hidden",
            )}
          >
            <Menu
              aria-hidden="true"
              className="size-5"
              strokeWidth={1.8}
            />
          </button>

          {/* Current Page Title */}

          <div className="min-w-0 flex-1">
            <p
              className="
                truncate text-base
                font-semibold tracking-tight
                text-foreground
                sm:text-lg
              "
            >
              {pageTitle}
            </p>

            {description && (
              <p
                className="
                  hidden truncate text-xs
                  text-muted-foreground
                  md:block
                "
              >
                {description}
              </p>
            )}
          </div>
        </div>

        {/* Right Section */}

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
          {/* Theme Toggle */}

          <Tooltip
            content={themeLabel}
            side="bottom"
          >
            <button
              type="button"
              aria-label={themeLabel}
              onClick={toggleTheme}
              className={HEADER_BUTTON_CLASS}
            >
              <ThemeIcon
                aria-hidden="true"
                className="size-5"
                strokeWidth={1.8}
              />
            </button>
          </Tooltip>

          {/* Divider */}

          {user && (
            <div
              aria-hidden="true"
              className="
                hidden h-7 w-px
                bg-border sm:block
              "
            />
          )}

          {/* Authenticated User Menu */}

          {user && <HeaderUserMenu />}
        </div>
      </div>
    </header>
  );
}

/* ==========================================
   Default Export
========================================== */

export default Header;