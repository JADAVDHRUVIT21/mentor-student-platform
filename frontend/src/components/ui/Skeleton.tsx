
import type {
  HTMLAttributes,
  ReactNode,
} from "react";

import { cn } from "../../utils/cn";

/* ==========================================
   Skeleton Types
========================================== */

export type SkeletonVariant =
  | "rectangle"
  | "circle"
  | "text";

export type SkeletonAnimation =
  | "pulse"
  | "shimmer"
  | "none";

/* ==========================================
   Base Skeleton Properties
========================================== */

export interface SkeletonProps
  extends Omit<
    HTMLAttributes<HTMLDivElement>,
    "children"
  > {
  variant?: SkeletonVariant;

  animation?: SkeletonAnimation;

  width?: number | string;

  height?: number | string;
}

/* ==========================================
   Skeleton Variant Styles
========================================== */

const VARIANT_STYLES: Record<
  SkeletonVariant,
  string
> = {
  rectangle: "rounded-control",

  circle: "rounded-full",

  text: "h-3 rounded-full",
};

/* ==========================================
   Base Skeleton Component
========================================== */

export function Skeleton({
  variant = "rectangle",

  animation = "pulse",

  width,
  height,

  className,
  style,

  ...props
}: SkeletonProps) {
  return (
    <div
      {...props}
      aria-hidden="true"
      style={{
        width,
        height,
        ...style,
      }}
      className={cn(
        "relative shrink-0 overflow-hidden",
        "bg-surface-hover",

        VARIANT_STYLES[variant],

        animation === "pulse" &&
          "animate-pulse motion-reduce:animate-none",

        className,
      )}
    >
      {animation === "shimmer" && (
        <div
          className="
            absolute inset-0
            -translate-x-full
            bg-gradient-to-r
            from-transparent
            via-foreground/5
            to-transparent
            animate-[skeleton-shimmer_1.8s_ease-in-out_infinite]
            motion-reduce:animate-none
          "
        />
      )}
    </div>
  );
}

/* ==========================================
   Skeleton Container
========================================== */

export interface SkeletonContainerProps
  extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;

  label?: string;
}

export function SkeletonContainer({
  children,

  label = "Loading content...",

  className,

  ...props
}: SkeletonContainerProps) {
  return (
    <div
      {...props}
      role="status"
      aria-live="polite"
      className={cn(
        "w-full min-w-0",
        className,
      )}
    >
      <span className="sr-only">
        {label}
      </span>

      <div aria-hidden="true">
        {children}
      </div>
    </div>
  );
}

/* ==========================================
   Normalize Skeleton Count
========================================== */

function normalizeCount(
  count: number,
  fallback: number,
  maximum = 20,
): number {
  return Number.isFinite(count)
    ? Math.min(
        maximum,
        Math.max(1, Math.floor(count)),
      )
    : fallback;
}

/* ==========================================
   Text Skeleton
========================================== */

export interface TextSkeletonProps
  extends HTMLAttributes<HTMLDivElement> {
  lines?: number;

  lastLineWidth?: string | number;

  animation?: SkeletonAnimation;
}

export function TextSkeleton({
  lines = 3,

  lastLineWidth = "65%",

  animation = "pulse",

  className,

  ...props
}: TextSkeletonProps) {
  const safeLines =
    normalizeCount(lines, 3);

  return (
    <div
      {...props}
      aria-hidden="true"
      className={cn(
        "flex w-full min-w-0",
        "flex-col gap-2.5",
        className,
      )}
    >
      {Array.from(
        { length: safeLines },
        (_, index) => (
          <Skeleton
            key={index}
            variant="text"
            animation={animation}
            width={
              index === safeLines - 1 &&
              safeLines > 1
                ? lastLineWidth
                : "100%"
            }
          />
        ),
      )}
    </div>
  );
}

/* ==========================================
   Avatar Skeleton
========================================== */

export type AvatarSkeletonSize =
  | "xs"
  | "sm"
  | "md"
  | "lg"
  | "xl"
  | "2xl";

const AVATAR_SIZES: Record<
  AvatarSkeletonSize,
  string
> = {
  xs: "size-6",

  sm: "size-8",

  md: "size-10",

  lg: "size-12",

  xl: "size-16",

  "2xl": "size-20",
};

export interface AvatarSkeletonProps
  extends Omit<
    SkeletonProps,
    "variant" | "width" | "height"
  > {
  size?: AvatarSkeletonSize;
}

export function AvatarSkeleton({
  size = "md",

  className,

  ...props
}: AvatarSkeletonProps) {
  return (
    <Skeleton
      {...props}
      variant="circle"
      className={cn(
        AVATAR_SIZES[size],
        className,
      )}
    />
  );
}

/* ==========================================
   Card Skeleton
========================================== */

export interface CardSkeletonProps
  extends HTMLAttributes<HTMLDivElement> {
  showAvatar?: boolean;

  showFooter?: boolean;

  lines?: number;

  animation?: SkeletonAnimation;
}

