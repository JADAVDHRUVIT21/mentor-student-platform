/**
 * Mentor Student Platform
 * Account Appearance Settings
 */

import {
  RotateCcw,
  Monitor,
  CheckCircle2,
} from "lucide-react";

import { toast } from "sonner";

import ThemeSelector from "../ui/ThemeSelector";

import type {
  AccountSettingsData,
} from "../../hooks/useAccountSettings";

// ============================================================
// COMPONENT PROPS
// ============================================================

interface AppearanceSettingsProps {
  settings: AccountSettingsData;
  disabled?: boolean;
}

// ============================================================
// APPEARANCE SETTINGS
// ============================================================

export function AppearanceSettings({
  settings,
  disabled = false,
}: AppearanceSettingsProps) {
  const controlsDisabled =
    disabled ||
    !settings.isEnabled ||
    settings.isBusy;

  function handleReset(): void {
    if (controlsDisabled) {
      return;
    }

    settings.resetTheme();

    toast.success(
      "Appearance reset to system default.",
    );
  }

  return (
    <section className="min-w-0 space-y-4 rounded-window border border-border bg-surface p-5 shadow-soft sm:p-6">
      {/* Existing appearance selector */}

      <ThemeSelector
        disabled={controlsDisabled}
        showHeader
        showDescription
        className="rounded-none border-0 bg-transparent p-0 shadow-none sm:p-0"
      />

      {/* Current appearance */}

      <div className="flex items-center gap-3 rounded-panel border border-border bg-surface-secondary p-4">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-control bg-primary-soft text-primary">
          <Monitor size={20} />
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-foreground">
            Current Appearance
          </p>

          <p className="mt-1 text-xs capitalize text-muted-foreground">
            {settings.resolvedTheme} mode
          </p>
        </div>

        <CheckCircle2
          size={19}
          className="shrink-0 text-success"
        />
      </div>

      {/* Local preference information */}

      <div className="rounded-panel bg-primary-soft p-3.5">
        <p className="text-xs leading-relaxed text-primary">
          Appearance preferences are saved on this
          browser and applied automatically when
          you return to the application.
        </p>
      </div>

      {/* Reset appearance */}

      <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-foreground">
            Reset Appearance
          </p>

          <p className="mt-1 text-xs text-muted-foreground">
            Follow your device appearance automatically.
          </p>
        </div>

        <button
          type="button"
          disabled={
            controlsDisabled ||
            settings.theme === "system"
          }
          onClick={handleReset}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-control border border-border bg-surface px-4 py-2 text-sm font-medium text-foreground transition-smooth hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RotateCcw size={16} />

          Reset
        </button>
      </div>
    </section>
  );
}

export default AppearanceSettings;