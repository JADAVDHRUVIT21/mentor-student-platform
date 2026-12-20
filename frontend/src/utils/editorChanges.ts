
import {
  validateSourceCode,
} from "./collaborationBinary";

/* ==========================================
   Editor Change Types
========================================== */

export interface EditorTextChange {
  rangeOffset: number;

  rangeLength: number;

  text: string;
}

export interface PreparedEditorChanges {
  content: string;

  changes: EditorTextChange[];

  hasChanges: boolean;
}

/* ==========================================
   Validate Editor Change Range
========================================== */

function validateChange(
  change: EditorTextChange,

  contentLength: number,
): void {
  if (
    !Number.isSafeInteger(
      change.rangeOffset,
    ) ||
    change.rangeOffset < 0 ||
    change.rangeOffset > contentLength
  ) {
    throw new Error(
      "Invalid editor change offset.",
    );
  }

  if (
    !Number.isSafeInteger(
      change.rangeLength,
    ) ||
    change.rangeLength < 0 ||
    change.rangeLength >
      contentLength - change.rangeOffset
  ) {
    throw new Error(
      "Invalid editor change length.",
    );
  }

  if (typeof change.text !== "string") {
    throw new Error(
      "Invalid editor change text.",
    );
  }
}

/* ==========================================
   Prepare Editor Changes

   Monaco change offsets refer to the
   original document.

   Apply changes from right to left so
   earlier offsets remain unchanged.
========================================== */

export function prepareEditorChanges(
  currentContent: string,

  changes: readonly EditorTextChange[],
): PreparedEditorChanges {
  validateSourceCode(currentContent);

  if (!Array.isArray(changes)) {
    throw new Error(
      "Invalid editor changes.",
    );
  }

  if (changes.length === 0) {
    return {
      content: currentContent,

      changes: [],

      hasChanges: false,
    };
  }

  /* ========================================
     Validate and Clone Changes
  ======================================== */

  const orderedChanges = changes.map(
    (change) => {
      validateChange(
        change,

        currentContent.length,
      );

      return {
        rangeOffset: change.rangeOffset,

        rangeLength: change.rangeLength,

        text: change.text,
      };
    },
  );

  /* ========================================
     Sort Changes in Descending Order
  ======================================== */

  orderedChanges.sort(
    (first, second) =>
      second.rangeOffset -
      first.rangeOffset,
  );

  /* ========================================
     Reject Overlapping Changes
  ======================================== */

  let previousOffset: number | null =
    null;

  for (const change of orderedChanges) {
    const end =
      change.rangeOffset +
      change.rangeLength;

    if (
      previousOffset !== null &&
      (
        end > previousOffset ||
        change.rangeOffset ===
          previousOffset
      )
    ) {
      throw new Error(
        "Overlapping editor changes are not supported.",
      );
    }

    previousOffset =
      change.rangeOffset;
  }

  /* ========================================
     Calculate Resulting Document
  ======================================== */

  let nextContent = currentContent;

  for (const change of orderedChanges) {
    const start = change.rangeOffset;

    const end =
      start + change.rangeLength;

    nextContent =
      nextContent.slice(0, start) +
      change.text +
      nextContent.slice(end);
  }

  /* ========================================
     Validate Before Yjs Mutation
  ======================================== */

  validateSourceCode(nextContent);

  /* ========================================
     Return Prepared Changes
  ======================================== */

  return {
    content: nextContent,

    changes: orderedChanges,

    hasChanges:
      nextContent !== currentContent,
  };
}

/* ==========================================
   Default Export
========================================== */

export default prepareEditorChanges;
