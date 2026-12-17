
import {
  GraduationCap,
  Sun,
  Moon,
  Code2,
  MessageCircle,
  Video,
  Users,
  ArrowLeft,
} from "lucide-react";

import {
  Link,
  Outlet,
} from "react-router-dom";

import { env } from "../config/env";

import { APP_ROUTES } from "../config/navigation";

import {
  useThemeStore,
  selectIsDarkMode,
  selectToggleTheme,
} from "../stores/themeStore";

import { cn } from "../utils/cn";

/* ==========================================
   Authentication Layout Properties
========================================== */

export interface AuthLayoutProps {
  className?: string;

  contentClassName?: string;

  showBackToHome?: boolean;
}

/* ==========================================
   Platform Features
========================================== */

const PLATFORM_FEATURES = [
  {
    id: "mentorship",

    title: "Personal mentorship",

    description:
      "Connect with mentors and receive personalized guidance.",

    icon: Users,
  },

  {
    id: "collaboration",

    title: "Collaborative coding",

    description:
      "Write and edit code together in a real-time workspace.",

    icon: Code2,
  },

  {
    id: "communication",

    title: "Real-time communication",

    description:
      "Exchange messages during your mentorship sessions.",

    icon: MessageCircle,
  },

  {
    id: "video",

    title: "Live video sessions",

    description:
      "Connect face-to-face with video calls and screen sharing.",

    icon: Video,
  },
] as const;

/* ==========================================
   Authentication Brand
========================================== */

function AuthBrand() {
  return (
    <Link
      to={APP_ROUTES.HOME}
      aria-label={`${env.APP_NAME} home`}
      className="
        inline-flex min-w-0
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
            block truncate
            text-xs text-muted-foreground
          "
        >
          Learning Platform
        </span>
      </span>
    </Link>
  );
}

/* ==========================================
   Authentication Theme Toggle
========================================== */

function AuthThemeToggle() {
  const isDarkMode =
    useThemeStore(selectIsDarkMode);

  const toggleTheme =
    useThemeStore(selectToggleTheme);

  const Icon =
    isDarkMode ? Sun : Moon;

  const label =
    isDarkMode
      ? "Switch to light mode"
      : "Switch to dark mode";

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={toggleTheme}
      className="
        inline-flex size-11 shrink-0
        items-center justify-center
        rounded-control
        border border-border
        bg-surface
        text-muted-foreground
        shadow-soft
        transition-smooth
        hover:bg-surface-hover
        hover:text-foreground
        focus-visible:outline-none
        focus-visible:ring-2
        focus-visible:ring-ring
      "
    >
      <Icon
        aria-hidden="true"
        className="size-5"
        strokeWidth={1.8}
      />
    </button>
  );
}

/* ==========================================
   Desktop Authentication Showcase
========================================== */

