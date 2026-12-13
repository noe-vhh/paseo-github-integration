import { describe, expect, it } from "vitest";
import { MAX_NESTING_DEPTH } from "./html";
import { imageOf, parseMarkdown, TABLE_SEPARATOR, type Block } from "./markdown-parse";

/** How many "quote" blocks are nested inside one another, walking down `blocks`. */
function quoteNestingDepth(blocks: Block[]): number {
  let deepest = 0;
  for (const block of blocks) {
    if (block.kind !== "quote") continue;
    deepest = Math.max(deepest, 1 + quoteNestingDepth(block.blocks));
  }
  return deepest;
}

describe("parseMarkdown", () => {
  it("returns rather than overflowing the stack on thousands of nested quote levels", () => {
    // Nothing sanitises a comment body before it reaches the renderer: a
    // single line of ~5,000 `>` characters used to recurse `parseBlocks`
    // once per level, deep enough to blow the JavaScript stack during React
    // render with no error boundary to catch it.
    const source = `${">".repeat(5000)} a comment nobody sanitised`;
    const blocks = parseMarkdown(source);
    expect(quoteNestingDepth(blocks)).toBeLessThanOrEqual(MAX_NESTING_DEPTH);
  });
});

describe("TABLE_SEPARATOR", () => {
  it("rejects a long whitespace-only line in well under a second", () => {
    // `^\s*\|?\s*` used to let two adjacent `\s*` groups fight over the same
    // whitespace whenever the optional `|` between them was absent, which is
    // quadratic to reject. A generous bound keeps this from being flaky on a
    // slow CI machine while still catching a reintroduced O(n²) regex, which
    // would take seconds rather than milliseconds here.
    const line = " ".repeat(65536);
    const start = performance.now();
    const matched = TABLE_SEPARATOR.test(line);
    const elapsed = performance.now() - start;
    expect(matched).toBe(false);
    expect(elapsed).toBeLessThan(500);
  });
});

describe("parseMarkdown output", () => {
  const cases: [string, string, Block[]][] = [
    ["a heading, then a paragraph", "# Title\n\ntext", [
      { kind: "heading", level: 1, text: "Title" },
      { kind: "paragraph", text: "text" },
    ]],
    ["a bullet list with a nested item", "- a\n  - nested\n- b", [
      { kind: "list", items: [
        { marker: "•", depth: 0, text: "a" },
        { marker: "•", depth: 1, text: "nested" },
        { marker: "•", depth: 0, text: "b" },
      ] },
    ]],
    ["a numbered list keeps its own numbers", "1. x\n2. y", [
      { kind: "list", items: [
        { marker: "1.", depth: 0, text: "x" },
        { marker: "2.", depth: 0, text: "y" },
      ] },
    ]],
    ["task list items become check marks", "- [x] done\n- [ ] todo", [
      { kind: "list", items: [
        { marker: "☑", depth: 0, text: "done" },
        { marker: "☐", depth: 0, text: "todo" },
      ] },
    ]],
    ["a fenced code block drops the fence and the language", "```ts\nconst a = 1;\n```", [
      { kind: "code", text: "const a = 1;" },
    ]],
    ["consecutive quote lines are one quoted paragraph", "> quoted\n> more", [
      { kind: "quote", blocks: [{ kind: "paragraph", text: "quoted\nmore" }] },
    ]],
    ["a pipe table splits header and rows", "| a | b |\n|---|---|\n| 1 | 2 |", [
      { kind: "table", header: ["a", "b"], rows: [["1", "2"]] },
    ]],
    ["a horizontal rule between paragraphs", "a\n\n---\n\nb", [
      { kind: "paragraph", text: "a" },
      { kind: "rule" },
      { kind: "paragraph", text: "b" },
    ]],
    ["an open details block with its summary", "<details open>\n<summary>More</summary>\n\nbody\n\n</details>", [
      { kind: "details", summary: "More", open: true, blocks: [{ kind: "paragraph", text: "body" }] },
    ]],
    ["a link reference definition is hidden, as GitHub hides it", "[//]: # (hidden)\n\nvisible", [
      { kind: "paragraph", text: "visible" },
    ]],
    ["an <img> tag on its own line is an image block", '<img width="10" alt="pic" src="https://x.io/a.png">', [
      { kind: "image", alt: "pic", url: "https://x.io/a.png" },
    ]],
  ];

  it.each(cases)("%s", (_name, source, expected) => {
    expect(parseMarkdown(source)).toEqual(expected);
  });

  it("returns no blocks for an empty body", () => {
    expect(parseMarkdown("")).toEqual([]);
  });
});

describe("imageOf", () => {
  it("reads a whole-line Markdown image", () => {
    expect(imageOf("![shot](https://github.com/user-attachments/assets/1)")).toEqual({
      alt: "shot",
      url: "https://github.com/user-attachments/assets/1",
    });
  });

  it("is null for text, and for an image inside a sentence", () => {
    expect(imageOf("not an image")).toBeNull();
    expect(imageOf("see ![shot](https://x.io/a.png) here")).toBeNull();
  });
});
