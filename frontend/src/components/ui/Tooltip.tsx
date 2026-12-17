
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import type {
  ReactNode,
} from "react";

import { createPortal } from "react-dom";

import { cn } from "../../utils/cn";

/* ==========================================
   Tooltip Types
========================================== */

export type TooltipSide =
  | "top"
  | "bottom"
  | "left"
  | "right";

export type TooltipAlign =
  | "start"
  | "center"
  | "end";

/* ==========================================
   Tooltip Properties
========================================== */

export interface TooltipProps {
  children: ReactNode;

  content: ReactNode;

  side?: TooltipSide;

  align?: TooltipAlign;

  delayDuration?: number;

  hideDelayDuration?: number;

  disabled?: boolean;

  showArrow?: boolean;

  className?: string;

  contentClassName?: string;
}

/* ==========================================
   Tooltip Position
========================================== */

interface TooltipPosition {
  top: number;

  left: number;

  side: TooltipSide;

  arrowOffset: number;

  ready: boolean;
}

const VIEWPORT_PADDING = 8;

const TOOLTIP_OFFSET = 10;

const INITIAL_POSITION: TooltipPosition = {
  top: 0,

  left: 0,

  side: "top",

  arrowOffset: 0,

  ready: false,
};

const OPPOSITE_SIDE: Record<
  TooltipSide,
  TooltipSide
> = {
  top: "bottom",

  bottom: "top",

  left: "right",

  right: "left",
};

/* ==========================================
   Utility Functions
========================================== */

function clamp(
  value: number,
  minimum: number,
  maximum: number,
): number {
  return Math.max(
    minimum,
    Math.min(value, maximum),
  );
}

function normalizeDelay(
  value: number,
  fallback: number,
): number {
  return Number.isFinite(value)
    ? clamp(value, 0, 5000)
    : fallback;
}

/* ==========================================
   Tooltip Component
========================================== */

