
import { useState } from "react";

import type {
  HTMLAttributes,
} from "react";

import { UserRound } from "lucide-react";

import { cn } from "../../utils/cn";

/* ==========================================
   Avatar Types
========================================== */

export type AvatarSize =
  | "xs"
  | "sm"
  | "md"
  | "lg"
  | "xl"
  | "2xl";

export type AvatarStatus =
  | "online"
  | "offline"
  | "away"
  | "busy";

export type AvatarShape =
  | "circle"
  | "rounded";

/* ==========================================
   Avatar Properties
========================================== */

export interface AvatarProps
  extends Omit<
    HTMLAttributes<HTMLSpanElement>,
    "children"
  > {
  name?: string | null;

  src?: string | null;

  alt?: string;

  size?: AvatarSize;

  shape?: AvatarShape;

  status?: AvatarStatus;

  showStatus?: boolean;

  bordered?: boolean;

  loading?: "lazy" | "eager";

  imageClassName?: string;

  fallbackClassName?: string;
}

/* ==========================================
   Avatar Size Styles
========================================== */

const SIZE_STYLES: Record<
  AvatarSize,
  string
> = {
  xs: "size-6 text-[10px]",

  sm: "size-8 text-xs",

  md: "size-10 text-sm",

  lg: "size-12 text-base",

  xl: "size-16 text-xl",

  "2xl": "size-20 text-2xl",
};

/* ==========================================
   Fallback Icon Sizes
========================================== */

const ICON_STYLES: Record<
  AvatarSize,
  string
> = {
  xs: "size-3",

  sm: "size-4",

  md: "size-5",

  lg: "size-6",

  xl: "size-8",

  "2xl": "size-10",
};

/* ==========================================
   Presence Indicator Sizes
========================================== */

const STATUS_SIZE_STYLES: Record<
  AvatarSize,
  string
> = {
  xs: "size-2",

  sm: "size-2.5",

  md: "size-3",

  lg: "size-3.5",

  xl: "size-4",

  "2xl": "size-5",
};

/* ==========================================
   Presence Status Configuration
========================================== */

const STATUS_CONFIG = {
  online: {
    label: "Online",
    className: "bg-[#34c759]",
  },

  offline: {
    label: "Offline",
    className: "bg-[#8e8e93]",
  },

  away: {
    label: "Away",
    className: "bg-[#ff9500]",
  },

  busy: {
    label: "Busy",
    className: "bg-[#ff3b30]",
  },
} as const;

/* ==========================================
   Avatar Fallback Colors
========================================== */

const FALLBACK_COLORS = [
  "bg-[#0071e3] text-white",

  "bg-[#7c3aed] text-white",

  "bg-[#0f766e] text-white",

  "bg-[#c2410c] text-white",

  "bg-[#be185d] text-white",

  "bg-[#4338ca] text-white",

  "bg-[#15803d] text-white",

  "bg-[#0369a1] text-white",
] as const;

/* ==========================================
   Get User Initials
========================================== */

export function getAvatarInitials(
  name?: string | null,
): string {
  const normalizedName =
    name?.trim() ?? "";

  if (!normalizedName) {
    return "";
  }

  const parts = normalizedName
    .split(/\s+/u)
    .filter(Boolean);

  const firstPart = parts[0];

  if (!firstPart) {
    return "";
  }

  if (parts.length === 1) {
    return Array.from(firstPart)
      .slice(0, 2)
      .join("")
      .toUpperCase();
  }

  const lastPart =
    parts[parts.length - 1] ?? "";

  const firstInitial =
    Array.from(firstPart)[0] ?? "";

  const lastInitial =
    Array.from(lastPart)[0] ?? "";

  return (
    firstInitial + lastInitial
  ).toUpperCase();
}

/* ==========================================
   Deterministic Fallback Color
========================================== */

function getAvatarColor(
  name?: string | null,
): string {
  const normalizedName =
    name?.trim().toLowerCase() ?? "";

  if (!normalizedName) {
    return "bg-surface-secondary text-muted-foreground";
  }

  let hash = 0;

  for (const character of normalizedName) {
    hash =
      (
        Math.imul(31, hash) +
        (character.codePointAt(0) ?? 0)
      ) | 0;
  }

  const colorIndex =
    (hash >>> 0) % FALLBACK_COLORS.length;

  return (
    FALLBACK_COLORS[colorIndex] ??
    FALLBACK_COLORS[0]
  );
}

/* ==========================================
   Safe Avatar Image URL
========================================== */

function getSafeAvatarUrl(
  src?: string | null,
): string | null {
  const normalizedSrc = src?.trim();

  if (!normalizedSrc) {
    return null;
  }

  try {
    const url = new URL(normalizedSrc);

    const isHttp =
      url.protocol === "http:";

    const isHttps =
      url.protocol === "https:";

    if (!isHttp && !isHttps) {
      return null;
    }

    if (url.username || url.password) {
      return null;
    }

    if (import.meta.env.PROD && !isHttps) {
      return null;
    }

    return url.toString();
  } catch {
    return null;
  }
}

/* ==========================================
   Avatar Image Component
========================================== */

interface AvatarImageProps {
  src: string;

  loading: "lazy" | "eager";

  className?: string;
}