export function CardSkeleton({
  showAvatar = false,

  showFooter = false,

  lines = 3,

  animation = "pulse",

  className,

  ...props
}: CardSkeletonProps) {
  return (
    <div
      {...props}
      aria-hidden="true"
      className={cn(
        "flex w-full min-w-0 flex-col gap-5",
        "rounded-panel border border-border",
        "bg-surface p-4 shadow-soft sm:p-5",

        className,
      )}
    >
      {/* Header */}

      <div className="flex items-center gap-3">
        {showAvatar && (
          <AvatarSkeleton
            size="lg"
            animation={animation}
          />
        )}

        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton
            animation={animation}
            className="h-4 w-2/3"
          />

          <Skeleton
            animation={animation}
            className="h-3 w-1/2"
          />
        </div>
      </div>

      {/* Content */}

      <TextSkeleton
        lines={lines}
        animation={animation}
      />

      {/* Footer */}

      {showFooter && (
        <div
          className="
            flex items-center justify-end gap-2
            border-t border-border pt-4
          "
        >
          <Skeleton
            animation={animation}
            className="h-9 w-20"
          />

          <Skeleton
            animation={animation}
            className="h-9 w-28"
          />
        </div>
      )}
    </div>
  );
}

/* ==========================================
   Dashboard Statistics Skeleton
========================================== */

export function StatCardSkeleton({
  className,

  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...props}
      aria-hidden="true"
      className={cn(
        "flex w-full min-w-0 flex-col gap-4",
        "rounded-panel border border-border",
        "bg-surface p-5 shadow-soft",

        className,
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-3 w-28 max-w-[65%]" />

        <Skeleton className="size-10 rounded-xl" />
      </div>

      <Skeleton className="h-8 w-20" />

      <Skeleton className="h-3 w-24" />
    </div>
  );
}

/* ==========================================
   Statistics Grid Skeleton
========================================== */

export interface StatsGridSkeletonProps
  extends HTMLAttributes<HTMLDivElement> {
  count?: number;
}

export function StatsGridSkeleton({
  count = 4,

  className,

  ...props
}: StatsGridSkeletonProps) {
  const safeCount =
    normalizeCount(count, 4, 12);

  return (
    <SkeletonContainer
      {...props}
      label="Loading dashboard statistics..."
      className={className}
    >
      <div
        className="
          grid grid-cols-1 gap-4
          sm:grid-cols-2
          xl:grid-cols-4
        "
      >
        {Array.from(
          { length: safeCount },
          (_, index) => (
            <StatCardSkeleton key={index} />
          ),
        )}
      </div>
    </SkeletonContainer>
  );
}

/* ==========================================
   Mentor Card Skeleton
========================================== */

export function MentorCardSkeleton({
  className,

  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...props}
      aria-hidden="true"
      className={cn(
        "flex h-full w-full min-w-0",
        "flex-col gap-5",
        "rounded-panel border border-border",
        "bg-surface p-5 shadow-soft",

        className,
      )}
    >
      {/* Mentor Profile Header */}

      <div className="flex items-center gap-4">
        <AvatarSkeleton size="xl" />

        <div className="min-w-0 flex-1 space-y-2.5">
          <Skeleton className="h-4 w-3/4" />

          <Skeleton className="h-3 w-1/2" />

          <Skeleton className="h-5 w-20 rounded-full" />
        </div>
      </div>

      {/* Mentor Biography */}

      <TextSkeleton lines={3} />

      {/* Expertise Tags */}

      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-6 w-16 rounded-full" />

        <Skeleton className="h-6 w-20 rounded-full" />

        <Skeleton className="h-6 w-14 rounded-full" />
      </div>

      {/* Mentor Information */}

      <div
        className="
          grid grid-cols-2 gap-4
          border-t border-border pt-4
        "
      >
        <div className="space-y-2">
          <Skeleton className="h-3 w-16" />

          <Skeleton className="h-4 w-12" />
        </div>

        <div className="space-y-2">
          <Skeleton className="h-3 w-20" />

          <Skeleton className="h-4 w-14" />
        </div>
      </div>

      {/* Mentor Actions */}

      <div className="mt-auto flex gap-3">
        <Skeleton className="h-11 min-w-0 flex-1" />

        <Skeleton className="h-11 min-w-0 flex-1" />
      </div>
    </div>
  );
}

/* ==========================================
   Mentor Grid Skeleton
========================================== */

export interface MentorGridSkeletonProps
  extends HTMLAttributes<HTMLDivElement> {
  count?: number;
}

export function MentorGridSkeleton({
  count = 6,

  className,

  ...props
}: MentorGridSkeletonProps) {
  const safeCount =
    normalizeCount(count, 6, 12);

  return (
    <SkeletonContainer
      {...props}
      label="Loading mentors..."
      className={className}
    >
      <div
        className="
          grid grid-cols-1 gap-4
          md:grid-cols-2
          xl:grid-cols-3
        "
      >
        {Array.from(
          { length: safeCount },
          (_, index) => (
            <MentorCardSkeleton key={index} />
          ),
        )}
      </div>
    </SkeletonContainer>
  );
}

