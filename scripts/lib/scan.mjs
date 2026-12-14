// A hand-rolled TypeScript/TSX tokenizer shared by this repository's own lint
// checks (see ../check-*.mjs). It is deliberately not a real parser: the four
// project rules it backs only need two facts about a source file — which
// characters are inside a comment versus real code, and where a `{` block
// that starts at a given index actually ends — so a full AST is weight these
// checks do not need. Everything below exists to answer those two questions
// correctly in the presence of strings, template literals with `${}`
// interpolation, and regex literals (all of which can contain `{`, `}`, `/`
// or `//` that must not be mistaken for real code or the start of a comment).
//
// Known limitation: JSX text nodes (the text between `>` and `<` in TSX) are
// classified as ordinary code, not as opaque text, because this tokenizer
// has no notion of JSX at all. A literal unescaped `}` in JSX text would
// therefore be miscounted as closing a brace. In practice this codebase's
// JSX text is prose, not stray punctuation, so the risk is theoretical; a
// real parser would remove it, at the cost of the dependency this repo does
// not want for four rules.

import { readdirSync } from "node:fs";
import { join, extname } from "node:path";

const SKIP_DIRS = new Set(["node_modules", ".git", "result", "dist", "build"]);

/** Recursively lists files under `roots` whose extension is in `extensions`. */
export function listSourceFiles(roots, extensions) {
  const out = [];
  const stack = [...roots];
  while (stack.length > 0) {
    const dir = stack.pop();
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      continue; // the directory does not exist yet (e.g. a sibling hasn't created it)
    }
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      if (SKIP_DIRS.has(entry.name)) continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (extensions.includes(extname(entry.name))) {
        out.push(full);
      }
    }
  }
  return out.sort((a, b) => a.localeCompare(b));
}

export const CATEGORY = { CODE: "X", OPAQUE: "O", COMMENT: "C" };

// A `/` right after one of these words starts a regex literal, not a
// division: each of them is a keyword that is always followed by an
// expression, never by a value that could itself be divided.
const REGEX_PRECEDING_WORDS = new Set([
  "return", "typeof", "instanceof", "in", "of", "new", "delete", "void",
  "yield", "throw", "case", "do", "else", "extends",
]);
// A `/` right after `)` or `]` is division far more often than not (closing
// a call, an index, or a grouped expression that produced a value); every
// other preceding punctuation can only be followed by a value, so `/` there
// starts a regex.
const DIVISION_ONLY_PUNCT = new Set([")", "]"]);

/**
 * Classifies every character of `source` as `COMMENT`, `OPAQUE` (string or
 * template text, or a regex literal — real code, but its `{`/`}` do not
 * participate in brace matching), or `CODE`. A `${}` template interpolation
 * is real code, so the two characters that open and close it are `CODE` and
 * their contents are classified again from scratch.
 */
export function classify(source) {
  const n = source.length;
  const state = {
    source,
    n,
    // Pre-sized on purpose: every index is written exactly once below, never
    // grown or read before being set.
    // oxlint-disable-next-line unicorn/no-new-array
    mask: new Array(n),
    i: 0,
    mode: "code",
    stringQuote: null,
    braceStack: [], // "brace" | "templateExpr", pushed on `{` / `${`
    prevWord: "", // last identifier/keyword seen in code mode
    prevPunct: "", // last non-space punctuation char seen in code mode
  };
  while (state.i < n) SCANNERS[state.mode](state);
  return state.mask.join("");
}

// One scanner per mode. Each looks at the character at `state.i`, marks it,
// moves `state.i` on and may switch `state.mode`. A scanner either moves `i`
// or changes the mode (the unterminated regex does the second), so the loop
// above always makes progress.

/** Marks `index` unless it is past the end, as a trailing backslash would be. */
function mark(state, index, category) {
  if (index < state.n) state.mask[index] = category;
}

function isRegexPosition(state) {
  if (state.prevPunct === "" && state.prevWord === "") return true; // start of file/expression
  if (state.prevWord !== "") return REGEX_PRECEDING_WORDS.has(state.prevWord);
  return !DIVISION_ONLY_PUNCT.has(state.prevPunct);
}

function scanLineComment(state) {
  mark(state, state.i, CATEGORY.COMMENT);
  if (state.source[state.i] === "\n") state.mode = "code";
  state.i++;
}

