
import { clsx } from "clsx";

import type { ClassValue } from "clsx";

import { twMerge } from "tailwind-merge";

/* ==========================================
   Class Name Utility

   Combines conditional class names and
   resolves conflicting Tailwind CSS classes.
========================================== */

export function cn(
  ...inputs: ClassValue[]
): string {
  return twMerge(clsx(inputs));
}

/* ==========================================
   Default Export
========================================== */

export default cn;