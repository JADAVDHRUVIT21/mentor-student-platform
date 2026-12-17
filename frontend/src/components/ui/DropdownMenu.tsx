
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import type {
  KeyboardEvent,
  ReactNode,
} from "react";

import { createPortal } from "react-dom";

import {
  ChevronDown,
  Check,
} from "lucide-react";

import { cn } from "../../utils/cn";

/* ==========================================
   Dropdown Menu Types
========================================== */

export type DropdownMenuAlign =
  | "start"
  | "end";

export type DropdownMenuSide =
  | "top"
  | "bottom";

export type DropdownMenuVariant =
  | "default"
  | "destructive";

/* ==========================================
   Menu Item Configuration
========================================== */

export interface DropdownMenuAction {
  type?: "item";

  id: string;

  label: string;

  description?: string;

  icon?: ReactNode;

  shortcut?: string;

  disabled?: boolean;

  checked?: boolean;

  variant?: DropdownMenuVariant;

  onSelect: () => void;
}

export interface DropdownMenuSeparator {
  type: "separator";

  id: string;
}

export interface DropdownMenuLabel {
  type: "label";

  id: string;

  label: string;
}

export type DropdownMenuEntry =
  | DropdownMenuAction
  | DropdownMenuSeparator
  | DropdownMenuLabel;

/* ==========================================
   Dropdown Menu Properties
========================================== */

export interface DropdownMenuProps {
  items: readonly DropdownMenuEntry[];

  trigger: ReactNode;

  triggerLabel: string;

  align?: DropdownMenuAlign;

  side?: DropdownMenuSide;

  disabled?: boolean;

  showChevron?: boolean;

  minWidth?: number;

  className?: string;

  triggerClassName?: string;

  menuClassName?: string;

  onOpenChange?: (open: boolean) => void;
}

/* ==========================================
   Menu Position Types
========================================== */

interface MenuPosition {
  top: number;

  left: number;

  maxHeight: number;

  ready: boolean;
}

const VIEWPORT_PADDING = 8;

const MENU_OFFSET = 8;

const INITIAL_POSITION: MenuPosition = {
  top: 0,

  left: 0,

  maxHeight: 320,

  ready: false,
};

/* ==========================================
   Dropdown Menu Component
========================================== */

