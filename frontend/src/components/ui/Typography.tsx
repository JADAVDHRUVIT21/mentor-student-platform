
import type {
  HTMLAttributes,
  ReactNode,
} from "react";

import { cn } from "../../utils/cn";

/* ==========================================
   Typography Types
========================================== */

export type TypographyVariant =
  | "display"
  | "h1"
  | "h2"
  | "h3"
  | "h4"
  | "body-lg"
  | "body"
  | "body-sm"
  | "caption"
  | "label"
  | "overline"
  | "code";

export type TypographyColor =
  | "default"
  | "muted"
  | "primary"
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "inherit";

export type TypographyWeight =
  | "normal"
  | "medium"
  | "semibold"
  | "bold";

export type TypographyAlign =
  | "left"
  | "center"
  | "right"
  | "justify";

export type TypographyElement =
  | "h1"
  | "h2"
  | "h3"
  | "h4"
  | "h5"
  | "h6"
  | "p"
  | "span"
  | "div"
  | "small"
  | "code";

export interface TypographyProps
  extends HTMLAttributes<HTMLElement> {
  children?: ReactNode;

  as?: TypographyElement;

  variant?: TypographyVariant;

  color?: TypographyColor;

  weight?: TypographyWeight;

  align?: TypographyAlign;

  truncate?: boolean;

  lineClamp?: 1 | 2 | 3 | 4 | 5 | 6;
}

/* ==========================================
   Typography Variant Styles
========================================== */

const VARIANT_STYLES: Record<
  TypographyVariant,
  string
> = {
  display:
    "text-4xl sm:text-5xl lg:text-6xl " +
    "font-bold tracking-tight leading-tight",

  h1:
    "text-3xl sm:text-4xl " +
    "font-bold tracking-tight leading-tight",

  h2:
    "text-2xl sm:text-3xl " +
    "font-semibold tracking-tight leading-tight",

  h3:
    "text-xl sm:text-2xl " +
    "font-semibold tracking-tight leading-snug",

  h4:
    "text-lg font-semibold leading-snug",

  "body-lg":
    "text-base sm:text-lg leading-relaxed",

  body:
    "text-sm leading-relaxed",

  "body-sm":
    "text-sm leading-normal",

  caption:
    "text-xs leading-normal",

  label:
    "text-sm font-medium leading-normal",

  overline:
    "text-xs font-semibold uppercase " +
    "tracking-widest leading-normal",

  code:
    "font-mono text-sm leading-relaxed",
};

/* ==========================================
   Semantic HTML Elements
========================================== */

const VARIANT_ELEMENTS: Record<
  TypographyVariant,
  TypographyElement
> = {
  display: "h1",
  h1: "h1",
  h2: "h2",
  h3: "h3",
  h4: "h4",
  "body-lg": "p",
  body: "p",
  "body-sm": "p",
  caption: "small",
  label: "span",
  overline: "span",
  code: "code",
};

/* ==========================================
   Typography Colors
========================================== */

const COLOR_STYLES: Record<
  TypographyColor,
  string
> = {
  default: "text-foreground",

  muted: "text-muted-foreground",

  primary: "text-primary",

  success: "text-success",

  warning: "text-warning",

  danger: "text-danger",

  info: "text-info",

  inherit: "text-inherit",
};

/* ==========================================
   Font Weight Styles
========================================== */

const WEIGHT_STYLES: Record<
  TypographyWeight,
  string
> = {
  normal: "font-normal",

  medium: "font-medium",

  semibold: "font-semibold",

  bold: "font-bold",
};

/* ==========================================
   Text Alignment Styles
========================================== */

const ALIGN_STYLES: Record<
  TypographyAlign,
  string
> = {
  left: "text-left",

  center: "text-center",

  right: "text-right",

  justify: "text-justify",
};

/* ==========================================
   Line Clamp Styles
========================================== */

const LINE_CLAMP_STYLES: Record<
  NonNullable<TypographyProps["lineClamp"]>,
  string
> = {
  1: "line-clamp-1",

  2: "line-clamp-2",

  3: "line-clamp-3",

  4: "line-clamp-4",

  5: "line-clamp-5",

  6: "line-clamp-6",
};

/* ==========================================
   Typography Component
========================================== */

export function Typography({
  children,
  as,
  variant = "body",
  color = "default",
  weight,
  align,
  truncate = false,
  lineClamp,
  className,
  ...props
}: TypographyProps) {
  const Component =
    as ?? VARIANT_ELEMENTS[variant];

  return (
    <Component
      {...props}
      className={cn(
        "min-w-0",

        VARIANT_STYLES[variant],

        COLOR_STYLES[color],

        weight && WEIGHT_STYLES[weight],

        align && ALIGN_STYLES[align],

        lineClamp
          ? LINE_CLAMP_STYLES[lineClamp]
          : truncate && "block truncate",

        className,
      )}
    >
      {children}
    </Component>
  );
}

/* ==========================================
   Page Title Component
========================================== */

export function PageTitle({
  children,
  ...props
}: TypographyProps) {
  return (
    <Typography
      variant="h1"
      as="h1"
      {...props}
    >
      {children}
    </Typography>
  );
}

/* ==========================================
   Section Title Component
========================================== */

export function SectionTitle({
  children,
  ...props
}: TypographyProps) {
  return (
    <Typography
      variant="h2"
      as="h2"
      {...props}
    >
      {children}
    </Typography>
  );
}

/* ==========================================
   Card Title Component
========================================== */

export function CardTitle({
  children,
  ...props
}: TypographyProps) {
  return (
    <Typography
      variant="h4"
      as="h3"
      {...props}
    >
      {children}
    </Typography>
  );
}

/* ==========================================
   Muted Text Component
========================================== */

export function MutedText({
  children,
  ...props
}: TypographyProps) {
  return (
    <Typography
      variant="body-sm"
      color="muted"
      {...props}
    >
      {children}
    </Typography>
  );
}

/* ==========================================
   Caption Component
========================================== */

export function Caption({
  children,
  ...props
}: TypographyProps) {
  return (
    <Typography
      variant="caption"
      color="muted"
      {...props}
    >
      {children}
    </Typography>
  );
}

/* ==========================================
   Default Export
========================================== */

export default Typography;