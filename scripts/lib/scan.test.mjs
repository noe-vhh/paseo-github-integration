import { describe, expect, it } from "vitest";
import {
  CATEGORY,
  classify,
  findMatchingBracket,
  isBlankOrCommentLine,
  lineOf,
  skipToArrowBrace,
  skipToBodyBrace,
} from "./scan.mjs";

const { CODE: X, OPAQUE: O, COMMENT: C } = CATEGORY;

// The mask has one letter per character of the source, so a test can show the
// source and the expected answer one above the other.
const maskOf = (source) => classify(source);

describe("classify", () => {
  it("returns one category per character", () => {
    const source = 'const a = "x"; // hi\n';
    expect(maskOf(source)).toHaveLength(source.length);
  });

  it("marks plain code as code", () => {
    expect(maskOf("a = 1;")).toBe(X.repeat(6));
  });

  it("marks a line comment up to and including its newline", () => {
    expect(maskOf("a // b\nc")).toBe(X + X + C.repeat(5) + X);
  });

  it("marks a block comment including both delimiters", () => {
    expect(maskOf("a/*b*/c")).toBe(X + C.repeat(5) + X);
  });

  it("marks an unterminated block comment to the end of the file", () => {
    expect(maskOf("a/*b")).toBe(X + C.repeat(3));
  });

  it("marks a string, its quotes included, as opaque", () => {
    expect(maskOf(`a"b{"c`)).toBe(X + O.repeat(4) + X);
    expect(maskOf(`a'b}'c`)).toBe(X + O.repeat(4) + X);
  });

  it("keeps a backslash escape inside a string, so an escaped quote does not close it", () => {
    expect(maskOf(String.raw`"a\"b"c`)).toBe(O.repeat(6) + X);
  });

  it("does not treat // inside a string as a comment", () => {
    expect(maskOf(`"//"x`)).toBe(O.repeat(4) + X);
  });

  it("marks template text opaque", () => {
    expect(maskOf("`ab`x")).toBe(O.repeat(4) + X);
  });

  it("makes a template interpolation code again, with its two delimiters as code", () => {
    // ` a $ { b } c `
    expect(maskOf("`a${b}c`")).toBe(O + O + X + X + X + X + O + O);
  });

  it("handles a template inside an interpolation inside a template", () => {
    const source = "`a${`b${c}`}d`";
    const mask = maskOf(source);
    expect(mask[source.indexOf("c")]).toBe(X);
    expect(mask[source.indexOf("b")]).toBe(O);
    expect(mask[source.indexOf("d")]).toBe(O);
    expect(mask.at(-1)).toBe(O);
  });

  it("keeps a brace inside an interpolation's own object literal from ending the interpolation", () => {
    const source = "`${ {a:1}.a }x`";
    const mask = maskOf(source);
    expect(mask[source.indexOf("x")]).toBe(O);
    expect(mask[source.indexOf("a")]).toBe(X);
  });

  it("keeps an escaped backtick inside a template", () => {
    expect(maskOf("`a\\`b`c")).toBe(O.repeat(6) + X);
  });

  it("reads a regex literal as opaque, flags included", () => {
    expect(maskOf("x = /a{/gi;")).toBe(X.repeat(4) + O.repeat(6) + X);
  });

  it("does not end a regex at a slash inside a character class", () => {
    expect(maskOf("x = /[/]/;")).toBe(X.repeat(4) + O.repeat(5) + X);
  });

  it("does not end a regex at an escaped slash", () => {
    expect(maskOf(String.raw`x = /a\/b/;`)).toBe(X.repeat(4) + O.repeat(6) + X);
  });

  it("stops an unterminated regex at the end of its line", () => {
    const mask = maskOf("x = /a\ny");
    expect(mask.at(-1)).toBe(X);
  });

  it("reads a slash after an identifier as division", () => {
    expect(maskOf("a / b")).toBe(X.repeat(5));
  });

  it("reads a slash after a closing paren or bracket as division", () => {
    expect(maskOf("(a) / b")).toBe(X.repeat(7));
    expect(maskOf("a[0] / b")).toBe(X.repeat(8));
  });

  it("reads a slash after `return` as the start of a regex", () => {
    const mask = maskOf("return /a/;");
    expect(mask.slice(7, 10)).toBe(O.repeat(3));
  });

  it("reads a slash after an operator as the start of a regex", () => {
    const mask = maskOf("a = /x/;");
    expect(mask.slice(4, 7)).toBe(O.repeat(3));
  });

  it("reads a slash after a closing brace as the start of a regex", () => {
    const mask = maskOf("{}\n/x/;");
    expect(mask.slice(3, 6)).toBe(O.repeat(3));
  });

  it("reads a slash at the start of the file as the start of a regex", () => {
    expect(maskOf("/x/")).toBe(O.repeat(3));
  });

  it("gives the same answer on a source that mixes everything", () => {
    const source = [
      "// header",
      'import a from "./b"; /* c */',
      "const t = `x${ {k: /r}/.source}.k }y`;",
      "const d = a / 2 / 3;",
    ].join("\n");
    // A snapshot of the whole mask: any change to how a character is
    // classified shows here, wherever it happens.
    expect(maskOf(source)).toMatchInlineSnapshot(`"CCCCCCCCCCXXXXXXXXXXXXXXOOOOOXXCCCCCCCXXXXXXXXXXXOOXXXXXXXOOOOXXXXXXXXXXXXOOXXXXXXXXXXXXXXXXXXOOOO"`);
  });
});

