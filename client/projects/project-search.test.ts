import { describe, expect, it } from "vitest";
import { emptyMessage, filterProjectItems } from "./project-search";
import { makeItem } from "./project-test-fixtures";

const items = [
  makeItem("a", { number: 143, title: "Hidden as a state", labels: [{ name: "area: ui", color: "" }], milestone: { id: "M", title: "M4b Vision layer", dueOn: null } }),
  makeItem("b", { number: 1430, title: "Another thing", assignees: ["bo"], author: "ada" }),
  makeItem("c", { number: 7, title: "Vision spike", repository: "o/desktop-critter", author: "ada" }),
];
const found = (query: string) => filterProjectItems(items, query).map((item) => item.itemId);

describe("filterProjectItems", () => {
  it("matches a bare word in the title, labels, milestone, assignees and repository, in any case", () => {
    expect(found("HIDDEN")).toEqual(["a"]);
    expect(found("area ui")).toEqual(["a"]);
    expect(found("m4b")).toEqual(["a"]);
    expect(found("bo")).toEqual(["b"]);
    expect(found("desktop critter")).toEqual(["c"]);
  });

  it("matches #143 as issue 143 only, not 1430", () => {
    expect(found("#143")).toEqual(["a"]);
    expect(found("#1430")).toEqual(["b"]);
  });

  it("needs every word to match, so a second word narrows", () => {
    expect(found("vision")).toEqual(["a", "c"]);
    expect(found("vision spike")).toEqual(["c"]);
    expect(found("vision nothing")).toEqual([]);
  });

  it("matches @login against the author or an assignee", () => {
    expect(found("@ada")).toEqual(["b", "c"]);
    expect(found("@bo")).toEqual(["b"]);
  });

  it("keeps every item for an empty box or a lone sigil", () => {
    expect(found("")).toHaveLength(3);
    expect(found("   ")).toHaveLength(3);
    expect(found("#")).toHaveLength(3);
  });
});

describe("a word never matches across two values", () => {
  it("does not let @ada-bo match author ada plus assignee bob, and does match one person called ada-bo", () => {
    const pair = makeItem("p", { author: "ada", assignees: ["bob"] });
    const one = makeItem("q", { author: "ada-bo" });
    expect(filterProjectItems([pair, one], "@ada-bo").map((item) => item.itemId)).toEqual(["q"]);
  });
});

describe("emptyMessage", () => {
  it("says what is empty: the project, the search, or the view", () => {
    expect(emptyMessage(0, "x")).toBe("This project has no items.");
    expect(emptyMessage(5, "  vision ")).toBe("No items match “vision” in this view.");
    expect(emptyMessage(5, "")).toBe("Nothing in this view.");
    // A lone sigil is not a search (it keeps everything), so an empty view is not blamed on it.
    expect(emptyMessage(5, "#")).toBe("Nothing in this view.");
  });
});
