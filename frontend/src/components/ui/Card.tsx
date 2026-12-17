
import { forwardRef } from "react";

import type {
  HTMLAttributes,
  ButtonHTMLAttributes,
  ReactNode,
} from "react";

import { cn } from "../../utils/cn";

/* ==========================================
   Card Types
========================================== */

export type CardVariant =
  | "default"
  | "elevated"
  | "outline"
  | "muted"
  | "glass";

export type CardPadding =
  | "none"
  | "sm"
  | "md"
  | "lg";

/* ==========================================
   Card Properties
========================================== */

export interface CardProps
  extends HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;

  padding?: CardPadding;

  selected?: boolean;

  hoverable?: boolean;

  fullHeight?: boolean;
}

/* ==========================================
   Card Variant Styles
========================================== */

const VARIANT_STYLES: Record<
  CardVariant,
  string
> = {
  default: [
    "border border-border",
    "bg-surface shadow-soft",
  ].join(" "),

  elevated: [
    "border border-border",
    "bg-surface shadow-floating",
  ].join(" "),

  outline: [
    "border border-border",
    "bg-transparent",
  ].join(" "),

  muted: [
    "border border-transparent",
    "bg-surface-secondary",
  ].join(" "),

  glass: [
    "glass border border-border",
    "shadow-soft",
  ].join(" "),
};

/* ==========================================
   Card Padding Styles
========================================== */

const PADDING_STYLES: Record<
  CardPadding,
  string
> = {
  none: "p-0",

  sm: "p-3 sm:p-4",

  md: "p-4 sm:p-5",

  lg: "p-5 sm:p-6",
};

/* ==========================================
   Shared Card Styles
========================================== */

const BASE_STYLES = [
  "relative flex w-full min-w-0",
  "flex-col rounded-panel",
  "text-foreground transition-smooth",
].join(" ");

/* ==========================================
   Card Component
========================================== */

export const Card = forwardRef<
  HTMLDivElement,
  CardProps
>(function Card(
  {
    children,
    variant = "default",
    padding = "none",
    selected = false,
    hoverable = false,
    fullHeight = false,
    className,
    ...props
  },
  ref,
) {
  return (
    <div
      {...props}
      ref={ref}
      className={cn(
        BASE_STYLES,

        VARIANT_STYLES[variant],

        PADDING_STYLES[padding],

        hoverable && [
          "hover:border-primary/30",
          "hover:shadow-floating",
        ],

        selected && [
          "border-primary",
          "ring-1 ring-primary/20",
        ],

        fullHeight && "h-full",

        className,
      )}
    >
      {children}
    </div>
  );
});

/* ==========================================
   Card Header
========================================== */

export interface CardHeaderProps
  extends HTMLAttributes<HTMLDivElement> {
  action?: ReactNode;
}

export const CardHeader = forwardRef<
  HTMLDivElement,
  CardHeaderProps
>(function CardHeader(
  {
    children,
    action,
    className,
    ...props
  },
  ref,
) {
  return (
    <div
      {...props}
      ref={ref}
      className={cn(
        "flex min-w-0 items-start",
        "justify-between gap-3",
        "p-4 pb-3 sm:p-5 sm:pb-3",
        className,
      )}
    >
      <div
        className="
          flex min-w-0 flex-1
          flex-col gap-1.5
        "
      >
        {children}
      </div>

      {action != null && (
        <div
          className="
            flex shrink-0
            items-center gap-2
          "
        >
          {action}
        </div>
      )}
    </div>
  );
});

/* ==========================================
   Card Heading
========================================== */

export interface CardHeadingProps
  extends HTMLAttributes<HTMLHeadingElement> {
  as?: "h2" | "h3" | "h4" | "h5" | "h6";
}

export function CardHeading({
  children,
  as: Component = "h3",
  className,
  ...props
}: CardHeadingProps) {
  return (
    <Component
      {...props}
      className={cn(
        "min-w-0 break-words",
        "text-base font-semibold",
        "leading-snug tracking-tight",
        "text-foreground sm:text-lg",
        className,
      )}
    >
      {children}
    </Component>
  );
}

/* ==========================================
   Card Description
========================================== */

export function CardDescription({
  children,
  className,
  ...props
}: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      {...props}
      className={cn(
        "min-w-0 break-words",
        "text-sm leading-relaxed",
        "text-muted-foreground",
        className,
      )}
    >
      {children}
    </p>
  );
}

/* ==========================================
   Card Content
========================================== */

export const CardContent = forwardRef<
  HTMLDivElement,
  HTMLAttributes<HTMLDivElement>
>(function CardContent(
  {
    children,
    className,
    ...props
  },
  ref,
) {
  return (
    <div
      {...props}
      ref={ref}
      className={cn(
        "min-w-0 flex-1",
        "p-4 pt-2 sm:p-5 sm:pt-2",
        className,
      )}
    >
      {children}
    </div>
  );
});

/* ==========================================
   Card Footer
========================================== */

export interface CardFooterProps
  extends HTMLAttributes<HTMLDivElement> {
  bordered?: boolean;

  align?: "start" | "center" | "end" | "between";

  stackedOnMobile?: boolean;
}

const FOOTER_ALIGNMENT = {
  start: "justify-start",

  center: "justify-center",

  end: "justify-end",

  between: "justify-between",
} as const;

export const CardFooter = forwardRef<
  HTMLDivElement,
  CardFooterProps
>(function CardFooter(
  {
    children,
    bordered = false,
    align = "end",
    stackedOnMobile = false,
    className,
    ...props
  },
  ref,
) {
  return (
    <div
      {...props}
      ref={ref}
      className={cn(
        "flex min-w-0 gap-3",
        "p-4 pt-3 sm:p-5 sm:pt-3",

        bordered && "border-t border-border",

        stackedOnMobile
          ? [
              "flex-col",
              "sm:flex-row sm:items-center",
              "[&>button]:w-full",
              "sm:[&>button]:w-auto",
            ]
          : "flex-row flex-wrap items-center",

        FOOTER_ALIGNMENT[align],

        className,
      )}
    >
      {children}
    </div>
  );
});

/* ==========================================
   Interactive Card Properties
========================================== */

export interface InteractiveCardProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: CardVariant;

  padding?: CardPadding;

  selected?: boolean;

  fullHeight?: boolean;
}

/* ==========================================
   Accessible Interactive Card
========================================== */

export const InteractiveCard = forwardRef<
  HTMLButtonElement,
  InteractiveCardProps
>(function InteractiveCard(
  {
    children,
    variant = "default",
    padding = "md",
    selected,
    fullHeight = false,
    disabled = false,
    type = "button",
    className,
    ...props
  },
  ref,
) {
  return (
    <button
      {...props}
      ref={ref}
      type={type}
      disabled={disabled}
      aria-pressed={selected}
      className={cn(
        BASE_STYLES,

        VARIANT_STYLES[variant],

        PADDING_STYLES[padding],

        "items-start text-left",
        "cursor-pointer interactive-scale",

        "enabled:hover:border-primary/40",
        "enabled:hover:shadow-floating",

        "focus-visible:outline-none",
        "focus-visible:ring-2",
        "focus-visible:ring-ring",
        "focus-visible:ring-offset-2",
        "focus-visible:ring-offset-background",

        "disabled:cursor-not-allowed",
        "disabled:opacity-50",

        selected && [
          "border-primary",
          "bg-primary-soft",
          "ring-1 ring-primary/20",
        ],

        fullHeight && "h-full",

        className,
      )}
    >
      {children}
    </button>
  );
});

/* ==========================================
   Default Export
========================================== */

export default Card;