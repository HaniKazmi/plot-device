import { describe, expect, it } from "vitest";
import { CURRENT_YEAR, YearMonthDay, type YearNumber } from "../../src/common/date";
import { guestFilter, showFilters } from "../../src/show/filters";
import { filters, initialState, type FilterState } from "../../src/show/filterUtils";
import { season } from "../fixtures/shows";

const state = (overrides: Partial<FilterState> = {}): Omit<FilterState, "filter"> => ({
  ...initialState,
  ...overrides,
});

const seasonInYear = (year: number) => season({ startDate: YearMonthDay.get(year, 2, 18) });

describe("the default state", () => {
  it("is a no-op: every toggle is permissive, the year ceiling is the current year, guest mode is off", () => {
    const keep = filters(state());

    expect(keep(season({ style: "Anime" }))).toBe(true);
    expect(keep(season({ status: "Abandoned" }))).toBe(true);
    expect(keep(seasonInYear(2008))).toBe(true);
  });
});

describe("toggles", () => {
  it("drops Abandoned shows when the abandoned switch is off", () => {
    const keep = filters(state({ abandoned: false }));

    expect(keep(season({ status: "Abandoned" }))).toBe(false);
    expect(keep(season({ status: "Ended" }))).toBe(true);
  });
});

describe("categories", () => {
  it("holds the page to any set of styles, or to none", () => {
    expect(filters(state({ style: [] }))(season({ style: "Anime" }))).toBe(true);
    expect(filters(state({ style: [] }))(season({ style: "Stylised" }))).toBe(true);

    expect(filters(state({ style: ["Anime"] }))(season({ style: "Anime" }))).toBe(true);
    expect(filters(state({ style: ["Anime"] }))(season({ style: "Realistic" }))).toBe(false);

    expect(filters(state({ style: ["Realistic", "Stylised"] }))(season({ style: "Anime" }))).toBe(false);
    expect(filters(state({ style: ["Realistic", "Stylised"] }))(season({ style: "Stylised" }))).toBe(true);
  });

  it("offers the shared vocabulary in its own order, and only the words the rows carry", () => {
    const style = showFilters.categories.find((category) => category.key === "style")!;

    expect(style.options!([season({ style: "Stylised" }), season({ style: "Anime" }), season()])).toEqual([
      "Anime",
      "Realistic",
      "Stylised",
    ]);
    expect(style.options!([season({ style: "Stylised" })])).toEqual(["Stylised"]);
  });

  it("puts every style in the box's index", () => {
    const style = showFilters.categories.find((category) => category.key === "style")!;

    expect(style.found).toBeUndefined();
  });

  it("matches the primary genre only, so the filter and the charts agree about what a genre holds", () => {
    const keep = filters(state({ genre: ["Drama"] }));

    expect(keep(season({ genre: "Drama" }))).toBe(true);
    expect(keep(season({ genre: "Sci-Fi", otherGenres: ["Drama"] }))).toBe(false);
  });

  it("filters by network, certificate and franchise as inclusion lists", () => {
    expect(filters(state({ network: ["HBO"] }))(season({ network: "Netflix" }))).toBe(false);
    expect(filters(state({ certificate: ["15"] }))(season({ certificate: "15" }))).toBe(true);
    expect(filters(state({ certificate: ["15"] }))(season({ certificate: "18" }))).toBe(false);
    expect(filters(state({ franchise: ["Star Trek"] }))(season({ franchise: "Star Trek" }))).toBe(true);
    expect(filters(state({ franchise: ["Star Trek"] }))(season())).toBe(false);
  });
});

describe("what guest mode hides", () => {
  it("keeps everything but anime, which is what the mode means on this tab", () => {
    expect(guestFilter(season({ style: "Anime" }))).toBe(false);
    expect(guestFilter(season({ style: "Realistic" }))).toBe(true);
    expect(guestFilter(season({ style: "Stylised" }))).toBe(true);
  });

  it("cannot be undone by the style select, which narrows the library rather than widening it", () => {
    expect(filters(state({ style: ["Anime"] }))(season({ style: "Anime" }))).toBe(true);
  });
});

describe("the year cutoff", () => {
  it("keeps only seasons that started in the year under In", () => {
    const keep = filters(state({ yearType: "matching", yearTo: 2022 as YearNumber }));

    expect(keep(seasonInYear(2022))).toBe(true);
    expect(keep(seasonInYear(2021))).toBe(false);
  });

  it("applies an earlier ceiling to seasons under Up to", () => {
    const ceiling = (CURRENT_YEAR - 1) as YearNumber;
    const keep = filters(state({ yearType: "upto", yearTo: ceiling }));

    expect(keep(seasonInYear(ceiling))).toBe(true);
    expect(keep(seasonInYear(CURRENT_YEAR))).toBe(false);
  });

  it("is a no-op at the current year, the ceiling that means no ceiling", () => {
    const keep = filters(state({ yearType: "upto", yearTo: CURRENT_YEAR }));

    expect(keep(seasonInYear(CURRENT_YEAR))).toBe(true);
  });
});

describe("the schema the drawer and the box are both drawn from", () => {
  it("offers one toggle and five categories, in the order they are laid out", () => {
    expect(showFilters.toggles.map((toggle) => toggle.key)).toEqual(["abandoned"]);
    expect(showFilters.categories.map((category) => category.key)).toEqual([
      "genre",
      "network",
      "style",
      "certificate",
      "franchise",
    ]);
  });

  it("opens a search-within on the vocabularies this library holds hundreds of values in", () => {
    expect(showFilters.categories.filter((category) => category.searchable).map((category) => category.key)).toEqual([
      "network",
      "franchise",
    ]);
  });
});