function AvatarImage({
  src,
  loading,
  className,
}: AvatarImageProps) {
  const [hasLoaded, setHasLoaded] =
    useState(false);

  const [hasError, setHasError] =
    useState(false);

  if (hasError) {
    return null;
  }

  return (
    <img
      src={src}
      alt=""
      aria-hidden="true"
      loading={loading}
      decoding="async"
      draggable={false}
      referrerPolicy="no-referrer"
      onLoad={() => {
        setHasLoaded(true);
      }}
      onError={() => {
        setHasError(true);
      }}
      className={cn(
        "absolute inset-0 size-full",
        "object-cover",

        "transition-opacity duration-200",
        "motion-reduce:transition-none",

        hasLoaded
          ? "opacity-100"
          : "opacity-0",

        className,
      )}
    />
  );
}

/* ==========================================
   Avatar Component
========================================== */

export function Avatar({
  name,
  src,
  alt,

  size = "md",
  shape = "circle",

  status,
  showStatus = true,

  bordered = false,
  loading = "lazy",

  className,
  imageClassName,
  fallbackClassName,

  "aria-label": externalLabel,

  ...props
}: AvatarProps) {
  const initials =
    getAvatarInitials(name);

  const fallbackColor =
    getAvatarColor(name);

  const imageUrl =
    getSafeAvatarUrl(src);

  const statusConfig =
    showStatus && status
      ? STATUS_CONFIG[status]
      : undefined;

  const accessibleName =
    alt ?? (name?.trim() || "User avatar");

  const accessibleLabel =
    externalLabel ??
    (
      statusConfig
        ? `${accessibleName}, ${statusConfig.label}`
        : accessibleName
    );

  const shapeClass =
    shape === "circle"
      ? "rounded-full"
      : "rounded-xl";

  return (
    <span
      {...props}
      role="img"
      aria-label={accessibleLabel}
      className={cn(
        "relative inline-flex shrink-0",
        "select-none align-middle",

        SIZE_STYLES[size],

        shapeClass,

        bordered && [
          "ring-2 ring-surface",
          "ring-offset-1",
          "ring-offset-background",
        ],

        className,
      )}
    >
      {/* Avatar Image and Fallback */}

      <span
        aria-hidden="true"
        className={cn(
          "relative flex size-full",
          "items-center justify-center",
          "overflow-hidden",

          "font-semibold leading-none",

          shapeClass,

          fallbackColor,

          fallbackClassName,
        )}
      >
        {/* User Initials */}

        {initials ? (
          <span>
            {initials}
          </span>
        ) : (
          <UserRound
            aria-hidden="true"
            className={ICON_STYLES[size]}
          />
        )}

        {/* Actual Profile Image */}

        {imageUrl && (
          <AvatarImage
            key={imageUrl}
            src={imageUrl}
            loading={loading}
            className={imageClassName}
          />
        )}
      </span>

      {/* Presence Indicator */}

      {statusConfig && (
        <span
          aria-hidden="true"
          className={cn(
            "absolute bottom-0 right-0",
            "z-10 rounded-full",

            "ring-2 ring-surface",

            STATUS_SIZE_STYLES[size],

            statusConfig.className,
          )}
        />
      )}
    </span>
  );
}

/* ==========================================
   Avatar Group Item
========================================== */

export interface AvatarGroupItem {
  id: string;

  name?: string | null;

  src?: string | null;

  status?: AvatarStatus;
}

/* ==========================================
   Avatar Group Properties
========================================== */

export interface AvatarGroupProps
  extends Omit<
    HTMLAttributes<HTMLDivElement>,
    "children"
  > {
  users: readonly AvatarGroupItem[];

  max?: number;

  size?: AvatarSize;

  showStatus?: boolean;
}

/* ==========================================
   Avatar Group Overlap Styles
========================================== */

const GROUP_SPACING_STYLES: Record<
  AvatarSize,
  string
> = {
  xs: "-space-x-1.5",

  sm: "-space-x-2",

  md: "-space-x-2.5",

  lg: "-space-x-3",

  xl: "-space-x-4",

  "2xl": "-space-x-5",
};

/* ==========================================
   Avatar Group Component
========================================== */

export function AvatarGroup({
  users,

  max = 4,

  size = "md",

  showStatus = false,

  className,

  "aria-label": externalLabel,

  ...props
}: AvatarGroupProps) {
  const safeMax =
    Number.isFinite(max)
      ? Math.max(1, Math.floor(max))
      : 4;

  const visibleUsers =
    users.slice(0, safeMax);

  const remainingCount =
    Math.max(
      0,
      users.length - visibleUsers.length,
    );

  if (users.length === 0) {
    return null;
  }

  return (
    <div
      {...props}
      role="group"
      aria-label={
        externalLabel ??
        `${users.length} ${
          users.length === 1
            ? "participant"
            : "participants"
        }`
      }
      className={cn(
        "isolate inline-flex",
        "items-center",

        GROUP_SPACING_STYLES[size],

        className,
      )}
    >
      {/* Visible User Avatars */}

      {visibleUsers.map((user, index) => (
        <Avatar
          key={user.id}
          name={user.name}
          src={user.src}
          status={user.status}
          size={size}
          showStatus={showStatus}
          className="ring-2 ring-surface"
          style={{
            zIndex:
              visibleUsers.length - index,
          }}
        />
      ))}

      {/* Remaining Participants */}

      {remainingCount > 0 && (
        <span
          role="img"
          aria-label={
            `${remainingCount} more participants`
          }
          className={cn(
            "relative z-0 inline-flex",
            "shrink-0 items-center",
            "justify-center rounded-full",

            "bg-surface-secondary",
            "text-muted-foreground",

            "font-semibold tabular-nums",

            "ring-2 ring-surface",

            SIZE_STYLES[size],
          )}
        >
          <span aria-hidden="true">
            +{remainingCount}
          </span>
        </span>
      )}
    </div>
  );
}

/* ==========================================
   Default Export
========================================== */

export default Avatar;