function scanBlockComment(state) {
  const { source, i } = state;
  mark(state, i, CATEGORY.COMMENT);
  if (source[i] === "*" && source[i + 1] === "/") {
    mark(state, i + 1, CATEGORY.COMMENT);
    state.mode = "code";
    state.i += 2;
    return;
  }
  state.i++;
}

function scanString(state) {
  const { source, i } = state;
  mark(state, i, CATEGORY.OPAQUE);
  if (source[i] === "\\") {
    mark(state, i + 1, CATEGORY.OPAQUE);
    state.i += 2;
    return;
  }
  if (source[i] === state.stringQuote) state.mode = "code";
  state.i++;
}

function scanTemplate(state) {
  const { source, i } = state;
  if (source[i] === "\\") {
    mark(state, i, CATEGORY.OPAQUE);
    mark(state, i + 1, CATEGORY.OPAQUE);
    state.i += 2;
    return;
  }
  if (source[i] === "`") {
    mark(state, i, CATEGORY.OPAQUE);
    state.mode = "code";
    state.i++;
    return;
  }
  if (source[i] === "$" && source[i + 1] === "{") {
    mark(state, i, CATEGORY.CODE);
    mark(state, i + 1, CATEGORY.CODE);
    state.braceStack.push("templateExpr");
    state.mode = "code";
    state.prevPunct = "{";
    state.prevWord = "";
    state.i += 2;
    return;
  }
  mark(state, i, CATEGORY.OPAQUE);
  state.i++;
}

/** Past the closing `/` of a regex: its flags are opaque too. */
function scanRegexFlags(state) {
  state.i++;
  while (state.i < state.n && /[a-z]/i.test(state.source[state.i])) {
    mark(state, state.i, CATEGORY.OPAQUE);
    state.i++;
  }
  state.mode = "code";
}

// Serves both `regex` and `regex-class` (inside `[...]`, where `/` does not end it).
function scanRegex(state) {
  const { source, i, mode } = state;
  const c = source[i];
  mark(state, i, CATEGORY.OPAQUE);
  if (c === "\\") {
    mark(state, i + 1, CATEGORY.OPAQUE);
    state.i += 2;
    return;
  }
  if (mode === "regex" && c === "/") {
    scanRegexFlags(state);
    return;
  }
  if (c === "\n") {
    state.mode = "code"; // unterminated regex on this line; do not eat the rest of the file
    return;
  }
  if (mode === "regex" && c === "[") state.mode = "regex-class";
  else if (mode === "regex-class" && c === "]") state.mode = "regex";
  state.i++;
}

// The code scanner is a list of tries, in order; the first that recognises
// the character takes it. Whatever none recognises is plain punctuation.

function tryComment(state) {
  const { source, i } = state;
  if (source[i] !== "/" || (source[i + 1] !== "/" && source[i + 1] !== "*")) return false;
  mark(state, i, CATEGORY.COMMENT);
  mark(state, i + 1, CATEGORY.COMMENT);
  state.mode = source[i + 1] === "/" ? "line-comment" : "block-comment";
  state.i += 2;
  return true;
}

function tryLiteralStart(state) {
  const c = state.source[state.i];
  const isQuote = c === '"' || c === "'";
  if (!isQuote && c !== "`" && !(c === "/" && isRegexPosition(state))) return false;
  mark(state, state.i, CATEGORY.OPAQUE);
  if (isQuote) state.stringQuote = c;
  state.mode = isQuote ? "string" : c === "`" ? "template" : "regex";
  state.i++;
  return true;
}

function tryBrace(state) {
  const c = state.source[state.i];
  if (c !== "{" && c !== "}") return false;
  mark(state, state.i, CATEGORY.CODE);
  if (c === "{") state.braceStack.push("brace");
  else if (state.braceStack.pop() === "templateExpr") state.mode = "template";
  state.prevPunct = c;
  state.prevWord = "";
  state.i++;
  return true;
}

function tryWhitespaceOrWord(state) {
  const { source, i } = state;
  if (/\s/.test(source[i])) {
    mark(state, i, CATEGORY.CODE);
    state.i++;
    return true;
  }
  if (!/[A-Za-z_$]/.test(source[i])) return false;
  let j = i;
  while (j < state.n && /[A-Za-z0-9_$]/.test(source[j])) j++;
  for (let k = i; k < j; k++) mark(state, k, CATEGORY.CODE);
  state.prevWord = source.slice(i, j);
  state.prevPunct = "";
  state.i = j;
  return true;
}