describe("isBlankOrCommentLine", () => {
  it("is true for a blank line and a comment-only line", () => {
    expect(isBlankOrCommentLine("   ", "XXX")).toBe(true);
    expect(isBlankOrCommentLine("  // a", `XX${C.repeat(4)}`)).toBe(true);
  });

  it("is false when any non-space character is code or opaque", () => {
    expect(isBlankOrCommentLine("a // b", `X${X}${C.repeat(4)}`)).toBe(false);
    expect(isBlankOrCommentLine('"a"', O.repeat(3))).toBe(false);
  });
});

describe("findMatchingBracket", () => {
  const find = (source, open) => {
    const at = source.indexOf(open);
    return findMatchingBracket(source, maskOf(source), at, open, open === "{" ? "}" : ")");
  };

  it("finds the partner of a simple pair", () => {
    expect(find("{ a }", "{")).toBe(4);
  });

  it("skips nested pairs", () => {
    expect(find("{ { } { } }", "{")).toBe(10);
  });

  it("ignores brackets inside strings, comments and regexes", () => {
    expect(find('{ "}" /* } */ /}/.x }', "{")).toBe(20);
  });

  it("returns -1 when the bracket never closes", () => {
    expect(find("{ { }", "{")).toBe(-1);
  });
});

describe("skipToBodyBrace", () => {
  const body = (source, from = 0) => skipToBodyBrace(source, maskOf(source), from);

  it("finds the brace right after the parameter list", () => {
    expect(body(" {x}")).toBe(1);
  });

  it("skips a return type, including generics and object types", () => {
    const source = ": Map<string, number> { return 1; }";
    expect(body(source)).toBe(source.indexOf("{"));
    const objectType = ": Array<{ a: 1 }> { return 1; }";
    expect(body(objectType)).toBe(objectType.lastIndexOf("{"));
  });

  it("skips a tuple or call-like type in brackets and parens", () => {
    const source = ": [a, b] { }";
    expect(body(source)).toBe(source.indexOf("{"));
  });

  it("returns -1 when a semicolon comes first", () => {
    expect(body(": number; {}")).toBe(-1);
  });

  it("returns -1 when there is no brace at all", () => {
    expect(body(": number")).toBe(-1);
  });

  it("does not count a `{` or `;` that sits in a string or comment", () => {
    const source = ': "{;" /* { ; */ {x}';
    expect(body(source)).toBe(source.lastIndexOf("{"));
  });
});

describe("skipToArrowBrace", () => {
  const arrow = (source, from = 0) => skipToArrowBrace(source, maskOf(source), from);

  it("finds the brace of an arrow with a block body", () => {
    const source = "(a) => { return a; }";
    expect(arrow(source)).toBe(source.indexOf("{"));
  });

  it("finds it across whitespace and a newline after the arrow", () => {
    const source = "(a) =>\n  {}";
    expect(arrow(source)).toBe(source.indexOf("{"));
  });

  it("returns -1 for an expression body", () => {
    expect(arrow("(a) => a + 1")).toBe(-1);
    expect(arrow("(a) => ({ a })")).toBe(-1);
  });

  it("skips an arrow nested in a parameter default", () => {
    const source = "(a = () => {}, b) => { return b; }";
    expect(arrow(source)).toBe(source.lastIndexOf("{"));
  });

  it("skips an arrow nested in a generic or array", () => {
    const source = "<T = () => {}>(a: T[]) => { }";
    expect(arrow(source)).toBe(source.lastIndexOf("{"));
  });

  it("returns -1 when there is no arrow", () => {
    expect(arrow("function f() { }")).toBe(-1);
  });

  it("ignores an arrow that sits in a string or comment", () => {
    expect(arrow('"=> {" /* => { */')).toBe(-1);
  });
});

describe("lineOf", () => {
  it("counts lines from 1", () => {
    const source = "a\nb\nc";
    expect(lineOf(source, 0)).toBe(1);
    expect(lineOf(source, 2)).toBe(2);
    expect(lineOf(source, 4)).toBe(3);
  });
});
