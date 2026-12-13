import { describe, expect, it } from "vitest";
import { decodeEntities, htmlToMarkdown } from "./html";

describe("htmlToMarkdown", () => {
  it("handles a 65 KB unterminated backtick run in well under a second", () => {
    // The old token regex, `(`+)[^`\n]*?\1|<...`, matched a code span with a
    // backreference after a greedy quantifier: quadratic on a long run of
    // backticks with no closing run, because the engine retries every
    // possible length of the opening run at every position before giving up.
    // Wrapping it in a real tag keeps `htmlToMarkdown`'s early-exit guard
    // (source has no `<letter`) from skipping the conversion entirely, so
    // this actually exercises the tokenizer the fix rewrote.
    const html = `<div>${"`".repeat(65536)}</div>`;
    const start = performance.now();
    const result = htmlToMarkdown(html);
    const elapsed = performance.now() - start;
    expect(result).toContain("`");
    expect(elapsed).toBeLessThan(500);
  });
});

describe("htmlToMarkdown output", () => {
  const cases: [string, string, string][] = [
    ["bold and a link inside a paragraph", '<p>Hello <b>bold</b> and <a href="https://x.io">link</a></p>', "\n\nHello **bold** and [link](https://x.io)\n\n"],
    ["an unordered list", "<ul><li>one</li><li>two</li></ul>", "- one\n- two\n"],
    ["an image, alt text kept", '<img src="https://x.io/a.png" alt="pic">', "![pic](https://x.io/a.png)"],
    ["a code block, with its entities decoded", "<pre><code>a &lt; b</code></pre>", "\n```\na < b\n```\n"],
    ["a line break inside a paragraph", "<p>a<br>b</p>", "\n\na\nb\n\n"],
    ["details with a summary, for the Markdown parser to pick up", "<details><summary>More</summary>body text</details>", "\n<details>\n\n<summary>More</summary>\nbody text\n</details>\n"],
  ];

  it.each(cases)("%s", (_name, html, expected) => {
    expect(htmlToMarkdown(html)).toBe(expected);
  });

  it("returns text with no tags untouched", () => {
    expect(htmlToMarkdown("no tags here")).toBe("no tags here");
  });
});

describe("decodeEntities", () => {
  it("decodes the named and numeric entities a comment body carries", () => {
    expect(decodeEntities("a &amp; b &lt;c&gt; &quot;q&quot; &#39;s&#39;")).toBe("a & b <c> \"q\" 's'");
    expect(decodeEntities("&#x1F600;")).toBe("😀");
  });

  it("leaves a code point outside Unicode as the text it was, rather than throwing", () => {
    expect(decodeEntities("&#9999999999;")).toBe("&#9999999999;");
  });

  it("decodes once: an escaped entity stays an entity", () => {
    expect(decodeEntities("&amp;lt;")).toBe("&lt;");
  });
});
