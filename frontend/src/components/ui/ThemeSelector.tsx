
import { useId } from "react";

import {
  Sun,
  Moon,
  Monitor,
  CheckCircle2,
  Circle,
  Palette,
  Info,
} from "lucide-react";

import type { LucideIcon } from "lucide-react";

import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

import useThemeStore, {
  selectTheme,
  selectResolvedTheme,
  selectSetTheme,
} from "../../stores/themeStore";

import {
  THEME_MODES,
} from "../../types/theme";

import type {
  ThemeMode,
  ResolvedTheme,
} from "../../types/theme";

/* ==========================================
   Component Types
========================================== */

export interface ThemeSelectorProps {
  className?: string;

  showHeader?: boolean;

  showDescription?: boolean;

  disabled?: boolean;
}

interface ThemeOption {
  value: ThemeMode;

  label: string;

  description: string;

  icon: LucideIcon;
}

interface ThemePreviewProps {
  mode: ThemeMode;

  resolvedTheme: ResolvedTheme;
}

/* ==========================================
   Theme Options
========================================== */

const THEME_OPTIONS: readonly ThemeOption[] = [
  {
    value: THEME_MODES.LIGHT,
    label: "Light",
    description: "Always use light appearance.",
    icon: Sun,
  },
  {
    value: THEME_MODES.DARK,
    label: "Dark",
    description: "Always use dark appearance.",
    icon: Moon,
  },
  {
    value: THEME_MODES.SYSTEM,
    label: "System",
    description:
      "Automatically follow your device appearance.",
    icon: Monitor,
  },
];

/* ==========================================
   Theme Preview Component
========================================== */

function ThemePreview({
  mode,
  resolvedTheme,
}: ThemePreviewProps) {
  const isDark =
    mode === THEME_MODES.DARK ||
    (
      mode === THEME_MODES.SYSTEM &&
      resolvedTheme === THEME_MODES.DARK
    );

  return (
    <div
      aria-hidden="true"
      className={clsx(
        "relative overflow-hidden rounded-lg",
        "border p-2.5",
        "h-24 sm:h-28",
        isDark
          ? "border-[#38383a] bg-[#101012]"
          : "border-[#dedee5] bg-[#f5f5f7]",
      )}
    >
      {/* macOS Window Controls */}

      <div className="mb-2 flex items-center gap-1">
        <span
          className="size-1.5 rounded-full bg-[#ff5f57]"
        />

        <span
          className="size-1.5 rounded-full bg-[#febc2e]"
        />

        <span
          className="size-1.5 rounded-full bg-[#28c840]"
        />
      </div>

      {/* Application Window */}

      <div className="flex h-[calc(100%-14px)] gap-1.5">

        {/* Sidebar */}

        <div
          className={clsx(
            "flex w-[28%] shrink-0 flex-col",
            "gap-1 rounded-md p-1",
            isDark
              ? "bg-[#252528]"
              : "bg-[#e5e5ea]",
          )}
        >
          <span
            className="h-1.5 rounded-sm bg-[#007aff]"
          />

          {[0, 1, 2].map((item) => (
            <span
              key={item}
              className={clsx(
                "h-1 rounded-sm",
                isDark
                  ? "bg-[#48484a]"
                  : "bg-[#c7c7cc]",
              )}
            />
          ))}
        </div>

        {/* Main Content */}

        <div
          className={clsx(
            "flex min-w-0 flex-1 flex-col",
            "gap-1.5 rounded-md p-2",
            isDark
              ? "bg-[#1c1c1e]"
              : "bg-white",
          )}
        >
          <span
            className={clsx(
              "h-2 w-3/5 rounded-sm",
              isDark
                ? "bg-[#0a84ff]"
                : "bg-[#0071e3]",
            )}
          />

          <span
            className={clsx(
              "h-1.5 w-full rounded-sm",
              isDark
                ? "bg-[#38383a]"
                : "bg-[#e5e5ea]",
            )}
          />

          <span
            className={clsx(
              "h-1.5 w-3/4 rounded-sm",
              isDark
                ? "bg-[#38383a]"
                : "bg-[#e5e5ea]",
            )}
          />

          <div className="mt-auto flex gap-1">
            <span
              className={clsx(
                "h-3 flex-1 rounded-sm",
                isDark
                  ? "bg-[#252528]"
                  : "bg-[#f2f2f7]",
              )}
            />

            <span
              className={clsx(
                "h-3 flex-1 rounded-sm",
                isDark
                  ? "bg-[#252528]"
                  : "bg-[#f2f2f7]",
              )}
            />
          </div>
        </div>
      </div>

      {/* System Appearance Indicator */}

      {mode === THEME_MODES.SYSTEM && (
        <div
          className={clsx(
            "absolute right-2 top-2",
            "rounded-md p-1",
            isDark
              ? "bg-[#303034] text-white"
              : "bg-white text-[#1d1d1f]",
          )}
        >
          <Monitor className="size-3" />
        </div>
      )}
    </div>
  );
}

