import { describe, expect, it } from "vitest";
import { makeItem, makeView } from "./project-test-fixtures";
import { itemsInView, layoutNote, selectView, viewItemCount, viewUrl } from "./project-views";

const items = [makeItem("a"), makeItem("b"), makeItem("c")];

describe("itemsInView", () => {
  it("keeps the matched items in the project's order and ignores ids never loaded", () => {
    const view = makeView("v", { filter: "is:open", itemIds: ["c", "a", "never-fetched"] });
    expect(itemsInView(items, view).map((item) => item.itemId)).toEqual(["a", "c"]);
    expect(viewItemCount(items, view)).toBe(2);
  });

  it("shows every item when the view has no ids (no filter, or one that could not run)", () => {
    expect(itemsInView(items, makeView("v"))).toHaveLength(3);
    expect(itemsInView(items, null)).toHaveLength(3);
    expect(viewItemCount(items, makeView("v"))).toBe(3);
  });
});

describe("selectView", () => {
  const views = [makeView("one"), makeView("two")];
  it("returns the picked view, else the first, else null", () => {
    expect(selectView(views, "two")?.id).toBe("two");
    expect(selectView(views, "gone")?.id).toBe("one");
    expect(selectView(views, null)?.id).toBe("one");
    expect(selectView([], "x")).toBeNull();
  });
});

describe("viewUrl and layoutNote", () => {
  it("appends /views/N and tolerates a trailing slash", () => {
    expect(viewUrl("https://github.com/users/a/projects/3", 4)).toBe("https://github.com/users/a/projects/3/views/4");
    expect(viewUrl("https://github.com/users/a/projects/3/", 4)).toBe("https://github.com/users/a/projects/3/views/4");
  });

  it("notes only the layouts it cannot draw", () => {
    expect(layoutNote("BOARD_LAYOUT")).toBeNull();
    expect(layoutNote("TABLE_LAYOUT")).toBeNull();
    expect(layoutNote("ROADMAP_LAYOUT")).toContain("Roadmap");
    expect(layoutNote("FUTURE_LAYOUT")).not.toBeNull();
  });
});
