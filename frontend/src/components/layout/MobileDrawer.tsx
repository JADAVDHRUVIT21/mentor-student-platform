
import {
  useEffect,
  useId,
  useRef,
} from "react";

import {
  GraduationCap,
  X,
  ChevronRight,
  UserRound,
} from "lucide-react";

import {
  Link,
  useLocation,
} from "react-router-dom";

import {
  APP_ROUTES,
  ROLE_CONFIG,
  getDashboardPath,
  getNavigationGroups,
  getNavigationItemClassName,
  getNavigationIconClassName,
  isNavigationItemActive,
  isNavigationRole,
} from "../../config/navigation";

import {
  useAuthStore,
  selectUser,
} from "../../stores/authStore";

import {
  LAYOUT_CONFIG,
  useLayoutStore,
  selectIsMobileDrawerOpen,
  selectCloseMobileDrawer,
} from "../../stores/layoutStore";

import { cn } from "../../utils/cn";

/* ==========================================
   Mobile Drawer Properties
========================================== */

export interface MobileDrawerProps {
  className?: string;
}

/* ==========================================
   Mobile Navigation Drawer
========================================== */

export function MobileDrawer({
  className,
}: MobileDrawerProps) {
  const location = useLocation();

  const titleId = useId();

  const dialogRef =
    useRef<HTMLDialogElement>(null);

  const closeButtonRef =
    useRef<HTMLButtonElement>(null);

  const previousFocusRef =
    useRef<HTMLElement | null>(null);

  const previousLocationRef =
    useRef(location.key);

  const user =
    useAuthStore(selectUser);

  const isOpen =
    useLayoutStore(
      selectIsMobileDrawerOpen,
    );

  const closeDrawer =
    useLayoutStore(
      selectCloseMobileDrawer,
    );

  const hasValidUser =
    user !== null &&
    isNavigationRole(user?.role);

  /* ==========================================
     Close Drawer After Navigation
  ========================================== */

  useEffect(() => {
    if (
      previousLocationRef.current !==
      location.key
    ) {
      previousLocationRef.current =
        location.key;

      closeDrawer();
    }
  }, [location.key, closeDrawer]);

  /* ==========================================
     Close Drawer On Desktop Viewport
  ========================================== */

  useEffect(() => {
    const mediaQuery = window.matchMedia(
      `(min-width: ${LAYOUT_CONFIG.DESKTOP_BREAKPOINT}px)`,
    );

    function handleViewportChange(): void {
      if (mediaQuery.matches) {
        closeDrawer();
      }
    }

    handleViewportChange();

    mediaQuery.addEventListener(
      "change",
      handleViewportChange,
    );

    return () => {
      mediaQuery.removeEventListener(
        "change",
        handleViewportChange,
      );
    };
  }, [closeDrawer]);

  /* ==========================================
     Close Drawer When User Is Unavailable
  ========================================== */

  useEffect(() => {
    if (!hasValidUser) {
      closeDrawer();
    }
  }, [hasValidUser, closeDrawer]);

  /* ==========================================
     Dialog Lifecycle And Scroll Lock
  ========================================== */

  useEffect(() => {
    const dialog = dialogRef.current;

    if (
      !dialog ||
      !isOpen ||
      !hasValidUser
    ) {
      return;
    }

    const desktopQuery = window.matchMedia(
      `(min-width: ${LAYOUT_CONFIG.DESKTOP_BREAKPOINT}px)`,
    );

    if (desktopQuery.matches) {
      closeDrawer();

      return;
    }

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const previousBodyOverflow =
      document.body.style.overflow;

    const previousRootOverflow =
      document.documentElement.style.overflow;

    if (!dialog.open) {
      dialog.showModal();
    }

    document.body.style.overflow =
      "hidden";

    document.documentElement.style.overflow =
      "hidden";

    closeButtonRef.current?.focus({
      preventScroll: true,
    });

    return () => {
      if (dialog.open) {
        dialog.close();
      }

      document.body.style.overflow =
        previousBodyOverflow;

      document.documentElement.style.overflow =
        previousRootOverflow;

      const previousFocus =
        previousFocusRef.current;

      if (
        previousFocus?.isConnected &&
        previousFocus.getClientRects().length > 0
      ) {
        previousFocus.focus({
          preventScroll: true,
        });
      }

      previousFocusRef.current = null;
    };
  }, [
    isOpen,
    hasValidUser,
    closeDrawer,
  ]);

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

  const roleConfig =
    ROLE_CONFIG[user.role];

  /* ==========================================
     Render Mobile Drawer
  ========================================== */

  return (
    <dialog
      ref={dialogRef}
      id="mobile-navigation-drawer"
      aria-labelledby={titleId}
      aria-modal="true"
      onCancel={(event) => {
        event.preventDefault();

        closeDrawer();
      }}
      onClick={(event) => {
        if (
          event.target === event.currentTarget
        ) {
          closeDrawer();
        }
      }}
      className={cn(
        "fixed inset-0 m-0",
        "h-dvh max-h-none",
        "w-screen max-w-none",
        "overflow-hidden border-0 p-0",
        "bg-transparent text-foreground",
        "backdrop:bg-black/45",
        "backdrop:backdrop-blur-sm",

        className,
      )}
    >
      <div
        className="
          mobile-drawer-panel
          relative flex h-full
          w-[min(320px,calc(100vw-32px))]
          flex-col
          overflow-hidden
          border-r border-border
          bg-surface
          shadow-floating
        "
      >
        {/* =====================================
            Drawer Header
        ===================================== */}

        <div
          className="
            flex shrink-0
            items-center justify-between
            gap-3 border-b border-border
            p-4 safe-top
          "
        >
          <Link
            to={getDashboardPath(user.role)}
            onClick={closeDrawer}
            className="
              flex min-w-0 flex-1
              items-center gap-3
              rounded-control
              focus-visible:outline-none
              focus-visible:ring-2
              focus-visible:ring-ring
            "
          >
            <span
              className="
                flex size-11 shrink-0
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
            </span>

            <span className="min-w-0">
              <span
                id={titleId}
                className="
                  block truncate
                  text-sm font-semibold
                  tracking-tight
                  text-foreground
                "
              >
                Mentor Student
              </span>

              <span
                className="
                  block truncate text-xs
                  text-muted-foreground
                "
              >
                {roleConfig.workspaceLabel}
              </span>
            </span>
          </Link>

          <button
            ref={closeButtonRef}
            type="button"
            aria-label="Close navigation"
            onClick={closeDrawer}
            className="
              flex size-11 shrink-0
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
            <X
              aria-hidden="true"
              className="size-5"
              strokeWidth={1.8}
            />
          </button>
        </div>

        {/* =====================================
            Role-Based Navigation
        ===================================== */}

        <nav
          aria-label="Mobile navigation"
          className="
            min-h-0 flex-1
            overflow-y-auto
            overscroll-contain
            px-3 py-5
          "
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
                  className="
                    px-3 pb-2
                    text-[11px]
                    font-semibold uppercase
                    tracking-wider
                    text-muted-foreground
                  "
                >
                  {group.label}
                </p>

                <ul className="space-y-1">
                  {group.items.map((item) => {
                    const active =
                      isNavigationItemActive(
                        item,
                        location.pathname,
                      );

                    const Icon = item.icon;

                    return (
                      <li key={item.id}>
                        <Link
                          to={item.path}
                          onClick={closeDrawer}
                          aria-current={
                            active
                              ? "page"
                              : undefined
                          }
                          className={
                            getNavigationItemClassName(
                              active,
                              false,
                              "min-h-12",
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

                          <span className="min-w-0 flex-1 truncate">
                            {item.label}
                          </span>

                          {active && (
                            <ChevronRight
                              aria-hidden="true"
                              className="
                                size-4 shrink-0
                                opacity-60
                              "
                            />
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ),
          )}
        </nav>

        {/* =====================================
            Authenticated User Footer
        ===================================== */}

        <div
          className="
            shrink-0 border-t
            border-border p-3
            safe-bottom
          "
        >
          <Link
            to={APP_ROUTES.PROFILE}
            onClick={closeDrawer}
            aria-label={`View profile for ${user.full_name}`}
            className="
              flex w-full min-w-0
              items-center gap-3
              rounded-control p-2
              transition-smooth
              hover:bg-surface-hover
              focus-visible:outline-none
              focus-visible:ring-2
              focus-visible:ring-ring
            "
          >
            {/* User Avatar */}

            <span
              className="
                relative flex size-11
                shrink-0 items-center
                justify-center
                overflow-hidden rounded-full
                bg-primary-soft text-primary
              "
            >
              <UserRound
                aria-hidden="true"
                className="size-5"
              />

              {user.avatar_url && (
                <img
                  key={user.avatar_url}
                  src={user.avatar_url}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="
                    absolute inset-0
                    size-full object-cover
                  "
                  onError={(event) => {
                    event.currentTarget.style.display =
                      "none";
                  }}
                />
              )}
            </span>

            {/* User Information */}

            <span className="min-w-0 flex-1">
              <span
                className="
                  block truncate text-sm
                  font-semibold
                  text-foreground
                "
              >
                {user.full_name}
              </span>

              <span
                className="
                  block truncate text-xs
                  text-muted-foreground
                "
              >
                {user.email}
              </span>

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
                {roleConfig.label}
              </span>
            </span>

            <ChevronRight
              aria-hidden="true"
              className="
                size-4 shrink-0
                text-muted-foreground
              "
            />
          </Link>
        </div>
      </div>
    </dialog>
  );
}

/* ==========================================
   Default Export
========================================== */

export default MobileDrawer;