import type { BoardItem } from "../../shared/board";

/**
 * Separators are noise in a search box: `octo-org/checkout-frontend` is the
 * same repository whether it is typed with the slash, with the hyphens, or as
 * two plain words. Every side of a comparison goes through this, so "checkout
 * frontend" and "octo org" both land on the same normalised haystack.
 */
export function normalizeSearchText(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** Which part of a card one typed word is about. */
type SearchField = "any" | "repository" | "number" | "author";

export interface SearchTerm {
  field: SearchField;
  /** Already normalised, and never empty: a lone sigil is dropped while it is being typed. */
  value: string;
}

/**
 * The sigils the box understands, each claiming one field. A bare word still
 * searches title, repository and number together, which is what someone who
 * has never seen this types.
 */
const SEARCH_FIELD_BY_SIGIL: Record<string, SearchField> = {
  "/": "repository",
  "#": "number",
  "@": "author",
};

/**
 * Splits the box into terms that all have to match. Words are separated by
 * spaces, so `/frontend @dependabot` is "a frontend repository, opened by
 * dependabot"; a word carrying no sigil keeps the old broad behaviour. A term
 * is *not* re-split on the separators `normalizeSearchText` flattens, so
 * `/checkout-frontend` stays one phrase rather than two independent words.
 */
export function parseSearchQuery(query: string): SearchTerm[] {
  const terms: SearchTerm[] = [];
  for (const word of query.split(/\s+/)) {
    if (word === "") continue;
    const field = SEARCH_FIELD_BY_SIGIL[word[0] ?? ""] ?? "any";
    const rest = field === "any" ? word : word.slice(1);
    const value = field === "number" ? rest.replace(/\D+/g, "") : normalizeSearchText(rest);
    if (value === "") continue;
    terms.push({ field, value });
  }
  return terms;
}

/**
 * Everything about an item a typed word can be about, normalised once. The
 * board's cards and a Projects board's items both reduce to this, so the two
 * boxes cannot disagree about what a word or a sigil means.
 */
export interface Haystack {
  title: string;
  repository: string;
  number: string;
  /** Who opened it and who it is assigned to, one entry each: `@login` means any of them. */
  people: string[];
  /** Labels and the milestone, one entry each. */
  tags: string[];
}

/** Normalises each non-null value on its own, so a word never matches across two of them. */
export function normalizeAll(values: readonly (string | null)[]): string[] {
  const out: string[] = [];
  for (const value of values) if (value !== null) out.push(normalizeSearchText(value));
  return out;
}

const anyContains = (values: readonly string[], word: string) => values.some((value) => value.includes(word));

/**
 * Whether one term matches. A `"any"` term OR-s every field, since the user
 * has not said which one they meant; a sigil narrows to one of them.
 */
export function termMatches(term: SearchTerm, hay: Haystack): boolean {
  switch (term.field) {
    case "repository":
      return hay.repository.includes(term.value);
    // `#143` is issue 143, not 1430: a number the user typed with the sigil is exact.
    case "number":
      return hay.number === term.value;
    case "author":
      return anyContains(hay.people, term.value);
    case "any":
      return (
        hay.title.includes(term.value) ||
        hay.repository.includes(term.value) ||
        hay.number.includes(term.value) ||
        anyContains(hay.people, term.value) ||
        anyContains(hay.tags, term.value)
      );
  }
}

function haystackOfCard(item: BoardItem): Haystack {
  return {
    title: normalizeSearchText(item.title),
    repository: normalizeSearchText(item.repository),
    number: String(item.number),
    people: normalizeAll([item.author]),
    tags: normalizeAll(item.labels),
  };
}

/** Whether one card satisfies every term. Terms are AND-ed, because narrowing is what a second word is for. */
export function matchesSearchTerms(item: BoardItem, terms: readonly SearchTerm[]): boolean {
  if (terms.length === 0) return true;
  const hay = haystackOfCard(item);
  return terms.every((term) => termMatches(term, hay));
}

/**
 * Whether a repository matches a picker query. Both sides lose their
 * separators, so `octo-org/checkout-frontend` answers to "octo org",
 * to "checkout frontend" and to "frontend" alike — the owner does not have to
 * be typed first, and a hyphen the user did not type is not a miss.
 */
export function repositoryMatchesQuery(repository: string, query: string): boolean {
  const haystack = normalizeSearchText(repository);
  const words = normalizeSearchText(query).split(" ");
  return words.every((word) => word === "" || haystack.includes(word));
}