const CODE_TRIES = [tryComment, tryLiteralStart, tryBrace, tryWhitespaceOrWord];

function scanCode(state) {
  for (const attempt of CODE_TRIES) if (attempt(state)) return;
  mark(state, state.i, CATEGORY.CODE);
  state.prevPunct = state.source[state.i];
  state.prevWord = "";
  state.i++;
}

const SCANNERS = {
  code: scanCode,
  "line-comment": scanLineComment,
  "block-comment": scanBlockComment,
  string: scanString,
  template: scanTemplate,
  regex: scanRegex,
  "regex-class": scanRegex,
};

/** True when a line has no character classified as real code or string/regex text. */
export function isBlankOrCommentLine(lineText, lineMask) {
  for (let i = 0; i < lineText.length; i++) {
    if (/\s/.test(lineText[i])) continue;
    if (lineMask[i] !== CATEGORY.COMMENT) return false;
  }
  return true;
}

/**
 * Finds the index of the bracket matching the one at `openIndex`, counting
 * only characters classified as `CODE` in `mask` (so a bracket char inside a
 * string, comment, or regex literal is correctly ignored).
 */
export function findMatchingBracket(source, mask, openIndex, openChar, closeChar) {
  let depth = 0;
  for (let i = openIndex; i < source.length; i++) {
    if (mask[i] !== CATEGORY.CODE) continue;
    if (source[i] === openChar) depth++;
    else if (source[i] === closeChar) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

// How deep the scan is inside `<>`, `()` and `[]` since it started. A `{` or
// `;` only means something at depth zero in all three: inside them it belongs
// to a type, a default value or a destructuring pattern.
const OPENERS = { "<": "angle", "(": "paren", "[": "bracket" };
const CLOSERS = { ">": "angle", ")": "paren", "]": "bracket" };

const newDepth = () => ({ angle: 0, paren: 0, bracket: 0 });

const atTopLevel = (depth) => depth.angle === 0 && depth.paren === 0 && depth.bracket === 0;

/**
 * Counts `c` into `depth` when it opens or closes one of the three. A closer
 * with nothing open is left uncounted and reported as not handled, as before.
 * Returns true when `c` was counted.
 */
function trackDepth(depth, c) {
  if (c in OPENERS) {
    depth[OPENERS[c]]++;
    return true;
  }
  if (c in CLOSERS && depth[CLOSERS[c]] > 0) {
    depth[CLOSERS[c]]--;
    return true;
  }
  return false;
}

/**
 * Scans forward from `fromIndex` (just past a parameter list's `)`) to the
 * `{` that opens a function body, skipping an optional return-type
 * annotation. Returns -1 if a `;` is hit first (an ambient declaration or
 * overload signature with no body).
 */
export function skipToBodyBrace(source, mask, fromIndex) {
  const depth = newDepth();
  for (let i = fromIndex; i < source.length; i++) {
    if (mask[i] !== CATEGORY.CODE || trackDepth(depth, source[i])) continue;
    if (!atTopLevel(depth)) continue;
    if (source[i] === "{") return i;
    if (source[i] === ";") return -1;
  }
  return -1;
}

/**
 * Scans forward from `fromIndex` for a depth-0 `=>` followed by `{`, the
 * shape of an arrow function with a block body. Returns -1 for an
 * expression-bodied arrow (no `{` right after `=>`) or if none is found.
 */
export function skipToArrowBrace(source, mask, fromIndex) {
  const depth = newDepth();
  for (let i = fromIndex; i < source.length - 1; i++) {
    if (mask[i] !== CATEGORY.CODE || trackDepth(depth, source[i])) continue;
    if (source[i] === "=" && source[i + 1] === ">" && atTopLevel(depth)) {
      let j = i + 2;
      while (j < source.length && /\s/.test(source[j])) j++;
      return j < source.length && source[j] === "{" && mask[j] === CATEGORY.CODE ? j : -1;
    }
  }
  return -1;
}

/** 1-based line number of `index` within `source`. */
export function lineOf(source, index) {
  let line = 1;
  for (let i = 0; i < index; i++) if (source[i] === "\n") line++;
  return line;
}
