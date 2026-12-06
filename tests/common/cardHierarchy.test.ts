import { describe, expect, it } from "vitest";
import {
  buildSameMediumFranchise,
  cardBreadcrumbs,
  franchiseRoster,
  franchiseStripWorks,
  hasDistinctArt,
  orderedCardEntries,
  orderSeriesEntries,
  presentMedia,
  resolveInitialZoom,
  stepCardZoom,
  tileArtworkRows,
  type CardEntryDescriptor,
  type CardFranchiseDescriptor,
  type CardSeriesDescriptor,
} from "../../src/common/cardHierarchy";
import { YearMonthDay } from "../../src/common/date";
import type { Medium } from "../../src/utils/types";

const day = (year: number, month: number, date: number) => YearMonthDay.get(year, month, date);
const EPOCH = day(2004, 1, 1);

const makeEntry = (overrides: Partial<CardEntryDescriptor> & { key: string }): CardEntryDescriptor => ({
  subject: overrides.key,
  workKey: overrides.key,
  medium: "book",
  shape: "cover",
  franchise: "Cosmere",
  title: overrides.key,
  rowTitle: overrides.key,
  rowSubtitle: "",
  primaryFigure: "8/10",
  artwork: `${overrides.key}.jpg`,
  workArtwork: `${overrides.key}.jpg`,
  start: day(2024, 1, 1),
  end: day(2024, 1, 10),
  epoch: EPOCH,
  stats: () => [],
  rows: () => [],
  ...overrides,
});

const makeSeries = (
  id: string,
  title: string,
  entries: CardEntryDescriptor[],
  medium: Medium = "book",
): CardSeriesDescriptor => ({
  id,
  medium,
  shape: medium === "show" ? "poster" : medium === "book" ? "cover" : "banner",
  franchise: entries[0].franchise,
  title,
  kindLabel: medium === "show" ? "Show" : "Series",
  entriesHeading: medium === "show" ? "Seasons" : "Series entries",
  collapsesToWork: medium === "show" || undefined,
  unitLabel: `${entries.length} entries`,
  artwork: entries[0].workArtwork,
  distinctArt: hasDistinctArt(entries),
  entries,
  subjectKeys: new Set(entries.map((e) => e.key)),
  epoch: EPOCH,
  stats: () => [],
  rows: () => [],
});

const makeFranchise = (
  franchise: string,
  entries: CardEntryDescriptor[],
  series: CardSeriesDescriptor[],
): CardFranchiseDescriptor => ({
  franchise,
  entries,
  series,
  singleSeriesOnly: series.length === 1 && series[0].entries.length === entries.length,
  media: presentMedia(entries),
  epoch: EPOCH,
  stats: () => [],
  rows: () => [],
});

describe("hasDistinctArt", () => {
  it("is false for empty artwork or repeated shared posters, and true for distinct URLs", () => {
    expect(hasDistinctArt([{ artwork: "" }, { artwork: "" }])).toBe(false);
    expect(hasDistinctArt([{ artwork: "show.jpg" }, { artwork: "show.jpg" }])).toBe(false);
    expect(hasDistinctArt([{ artwork: "b1.jpg" }, { artwork: "b2.jpg" }])).toBe(true);
  });
});

describe("orderSeriesEntries", () => {
  it("orders numbered entries ascending, placing unnumbered entries after them in start-date order", () => {
    const entries = [
      makeEntry({ key: "late-unnumbered", start: day(2024, 5, 1) }),
      makeEntry({ key: "two", seriesNumber: 2, start: day(2024, 3, 1) }),
      makeEntry({ key: "early-unnumbered", start: day(2024, 1, 1) }),
      makeEntry({ key: "one", seriesNumber: 1, start: day(2024, 4, 1) }),
    ];

    expect(orderSeriesEntries(entries).map((e) => e.key)).toEqual([
      "one",
      "two",
      "early-unnumbered",
      "late-unnumbered",
    ]);
  });
});