export function Tooltip({
  children,
  content,

  side = "top",
  align = "center",

  delayDuration = 350,
  hideDelayDuration = 120,

  disabled = false,
  showArrow = true,

  className,
  contentClassName,
}: TooltipProps) {
  const tooltipId = useId();

  const triggerRef =
    useRef<HTMLSpanElement>(null);

  const tooltipRef =
    useRef<HTMLDivElement>(null);

  const showTimerRef =
    useRef<ReturnType<typeof setTimeout> | null>(
      null,
    );

  const hideTimerRef =
    useRef<ReturnType<typeof setTimeout> | null>(
      null,
    );

  const triggerHoveredRef = useRef(false);

  const tooltipHoveredRef = useRef(false);

  const focusedRef = useRef(false);

  const dismissedRef = useRef(false);

  const [open, setOpen] = useState(false);

  const [position, setPosition] =
    useState<TooltipPosition>(
      INITIAL_POSITION,
    );

  const hasContent =
    content !== null &&
    content !== undefined &&
    content !== false &&
    content !== "";

  const isOpen =
    open && !disabled && hasContent;

  /* ==========================================
     Timer Cleanup
  ========================================== */

  const clearTimers = useCallback(() => {
    if (showTimerRef.current !== null) {
      clearTimeout(showTimerRef.current);

      showTimerRef.current = null;
    }

    if (hideTimerRef.current !== null) {
      clearTimeout(hideTimerRef.current);

      hideTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return clearTimers;
  }, [clearTimers]);

  /* ==========================================
     Tooltip Visibility
  ========================================== */

  const showTooltip = useCallback(
    (immediate = false): void => {
      clearTimers();

      if (
        disabled ||
        !hasContent ||
        dismissedRef.current
      ) {
        return;
      }

      if (open) {
        return;
      }

      const delay = immediate
        ? 0
        : normalizeDelay(delayDuration, 350);

      if (delay === 0) {
        setPosition(INITIAL_POSITION);

        setOpen(true);

        return;
      }

      showTimerRef.current = setTimeout(() => {
        showTimerRef.current = null;

        setPosition(INITIAL_POSITION);

        setOpen(true);
      }, delay);
    },
    [
      clearTimers,
      disabled,
      hasContent,
      delayDuration,
      open,
    ],
  );

  const hideTooltip = useCallback(
    (immediate = false): void => {
      clearTimers();

      if (immediate) {
        setOpen(false);

        return;
      }

      if (
        triggerHoveredRef.current ||
        tooltipHoveredRef.current ||
        focusedRef.current
      ) {
        return;
      }

      hideTimerRef.current = setTimeout(() => {
        hideTimerRef.current = null;

        if (
          !triggerHoveredRef.current &&
          !tooltipHoveredRef.current &&
          !focusedRef.current
        ) {
          setOpen(false);
        }
      }, normalizeDelay(hideDelayDuration, 120));
    },
    [clearTimers, hideDelayDuration],
  );

  /* ==========================================
     Reset Dismissal State
  ========================================== */

  function resetDismissalIfInactive(): void {
    if (
      !triggerHoveredRef.current &&
      !tooltipHoveredRef.current &&
      !focusedRef.current
    ) {
      dismissedRef.current = false;
    }
  }

  /* ==========================================
     Escape Key Dismissal
  ========================================== */

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    function handleEscape(
      event: globalThis.KeyboardEvent,
    ): void {
      if (event.key !== "Escape") {
        return;
      }

      dismissedRef.current = true;

      tooltipHoveredRef.current = false;

      hideTooltip(true);
    }

    document.addEventListener(
      "keydown",
      handleEscape,
    );

    return () => {
      document.removeEventListener(
        "keydown",
        handleEscape,
      );
    };
  }, [isOpen, hideTooltip]);

  /* ==========================================
     Disable State Cleanup
  ========================================== */

  useEffect(() => {
    if (disabled || !hasContent) {
      clearTimers();

      triggerHoveredRef.current = false;

      tooltipHoveredRef.current = false;

      focusedRef.current = false;

      dismissedRef.current = false;
    }
  }, [disabled, hasContent, clearTimers]);

  /* ==========================================
     Responsive Tooltip Positioning
  ========================================== */

  useLayoutEffect(() => {
    if (!isOpen) {
      return;
    }

    const triggerElement = triggerRef.current;

    const tooltipElement = tooltipRef.current;

    if (!triggerElement || !tooltipElement) {
      return;
    }

    function updatePosition(): void {
      if (!triggerElement || !tooltipElement) {
        return;
      }

      const triggerRect =
        triggerElement.getBoundingClientRect();

      const tooltipRect =
        tooltipElement.getBoundingClientRect();

      const viewportWidth =
        document.documentElement.clientWidth;

      const viewportHeight =
        document.documentElement.clientHeight;

      const availableSpace: Record<
        TooltipSide,
        number
      > = {
        top:
          triggerRect.top -
          VIEWPORT_PADDING -
          TOOLTIP_OFFSET,

        bottom:
          viewportHeight -
          triggerRect.bottom -
          VIEWPORT_PADDING -
          TOOLTIP_OFFSET,

        left:
          triggerRect.left -
          VIEWPORT_PADDING -
          TOOLTIP_OFFSET,

        right:
          viewportWidth -
          triggerRect.right -
          VIEWPORT_PADDING -
          TOOLTIP_OFFSET,
      };

      const requiredSpace =
        side === "top" || side === "bottom"
          ? tooltipRect.height
          : tooltipRect.width;

      let resolvedSide = side;

      const oppositeSide =
        OPPOSITE_SIDE[side];

      if (
        availableSpace[side] < requiredSpace &&
        availableSpace[oppositeSide] >
          availableSpace[side]
      ) {
        resolvedSide = oppositeSide;
      }

      let top = 0;

      let left = 0;

      const isVertical =
        resolvedSide === "top" ||
        resolvedSide === "bottom";

      if (isVertical) {
        top =
          resolvedSide === "top"
            ? triggerRect.top -
              tooltipRect.height -
              TOOLTIP_OFFSET
            : triggerRect.bottom +
              TOOLTIP_OFFSET;

        switch (align) {
          case "start":
            left = triggerRect.left;
            break;

          case "end":
            left =
              triggerRect.right -
              tooltipRect.width;
            break;

          default:
            left =
              triggerRect.left +
              triggerRect.width / 2 -
              tooltipRect.width / 2;
        }
      } else {
        left =
          resolvedSide === "left"
            ? triggerRect.left -
              tooltipRect.width -
              TOOLTIP_OFFSET
            : triggerRect.right +
              TOOLTIP_OFFSET;

        switch (align) {
          case "start":
            top = triggerRect.top;
            break;

          case "end":
            top =
              triggerRect.bottom -
              tooltipRect.height;
            break;

          default:
            top =
              triggerRect.top +
              triggerRect.height / 2 -
              tooltipRect.height / 2;
        }
      }

      left = clamp(
        left,
        VIEWPORT_PADDING,
        viewportWidth -
          tooltipRect.width -
          VIEWPORT_PADDING,
      );

      top = clamp(
        top,
        VIEWPORT_PADDING,
        viewportHeight -
          tooltipRect.height -
          VIEWPORT_PADDING,
      );

      const arrowOffset = isVertical
        ? clamp(
            triggerRect.left +
              triggerRect.width / 2 -
              left,
            10,
            tooltipRect.width - 10,
          )
        : clamp(
            triggerRect.top +
              triggerRect.height / 2 -
              top,
            10,
            tooltipRect.height - 10,
          );

      setPosition((previous) => {
        if (
          previous.ready &&
          previous.top === top &&
          previous.left === left &&
          previous.side === resolvedSide &&
          previous.arrowOffset === arrowOffset
        ) {
          return previous;
        }

        return {
          top,
          left,
          side: resolvedSide,
          arrowOffset,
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

    observer?.observe(tooltipElement);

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
  }, [isOpen, side, align]);

  /* ==========================================
     Accessible Description
  ========================================== */

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const trigger = triggerRef.current;

    if (!trigger) {
      return;
    }

    const target =
      trigger.querySelector<HTMLElement>(
        'button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      ) ?? trigger;

    const existingDescription =
      target.getAttribute("aria-describedby");

    const descriptionIds = new Set(
      (existingDescription ?? "")
        .split(/\s+/)
        .filter(Boolean),
    );

    descriptionIds.add(tooltipId);

    target.setAttribute(
      "aria-describedby",
      Array.from(descriptionIds).join(" "),
    );

    return () => {
      const currentIds = (
        target.getAttribute(
          "aria-describedby",
        ) ?? ""
      )
        .split(/\s+/)
        .filter(
          (id) => id && id !== tooltipId,
        );

      if (currentIds.length > 0) {
        target.setAttribute(
          "aria-describedby",
          currentIds.join(" "),
        );
      } else {
        target.removeAttribute(
          "aria-describedby",
        );
      }
    };
  }, [isOpen, tooltipId]);

  /* ==========================================
     Tooltip Arrow Styles
  ========================================== */

  const arrowClassName = {
    top: "bottom-0 -translate-x-1/2 translate-y-1/2",

    bottom: "top-0 -translate-x-1/2 -translate-y-1/2",

    left: "right-0 translate-x-1/2 -translate-y-1/2",

    right: "left-0 -translate-x-1/2 -translate-y-1/2",
  }[position.side];

  const arrowStyle =
    position.side === "top" ||
    position.side === "bottom"
      ? { left: position.arrowOffset }
      : { top: position.arrowOffset };

  /* ==========================================
     Portal Container
  ========================================== */

  const portalContainer =
    typeof document !== "undefined"
      ? triggerRef.current?.closest("dialog") ??
        document.body
      : null;

  /* ==========================================
     Render Tooltip
  ========================================== */

  return (
    <span
      ref={triggerRef}
      className={cn(
        "relative inline-flex min-w-0",
        className,
      )}
      onPointerEnter={(event) => {
        if (event.pointerType === "touch") {
          return;
        }

        triggerHoveredRef.current = true;

        showTooltip();
      }}
      onPointerLeave={() => {
        triggerHoveredRef.current = false;

        resetDismissalIfInactive();

        hideTooltip();
      }}
      onFocusCapture={() => {
        focusedRef.current = true;

        showTooltip(true);
      }}
      onBlurCapture={(event) => {
        if (
          event.relatedTarget instanceof Node &&
          event.currentTarget.contains(
            event.relatedTarget,
          )
        ) {
          return;
        }

        focusedRef.current = false;

        resetDismissalIfInactive();

        hideTooltip();
      }}
      onPointerDown={() => {
        dismissedRef.current = true;

        hideTooltip(true);
      }}
    >
      {children}

      {isOpen &&
        portalContainer &&
        createPortal(
          <div
            ref={tooltipRef}
            id={tooltipId}
            role="tooltip"
            style={{
              top: position.top,

              left: position.left,

              visibility: position.ready
                ? "visible"
                : "hidden",
            }}
            onPointerEnter={() => {
              tooltipHoveredRef.current = true;

              clearTimers();
            }}
            onPointerLeave={() => {
              tooltipHoveredRef.current = false;

              resetDismissalIfInactive();

              hideTooltip();
            }}
            className={cn(
              "fixed z-[150]",
              "w-max max-w-[min(280px,calc(100vw-16px))]",

              "rounded-lg",
              "bg-foreground text-background",

              "px-3 py-2",
              "text-xs font-medium",
              "leading-relaxed break-words",

              "shadow-floating",

              "animate-fade-in",
              "motion-reduce:animate-none",

              contentClassName,
            )}
          >
            {/* Tooltip Content */}

            <div className="relative z-10">
              {content}
            </div>

            {/* Tooltip Arrow */}

            {showArrow && (
              <span
                aria-hidden="true"
                style={arrowStyle}
                className={cn(
                  "absolute size-2",
                  "rotate-45",
                  "bg-foreground",
                  arrowClassName,
                )}
              />
            )}
          </div>,

          portalContainer,
        )}
    </span>
  );
}

/* ==========================================
   Default Export
========================================== */

export default Tooltip;