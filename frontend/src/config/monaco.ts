
import * as monaco from "monaco-editor/editor/editor.api.js";

import { loader } from "@monaco-editor/react";

import "monaco-editor/languages/definitions/javascript/register.js";
import "monaco-editor/languages/definitions/python/register.js";
import "monaco-editor/languages/features/typescript/register.js";

import "monaco-editor/editor/contrib/bracketMatching/browser/bracketMatching.js";
import "monaco-editor/editor/contrib/clipboard/browser/clipboard.js";
import "monaco-editor/editor/contrib/contextmenu/browser/contextmenu.js";
import "monaco-editor/editor/contrib/folding/browser/folding.js";
import "monaco-editor/editor/contrib/format/browser/formatActions.js";
import "monaco-editor/editor/contrib/hover/browser/hoverContribution.js";
import "monaco-editor/editor/contrib/indentation/browser/indentation.js";
import "monaco-editor/editor/contrib/parameterHints/browser/parameterHints.js";
import "monaco-editor/editor/contrib/suggest/browser/suggestController.js";
import "monaco-editor/editor/contrib/tokenization/browser/tokenization.js";
import "monaco-editor/editor/contrib/wordOperations/browser/wordOperations.js";
import "monaco-editor/editor/contrib/snippet/browser/snippetController2.js";
import "monaco-editor/features/find/register.js";
import "monaco-editor/editor/contrib/find/browser/findController.js";
import "monaco-editor/editor/browser/coreCommands.js";
import "monaco-editor/editor/contrib/caretOperations/browser/caretOperations.js";

import EditorWorker from "monaco-editor/editor/editor.worker.js?worker";

import TypeScriptWorker from "monaco-editor/language/typescript/ts.worker.js?worker";

/* ==========================================
   Monaco Editor Environment
========================================== */

interface MonacoWorkerEnvironment {
  getWorker(
    moduleId: string,
    label: string,
  ): Worker;
}

type MonacoGlobalScope = typeof globalThis & {
  MonacoEnvironment?: MonacoWorkerEnvironment;
};

/* ==========================================
   Configuration State
========================================== */

let isConfigured = false;

/* ==========================================
   Configure Monaco Web Workers
========================================== */

export function configureMonaco(): void {
  if (isConfigured) {
    return;
  }

  const scope =
    globalThis as MonacoGlobalScope;

  scope.MonacoEnvironment = {
    getWorker(
      _moduleId: string,
      label: string,
    ): Worker {
      switch (label) {
        case "typescript":
        case "javascript":
          return new TypeScriptWorker();

        default:
          return new EditorWorker();
      }
    },
  };

  /* ========================================
     Use Locally Installed Monaco
  ======================================== */

  loader.config({
    monaco,
  });

  isConfigured = true;
}

/* ==========================================
   Configuration Status
========================================== */

export function isMonacoConfigured(): boolean {
  return isConfigured;
}

/* ==========================================
   Monaco Editor Themes
========================================== */

export const MONACO_THEMES = Object.freeze({
  LIGHT: "mentor-student-light",

  DARK: "mentor-student-dark",
} as const);

/* ==========================================
   Register Custom Editor Themes
========================================== */

