
import {
  GraduationCap,
  ArrowRight,
  Code2,
  MessageCircle,
  Video,
  Users,
  Sun,
  Moon,
  LoaderCircle,
  CalendarDays,
  Monitor,
  CheckCircle2,
} from "lucide-react";

import {
  Link,
  Navigate,
} from "react-router-dom";

import {
  useAuthStore,
  selectUser,
  selectAuthStatus,
} from "../stores/authStore";

import {
  useThemeStore,
  selectIsDarkMode,
  selectToggleTheme,
} from "../stores/themeStore";

import {
  APP_ROUTES,
  getDashboardPath,
  isNavigationRole,
} from "../config/navigation";

import { env } from "../config/env";

import { cn } from "../utils/cn";

/* ==========================================
   Platform Features
========================================== */

const PLATFORM_FEATURES = [
  {
    title: "Personal mentorship",

    description:
      "Connect with mentors who can guide your learning and help you develop your skills.",

    icon: Users,
  },

  {
    title: "Collaborative coding",

    description:
      "Work together in a shared code editor during live mentorship sessions.",

    icon: Code2,
  },

  {
    title: "Real-time messaging",

    description:
      "Communicate with your session partner through integrated live chat.",

    icon: MessageCircle,
  },

  {
    title: "Live video sessions",

    description:
      "Learn through interactive video and audio conversations with your mentor.",

    icon: Video,
  },

  {
    title: "Session scheduling",

    description:
      "Discover mentor availability and schedule sessions that fit your routine.",

    icon: CalendarDays,
  },

  {
    title: "Screen sharing",

    description:
      "Share your screen to explain ideas, demonstrate solutions and solve problems together.",

    icon: Monitor,
  },
] as const;

/* ==========================================
   Shared Button Styles
========================================== */

const PRIMARY_BUTTON_CLASS = cn(
  "inline-flex min-h-12",
  "items-center justify-center gap-2",
  "rounded-control bg-primary",
  "px-6 py-3",
  "text-sm font-semibold",
  "text-primary-foreground",
  "shadow-soft transition-smooth",
  "hover:bg-primary-hover",
  "focus-visible:outline-none",
  "focus-visible:ring-2",
  "focus-visible:ring-ring",
  "focus-visible:ring-offset-2",
  "focus-visible:ring-offset-background",
);

const SECONDARY_BUTTON_CLASS = cn(
  "inline-flex min-h-12",
  "items-center justify-center gap-2",
  "rounded-control border border-border",
  "bg-surface px-6 py-3",
  "text-sm font-semibold",
  "text-foreground",
  "transition-smooth",
  "hover:bg-surface-hover",
  "focus-visible:outline-none",
  "focus-visible:ring-2",
  "focus-visible:ring-ring",
);

/* ==========================================
   Home Header
========================================== */

function HomeHeader() {
  const isDarkMode =
    useThemeStore(selectIsDarkMode);

  const toggleTheme =
    useThemeStore(selectToggleTheme);

  return (
    <header
      className="
        sticky top-0 z-40
        border-b border-border
        glass
      "
    >
      <div
        className="
          mx-auto flex min-h-16
          w-full max-w-[1440px]
          items-center justify-between
          gap-3 px-4
          sm:px-6 lg:px-8
        "
      >
        {/* Platform Brand */}

        <Link
          to={APP_ROUTES.HOME}
          className="
            flex min-w-0 items-center
            gap-3 rounded-control
            focus-visible:outline-none
            focus-visible:ring-2
            focus-visible:ring-ring
          "
        >
          <span
            className="
              flex size-10 shrink-0
              items-center justify-center
              rounded-xl bg-primary
              text-primary-foreground
              shadow-soft
            "
          >
            <GraduationCap
              aria-hidden="true"
              className="size-6"
              strokeWidth={1.8}
            />
          </span>

          <span
            className="
              hidden truncate text-sm
              font-semibold tracking-tight
              text-foreground sm:block
            "
          >
            {env.APP_NAME}
          </span>

          <span
            className="
              truncate text-sm
              font-semibold text-foreground
              sm:hidden
            "
          >
            Mentor Platform
          </span>
        </Link>

        {/* Header Actions */}

        <nav
          aria-label="Main navigation"
          className="
            flex shrink-0
            items-center gap-2
            sm:gap-3
          "
        >
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              isDarkMode
                ? "Switch to light mode"
                : "Switch to dark mode"
            }
            className="
              flex size-10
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
            {isDarkMode ? (
              <Sun
                aria-hidden="true"
                className="size-5"
              />
            ) : (
              <Moon
                aria-hidden="true"
                className="size-5"
              />
            )}
          </button>

          <Link
            to={APP_ROUTES.LOGIN}
            className="
              hidden rounded-control
              px-4 py-2.5
              text-sm font-semibold
              text-foreground
              transition-smooth
              hover:bg-surface-hover
              focus-visible:outline-none
              focus-visible:ring-2
              focus-visible:ring-ring
              sm:inline-flex
            "
          >
            Sign in
          </Link>

          <Link
            to={APP_ROUTES.REGISTER}
            className="
              inline-flex min-h-10
              items-center justify-center
              rounded-control bg-primary
              px-3 py-2
              text-xs font-semibold
              text-primary-foreground
              transition-smooth
              hover:bg-primary-hover
              focus-visible:outline-none
              focus-visible:ring-2
              focus-visible:ring-ring
              sm:px-4 sm:text-sm
            "
          >
            Get started
          </Link>
        </nav>
      </div>
    </header>
  );
}

