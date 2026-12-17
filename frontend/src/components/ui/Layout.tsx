
import type {
  HTMLAttributes,
  ReactNode,
} from "react";

import { cn } from "../../utils/cn";

/* ==========================================
   Layout Types
========================================== */

export type LayoutSpacing =
  | "none"
  | "xs"
  | "sm"
  | "md"
  | "lg"
  | "xl"
  | "2xl";

export type LayoutAlign =
  | "start"
  | "center"
  | "end"
  | "stretch"
  | "baseline";

export type LayoutJustify =
  | "start"
  | "center"
  | "end"
  | "between"
  | "around"
  | "evenly";

export type ContainerSize =
  | "sm"
  | "md"
  | "lg"
  | "xl"
  | "2xl"
  | "full";

export type LayoutElement =
  | "div"
  | "section"
  | "article"
  | "main"
  | "aside"
  | "header"
  | "footer";

/* ==========================================
   Shared Layout Properties
========================================== */

interface BaseLayoutProps
  extends HTMLAttributes<HTMLElement> {
  children?: ReactNode;

  as?: LayoutElement;
}

/* ==========================================
   Spacing Configuration
========================================== */

const GAP_STYLES: Record<
  LayoutSpacing,
  string
> = {
  none: "gap-0",
  xs: "gap-1",
  sm: "gap-2",
  md: "gap-4",
  lg: "gap-6",
  xl: "gap-8",
  "2xl": "gap-12",
};

const PADDING_STYLES: Record<
  LayoutSpacing,
  string
> = {
  none: "p-0",
  xs: "p-1",
  sm: "p-2",
  md: "p-4",
  lg: "p-6",
  xl: "p-8",
  "2xl": "p-12",
};

/* ==========================================
   Alignment Configuration
========================================== */

const ALIGN_STYLES: Record<
  LayoutAlign,
  string
> = {
  start: "items-start",
  center: "items-center",
  end: "items-end",
  stretch: "items-stretch",
  baseline: "items-baseline",
};

const JUSTIFY_STYLES: Record<
  LayoutJustify,
  string
> = {
  start: "justify-start",
  center: "justify-center",
  end: "justify-end",
  between: "justify-between",
  around: "justify-around",
  evenly: "justify-evenly",
};

/* ==========================================
   Container Width Configuration
========================================== */

const CONTAINER_STYLES: Record<
  ContainerSize,
  string
> = {
  sm: "max-w-sm",
  md: "max-w-2xl",
  lg: "max-w-4xl",
  xl: "max-w-6xl",
  "2xl": "max-w-[1600px]",
  full: "max-w-none",
};

/* ==========================================
   Container Component
========================================== */

export interface ContainerProps
  extends BaseLayoutProps {
  size?: ContainerSize;

  gutters?: boolean;
}

export function Container({
  children,
  as: Component = "div",
  size = "2xl",
  gutters = true,
  className,
  ...props
}: ContainerProps) {
  return (
    <Component
      {...props}
      className={cn(
        "mx-auto w-full min-w-0",

        CONTAINER_STYLES[size],

        gutters && "px-4 sm:px-6 lg:px-8",

        className,
      )}
    >
      {children}
    </Component>
  );
}

/* ==========================================
   Flex Layout Properties
========================================== */

export interface StackProps
  extends BaseLayoutProps {
  gap?: LayoutSpacing;

  align?: LayoutAlign;

  justify?: LayoutJustify;

  padding?: LayoutSpacing;

  wrap?: boolean;

  fullWidth?: boolean;
}

/* ==========================================
   Vertical Stack Component
========================================== */

export function Stack({
  children,
  as: Component = "div",
  gap = "md",
  align = "stretch",
  justify = "start",
  padding = "none",
  wrap = false,
  fullWidth = false,
  className,
  ...props
}: StackProps) {
  return (
    <Component
      {...props}
      className={cn(
        "flex min-w-0 flex-col",

        GAP_STYLES[gap],

        ALIGN_STYLES[align],

        JUSTIFY_STYLES[justify],

        PADDING_STYLES[padding],

        wrap && "flex-wrap",

        fullWidth && "w-full",

        className,
      )}
    >
      {children}
    </Component>
  );
}

