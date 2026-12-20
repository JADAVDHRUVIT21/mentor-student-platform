
import {
  describe,
  expect,
  it,
} from "vitest";

import {
  prepareEditorChanges,
} from "./editorChanges";

import {
  COLLABORATION_CONFIG,
} from "../types/collaboration";

/* ==========================================
   Editor Change Validation Tests
========================================== */

describe("prepareEditorChanges", () => {
  it("handles an empty change list", () => {
    const result = prepareEditorChanges(
      "hello",
      [],
    );

    expect(result.content).toBe("hello");

    expect(result.changes).toEqual([]);

    expect(result.hasChanges).toBe(false);
  });

  it("inserts text into an empty document", () => {
    const result = prepareEditorChanges(
      "",
      [
        {
          rangeOffset: 0,
          rangeLength: 0,
          text: "hello",
        },
      ],
    );

    expect(result.content).toBe("hello");

    expect(result.hasChanges).toBe(true);
  });

  it("inserts text at the beginning", () => {
    const result = prepareEditorChanges(
      "world",
      [
        {
          rangeOffset: 0,
          rangeLength: 0,
          text: "hello ",
        },
      ],
    );

    expect(result.content).toBe(
      "hello world",
    );
  });

  it("inserts text at the end", () => {
    const result = prepareEditorChanges(
      "hello",
      [
        {
          rangeOffset: 5,
          rangeLength: 0,
          text: " world",
        },
      ],
    );

    expect(result.content).toBe(
      "hello world",
    );
  });

  it("deletes text", () => {
    const result = prepareEditorChanges(
      "hello world",
      [
        {
          rangeOffset: 5,
          rangeLength: 6,
          text: "",
        },
      ],
    );

    expect(result.content).toBe("hello");
  });

  it("replaces text", () => {
    const result = prepareEditorChanges(
      "hello student",
      [
        {
          rangeOffset: 6,
          rangeLength: 7,
          text: "mentor",
        },
      ],
    );

    expect(result.content).toBe(
      "hello mentor",
    );
  });

  it("deletes the entire document", () => {
    const result = prepareEditorChanges(
      "hello",
      [
        {
          rangeOffset: 0,
          rangeLength: 5,
          text: "",
        },
      ],
    );

    expect(result.content).toBe("");
  });

  it("applies multiple changes from right to left", () => {
    const result = prepareEditorChanges(
      "abcdef",
      [
        {
          rangeOffset: 1,
          rangeLength: 1,
          text: "XX",
        },
        {
          rangeOffset: 4,
          rangeLength: 1,
          text: "YY",
        },
      ],
    );

    expect(result.content).toBe(
      "aXXcdYYf",
    );

    expect(
      result.changes[0]?.rangeOffset,
    ).toBe(4);
  });

  it("supports adjacent replacement ranges", () => {
    const result = prepareEditorChanges(
      "abcd",
      [
        {
          rangeOffset: 0,
          rangeLength: 2,
          text: "AB",
        },
        {
          rangeOffset: 2,
          rangeLength: 2,
          text: "CD",
        },
      ],
    );

    expect(result.content).toBe("ABCD");
  });

  it("does not mutate the input changes", () => {
    const changes = [
      {
        rangeOffset: 0,
        rangeLength: 1,
        text: "A",
      },
      {
        rangeOffset: 2,
        rangeLength: 1,
        text: "C",
      },
    ];

    prepareEditorChanges(
      "abc",
      changes,
    );

    expect(changes[0]?.rangeOffset).toBe(0);

    expect(changes[1]?.rangeOffset).toBe(2);
  });

  it("detects unchanged content", () => {
    const result = prepareEditorChanges(
      "hello",
      [
        {
          rangeOffset: 0,
          rangeLength: 5,
          text: "hello",
        },
      ],
    );

    expect(result.hasChanges).toBe(false);
  });

  it("rejects negative offsets", () => {
    expect(() =>
      prepareEditorChanges("hello", [
        {
          rangeOffset: -1,
          rangeLength: 0,
          text: "x",
        },
      ]),
    ).toThrow();
  });

  it("rejects fractional offsets", () => {
    expect(() =>
      prepareEditorChanges("hello", [
        {
          rangeOffset: 1.5,
          rangeLength: 0,
          text: "x",
        },
      ]),
    ).toThrow();
  });

  it("rejects offsets beyond the document", () => {
    expect(() =>
      prepareEditorChanges("hello", [
        {
          rangeOffset: 6,
          rangeLength: 0,
          text: "x",
        },
      ]),
    ).toThrow();
  });

  it("rejects negative lengths", () => {
    expect(() =>
      prepareEditorChanges("hello", [
        {
          rangeOffset: 0,
          rangeLength: -1,
          text: "",
        },
      ]),
    ).toThrow();
  });

  it("rejects deletion beyond the document", () => {
    expect(() =>
      prepareEditorChanges("hello", [
        {
          rangeOffset: 3,
          rangeLength: 5,
          text: "",
        },
      ]),
    ).toThrow();
  });

  it("rejects overlapping changes", () => {
    expect(() =>
      prepareEditorChanges("abcdef", [
        {
          rangeOffset: 1,
          rangeLength: 3,
          text: "X",
        },
        {
          rangeOffset: 2,
          rangeLength: 2,
          text: "Y",
        },
      ]),
    ).toThrow(
      "Overlapping editor changes",
    );
  });

  it("rejects ambiguous duplicate offsets", () => {
    expect(() =>
      prepareEditorChanges("abc", [
        {
          rangeOffset: 1,
          rangeLength: 0,
          text: "X",
        },
        {
          rangeOffset: 1,
          rangeLength: 0,
          text: "Y",
        },
      ]),
    ).toThrow();
  });

  it("supports Unicode UTF-16 offsets", () => {
    const result = prepareEditorChanges(
      "A😀B",
      [
        {
          rangeOffset: 1,
          rangeLength: 2,
          text: "🌟",
        },
      ],
    );

    expect(result.content).toBe("A🌟B");
  });

  it("rejects invalid surrogate boundaries", () => {
    expect(() =>
      prepareEditorChanges("A😀B", [
        {
          rangeOffset: 1,
          rangeLength: 1,
          text: "",
        },
      ]),
    ).toThrow();
  });

  it("rejects null characters", () => {
    expect(() =>
      prepareEditorChanges("hello", [
        {
          rangeOffset: 5,
          rangeLength: 0,
          text: "\0",
        },
      ]),
    ).toThrow();
  });

  it("supports multiline changes", () => {
    const result = prepareEditorChanges(
      "print('hello')",
      [
        {
          rangeOffset: 0,
          rangeLength: 0,
          text: "# Python\n",
        },
      ],
    );

    expect(result.content).toBe(
      "# Python\nprint('hello')",
    );
  });

  it("rejects excessive character counts", () => {
    expect(() =>
      prepareEditorChanges("", [
        {
          rangeOffset: 0,
          rangeLength: 0,
          text: "a".repeat(
            COLLABORATION_CONFIG
              .MAX_DOCUMENT_CHARACTERS + 1,
          ),
        },
      ]),
    ).toThrow();
  });

  it("rejects excessive line counts", () => {
    expect(() =>
      prepareEditorChanges("", [
        {
          rangeOffset: 0,
          rangeLength: 0,
          text: "\n".repeat(
            COLLABORATION_CONFIG
              .MAX_DOCUMENT_LINES,
          ),
        },
      ]),
    ).toThrow();
  });

  it("rejects excessive UTF-8 byte counts", () => {
    const content = "😀".repeat(
      Math.floor(
        COLLABORATION_CONFIG
          .MAX_DOCUMENT_BYTES / 4,
      ) + 1,
    );

    expect(() =>
      prepareEditorChanges("", [
        {
          rangeOffset: 0,
          rangeLength: 0,
          text: content,
        },
      ]),
    ).toThrow();
  });
});
