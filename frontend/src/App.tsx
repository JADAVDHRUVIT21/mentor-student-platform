
import {
  GraduationCap,
  Sun,
  Moon,
  Code2,
  MessageCircle,
  Video,
  Users,
} from "lucide-react";

import ThemeSelector from "./components/ui/ThemeSelector";

import useThemeStore, {
  selectIsDarkMode,
  selectToggleTheme,
} from "./stores/themeStore";

import { env } from "./config/env";

import "./App.css";

/* ==========================================
   Platform Features
========================================== */

const PLATFORM_FEATURES = [
  {
    title: "Personal Mentorship",
    description:
      "Connect with mentors and learn through personalized sessions.",
    icon: Users,
  },
  {
    title: "Collaborative Coding",
    description:
      "Work together in a real-time collaborative code editor.",
    icon: Code2,
  },
  {
    title: "Real-time Chat",
    description:
      "Communicate throughout your learning sessions.",
    icon: MessageCircle,
  },
  {
    title: "Live Video Sessions",
    description:
      "Collaborate through video, audio and screen sharing.",
    icon: Video,
  },
] as const;

/* ==========================================
   Application Component
========================================== */

function App() {
  const isDarkMode = useThemeStore(
    selectIsDarkMode,
  );

  const toggleTheme = useThemeStore(
    selectToggleTheme,
  );

  return (
    <div className="app-shell">

      {/* Application Header */}

      <header
        className="
          app-header glass
          sticky top-0 z-40
        "
      >
        <div
          className="
            app-container
            flex min-h-(--app-header-height)
            items-center justify-between gap-3
            py-3
          "
        >
          {/* Application Branding */}

          <div className="flex min-w-0 items-center gap-3">
            <div className="app-brand-icon">
              <GraduationCap
                aria-hidden="true"
                className="size-6"
              />
            </div>

            <div className="min-w-0">
              <p
                className="
                  truncate text-sm
                  font-semibold text-foreground
                  sm:text-base
                "
              >
                {env.APP_NAME}
              </p>

              <p
                className="
                  hidden text-xs
                  text-muted-foreground sm:block
                "
              >
                Learning without limits
              </p>
            </div>
          </div>

          {/* Quick Theme Toggle */}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              isDarkMode
                ? "Switch to light appearance"
                : "Switch to dark appearance"
            }
            title={
              isDarkMode
                ? "Switch to light appearance"
                : "Switch to dark appearance"
            }
            className="
              interactive-scale transition-smooth
              flex size-11 shrink-0
              items-center justify-center
              rounded-control border border-border
              bg-surface text-foreground
              shadow-soft hover:bg-surface-hover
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
        </div>
      </header>

      {/* Main Application Content */}

      <main
        className="
          app-container flex flex-1
          flex-col items-center
          gap-10 py-10 sm:py-16
        "
      >
        {/* Welcome Section */}

        <section
          className="
            animate-slide-up
            mx-auto flex w-full max-w-3xl
            flex-col items-center
            gap-5 text-center
          "
        >
          <div className="app-hero-icon">
            <GraduationCap
              aria-hidden="true"
              className="size-11 sm:size-14"
            />
          </div>

          <span
            className="
              rounded-full border border-primary/20
              bg-primary-soft px-3 py-1.5
              text-xs font-medium text-primary
            "
          >
            Mentor Student Platform
          </span>

          <h1
            className="
              text-3xl font-bold
              tracking-tight sm:text-5xl
            "
          >
            Your learning journey
            <span className="block text-primary">
              starts here.
            </span>
          </h1>

          <p
            className="
              max-w-xl text-base
              leading-relaxed text-muted-foreground
              sm:text-lg
            "
          >
            Connect with mentors, collaborate in
            real time and build your skills
            through personalized learning.
          </p>
        </section>

        {/* Appearance Preferences */}

        <section
          aria-label="Appearance preferences"
          className="
            animate-slide-up
            w-full max-w-2xl
          "
        >
          <ThemeSelector />
        </section>

        {/* Platform Feature Overview */}

        <section
          aria-labelledby="platform-features"
          className="w-full max-w-5xl space-y-5"
        >
          <div className="text-center">
            <h2
              id="platform-features"
              className="text-2xl font-semibold"
            >
              Learn. Collaborate. Grow.
            </h2>

            <p className="mt-2 text-muted-foreground">
              A connected environment for
              mentorship and learning.
            </p>
          </div>

          <div
            className="
              grid grid-cols-1 gap-4
              sm:grid-cols-2 lg:grid-cols-4
            "
          >
            {PLATFORM_FEATURES.map((feature) => {
              const Icon = feature.icon;

              return (
                <article
                  key={feature.title}
                  className="
                    app-panel transition-smooth
                    flex flex-col gap-3 p-5
                    hover:shadow-floating
                  "
                >
                  <div
                    className="
                      flex size-11 items-center
                      justify-center rounded-xl
                      bg-primary-soft text-primary
                    "
                  >
                    <Icon
                      aria-hidden="true"
                      className="size-5"
                    />
                  </div>

                  <h3 className="text-base font-semibold">
                    {feature.title}
                  </h3>

                  <p
                    className="
                      text-sm leading-relaxed
                      text-muted-foreground
                    "
                  >
                    {feature.description}
                  </p>
                </article>
              );
            })}
          </div>
        </section>
      </main>

      {/* Application Footer */}

      <footer className="app-footer">
        <div
          className="
            app-container flex flex-col
            items-center justify-between
            gap-2 py-5 text-center
            text-xs text-muted-foreground
            sm:flex-row sm:text-left
          "
        >
          <p>
            © {new Date().getFullYear()}{" "}
            {env.APP_NAME}
          </p>

          <p>
            Version {env.APP_VERSION}
          </p>
        </div>
      </footer>
    </div>
  );
}

export default App;