/* ==========================================
   Theme Selector Component
========================================== */

export function ThemeSelector({
  className,
  showHeader = true,
  showDescription = true,
  disabled = false,
}: ThemeSelectorProps) {
  const groupId = useId();

  const descriptionId = `${groupId}-description`;

  const theme = useThemeStore(selectTheme);

  const resolvedTheme = useThemeStore(
    selectResolvedTheme,
  );

  const setTheme = useThemeStore(selectSetTheme);

  const selectedOption = THEME_OPTIONS.find(
    (option) => option.value === theme,
  );

  return (
    <section
      className={twMerge(
        clsx(
          "app-panel w-full min-w-0",
          "space-y-5 p-4 sm:p-6",
          className,
        ),
      )}
    >
      {/* Component Header */}

      {showHeader && (
        <div className="flex items-center gap-3">
          <div
            className={clsx(
              "flex size-11 shrink-0",
              "items-center justify-center",
              "rounded-xl bg-primary",
              "text-primary-foreground",
              "shadow-soft",
            )}
          >
            <Palette
              aria-hidden="true"
              className="size-5"
            />
          </div>

          <div className="min-w-0">
            <h2 className="text-lg font-semibold">
              Appearance
            </h2>

            <p className="text-sm text-muted-foreground">
              Customize your application theme.
            </p>
          </div>
        </div>
      )}

      {/* Accessible Theme Radio Group */}

      <fieldset
        disabled={disabled}
        aria-describedby={
          showDescription
            ? descriptionId
            : undefined
        }
        className={clsx(
          "m-0 min-w-0 border-0 p-0",
          disabled && "opacity-60",
        )}
      >
        <legend className="sr-only">
          Application appearance
        </legend>

        <div
          className={clsx(
            "grid grid-cols-1 gap-3",
            "min-[420px]:grid-cols-3",
          )}
        >
          {THEME_OPTIONS.map((option) => {
            const Icon = option.icon;

            const isSelected =
              theme === option.value;

            return (
              <label
                key={option.value}
                className={clsx(
                  "relative block min-w-0",
                  disabled
                    ? "cursor-not-allowed"
                    : "cursor-pointer",
                )}
              >
                {/* Native Accessible Radio Input */}

                <input
                  type="radio"
                  name={groupId}
                  value={option.value}
                  checked={isSelected}
                  disabled={disabled}
                  onChange={() => {
                    setTheme(option.value);
                  }}
                  className="peer sr-only"
                />

                {/* Visual Selection Card */}

                <div
                  className={clsx(
                    "flex h-full flex-col gap-3",
                    "rounded-panel border-2 p-2.5",
                    "transition-smooth",
                    "peer-focus-visible:ring-2",
                    "peer-focus-visible:ring-ring",
                    "peer-focus-visible:ring-offset-2",
                    "peer-focus-visible:ring-offset-surface",

                    isSelected
                      ? [
                          "border-primary",
                          "bg-primary-soft",
                        ]
                      : [
                          "border-border",
                          "bg-surface",
                          !disabled &&
                            "hover:bg-surface-hover",
                        ],
                  )}
                >
                  <ThemePreview
                    mode={option.value}
                    resolvedTheme={resolvedTheme}
                  />

                  {/* Option Label */}

                  <div
                    className={clsx(
                      "flex items-center",
                      "justify-center gap-1.5",
                    )}
                  >
                    <Icon
                      aria-hidden="true"
                      className={clsx(
                        "size-4 shrink-0",
                        isSelected
                          ? "text-primary"
                          : "text-muted-foreground",
                      )}
                    />

                    <span
                      className={clsx(
                        "text-sm font-medium",
                        isSelected
                          ? "text-primary"
                          : "text-foreground",
                      )}
                    >
                      {option.label}
                    </span>
                  </div>

                  {/* Selection Indicator */}

                  <div className="flex justify-center">
                    {isSelected ? (
                      <CheckCircle2
                        aria-hidden="true"
                        className="size-5 text-primary"
                      />
                    ) : (
                      <Circle
                        aria-hidden="true"
                        className="size-5 text-muted-foreground"
                      />
                    )}
                  </div>
                </div>
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* Selected Appearance Description */}

      {showDescription && (
        <div
          id={descriptionId}
          aria-live="polite"
          className={clsx(
            "flex items-start gap-2.5",
            "border-t border-border pt-4",
            "text-sm text-muted-foreground",
          )}
        >
          <Info
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0"
          />

          <div className="min-w-0">
            <p>
              {selectedOption?.description}
            </p>

            {theme === THEME_MODES.SYSTEM && (
              <p className="mt-1 text-xs">
                Current appearance:{" "}
                {resolvedTheme === THEME_MODES.DARK
                  ? "Dark"
                  : "Light"}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

/* ==========================================
   Default Export
========================================== */

export default ThemeSelector;