function AuthShowcase() {
  return (
    <aside
      aria-label="About the learning platform"
      className="
        relative hidden min-h-dvh
        flex-col justify-center
        overflow-hidden
        border-r border-border
        bg-surface-secondary
        px-10 py-12
        lg:flex xl:px-16
        2xl:px-24
      "
    >
      {/* Decorative Background */}

      <div
        aria-hidden="true"
        className="
          pointer-events-none
          absolute -left-32 -top-32
          size-96 rounded-full
          bg-primary/15 blur-3xl
        "
      />

      <div
        aria-hidden="true"
        className="
          pointer-events-none
          absolute -bottom-40 -right-40
          size-[480px] rounded-full
          bg-primary/10 blur-3xl
        "
      />

      {/* Showcase Content */}

      <div
        className="
          relative z-10 mx-auto
          w-full max-w-xl
        "
      >
        <div
          className="
            mb-8 flex size-20
            items-center justify-center
            rounded-3xl
            bg-linear-to-br
            from-primary to-blue-600
            text-white shadow-card
          "
        >
          <GraduationCap
            aria-hidden="true"
            className="size-10"
            strokeWidth={1.6}
          />
        </div>

        <p
          className="
            mb-3 text-sm font-semibold
            uppercase tracking-widest
            text-primary
          "
        >
          Learn. Connect. Collaborate.
        </p>

        <h2
          className="
            text-4xl font-bold
            leading-tight tracking-tight
            text-foreground
            xl:text-5xl
          "
        >
          Your learning journey
          starts here.
        </h2>

        <p
          className="
            mt-5 max-w-md
            text-base leading-relaxed
            text-muted-foreground
          "
        >
          A connected workspace for mentors
          and students to learn, collaborate,
          and grow together.
        </p>

        {/* Platform Features */}

        <ul className="mt-10 space-y-4">
          {PLATFORM_FEATURES.map((feature) => {
            const Icon = feature.icon;

            return (
              <li
                key={feature.id}
                className="
                  flex items-start gap-4
                  rounded-panel
                  border border-border
                  bg-surface/75 p-4
                  shadow-soft
                  backdrop-blur-md
                "
              >
                <span
                  className="
                    flex size-11 shrink-0
                    items-center justify-center
                    rounded-xl
                    bg-primary-soft
                    text-primary
                  "
                >
                  <Icon
                    aria-hidden="true"
                    className="size-5"
                    strokeWidth={1.8}
                  />
                </span>

                <div className="min-w-0">
                  <h3
                    className="
                      text-sm font-semibold
                      text-foreground
                    "
                  >
                    {feature.title}
                  </h3>

                  <p
                    className="
                      mt-1 text-sm
                      leading-relaxed
                      text-muted-foreground
                    "
                  >
                    {feature.description}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </aside>
  );
}

/* ==========================================
   Authentication Page Layout
========================================== */

export function AuthLayout({
  className,

  contentClassName,

  showBackToHome = true,
}: AuthLayoutProps) {
  return (
    <div
      className={cn(
        "grid min-h-dvh w-full min-w-0",
        "grid-cols-1",
        "bg-background text-foreground",
        "lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]",

        className,
      )}
    >
      {/* Desktop Showcase */}

      <AuthShowcase />

      {/* Authentication Column */}

      <div
        className="
          relative flex min-h-dvh
          min-w-0 flex-col
        "
      >
        {/* Authentication Header */}

        <header
          className="
            flex min-w-0 shrink-0
            items-center justify-between
            gap-3 px-4 py-4
            sm:px-8 sm:py-6
            lg:px-10
            safe-top
          "
        >
          <AuthBrand />

          <AuthThemeToggle />
        </header>

        {/* Authentication Page Content */}

        <main
          id="auth-main-content"
          className="
            flex min-w-0 flex-1
            flex-col justify-center
            px-4 py-8
            sm:px-8 sm:py-12
          "
        >
          <div
            className={cn(
              "mx-auto w-full",
              "max-w-md min-w-0",

              contentClassName,
            )}
          >
            {/* Back To Home */}

            {showBackToHome && (
              <Link
                to={APP_ROUTES.HOME}
                className="
                  mb-6 inline-flex
                  min-h-10 items-center gap-2
                  rounded-control
                  text-sm font-medium
                  text-muted-foreground
                  transition-smooth
                  hover:text-primary
                  focus-visible:outline-none
                  focus-visible:ring-2
                  focus-visible:ring-ring
                "
              >
                <ArrowLeft
                  aria-hidden="true"
                  className="size-4"
                  strokeWidth={1.8}
                />

                Back to home
              </Link>
            )}

            {/* Authentication Form Container */}

            <div
              className="
                rounded-window
                border border-border
                bg-surface
                p-5 shadow-card
                sm:p-8
              "
            >
              <Outlet />
            </div>
          </div>
        </main>

        {/* Authentication Footer */}

        <footer
          className="
            shrink-0 px-4 py-5
            text-center
            safe-bottom
            sm:px-8
          "
        >
          <p
            className="
              text-xs leading-relaxed
              text-muted-foreground
            "
          >
            © {new Date().getFullYear()}{" "}
            {env.APP_NAME}.
          </p>

          <p
            className="
              mt-1 text-xs
              text-muted-foreground
            "
          >
            Version {env.APP_VERSION}
          </p>
        </footer>
      </div>
    </div>
  );
}

/* ==========================================
   Default Export
========================================== */

export default AuthLayout;