/* ==========================================
   Session Row Skeleton
========================================== */

export function SessionRowSkeleton({
  className,

  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...props}
      aria-hidden="true"
      className={cn(
        "flex min-w-0 flex-col gap-4",
        "rounded-panel border border-border",
        "bg-surface p-4",

        "sm:flex-row sm:items-center",

        className,
      )}
    >
      {/* Participant */}

      <div className="flex min-w-0 flex-1 items-center gap-3">
        <AvatarSkeleton size="lg" />

        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-4 w-36 max-w-full" />

          <Skeleton className="h-3 w-24 max-w-full" />
        </div>
      </div>

      {/* Session Schedule */}

      <div className="space-y-2 sm:w-32">
        <Skeleton className="h-3 w-28 max-w-full" />

        <Skeleton className="h-3 w-20" />
      </div>

      {/* Session Status and Action */}

      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-6 w-24 rounded-full" />

        <Skeleton className="size-9" />
      </div>
    </div>
  );
}

/* ==========================================
   Session List Skeleton
========================================== */

export interface SessionListSkeletonProps
  extends HTMLAttributes<HTMLDivElement> {
  count?: number;
}

export function SessionListSkeleton({
  count = 4,

  className,

  ...props
}: SessionListSkeletonProps) {
  const safeCount =
    normalizeCount(count, 4, 15);

  return (
    <SkeletonContainer
      {...props}
      label="Loading mentorship sessions..."
      className={className}
    >
      <div className="flex flex-col gap-3">
        {Array.from(
          { length: safeCount },
          (_, index) => (
            <SessionRowSkeleton key={index} />
          ),
        )}
      </div>
    </SkeletonContainer>
  );
}

/* ==========================================
   Profile Skeleton
========================================== */

export function ProfileSkeleton({
  className,

  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <SkeletonContainer
      {...props}
      label="Loading user profile..."
      className={className}
    >
      <div
        className="
          flex flex-col gap-6
          rounded-panel border border-border
          bg-surface p-5 sm:p-6
        "
      >
        {/* Profile Header */}

        <div
          className="
            flex flex-col items-center gap-4
            sm:flex-row
          "
        >
          <AvatarSkeleton size="2xl" />

          <div
            className="
              flex w-full min-w-0 flex-1
              flex-col items-center gap-3
              sm:items-start
            "
          >
            <Skeleton className="h-6 w-48 max-w-full" />

            <Skeleton className="h-4 w-56 max-w-full" />

            <Skeleton className="h-6 w-20 rounded-full" />
          </div>

          <Skeleton className="h-10 w-28" />
        </div>

        {/* Profile Details */}

        <div
          className="
            grid grid-cols-1 gap-5
            border-t border-border pt-6
            sm:grid-cols-2
          "
        >
          {Array.from(
            { length: 4 },
            (_, index) => (
              <div
                key={index}
                className="space-y-2"
              >
                <Skeleton className="h-3 w-24" />

                <Skeleton className="h-11 w-full" />
              </div>
            ),
          )}
        </div>

        {/* Biography */}

        <div className="space-y-3">
          <Skeleton className="h-4 w-20" />

          <TextSkeleton lines={4} />
        </div>
      </div>
    </SkeletonContainer>
  );
}

/* ==========================================
   Chat Skeleton
========================================== */

export interface ChatSkeletonProps
  extends HTMLAttributes<HTMLDivElement> {
  count?: number;
}

export function ChatSkeleton({
  count = 5,

  className,

  ...props
}: ChatSkeletonProps) {
  const safeCount =
    normalizeCount(count, 5, 15);

  return (
    <SkeletonContainer
      {...props}
      label="Loading conversation..."
      className={className}
    >
      <div className="flex flex-col gap-5 p-4">
        {Array.from(
          { length: safeCount },
          (_, index) => {
            const isOutgoing =
              index % 2 !== 0;

            return (
              <div
                key={index}
                className={cn(
                  "flex items-end gap-2.5",

                  isOutgoing
                    ? "flex-row-reverse"
                    : "flex-row",
                )}
              >
                <AvatarSkeleton size="sm" />

                <div
                  className={cn(
                    "w-3/4 max-w-64 space-y-2",

                    isOutgoing &&
                      "flex flex-col items-end",
                  )}
                >
                  <Skeleton
                    className={cn(
                      "h-14 w-full rounded-2xl",

                      isOutgoing
                        ? "rounded-br-sm"
                        : "rounded-bl-sm",
                    )}
                  />

                  <Skeleton className="h-2 w-12" />
                </div>
              </div>
            );
          },
        )}
      </div>
    </SkeletonContainer>
  );
}

/* ==========================================
   Default Export
========================================== */

export default Skeleton;