describe("franchiseStripWorks & presentMedia", () => {
  it("orders distinct works oldest-first by start date, deduplicating seasons by workKey and stepping back to workArtwork", () => {
    const entries = [
      makeEntry({
        key: "andor-s2",
        workKey: "Andor",
        medium: "show",
        artwork: "andor-s2.jpg",
        workArtwork: "andor-show.jpg",
        start: day(2025, 4, 1),
        end: day(2025, 5, 1),
      }),
      makeEntry({
        key: "andor-s1",
        workKey: "Andor",
        medium: "show",
        artwork: "andor-s1.jpg",
        workArtwork: "andor-show.jpg",
        start: day(2022, 9, 1),
        end: day(2022, 11, 1),
      }),
      makeEntry({ key: "rogue-one", medium: "movie", start: day(2024, 1, 1), end: day(2024, 1, 1) }),
      makeEntry({ key: "jedi-1", medium: "game", start: day(2023, 5, 1), end: day(2023, 6, 1) }),
      makeEntry({ key: "thrawn", medium: "book", start: day(2021, 1, 1), end: day(2021, 1, 10) }),
    ];

    const works = franchiseStripWorks(entries);
    expect(works.map((e) => [e.key, e.artwork])).toEqual([
      ["thrawn", "thrawn.jpg"],
      ["andor-s1", "andor-show.jpg"],
      ["jedi-1", "jedi-1.jpg"],
      ["rogue-one", "rogue-one.jpg"],
    ]);
    expect(presentMedia(entries)).toEqual(["game", "show", "movie", "book"]);
  });
});

describe("resolveInitialZoom & cardBreadcrumbs", () => {
  it("opens a standalone single work at entry scope with its own title crumb", () => {
    const solo = makeEntry({ key: "arrival", title: "Arrival", franchise: "Arrival" });
    const franchise = makeFranchise("Arrival", [solo], []);

    expect(resolveInitialZoom(franchise, undefined, "arrival", "entry")).toEqual({
      scope: "entry",
      entryKey: "arrival",
    });
    expect(resolveInitialZoom(franchise, undefined, "arrival", "franchise")).toEqual({
      scope: "entry",
      entryKey: "arrival",
    });
    const crumbs = cardBreadcrumbs({ scope: "entry", entryKey: "arrival" }, franchise, undefined, solo, "light");
    expect(crumbs.map((c) => [c.label, c.active])).toEqual([["Arrival", true]]);
  });

  it("collapses Franchise into Series when the entire franchise is one multi-entry series", () => {
    const s1 = makeEntry({
      key: "sev-s1",
      franchise: "Severance",
      seriesId: "show:Severance",
      badge: "S1",
      medium: "show",
    });
    const s2 = makeEntry({
      key: "sev-s2",
      franchise: "Severance",
      seriesId: "show:Severance",
      badge: "S2",
      medium: "show",
    });
    const series = makeSeries("show:Severance", "Severance", [s1, s2], "show");
    const franchise = makeFranchise("Severance", [s1, s2], [series]);

    const zoom = resolveInitialZoom(franchise, series, "sev-s2", "franchise");
    expect(zoom).toEqual({ scope: "series", seriesId: "show:Severance", entryKey: "sev-s2" });

    const entryZoom = resolveInitialZoom(franchise, series, "sev-s2", "entry");
    const crumbs = cardBreadcrumbs(entryZoom, franchise, series, s2, "light");
    expect(crumbs.map((c) => [c.label, c.active])).toEqual([
      ["Severance", false],
      ["S2", true],
    ]);
  });

  it("collapses a 1-season show request from series to entry while naming the show's full title", () => {
    const obiWan = makeEntry({
      key: "obi-s1",
      franchise: "Star Wars",
      title: "Obi-Wan Kenobi S1",
      rowTitle: "Season 1",
      badge: "S1",
      medium: "show",
    });
    const rogueOne = makeEntry({
      key: "rogue",
      franchise: "Star Wars",
      title: "Rogue One",
      rowTitle: "Rogue One",
      medium: "movie",
    });
    const franchise = makeFranchise("Star Wars", [obiWan, rogueOne], []);

    const zoom = resolveInitialZoom(franchise, undefined, "obi-s1", "series");
    expect(zoom).toEqual({ scope: "entry", entryKey: "obi-s1" });

    const crumbs = cardBreadcrumbs(zoom, franchise, undefined, obiWan, "dark");
    expect(crumbs.map((c) => [c.label, c.active])).toEqual([
      ["Star Wars", false],
      ["Obi-Wan Kenobi S1", true],
    ]);
  });

  it("exposes all three breadcrumb levels for an entry inside a series of a multi-work franchise", () => {
    const s1 = makeEntry({
      key: "andor-s1",
      franchise: "Star Wars",
      seriesId: "show:Andor",
      badge: "S1",
      medium: "show",
    });
    const s2 = makeEntry({
      key: "andor-s2",
      franchise: "Star Wars",
      seriesId: "show:Andor",
      badge: "S2",
      medium: "show",
    });
    const rogueOne = makeEntry({ key: "rogue", franchise: "Star Wars", medium: "movie" });
    const series = makeSeries("show:Andor", "Andor", [s1, s2], "show");
    const franchise = makeFranchise("Star Wars", [s1, rogueOne, s2], [series]);

    const crumbs = cardBreadcrumbs({ scope: "entry", entryKey: "andor-s2" }, franchise, series, s2, "light");
    expect(crumbs.map((c) => [c.label, c.active])).toEqual([
      ["Star Wars", false],
      ["Andor", false],
      ["S2", true],
    ]);
    expect(crumbs[0].swatch).toBeDefined();
  });
});

