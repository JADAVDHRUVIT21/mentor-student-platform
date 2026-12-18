/**
 * Mentor Student Platform
 * Reusable Profile Tag Input
 */

import {
  useId,
  useState,
} from "react";

import type {
  KeyboardEvent,
} from "react";

import {
  Plus,
  X,
  AlertCircle,
} from "lucide-react";

import {
  normalizeProfileTags,
} from "../../hooks/useProfileManagement";

import { cn } from "../../utils/cn";

interface TagInputProps {
  label: string;
  values: readonly string[];

  onChange: (values: string[]) => void;

  placeholder?: string;
  description?: string;
  maxTags?: number;
  maxTagLength?: number;
  disabled?: boolean;
  error?: string;
  className?: string;
}

export function TagInput({
  label,
  values,
  onChange,
  placeholder = "Type and press Enter",
  description,
  maxTags = 30,
  maxTagLength = 80,
  disabled = false,
  error,
  className,
}: TagInputProps) {
  const inputId = useId();

  const [input, setInput] =
    useState("");

  const [localError, setLocalError] =
    useState<string | null>(null);

  const tags =
    normalizeProfileTags(values);

  const limitReached =
    tags.length >= maxTags;

  const displayedError =
    localError || error;

  function addTag(): void {
    if (disabled || limitReached) {
      return;
    }

    const value = input.trim();

    if (!value) {
      return;
    }

    if (
      Array.from(value).length >
      maxTagLength
    ) {
      setLocalError(
        `Each item must contain at most ${maxTagLength} characters.`,
      );

      return;
    }

    const alreadyExists = tags.some(
      (tag) =>
        tag.toLowerCase() ===
        value.toLowerCase(),
    );

    if (alreadyExists) {
      setLocalError(
        "This item has already been added.",
      );

      return;
    }

    onChange([...tags, value]);

    setInput("");
    setLocalError(null);
  }

  function removeTag(index: number): void {
    if (disabled) {
      return;
    }

    onChange(
      tags.filter(
        (_, tagIndex) => tagIndex !== index,
      ),
    );

    setLocalError(null);
  }

  function handleKeyDown(
    event: KeyboardEvent<HTMLInputElement>,
  ): void {
    if (event.nativeEvent.isComposing) {
      return;
    }

    if (
      event.key === "Enter" ||
      event.key === ","
    ) {
      event.preventDefault();

      addTag();
    }

    if (
      event.key === "Backspace" &&
      !input &&
      tags.length > 0 &&
      !disabled
    ) {
      event.preventDefault();

      removeTag(tags.length - 1);
    }
  }

  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-center justify-between gap-3">
        <label
          htmlFor={inputId}
          className="text-sm font-medium text-foreground"
        >
          {label}
        </label>

        <span className="text-xs tabular-nums text-muted-foreground">
          {tags.length}/{maxTags}
        </span>
      </div>

      {description && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          {description}
        </p>
      )}

      <div
        className={cn(
          "rounded-panel border bg-surface p-3",
          "transition-smooth",
          "focus-within:ring-2 focus-within:ring-ring/20",
          displayedError
            ? "border-danger"
            : "border-border",
          disabled && "opacity-60",
        )}
      >
        {/* Existing tags */}

        {tags.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-2">
            {tags.map((tag, index) => (
              <span
                key={tag.toLowerCase()}
                className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-primary-soft py-1.5 pl-3 pr-1.5 text-xs font-medium text-primary"
              >
                <span className="wrap-break-word">
                  {tag}
                </span>

                <button
                  type="button"
                  aria-label={`Remove ${tag}`}
                  disabled={disabled}
                  onClick={() => removeTag(index)}
                  className="flex size-6 shrink-0 items-center justify-center rounded-full transition-smooth hover:bg-primary/15 disabled:opacity-50"
                >
                  <X size={13} />
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Add new tag */}

        <div className="flex items-center gap-2">
          <input
            id={inputId}
            type="text"
            value={input}
            disabled={disabled || limitReached}
            aria-invalid={Boolean(displayedError)}
            aria-describedby={
              displayedError
                ? `${inputId}-error`
                : undefined
            }
            placeholder={
              limitReached
                ? "Maximum items reached"
                : placeholder
            }
            maxLength={maxTagLength * 2}
            onChange={(event) => {
              setInput(event.target.value);
              setLocalError(null);
            }}
            onKeyDown={handleKeyDown}
            className="min-h-10 min-w-0 flex-1 bg-transparent px-1 text-sm text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
          />

          <button
            type="button"
            disabled={
              disabled ||
              limitReached ||
              !input.trim()
            }
            onClick={addTag}
            aria-label={`Add item to ${label}`}
            className="flex size-9 shrink-0 items-center justify-center rounded-control bg-primary-soft text-primary transition-smooth hover:bg-primary hover:text-primary-foreground disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus size={19} />
          </button>
        </div>
      </div>

      {displayedError ? (
        <p
          id={`${inputId}-error`}
          role="alert"
          className="flex items-center gap-1.5 text-xs text-danger"
        >
          <AlertCircle
            size={14}
            className="shrink-0"
          />

          {displayedError}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          Press Enter or comma to add an item.
        </p>
      )}
    </div>
  );
}

export default TagInput;