export function registerMonacoThemes(): void {
  monaco.editor.defineTheme(
    MONACO_THEMES.LIGHT,
    {
      base: "vs",

      inherit: true,

      rules: [],

      colors: {
        "editor.background": "#FFFFFF",

        "editor.foreground": "#1F2937",

        "editorLineNumber.foreground":
          "#9CA3AF",

        "editorLineNumber.activeForeground":
          "#374151",

        "editorCursor.foreground":
          "#6366F1",

        "editor.selectionBackground":
          "#6366F130",

        "editor.inactiveSelectionBackground":
          "#6366F115",

        "editor.lineHighlightBackground":
          "#F8FAFC",

        "editorIndentGuide.background1":
          "#E5E7EB",

        "editorIndentGuide.activeBackground1":
          "#CBD5E1",

        "editorWhitespace.foreground":
          "#D1D5DB",

        "editorGutter.background":
          "#FFFFFF",

        "editorWidget.background":
          "#FFFFFF",

        "editorWidget.border":
          "#E5E7EB",

        "editorSuggestWidget.background":
          "#FFFFFF",

        "editorSuggestWidget.border":
          "#E5E7EB",

        "editorSuggestWidget.selectedBackground":
          "#EEF2FF",

        "scrollbarSlider.background":
          "#94A3B840",

        "scrollbarSlider.hoverBackground":
          "#94A3B870",

        "scrollbarSlider.activeBackground":
          "#94A3B890",
      },
    },
  );

  monaco.editor.defineTheme(
    MONACO_THEMES.DARK,
    {
      base: "vs-dark",

      inherit: true,

      rules: [],

      colors: {
        "editor.background": "#18181B",

        "editor.foreground": "#E4E4E7",

        "editorLineNumber.foreground":
          "#52525B",

        "editorLineNumber.activeForeground":
          "#D4D4D8",

        "editorCursor.foreground":
          "#A78BFA",

        "editor.selectionBackground":
          "#8B5CF640",

        "editor.inactiveSelectionBackground":
          "#8B5CF620",

        "editor.lineHighlightBackground":
          "#FFFFFF05",

        "editorIndentGuide.background1":
          "#27272A",

        "editorIndentGuide.activeBackground1":
          "#52525B",

        "editorWhitespace.foreground":
          "#3F3F46",

        "editorGutter.background":
          "#18181B",

        "editorWidget.background":
          "#27272A",

        "editorWidget.border":
          "#3F3F46",

        "editorSuggestWidget.background":
          "#27272A",

        "editorSuggestWidget.border":
          "#3F3F46",

        "editorSuggestWidget.selectedBackground":
          "#8B5CF630",

        "scrollbarSlider.background":
          "#71717A30",

        "scrollbarSlider.hoverBackground":
          "#71717A60",

        "scrollbarSlider.activeBackground":
          "#71717A90",
      },
    },
  );
}

/* ==========================================
   Default Editor Options
========================================== */

export const DEFAULT_MONACO_OPTIONS:
  monaco.editor.IStandaloneEditorConstructionOptions =
  {
    automaticLayout: true,

    fontFamily:
      '"SF Mono", "JetBrains Mono", ' +
      '"Fira Code", Consolas, monospace',

    fontSize: 14,

    fontWeight: "400",

    fontLigatures: true,

    lineHeight: 24,

    tabSize: 4,

    insertSpaces: true,

    detectIndentation: false,

    lineNumbers: "on",

    lineNumbersMinChars: 3,

    glyphMargin: false,

    folding: true,

    foldingHighlight: true,

    showFoldingControls: "mouseover",

    minimap: {
      enabled: false,
    },

    scrollbar: {
      vertical: "auto",

      horizontal: "auto",

      verticalScrollbarSize: 8,

      horizontalScrollbarSize: 8,

      useShadows: false,
    },

    padding: {
      top: 16,

      bottom: 16,
    },

    scrollBeyondLastLine: false,

    smoothScrolling: true,

    cursorBlinking: "smooth",

    cursorSmoothCaretAnimation: "on",

    cursorStyle: "line",

    cursorWidth: 2,

    renderLineHighlight: "line",

    renderWhitespace: "selection",

    roundedSelection: true,

    wordWrap: "off",

    wrappingIndent: "same",

    bracketPairColorization: {
      enabled: true,
    },

    guides: {
      indentation: true,

      highlightActiveIndentation: true,

      bracketPairs: true,
    },

    autoClosingBrackets: "languageDefined",

    autoClosingQuotes: "languageDefined",

    autoSurround: "languageDefined",

    formatOnPaste: false,

    formatOnType: false,

    quickSuggestions: true,

    suggestOnTriggerCharacters: true,

    acceptSuggestionOnEnter: "on",

    snippetSuggestions: "inline",

    parameterHints: {
      enabled: true,
    },

    /* ========================================
       Monaco 0.58.0 Compatible Hover Options
    ======================================== */

    hover: {
      enabled: "on",

      delay: 300,
    },

    contextmenu: true,

    mouseWheelZoom: true,

    links: false,

    dragAndDrop: false,

    stickyScroll: {
      enabled: false,
    },

    overviewRulerLanes: 0,

    overviewRulerBorder: false,

    renderValidationDecorations: "on",

    readOnly: true,

    domReadOnly: true,

    accessibilitySupport: "auto",

    ariaLabel: "Collaborative code editor",
  };

/* ==========================================
   Initialize Monaco
========================================== */

export function initializeMonaco(): void {
  configureMonaco();

  registerMonacoThemes();
}

/* ==========================================
   Exports
========================================== */

export { monaco };

export default initializeMonaco;