describe("franchiseRoster & buildSameMediumFranchise", () => {
  it("groups series members together with all entries expanded regardless of franchise size, filtering by medium", () => {
    const s1 = makeEntry({ key: "andor-s1", franchise: "Star Wars", seriesId: "show:Andor", medium: "show" });
    const s2 = makeEntry({ key: "andor-s2", franchise: "Star Wars", seriesId: "show:Andor", medium: "show" });
    const series = makeSeries("show:Andor", "Andor", [s1, s2], "show");
    const extras = Array.from({ length: 16 }, (_, idx) =>
      makeEntry({ key: `extra-${idx}`, franchise: "Star Wars", medium: "movie" }),
    );
    const large = makeFranchise("Star Wars", [s1, ...extras, s2], [series]);

    const roster = franchiseRoster(large, "all");
    expect(roster[0]).toMatchObject({ kind: "series", members: [s1, s2] });
    expect(roster.slice(1).every((item) => item.kind === "standalone")).toBe(true);

    const movieOnly = franchiseRoster(large, "movie");
    expect(movieOnly).toHaveLength(16);
  });

  it("builds a cold-load same-medium franchise descriptor", () => {
    const b1 = makeEntry({
      key: "b1",
      franchise: "Mistborn",
      seriesId: "book:Mistborn",
      start: day(2023, 1, 1),
      end: day(2023, 1, 10),
    });
    const b2 = makeEntry({
      key: "b2",
      franchise: "Mistborn",
      seriesId: "book:Mistborn",
      start: day(2023, 2, 1),
      end: day(2023, 2, 10),
    });
    const series = makeSeries("book:Mistborn", "Mistborn", [b1, b2], "book");
    const cold = buildSameMediumFranchise("Mistborn", [b2, b1], [series], EPOCH, 24.4);

    expect(cold.singleSeriesOnly).toBe(true);
    expect(cold.entries.map((e) => e.key)).toEqual(["b1", "b2"]);
    expect(cold.stats("light")).toEqual([
      { label: "Entries", value: 2 },
      { label: "Hours", value: 24.4 },
    ]);
  });
});