/* ==========================================
   Hero Section
========================================== */

function HeroSection() {
  return (
    <section
      aria-labelledby="home-heading"
      className="
        relative isolate overflow-hidden
        px-4 py-20
        sm:px-6 sm:py-28
        lg:px-8 lg:py-32
      "
    >
      {/* Decorative Background */}

      <div
        aria-hidden="true"
        className="
          pointer-events-none
          absolute left-1/2 top-0
          -z-10 size-[400px]
          -translate-x-1/2
          rounded-full bg-primary/10
          blur-[100px]
          sm:size-[600px]
        "
      />

      <div
        className="
          mx-auto max-w-4xl
          text-center
        "
      >
        {/* Platform Icon */}

        <div
          className="
            mx-auto mb-7 flex size-20
            items-center justify-center
            rounded-3xl bg-primary
            text-primary-foreground
            shadow-floating
            sm:size-24
          "
        >
          <GraduationCap
            aria-hidden="true"
            className="size-11 sm:size-12"
            strokeWidth={1.6}
          />
        </div>

        <span
          className="
            inline-flex items-center gap-2
            rounded-full
            border border-primary/20
            bg-primary-soft
            px-4 py-1.5
            text-xs font-medium text-primary
          "
        >
          <span
            aria-hidden="true"
            className="
              size-2 rounded-full
              bg-primary
            "
          />

          Your collaborative learning platform
        </span>

        <h1
          id="home-heading"
          className="
            mt-6 text-4xl
            font-semibold leading-tight
            tracking-tight text-foreground
            sm:text-5xl lg:text-6xl
          "
        >
          Learn together.
          <span className="block text-primary">
            Grow together.
          </span>
        </h1>

        <p
          className="
            mx-auto mt-6 max-w-2xl
            text-base leading-relaxed
            text-muted-foreground
            sm:text-lg
          "
        >
          Connect with mentors, collaborate
          on code, schedule learning sessions
          and communicate in real time.
          Everything you need for a more
          interactive learning experience.
        </p>

        {/* Main Actions */}

        <div
          className="
            mx-auto mt-9 flex max-w-sm
            flex-col justify-center gap-3
            sm:max-w-none sm:flex-row
          "
        >
          <Link
            to={APP_ROUTES.REGISTER}
            className={PRIMARY_BUTTON_CLASS}
          >
            Create your account

            <ArrowRight
              aria-hidden="true"
              className="size-4"
            />
          </Link>

          <Link
            to={APP_ROUTES.LOGIN}
            className={SECONDARY_BUTTON_CLASS}
          >
            Sign in
          </Link>
        </div>

        {/* Platform Highlights */}

        <div
          className="
            mt-8 flex flex-wrap
            items-center justify-center
            gap-x-5 gap-y-3
          "
        >
          {[
            "Mentor and student accounts",
            "Collaborative workspace",
            "Real-time communication",
          ].map((highlight) => (
            <span
              key={highlight}
              className="
                inline-flex items-center gap-2
                text-xs text-muted-foreground
              "
            >
              <CheckCircle2
                aria-hidden="true"
                className="size-4 text-primary"
              />

              {highlight}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ==========================================
   Platform Features Section
========================================== */

function FeaturesSection() {
  return (
    <section
      aria-labelledby="features-heading"
      className="
        border-y border-border
        bg-surface/60
        px-4 py-16
        sm:px-6 sm:py-20
        lg:px-8
      "
    >
      <div className="mx-auto max-w-6xl">
        <div
          className="
            mx-auto mb-10 max-w-2xl
            text-center sm:mb-14
          "
        >
          <p
            className="
              text-xs font-semibold
              uppercase tracking-widest
              text-primary
            "
          >
            Platform features
          </p>

          <h2
            id="features-heading"
            className="
              mt-3 text-2xl font-semibold
              tracking-tight text-foreground
              sm:text-4xl
            "
          >
            A better way to learn together
          </h2>

          <p
            className="
              mt-4 text-sm leading-relaxed
              text-muted-foreground
              sm:text-base
            "
          >
            A dedicated workspace designed
            to bring mentors and students
            closer together.
          </p>
        </div>

        <div
          className="
            grid grid-cols-1 gap-4
            sm:grid-cols-2 sm:gap-5
            lg:grid-cols-3
          "
        >
          {PLATFORM_FEATURES.map((feature) => {
            const Icon = feature.icon;

            return (
              <article
                key={feature.title}
                className="
                  rounded-panel
                  border border-border
                  bg-surface p-6
                  shadow-card
                  transition-smooth
                  hover:border-primary/30
                "
              >
                <div
                  className="
                    flex size-12
                    items-center justify-center
                    rounded-xl bg-primary-soft
                    text-primary
                  "
                >
                  <Icon
                    aria-hidden="true"
                    className="size-6"
                    strokeWidth={1.8}
                  />
                </div>

                <h3
                  className="
                    mt-5 text-base
                    font-semibold
                    text-foreground
                  "
                >
                  {feature.title}
                </h3>

                <p
                  className="
                    mt-2 text-sm
                    leading-relaxed
                    text-muted-foreground
                  "
                >
                  {feature.description}
                </p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ==========================================
   Account Types Section
========================================== */

function AccountTypesSection() {
  return (
    <section
      aria-labelledby="account-types-heading"
      className="
        px-4 py-16
        sm:px-6 sm:py-20
        lg:px-8
      "
    >
      <div className="mx-auto max-w-5xl">
        <div className="mb-10 text-center">
          <h2
            id="account-types-heading"
            className="
              text-2xl font-semibold
              tracking-tight text-foreground
              sm:text-4xl
            "
          >
            Choose your learning journey
          </h2>

          <p
            className="
              mt-3 text-sm
              text-muted-foreground
              sm:text-base
            "
          >
            Join the platform as a student
            or share your expertise as a mentor.
          </p>
        </div>

        <div
          className="
            grid grid-cols-1 gap-5
            md:grid-cols-2
          "
        >
          {/* Student Account */}

          <article
            className="
              flex flex-col
              rounded-window
              border border-border
              bg-surface p-6
              shadow-card sm:p-8
            "
          >
            <div
              className="
                flex size-14
                items-center justify-center
                rounded-2xl bg-primary-soft
                text-primary
              "
            >
              <GraduationCap
                aria-hidden="true"
                className="size-7"
              />
            </div>

            <h3
              className="
                mt-5 text-xl font-semibold
                text-foreground
              "
            >
              For students
            </h3>

            <p
              className="
                mt-2 text-sm leading-relaxed
                text-muted-foreground
              "
            >
              Find guidance, improve your
              skills and learn through
              collaborative mentorship.
            </p>

            <ul className="mt-6 space-y-3">
              {[
                "Discover available mentors",
                "Book mentorship sessions",
                "Collaborate in a shared code editor",
                "Attend live video sessions",
              ].map((item) => (
                <li
                  key={item}
                  className="
                    flex items-start gap-3
                    text-sm text-foreground
                  "
                >
                  <CheckCircle2
                    aria-hidden="true"
                    className="
                      mt-0.5 size-4 shrink-0
                      text-success
                    "
                  />

                  {item}
                </li>
              ))}
            </ul>

            <div className="flex-1" />

            <Link
              to={APP_ROUTES.REGISTER}
              className={cn(
                PRIMARY_BUTTON_CLASS,
                "mt-8 w-full",
              )}
            >
              Join as a student

              <ArrowRight
                aria-hidden="true"
                className="size-4"
              />
            </Link>
          </article>

          {/* Mentor Account */}

          <article
            className="
              flex flex-col
              rounded-window
              border border-border
              bg-surface p-6
              shadow-card sm:p-8
            "
          >
            <div
              className="
                flex size-14
                items-center justify-center
                rounded-2xl bg-primary-soft
                text-primary
              "
            >
              <Users
                aria-hidden="true"
                className="size-7"
              />
            </div>

            <h3
              className="
                mt-5 text-xl font-semibold
                text-foreground
              "
            >
              For mentors
            </h3>

            <p
              className="
                mt-2 text-sm leading-relaxed
                text-muted-foreground
              "
            >
              Share your knowledge,
              support students and manage
              your mentorship sessions.
            </p>

            <ul className="mt-6 space-y-3">
              {[
                "Manage your mentor profile",
                "Set your available time slots",
                "Manage student session requests",
                "Guide students through live collaboration",
              ].map((item) => (
                <li
                  key={item}
                  className="
                    flex items-start gap-3
                    text-sm text-foreground
                  "
                >
                  <CheckCircle2
                    aria-hidden="true"
                    className="
                      mt-0.5 size-4 shrink-0
                      text-success
                    "
                  />

                  {item}
                </li>
              ))}
            </ul>

            <div className="flex-1" />

            <Link
              to={APP_ROUTES.REGISTER}
              className={cn(
                SECONDARY_BUTTON_CLASS,
                "mt-8 w-full",
              )}
            >
              Join as a mentor

              <ArrowRight
                aria-hidden="true"
                className="size-4"
              />
            </Link>
          </article>
        </div>
      </div>
    </section>
  );
}

/* ==========================================
   Home Footer
========================================== */

function HomeFooter() {
  return (
    <footer
      className="
        border-t border-border
        bg-surface safe-bottom
      "
    >
      <div
        className="
          mx-auto flex w-full
          max-w-[1440px]
          flex-col items-center
          justify-between gap-4
          px-4 py-6
          sm:flex-row sm:px-6
          lg:px-8
        "
      >
        <div
          className="
            flex items-center gap-2
            text-muted-foreground
          "
        >
          <GraduationCap
            aria-hidden="true"
            className="size-5 text-primary"
          />

          <p className="text-xs text-center">
            © {new Date().getFullYear()}{" "}
            {env.APP_NAME}.
          </p>
        </div>

        <p className="text-xs text-muted-foreground">
          Version {env.APP_VERSION}
        </p>
      </div>
    </footer>
  );
}

/* ==========================================
   Home Page
========================================== */

export function HomePage() {
  const user =
    useAuthStore(selectUser);

  const authStatus =
    useAuthStore(selectAuthStatus);

  /* Authentication Initialization */

  if (authStatus === "initializing") {
    return (
      <div
        role="status"
        aria-live="polite"
        className="
          flex min-h-dvh flex-col
          items-center justify-center
          gap-4 bg-background
          px-4 text-center
        "
      >
        <div
          className="
            flex size-16
            items-center justify-center
            rounded-2xl bg-primary
            text-primary-foreground
            shadow-soft
          "
        >
          <GraduationCap
            aria-hidden="true"
            className="size-9"
          />
        </div>

        <p className="text-lg font-semibold">
          {env.APP_NAME}
        </p>

        <LoaderCircle
          aria-hidden="true"
          className="
            size-6 animate-spin
            text-primary
            motion-reduce:animate-none
          "
        />

        <p className="text-sm text-muted-foreground">
          Checking your session...
        </p>
      </div>
    );
  }

  /* Authenticated User Redirection */

  if (authStatus === "authenticated") {
    if (
      !user ||
      !user.is_active ||
      !isNavigationRole(user.role)
    ) {
      return (
        <Navigate
          to={APP_ROUTES.FORBIDDEN}
          replace
        />
      );
    }

    return (
      <Navigate
        to={getDashboardPath(user.role)}
        replace
      />
    );
  }

  /* Public Landing Page */

  return (
    <div
      className="
        flex min-h-dvh flex-col
        bg-background text-foreground
      "
    >
      <a
        href="#home-main-content"
        className="
          sr-only
          focus:not-sr-only
          focus:fixed focus:left-4
          focus:top-4 focus:z-50
          focus:rounded-control
          focus:bg-primary
          focus:px-4 focus:py-3
          focus:text-primary-foreground
        "
      >
        Skip to main content
      </a>

      <HomeHeader />

      <main
        id="home-main-content"
        tabIndex={-1}
        className="min-w-0 flex-1"
      >
        <HeroSection />

        <FeaturesSection />

        <AccountTypesSection />
      </main>

      <HomeFooter />
    </div>
  );
}

/* ==========================================
   Default Export
========================================== */

export default HomePage;