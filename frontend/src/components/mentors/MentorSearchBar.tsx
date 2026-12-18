/**
 * Mentor Student Platform
 * Mentor Discovery Search Bar
 */

import {
  useEffect,
  useRef,
} from "react";

import type {
  FormEvent,
  KeyboardEvent,
} from "react";

import {
  Search,
  X,
  LoaderCircle,
  ArrowRight,
  Command,
} from "lucide-react";

// ============================================================
// CONFIGURATION
// ============================================================

import {
  MENTOR_DISCOVERY_CONFIG,
} from "../../hooks/useMentorDiscovery";

// ============================================================
// UTILITIES
// ============================================================

import { cn } from "../../utils/cn";

// ============================================================
// COMPONENT PROPS
// ============================================================

export interface MentorSearchBarProps {
  value: string;

  onChange: (value: string) => void;

  onSubmit: () => void;

  onClear: () => void;

  isSearching?: boolean;

  isDebouncing?: boolean;

  disabled?: boolean;

  placeholder?: string;

  className?: string;
}

// ============================================================
// MENTOR SEARCH BAR
// ============================================================

export function MentorSearchBar({
  value,

  onChange,

  onSubmit,

  onClear,

  isSearching = false,

  isDebouncing = false,

  disabled = false,

  placeholder = "Search mentors, skills, or expertise...",

  className,
}: MentorSearchBarProps) {
  // ----------------------------------------------------------
  // Input reference
  // ----------------------------------------------------------

  const inputRef =
    useRef<HTMLInputElement>(null);

  // ----------------------------------------------------------
  // Derived state
  // ----------------------------------------------------------

  const hasValue = value.length > 0;

  const hasSearch =
    value.trim().length > 0;

  const isBusy =
    isSearching || isDebouncing;

  // ==========================================================
  // GLOBAL KEYBOARD SHORTCUT
  // ==========================================================

  useEffect(() => {
    function handleKeyboardShortcut(
      event: globalThis.KeyboardEvent,
    ): void {
      if (
        disabled ||
        event.defaultPrevented ||
        event.isComposing ||
        event.repeat
      ) {
        return;
      }

      const target = event.target;

      if (
        target instanceof HTMLElement &&
        (
          target.isContentEditable ||
          target.closest(
            "input, textarea, select, [contenteditable='true']",
          )
        )
      ) {
        return;
      }

      // Avoid stealing focus from an open modal.

      if (
        document.querySelector(
          "dialog[open], [role='dialog'][aria-modal='true']",
        )
      ) {
        return;
      }

      const isSearchShortcut =
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        !event.shiftKey &&
        event.key.toLowerCase() === "k";

      if (!isSearchShortcut) {
        return;
      }

      event.preventDefault();

      inputRef.current?.focus();

      inputRef.current?.select();
    }

    window.addEventListener(
      "keydown",
      handleKeyboardShortcut,
    );

    return () => {
      window.removeEventListener(
        "keydown",
        handleKeyboardShortcut,
      );
    };
  }, [disabled]);

  // ==========================================================
  // FORM SUBMISSION
  // ==========================================================

  function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): void {
    event.preventDefault();

    if (disabled) {
      return;
    }

    onSubmit();
  }

  // ==========================================================
  // CLEAR SEARCH
  // ==========================================================

  function handleClear(): void {
    if (disabled) {
      return;
    }

    onClear();

    inputRef.current?.focus();
  }

  // ==========================================================
  // INPUT KEYBOARD HANDLING
  // ==========================================================

  function handleInputKeyDown(
    event: KeyboardEvent<HTMLInputElement>,
  ): void {
    if (
      event.nativeEvent.isComposing ||
      disabled
    ) {
      return;
    }

    if (
      event.key === "Escape" &&
      hasValue
    ) {
      event.preventDefault();

      event.stopPropagation();

      handleClear();
    }
  }

  // ==========================================================
  // COMPONENT RENDER
  // ==========================================================

  return (
    <section
      aria-label="Mentor search"
      className={cn(
        "w-full min-w-0",
        className,
      )}
    >
      <form
        role="search"
        onSubmit={handleSubmit}
        aria-label="Search mentors"
        className="w-full"
      >
        <div
          className={cn(
            "group relative",
            "flex min-h-14 w-full",
            "items-center gap-2",
            "rounded-panel",
            "border border-border",
            "bg-surface",
            "px-3 py-2",
            "shadow-soft",
            "transition-smooth",
            "sm:min-h-16 sm:gap-3 sm:px-4",
            "focus-within:border-primary/50",
            "focus-within:ring-4",
            "focus-within:ring-primary/10",

            disabled &&
              "cursor-not-allowed opacity-60",
          )}
        >
          {/* ============================================== */}
          {/* SEARCH ICON                                    */}
          {/* ============================================== */}

          <div
            className={cn(
              "flex size-9 shrink-0",
              "items-center justify-center",
              "rounded-control",
              "bg-primary-soft",
              "text-primary",
              "sm:size-10",
            )}
          >
            <Search
              size={20}
              strokeWidth={1.8}
              aria-hidden="true"
            />
          </div>

          {/* ============================================== */}
          {/* SEARCH INPUT                                   */}
          {/* ============================================== */}

          <input
            ref={inputRef}
            type="text"
            role="searchbox"
            name="mentor-search"
            aria-label="Search mentors"
            aria-keyshortcuts="Control+K Meta+K"
            value={value}
            placeholder={placeholder}
            disabled={disabled}
            maxLength={
              MENTOR_DISCOVERY_CONFIG
                .SEARCH_MAX_LENGTH
            }
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="search"
            onChange={(event) => {
              onChange(
                event.target.value,
              );
            }}
            onKeyDown={handleInputKeyDown}
            className={cn(
              "min-w-0 flex-1",
              "border-0 bg-transparent",
              "py-2",
              "text-base",
              "font-medium",
              "text-foreground",
              "placeholder:font-normal",
              "placeholder:text-muted-foreground",
              "outline-none",
              "focus:outline-none",
              "focus:ring-0",
              "disabled:cursor-not-allowed",
              "sm:text-sm",
            )}
          />

          {/* ============================================== */}
          {/* SEARCH LOADING INDICATOR                       */}
          {/* ============================================== */}

          {isBusy && (
            <div
              role="status"
              className={cn(
                "flex shrink-0",
                "items-center justify-center",
                "text-primary",
              )}
            >
              <LoaderCircle
                size={18}
                strokeWidth={2}
                aria-hidden="true"
                className={cn(
                  "animate-spin",
                  "motion-reduce:animate-none",
                )}
              />

              <span className="sr-only">
                {isDebouncing
                  ? "Preparing mentor search"
                  : "Searching mentors"}
              </span>
            </div>
          )}

          {/* ============================================== */}
          {/* CLEAR SEARCH BUTTON                            */}
          {/* ============================================== */}

          {hasValue && (
            <button
              type="button"
              aria-label="Clear mentor search"
              title="Clear search"
              disabled={disabled}
              onClick={handleClear}
              className={cn(
                "inline-flex size-10",
                "shrink-0",
                "items-center justify-center",
                "rounded-control",
                "text-muted-foreground",
                "transition-smooth",
                "hover:bg-surface-hover",
                "hover:text-foreground",
                "active:scale-95",
                "focus-visible:outline-none",
                "focus-visible:ring-2",
                "focus-visible:ring-ring",
                "disabled:cursor-not-allowed",
                "disabled:opacity-50",
                "motion-reduce:transform-none",
              )}
            >
              <X
                size={17}
                strokeWidth={2}
                aria-hidden="true"
              />
            </button>
          )}

          {/* ============================================== */}
          {/* DESKTOP KEYBOARD SHORTCUT                      */}
          {/* ============================================== */}

          {!hasValue && !isBusy && (
            <div
              aria-hidden="true"
              title="Ctrl+K on Windows or Command+K on macOS"
              className={cn(
                "hidden shrink-0",
                "items-center gap-1",
                "rounded-md",
                "border border-border",
                "bg-surface-secondary",
                "px-2 py-1",
                "text-xs font-medium",
                "text-muted-foreground",
                "lg:inline-flex",
              )}
            >
              <Command size={12} />

              <span>K</span>
            </div>
          )}

          {/* ============================================== */}
          {/* SEARCH SUBMIT BUTTON                           */}
          {/* ============================================== */}

          <button
            type="submit"
            aria-label="Submit mentor search"
            disabled={disabled}
            className={cn(
              "inline-flex min-h-11",
              "shrink-0",
              "items-center justify-center",
              "gap-2",
              "rounded-control",
              "bg-primary",
              "px-3 py-2",
              "text-sm font-semibold",
              "text-primary-foreground",
              "transition-smooth",
              "hover:bg-primary-hover",
              "active:scale-[0.98]",
              "focus-visible:outline-none",
              "focus-visible:ring-2",
              "focus-visible:ring-ring",
              "focus-visible:ring-offset-2",
              "focus-visible:ring-offset-surface",
              "disabled:cursor-not-allowed",
              "disabled:opacity-50",
              "motion-reduce:transform-none",
              "sm:px-5",
            )}
          >
            <span className="hidden sm:inline">
              Search
            </span>

            <ArrowRight
              size={17}
              strokeWidth={2}
              aria-hidden="true"
            />
          </button>
        </div>
      </form>

      {/* ================================================== */}
      {/* SEARCH HELPER INFORMATION                          */}
      {/* ================================================== */}

      <div
        className={cn(
          "mt-2.5",
          "flex flex-wrap",
          "items-center justify-between",
          "gap-x-4 gap-y-1",
          "px-1",
          "text-xs",
          "text-muted-foreground",
        )}
      >
        <p>
          {isDebouncing
            ? "Updating search..."
            : isSearching
              ? "Finding matching mentors..."
              : hasSearch
                ? "Use filters to refine your search."
                : "Find mentors who match your learning goals."}
        </p>

        {hasValue && (
          <span className="tabular-nums">
            {value.length}/
            {
              MENTOR_DISCOVERY_CONFIG
                .SEARCH_MAX_LENGTH
            }
          </span>
        )}
      </div>
    </section>
  );
}

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default MentorSearchBar;