describe("orderedCardEntries & stepCardZoom", () => {
  it("steps backward and forward across entries, crossing series boundaries and stopping at ends", () => {
    const s1 = makeEntry({
      key: "andor-s1",
      franchise: "Star Wars",
      seriesId: "show:Andor",
      seriesNumber: 1,
      medium: "show",
      start: day(2022, 10, 1),
    });
    const s2 = makeEntry({
      key: "andor-s2",
      franchise: "Star Wars",
      seriesId: "show:Andor",
      seriesNumber: 2,
      medium: "show",
      start: day(2025, 5, 1),
    });
    const rogue = makeEntry({
      key: "rogue-one",
      franchise: "Star Wars",
      medium: "movie",
      start: day(2023, 3, 1),
    });
    const series = makeSeries("show:Andor", "Andor", [s1, s2], "show");
    const franchise = makeFranchise("Star Wars", [s1, rogue, s2], [series]);

    expect(orderedCardEntries(franchise, series, s1).map((e) => e.key)).toEqual(["andor-s1", "andor-s2", "rogue-one"]);

    expect(stepCardZoom({ scope: "entry", entryKey: "andor-s1" }, franchise, series, s1, "all", -1)).toBeUndefined();
    expect(stepCardZoom({ scope: "entry", entryKey: "andor-s1" }, franchise, series, s1, "all", 1)).toEqual({
      scope: "entry",
      entryKey: "andor-s2",
    });
    expect(stepCardZoom({ scope: "entry", entryKey: "andor-s2" }, franchise, series, s2, "all", 1)).toEqual({
      scope: "entry",
      entryKey: "rogue-one",
    });
    expect(
      stepCardZoom({ scope: "entry", entryKey: "rogue-one" }, franchise, undefined, rogue, "all", 1),
    ).toBeUndefined();
    expect(stepCardZoom({ scope: "entry", entryKey: "rogue-one" }, franchise, undefined, rogue, "all", -1)).toEqual({
      scope: "entry",
      entryKey: "andor-s2",
    });

    // From Franchise / Series overview, → enters the first entry in scope and ← enters the last.
    expect(stepCardZoom({ scope: "franchise", entryKey: "andor-s1" }, franchise, series, s1, "all", 1)).toEqual({
      scope: "entry",
      entryKey: "andor-s1",
    });
    expect(stepCardZoom({ scope: "franchise", entryKey: "andor-s1" }, franchise, series, s1, "all", -1)).toEqual({
      scope: "entry",
      entryKey: "rogue-one",
    });
    expect(stepCardZoom({ scope: "franchise", entryKey: "andor-s1" }, franchise, series, s1, "movie", 1)).toEqual({
      scope: "entry",
      entryKey: "rogue-one",
    });
    expect(
      stepCardZoom({ scope: "series", seriesId: "show:Andor", entryKey: "andor-s1" }, franchise, series, s1, "all", -1),
    ).toEqual({
      scope: "entry",
      entryKey: "andor-s2",
    });
  });
});

describe("tileArtworkRows", () => {
  it("handles empty sets, small portrait rows, 2×2 banners, 10-book sets, mixed media, and 54-book runs without truncation", () => {
    expect(tileArtworkRows([])).toEqual({
      rows: [],
      padSpacing: 2,
      gapSpacing: 1.5,
      rowConstraints: [],
    });

    const threeCovers = Array.from({ length: 3 }, (_, idx) => ({ id: `c${idx}`, shape: "cover" as const }));
    expect(tileArtworkRows(threeCovers).rows.map((row) => row.length)).toEqual([3]);

    const twoBanners = Array.from({ length: 2 }, (_, idx) => ({ id: `b${idx}`, shape: "banner" as const }));
    expect(tileArtworkRows(twoBanners).rows.map((row) => row.length)).toEqual([2]);

    const fourBanners = Array.from({ length: 4 }, (_, idx) => ({ id: `b${idx}`, shape: "banner" as const }));
    expect(tileArtworkRows(fourBanners).rows.map((row) => row.length)).toEqual([2, 2]);

    const tenCovers = Array.from({ length: 10 }, (_, idx) => ({ id: `b${idx}`, shape: "cover" as const }));
    const tenLayout = tileArtworkRows(tenCovers);
    expect(tenLayout.rows.map((row) => row.length)).toEqual([5, 5]);
    expect(tenLayout.rowConstraints).toEqual([{ gaps: 4, aspect: 3.25 }]);

    const sixteenCovers = Array.from({ length: 16 }, (_, idx) => ({ id: `s${idx}`, shape: "cover" as const }));
    expect(tileArtworkRows(sixteenCovers).rows.map((row) => row.length)).toEqual([6, 5, 5]);

    const mixed = [
      { id: "g1", shape: "banner" as const },
      { id: "g2", shape: "banner" as const },
      { id: "m1", shape: "poster" as const },
      { id: "b1", shape: "cover" as const },
      { id: "g3", shape: "banner" as const },
    ];
    const mixedLayout = tileArtworkRows(mixed);
    expect(mixedLayout.rows.flat().map((item) => item.id)).toEqual(["g1", "g2", "m1", "b1", "g3"]);
    expect(mixedLayout.rows.map((row) => row.length)).toEqual([2, 3]);

    const fiftyFourCovers = Array.from({ length: 54 }, (_, idx) => ({ id: `a${idx}`, shape: "cover" as const }));
    const largeLayout = tileArtworkRows(fiftyFourCovers);
    expect(largeLayout.rows.flat()).toHaveLength(54);
    expect(largeLayout.rows).toHaveLength(5);
    expect(largeLayout.rows.map((row) => row.length)).toEqual([11, 11, 11, 11, 10]);
  });
});