export function DropdownMenu({
  items,

  trigger,
  triggerLabel,

  align = "end",
  side = "bottom",

  disabled = false,

  showChevron = false,

  minWidth = 200,

  className,
  triggerClassName,
  menuClassName,

  onOpenChange,
}: DropdownMenuProps) {
  const menuId = useId();

  const triggerId = useId();

  const triggerRef =
    useRef<HTMLButtonElement>(null);

  const menuRef =
    useRef<HTMLDivElement>(null);

  const initialFocusRef =
    useRef<"first" | "last">("first");

  const typeaheadRef = useRef("");

  const typeaheadTimeRef = useRef(0);

  const [open, setOpen] =
    useState(false);

  const [position, setPosition] =
    useState<MenuPosition>(
      INITIAL_POSITION,
    );

  const isOpen = open && !disabled;

  /* ==========================================
     Open and Close Helpers
  ========================================== */

  function openMenu(
    focus: "first" | "last" = "first",
  ): void {
    if (disabled || isOpen) {
      return;
    }

    initialFocusRef.current = focus;

    typeaheadRef.current = "";

    setPosition(INITIAL_POSITION);

    setOpen(true);

    onOpenChange?.(true);
  }

  function closeMenu(
    restoreFocus = true,
  ): void {
    setOpen(false);

    onOpenChange?.(false);

    if (restoreFocus) {
      triggerRef.current?.focus({
        preventScroll: true,
      });
    }
  }

  /* ==========================================
     Menu Item Helpers
  ========================================== */

  function getEnabledItems():
    HTMLButtonElement[] {
    if (!menuRef.current) {
      return [];
    }

    return Array.from(
      menuRef.current.querySelectorAll<
        HTMLButtonElement
      >(
        "button[data-menu-item]:not(:disabled)",
      ),
    );
  }

  function focusMenuItem(
    direction:
      | "first"
      | "last"
      | "next"
      | "previous",
  ): void {
    const elements = getEnabledItems();

    if (elements.length === 0) {
      menuRef.current?.focus({
        preventScroll: true,
      });

      return;
    }

    const currentIndex =
      elements.findIndex(
        (element) =>
          element === document.activeElement,
      );

    let nextIndex = 0;

    switch (direction) {
      case "first":
        nextIndex = 0;
        break;

      case "last":
        nextIndex = elements.length - 1;
        break;

      case "next":
        nextIndex =
          (currentIndex + 1) %
          elements.length;
        break;

      case "previous":
        nextIndex =
          currentIndex <= 0
            ? elements.length - 1
            : currentIndex - 1;
        break;
    }

    elements[nextIndex]?.focus();
  }

  /* ==========================================
     Responsive Menu Positioning
  ========================================== */

  useLayoutEffect(() => {
    if (!isOpen) {
      return;
    }

    const triggerElement =
      triggerRef.current;

    const menuElement =
      menuRef.current;

    if (!triggerElement || !menuElement) {
      return;
    }

    function updatePosition(): void {
      if (
        !triggerElement ||
        !menuElement
      ) {
        return;
      }

      const triggerRect =
        triggerElement.getBoundingClientRect();

      const menuRect =
        menuElement.getBoundingClientRect();

      const viewportWidth =
        document.documentElement.clientWidth;

      const viewportHeight =
        document.documentElement.clientHeight;

      const availableBelow = Math.max(
        0,
        viewportHeight -
          triggerRect.bottom -
          MENU_OFFSET -
          VIEWPORT_PADDING,
      );

      const availableAbove = Math.max(
        0,
        triggerRect.top -
          MENU_OFFSET -
          VIEWPORT_PADDING,
      );

      const desiredHeight = Math.min(
        menuElement.scrollHeight + 2,
        320,
      );

      let resolvedSide = side;

      if (
        side === "bottom" &&
        availableBelow < desiredHeight &&
        availableAbove > availableBelow
      ) {
        resolvedSide = "top";
      }

      if (
        side === "top" &&
        availableAbove < desiredHeight &&
        availableBelow > availableAbove
      ) {
        resolvedSide = "bottom";
      }

      const availableHeight =
        resolvedSide === "bottom"
          ? availableBelow
          : availableAbove;

      const maxHeight = Math.min(
        320,
        availableHeight,
      );

      const actualHeight = Math.min(
        desiredHeight,
        maxHeight,
      );

      let top =
        resolvedSide === "bottom"
          ? triggerRect.bottom + MENU_OFFSET
          : triggerRect.top -
            actualHeight -
            MENU_OFFSET;

      let left =
        align === "start"
          ? triggerRect.left
          : triggerRect.right -
            menuRect.width;

      const maxLeft = Math.max(
        VIEWPORT_PADDING,
        viewportWidth -
          menuRect.width -
          VIEWPORT_PADDING,
      );

      left = Math.max(
        VIEWPORT_PADDING,
        Math.min(left, maxLeft),
      );

      top = Math.max(
        VIEWPORT_PADDING,
        Math.min(
          top,
          viewportHeight -
            actualHeight -
            VIEWPORT_PADDING,
        ),
      );

      setPosition((previous) => {
        if (
          previous.ready &&
          previous.top === top &&
          previous.left === left &&
          previous.maxHeight === maxHeight
        ) {
          return previous;
        }

        return {
          top,
          left,
          maxHeight,
          ready: true,
        };
      });
    }

    updatePosition();

    window.addEventListener(
      "resize",
      updatePosition,
    );

    window.addEventListener(
      "scroll",
      updatePosition,
      true,
    );

    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(updatePosition)
        : null;

    observer?.observe(triggerElement);

    observer?.observe(menuElement);

    return () => {
      window.removeEventListener(
        "resize",
        updatePosition,
      );

      window.removeEventListener(
        "scroll",
        updatePosition,
        true,
      );

      observer?.disconnect();
    };
  }, [isOpen, align, side]);

  /* ==========================================
     Initial Keyboard Focus
  ========================================== */

  useEffect(() => {
    if (!isOpen || !position.ready) {
      return;
    }

    const menuElement = menuRef.current;

    if (!menuElement) {
      return;
    }

    const enabledItems = Array.from(
      menuElement.querySelectorAll<
        HTMLButtonElement
      >(
        "button[data-menu-item]:not(:disabled)",
      ),
    );

    const target =
      initialFocusRef.current === "last"
        ? enabledItems[enabledItems.length - 1]
        : enabledItems[0];

    if (target) {
      target.focus({
        preventScroll: true,
      });
    } else {
      menuElement.focus({
        preventScroll: true,
      });
    }
  }, [isOpen, position.ready]);

  /* ==========================================
     Outside Click and Focus Handling
  ========================================== */

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    function isInsideMenu(
      target: EventTarget | null,
    ): boolean {
      if (!(target instanceof Node)) {
        return false;
      }

      return Boolean(
        menuRef.current?.contains(target) ||
        triggerRef.current?.contains(target),
      );
    }

    function handlePointerDown(
      event: PointerEvent,
    ): void {
      if (isInsideMenu(event.target)) {
        return;
      }

      setOpen(false);

      onOpenChange?.(false);
    }

    function handleFocusIn(
      event: FocusEvent,
    ): void {
      if (isInsideMenu(event.target)) {
        return;
      }

      setOpen(false);

      onOpenChange?.(false);
    }

    document.addEventListener(
      "pointerdown",
      handlePointerDown,
      true,
    );

    document.addEventListener(
      "focusin",
      handleFocusIn,
    );

    return () => {
      document.removeEventListener(
        "pointerdown",
        handlePointerDown,
        true,
      );

      document.removeEventListener(
        "focusin",
        handleFocusIn,
      );
    };
  }, [isOpen, onOpenChange]);

  /* ==========================================
     Trigger Keyboard Navigation
  ========================================== */

  function handleTriggerKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
  ): void {
    if (event.key === "ArrowDown") {
      event.preventDefault();

      if (isOpen) {
        focusMenuItem("first");
      } else {
        openMenu("first");
      }
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();

      if (isOpen) {
        focusMenuItem("last");
      } else {
        openMenu("last");
      }
    }

    if (
      event.key === "Escape" &&
      isOpen
    ) {
      event.preventDefault();

      event.stopPropagation();

      closeMenu();
    }
  }

  /* ==========================================
     Menu Keyboard Navigation
  ========================================== */

  function handleMenuKeyDown(
    event: KeyboardEvent<HTMLDivElement>,
  ): void {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();

        focusMenuItem("next");

        return;

      case "ArrowUp":
        event.preventDefault();

        focusMenuItem("previous");

        return;

      case "Home":
        event.preventDefault();

        focusMenuItem("first");

        return;

      case "End":
        event.preventDefault();

        focusMenuItem("last");

        return;

      case "Escape":
        event.preventDefault();

        event.stopPropagation();

        closeMenu();

        return;

      case "Tab":
        // Restore the trigger before native
        // Tab navigation continues.
        closeMenu();

        return;
    }

    /* Type-to-search navigation */

    if (
      event.key.length !== 1 ||
      event.key === " " ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    ) {
      return;
    }

    event.preventDefault();

    const now = Date.now();

    if (
      now - typeaheadTimeRef.current >
      500
    ) {
      typeaheadRef.current = "";
    }

    typeaheadTimeRef.current = now;

    typeaheadRef.current +=
      event.key.toLowerCase();

    const elements = getEnabledItems();

    const currentIndex =
      elements.findIndex(
        (element) =>
          element === document.activeElement,
      );

    const orderedElements = [
      ...elements.slice(currentIndex + 1),
      ...elements.slice(0, currentIndex + 1),
    ];

    const match = orderedElements.find(
      (element) =>
        (
          element.dataset.menuLabel ?? ""
        )
          .toLowerCase()
          .startsWith(typeaheadRef.current),
    );

    match?.focus();
  }

  /* ==========================================
     Menu Item Selection
  ========================================== */

  function selectItem(
    item: DropdownMenuAction,
  ): void {
    if (item.disabled) {
      return;
    }

    closeMenu();

    item.onSelect();
  }

  /* ==========================================
     Menu Portal Container
  ========================================== */

  const portalContainer =
    typeof document !== "undefined"
      ? triggerRef.current?.closest("dialog") ??
        document.body
      : null;

  const safeMinWidth =
    Number.isFinite(minWidth)
      ? Math.max(120, minWidth)
      : 200;

  /* ==========================================
     Render Dropdown
  ========================================== */

  return (
    <div
      className={cn(
        "relative inline-flex min-w-0",
        className,
      )}
    >
      {/* Menu Trigger */}

      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        disabled={disabled}
        aria-label={triggerLabel}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={
          isOpen ? menuId : undefined
        }
        onClick={() => {
          if (isOpen) {
            closeMenu();
          } else {
            openMenu();
          }
        }}
        onKeyDown={handleTriggerKeyDown}
        className={cn(
          "inline-flex min-h-11 min-w-0",
          "items-center justify-center gap-2",
          "rounded-control px-3 py-2",
          "text-sm font-medium",
          "text-foreground",

          "transition-smooth",

          "enabled:hover:bg-surface-hover",

          "focus-visible:outline-none",
          "focus-visible:ring-2",
          "focus-visible:ring-ring",

          "disabled:cursor-not-allowed",
          "disabled:opacity-50",

          isOpen && "bg-surface-hover",

          triggerClassName,
        )}
      >
        {trigger}

        {showChevron && (
          <ChevronDown
            aria-hidden="true"
            className={cn(
              "size-4 shrink-0",
              "text-muted-foreground",
              "transition-transform",
              "motion-reduce:transition-none",

              isOpen && "rotate-180",
            )}
          />
        )}
      </button>

      {/* Floating Dropdown Menu */}

      {isOpen &&
        portalContainer &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-labelledby={triggerId}
            aria-orientation="vertical"
            tabIndex={-1}
            onKeyDown={handleMenuKeyDown}
            style={{
              top: position.top,

              left: position.left,

              minWidth:
                `min(${safeMinWidth}px, calc(100vw - 16px))`,

              maxWidth:
                "calc(100vw - 16px)",

              maxHeight:
                position.maxHeight,

              visibility:
                position.ready
                  ? "visible"
                  : "hidden",
            }}
            className={cn(
              "fixed z-[100]",
              "overflow-y-auto",
              "overscroll-contain",

              "rounded-panel",
              "border border-border",

              "bg-surface p-1.5",
              "text-foreground",
              "shadow-floating",

              "outline-none",

              "animate-fade-in",
              "motion-reduce:animate-none",

              menuClassName,
            )}
          >
            {items.map((item) => {
              /* Menu Separator */

              if (
                item.type === "separator"
              ) {
                return (
                  <div
                    key={item.id}
                    role="separator"
                    className="
                      mx-1 my-1.5 h-px
                      bg-border
                    "
                  />
                );
              }

              /* Menu Section Label */

              if (item.type === "label") {
                return (
                  <div
                    key={item.id}
                    role="presentation"
                    className="
                      px-3 pb-1 pt-2
                      text-xs font-medium
                      text-muted-foreground
                    "
                  >
                    {item.label}
                  </div>
                );
              }

              const isDestructive =
                item.variant ===
                "destructive";

              const isCheckable =
                typeof item.checked ===
                "boolean";

              /* Menu Action */

              return (
                <button
                  key={item.id}
                  type="button"
                  role={
                    isCheckable
                      ? "menuitemcheckbox"
                      : "menuitem"
                  }
                  aria-checked={
                    isCheckable
                      ? item.checked
                      : undefined
                  }
                  disabled={item.disabled}
                  tabIndex={-1}
                  data-menu-item=""
                  data-menu-label={item.label}
                  onClick={() => {
                    selectItem(item);
                  }}
                  className={cn(
                    "flex w-full min-w-0",
                    "min-h-10 items-center",
                    "gap-3 rounded-lg",
                    "px-3 py-2 text-left",
                    "text-sm transition-smooth",

                    "focus:outline-none",

                    isDestructive
                      ? [
                          "text-danger",
                          "enabled:hover:bg-danger-soft",
                          "enabled:focus:bg-danger-soft",
                        ]
                      : [
                          "text-foreground",
                          "enabled:hover:bg-surface-hover",
                          "enabled:focus:bg-surface-hover",
                        ],

                    "disabled:cursor-not-allowed",
                    "disabled:opacity-40",
                  )}
                >
                  {/* Menu Item Icon */}

                  {item.icon != null && (
                    <span
                      aria-hidden="true"
                      className={cn(
                        "inline-flex size-5",
                        "shrink-0 items-center",
                        "justify-center",
                        "[&_svg]:size-4",

                        !isDestructive &&
                          "text-muted-foreground",
                      )}
                    >
                      {item.icon}
                    </span>
                  )}

                  {/* Menu Item Content */}

                  <span
                    className="
                      flex min-w-0 flex-1
                      flex-col gap-0.5
                    "
                  >
                    <span className="font-medium">
                      {item.label}
                    </span>

                    {item.description && (
                      <span
                        className="
                          text-xs
                          text-muted-foreground
                        "
                      >
                        {item.description}
                      </span>
                    )}
                  </span>

                  {/* Shortcut Hint */}

                  {item.shortcut && (
                    <kbd
                      className="
                        shrink-0 text-xs
                        font-sans
                        text-muted-foreground
                      "
                    >
                      {item.shortcut}
                    </kbd>
                  )}

                  {/* Checked Indicator */}

                  {isCheckable && (
                    <span
                      aria-hidden="true"
                      className="
                        flex size-4 shrink-0
                        items-center
                        justify-center
                      "
                    >
                      {item.checked && (
                        <Check
                          className="
                            size-4 text-primary
                          "
                        />
                      )}
                    </span>
                  )}
                </button>
              );
            })}

            {items.length === 0 && (
              <p
                role="presentation"
                className="
                  px-3 py-2 text-sm
                  text-muted-foreground
                "
              >
                No actions available.
              </p>
            )}
          </div>,

          portalContainer,
        )}
    </div>
  );
}

/* ==========================================
   Default Export
========================================== */

export default DropdownMenu;