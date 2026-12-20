import {
  EDITOR_LANGUAGE_CONFIG,
  type EditorLanguage,
} from "../types/collaboration";

/* ==========================================
   Download Options
========================================== */

export interface EditorDownloadOptions {
  fileName: string;
  language: EditorLanguage;
  content: string;
}

/* ==========================================
   Safe Source File Name
========================================== */

export function sanitizeEditorFileName(
  fileName: string,
  language: EditorLanguage,
): string {
  const config = EDITOR_LANGUAGE_CONFIG[language];

  if (!config) {
    throw new Error("Unsupported programming language.");
  }

  const baseName = fileName.split(/[\\/]/).pop() ?? "";
  let stem = baseName
    .normalize("NFKC")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/\.[^.]*$/, "")
    .replace(/^[.]+|[.]+$/g, "")
    .slice(0, 100);

  if (!stem || !/[a-zA-Z0-9]/.test(stem)) {
    return config.fileName;
  }

  // Avoid Windows reserved device names.
  if (/^(CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9])(?:\.|$)/i.test(stem)) {
    stem = `_${stem}`;
  }

  return `${stem}${config.extension}`;
}

/* ==========================================
   Browser Source Code Download
========================================== */

export function downloadEditorSource({
  fileName,
  language,
  content,
}: EditorDownloadOptions): void {
  if (typeof content !== "string") {
    throw new Error("Invalid source code content.");
  }

  if (typeof document === "undefined" || !document.body) {
    throw new Error("File download requires a browser environment.");
  }

  const safeFileName = sanitizeEditorFileName(fileName, language);
  const blob = new Blob([content], {
    type: "text/plain;charset=utf-8",
  });

  const anchor = document.createElement("a");
  const objectUrl = URL.createObjectURL(blob);

  try {
    anchor.href = objectUrl;
    anchor.download = safeFileName;
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
  } finally {
    anchor.remove();

    // Allow the browser time to start reading the Blob.
    setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000);
  }
}