/* ==========================================
   Horizontal Stack Component
========================================== */

export function HStack({
  children,
  as: Component = "div",
  gap = "md",
  align = "center",
  justify = "start",
  padding = "none",
  wrap = false,
  fullWidth = false,
  className,
  ...props
}: StackProps) {
  return (
    <Component
      {...props}
      className={cn(
        "flex min-w-0 flex-row",

        GAP_STYLES[gap],

        ALIGN_STYLES[align],

        JUSTIFY_STYLES[justify],

        PADDING_STYLES[padding],

        wrap && "flex-wrap",

        fullWidth && "w-full",

        className,
      )}
    >
      {children}
    </Component>
  );
}

/* ==========================================
   Responsive Grid Configuration
========================================== */

export type GridColumns =
  | 1
  | 2
  | 3
  | 4
  | 5
  | 6;

const GRID_STYLES: Record<
  GridColumns,
  string
> = {
  1: "grid-cols-1",

  2: "grid-cols-1 sm:grid-cols-2",

  3: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",

  4: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4",

  5: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5",

  6: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6",
};

/* ==========================================
   Responsive Grid Component
========================================== */

export interface GridProps
  extends BaseLayoutProps {
  columns?: GridColumns;

  gap?: LayoutSpacing;

  align?: LayoutAlign;
}

export function Grid({
  children,
  as: Component = "div",
  columns = 3,
  gap = "md",
  align = "stretch",
  className,
  ...props
}: GridProps) {
  return (
    <Component
      {...props}
      className={cn(
        "grid w-full min-w-0",

        GRID_STYLES[columns],

        GAP_STYLES[gap],

        ALIGN_STYLES[align],

        className,
      )}
    >
      {children}
    </Component>
  );
}

/* ==========================================
   Center Component
========================================== */

export interface CenterProps
  extends BaseLayoutProps {
  fullHeight?: boolean;

  fullWidth?: boolean;
}

export function Center({
  children,
  as: Component = "div",
  fullHeight = false,
  fullWidth = false,
  className,
  ...props
}: CenterProps) {
  return (
    <Component
      {...props}
      className={cn(
        "flex min-w-0 items-center justify-center",

        fullHeight && "h-full",

        fullWidth && "w-full",

        className,
      )}
    >
      {children}
    </Component>
  );
}

/* ==========================================
   Spacer Component
========================================== */

export interface SpacerProps
  extends HTMLAttributes<HTMLDivElement> {}

export function Spacer({
  className,
  ...props
}: SpacerProps) {
  return (
    <div
      {...props}
      aria-hidden="true"
      className={cn(
        "min-w-0 flex-1",
        className,
      )}
    />
  );
}

/* ==========================================
   Divider Component
========================================== */

export interface DividerProps
  extends HTMLAttributes<HTMLDivElement> {
  orientation?: "horizontal" | "vertical";

  decorative?: boolean;
}

export function Divider({
  orientation = "horizontal",
  decorative = true,
  className,
  ...props
}: DividerProps) {
  return (
    <div
      {...props}
      role={
        decorative
          ? undefined
          : "separator"
      }
      aria-hidden={
        decorative
          ? true
          : undefined
      }
      aria-orientation={
        decorative
          ? undefined
          : orientation
      }
      className={cn(
        "shrink-0 bg-border",

        orientation === "horizontal"
          ? "h-px w-full"
          : "w-px self-stretch",

        className,
      )}
    />
  );
}

/* ==========================================
   Page Content Component
========================================== */

export interface PageContentProps
  extends BaseLayoutProps {
  size?: ContainerSize;

  gap?: LayoutSpacing;
}

export function PageContent({
  children,
  as = "div",
  size = "2xl",
  gap = "lg",
  className,
  ...props
}: PageContentProps) {
  return (
    <Container
      {...props}
      as={as}
      size={size}
      className={cn(
        "flex flex-col py-5 sm:py-6 lg:py-8",

        GAP_STYLES[gap],

        className,
      )}
    >
      {children}
    </Container>
  );
}