import { describe, expect, it } from "vitest";
import {
  BANNER_STAGE_HEIGHT_SCALE,
  buildFranchiseStageSets,
  buildSameMediumFranchise,
  buildSeriesStageTiles,
  buildStandaloneGroups,
  cardBreadcrumbs,
  findFranchiseSeries,
  franchiseRoster,
  hasDistinctArt,
  MAX_FRANCHISE_STAGE_LINES,
  orderedCardEntries,
  orderEntriesChronologically,
  orderSeriesEntries,
  presentMedia,
  resolveInitialZoom,
  sortSeriesEntries,
  stageEffectiveTileAspect,
  stageShapeHeightScale,
  standaloneGroupId,
  stepCardZoom,
  tileArtworkRows,
  zoomCardVertically,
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

const testGroupBadge = (entries: readonly CardEntryDescriptor[]): string | undefined => {
  const nums = [
    ...new Set(entries.map((entry) => entry.seriesNumber).filter((n): n is number => n !== undefined)),
  ].toSorted((a, b) => a - b);
  if (nums.length === 0) return entries[0]?.badge;
  if (nums.length === 1) return entries[0]?.badge ?? `S${nums[0]}`;
  return `S${nums[0]}–S${nums[nums.length - 1]}`;
};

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
  groupBadge: medium === "show" ? testGroupBadge : undefined,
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

describe("buildFranchiseStageSets, buildSeriesStageTiles & presentMedia", () => {
  it("shows clean poster-only tiles for distinct season posters and a season pill when falling back to the show-level poster", () => {
    // Show A (SciAdv): all 3 seasons carry distinct season posters (!== workArtwork), plus a rewatch of S2.
    const sciS1 = makeEntry({
      key: "sci-s1",
      workKey: "SciAdv",
      franchise: "SciAdv",
      seriesId: "show:SciAdv",
      seriesNumber: 1,
      badge: "S1",
      medium: "show",
      shape: "poster",
      artwork: "chaos-head.jpg",
      workArtwork: "sciadv-show.jpg",
      start: day(2020, 1, 1),
      end: day(2020, 1, 10),
    });
    const sciS2 = makeEntry({
      key: "sci-s2",
      workKey: "SciAdv",
      franchise: "SciAdv",
      seriesId: "show:SciAdv",
      seriesNumber: 2,
      badge: "S2",
      medium: "show",
      shape: "poster",
      artwork: "steins-gate.jpg",
      workArtwork: "sciadv-show.jpg",
      start: day(2021, 1, 1),
      end: day(2021, 1, 10),
    });
    const sciSeries = makeSeries("show:SciAdv", "Science Adventure", [sciS1, sciS2], "show");

    // Show B (Andor): S1 uses the show-level poster (artwork === workArtwork); S2 has a distinct poster.
    const andorS1 = makeEntry({
      key: "andor-s1",
      workKey: "Andor",
      franchise: "SciAdv",
      seriesId: "show:Andor",
      seriesNumber: 1,
      badge: "S1",
      medium: "show",
      shape: "poster",
      artwork: "andor-show.jpg",
      workArtwork: "andor-show.jpg",
      start: day(2022, 9, 1),
      end: day(2022, 11, 1),
    });
    const andorS2 = makeEntry({
      key: "andor-s2",
      workKey: "Andor",
      franchise: "SciAdv",
      seriesId: "show:Andor",
      seriesNumber: 2,
      badge: "S2",
      medium: "show",
      shape: "poster",
      artwork: "andor-s2.jpg",
      workArtwork: "andor-show.jpg",
      start: day(2025, 4, 1),
      end: day(2025, 5, 1),
    });
    const andorSeries = makeSeries("show:Andor", "Andor", [andorS1, andorS2], "show");

    // Show C (Mandalorian): all 3 seasons share the show-level poster (!distinctArt).
    const mandoS1 = makeEntry({
      key: "mando-s1",
      workKey: "Mando",
      franchise: "SciAdv",
      seriesId: "show:Mando",
      seriesNumber: 1,
      badge: "S1",
      medium: "show",
      shape: "poster",
      artwork: "mando-show.jpg",
      workArtwork: "mando-show.jpg",
      start: day(2021, 5, 1),
      end: day(2021, 5, 10),
    });
    const mandoS2 = makeEntry({
      key: "mando-s2",
      workKey: "Mando",
      franchise: "SciAdv",
      seriesId: "show:Mando",
      seriesNumber: 2,
      badge: "S2",
      medium: "show",
      shape: "poster",
      artwork: "mando-show.jpg",
      workArtwork: "mando-show.jpg",
      start: day(2022, 5, 1),
      end: day(2022, 5, 10),
    });
    const mandoS3 = makeEntry({
      key: "mando-s3",
      workKey: "Mando",
      franchise: "SciAdv",
      seriesId: "show:Mando",
      seriesNumber: 3,
      badge: "S3",
      medium: "show",
      shape: "poster",
      artwork: "mando-show.jpg",
      workArtwork: "mando-show.jpg",
      start: day(2023, 5, 1),
      end: day(2023, 5, 10),
    });
    const mandoSeries = makeSeries("show:Mando", "The Mandalorian", [mandoS1, mandoS2, mandoS3], "show");

    // 1-season standalone show (Obi-Wan): no parentSeries, clean poster-only tile.
    const obiWan = makeEntry({
      key: "obi-s1",
      workKey: "ObiWan",
      franchise: "SciAdv",
      seriesNumber: 1,
      badge: "S1",
      medium: "show",
      shape: "poster",
      artwork: "obi-show.jpg",
      workArtwork: "obi-show.jpg",
      start: day(2023, 1, 1),
      end: day(2023, 1, 5),
    });

    const entries = [sciS1, sciS2, mandoS1, mandoS2, andorS1, obiWan, mandoS3, andorS2];
    const franchise = makeFranchise("SciAdv", entries, [sciSeries, mandoSeries, andorSeries]);

    const sets = buildFranchiseStageSets(franchise, "series");
    // 6 narrow 2:3 posters fit in 2 lines (<= MAX_FRANCHISE_STAGE_LINES = 3), so All art is default!
    expect(sets.uncollapsedLines).toBeLessThanOrEqual(MAX_FRANCHISE_STAGE_LINES);
    expect(sets.autoCollapse).toBe(false);
    expect(sets.defaultMode).toBe("all");
    expect(sets.canCollapse).toBe(true);

    expect(sets.uncollapsed.map((t) => ({ src: t.src, badge: t.badge, scope: t.target.scope }))).toEqual([
      { src: "chaos-head.jpg", badge: undefined, scope: "entry" },
      { src: "steins-gate.jpg", badge: undefined, scope: "entry" },
      { src: "mando-show.jpg", badge: "S1–S3", scope: "series" },
      { src: "andor-show.jpg", badge: "S1", scope: "entry" },
      { src: "andor-s2.jpg", badge: undefined, scope: "entry" },
      { src: "obi-show.jpg", badge: undefined, scope: "entry" },
    ]);

    // Series stage tiles for Andor and SciAdv obey the same distinct-vs-show-poster rule.
    expect(buildSeriesStageTiles(sciSeries).map((t) => [t.src, t.badge])).toEqual([
      ["chaos-head.jpg", undefined],
      ["steins-gate.jpg", undefined],
    ]);
    expect(buildSeriesStageTiles(andorSeries).map((t) => [t.src, t.badge])).toEqual([
      ["andor-show.jpg", "S1"],
      ["andor-s2.jpg", undefined],
    ]);

    // Single-poster multi-season show ("mando-show.jpg" on all 3 seasons) has no other posters to peek behind itself.
    const mandoCollapsed = sets.collapsed.find((t) => t.key === "series:show:Mando")!;
    expect(mandoCollapsed.stacked).toBeUndefined();
    expect(mandoCollapsed.backSrcs).toBeUndefined();
    // Multi-poster show ("chaos-head.jpg", "steins-gate.jpg") fans its distinct season poster behind the front card.
    const sciCollapsed = sets.collapsed.find((t) => t.key === "series:show:SciAdv")!;
    expect(sciCollapsed.stacked).toBe(true);
    expect(sciCollapsed.backSrcs).toEqual(["chaos-head.jpg"]);

    expect(presentMedia(entries)).toEqual(["show"]);
  });

  it("auto-collapses multi-entry series into fanned stack decks only when uncollapsed lines exceed 3 lines", () => {
    // 14 narrow book covers (2 trilogies + 2 quartets) fit in 2 lines (<= 3 lines) -> stays uncollapsed ("all").
    const makeBookGroup = (prefix: string, count: number, year: number) => {
      const books = Array.from({ length: count }, (_, idx) =>
        makeEntry({
          key: `${prefix}-${idx + 1}`,
          franchise: "Books14",
          seriesId: `book:${prefix}`,
          seriesNumber: idx + 1,
          badge: `#${idx + 1}`,
          medium: "book",
          shape: "cover",
          start: day(year, idx + 1, 1),
          end: day(year, idx + 1, 10),
        }),
      );
      return { books, series: makeSeries(`book:${prefix}`, prefix, books, "book") };
    };
    const bGroups = [
      makeBookGroup("A", 3, 2020),
      makeBookGroup("B", 3, 2021),
      makeBookGroup("C", 4, 2022),
      makeBookGroup("D", 4, 2023),
    ];
    const booksFranchise = makeFranchise(
      "Books14",
      bGroups.flatMap((g) => g.books),
      bGroups.map((g) => g.series),
    );
    const bookSets = buildFranchiseStageSets(booksFranchise);
    expect(bookSets.uncollapsed).toHaveLength(14);
    expect(bookSets.uncollapsedLines).toBe(2);
    expect(bookSets.autoCollapse).toBe(false);
    expect(bookSets.defaultMode).toBe("all");
    expect(bookSets.canCollapse).toBe(true);

    // The exact same item count (14 items) as wide 16:9 game banners needs 4 lines (> 3 lines) -> auto-collapses!
    const makeGameGroup = (prefix: string, count: number, year: number) => {
      const games = Array.from({ length: count }, (_, idx) =>
        makeEntry({
          key: `${prefix}-${idx + 1}`,
          workKey: { id: `${prefix}-${idx + 1}` },
          franchise: "Games14",
          seriesId: `game:${prefix}`,
          seriesNumber: idx + 1,
          badge: `#${idx + 1}`,
          medium: "game",
          shape: "banner",
          start: day(year, idx + 1, 1),
          end: day(year, idx + 1, 10),
        }),
      );
      return { games, series: makeSeries(`game:${prefix}`, prefix, games, "game") };
    };
    const gGroups = [
      makeGameGroup("RE", 2, 2020),
      makeGameGroup("RERemake", 4, 2021),
      makeGameGroup("REVillage", 4, 2022),
      makeGameGroup("RESpin", 3, 2023),
    ];
    const soloGame = makeEntry({
      key: "re-solo",
      workKey: { id: "re-solo" },
      franchise: "Games14",
      medium: "game",
      shape: "banner",
      start: day(2024, 1, 1),
      end: day(2024, 1, 10),
    });
    const gamesFranchise = makeFranchise(
      "Games14",
      [...gGroups.flatMap((g) => g.games), soloGame],
      gGroups.map((g) => g.series),
    );

    const gameSets = buildFranchiseStageSets(gamesFranchise);
    expect(gameSets.uncollapsed).toHaveLength(14);
    expect(gameSets.uncollapsedLines).toBe(4);
    expect(gameSets.autoCollapse).toBe(true);
    expect(gameSets.defaultMode).toBe("series");
    expect(gameSets.collapsed).toHaveLength(5);
    expect(gameSets.collapsedLines).toBe(2);

    // 2-entry series gets 1 peeking back layer; 3+-entry series gets 2 peeking back layers; 1 standalone stays unstacked.
    expect(gameSets.collapsed[0]).toMatchObject({
      key: "series:game:RE",
      stacked: true,
      caption: "RE",
      captionSub: "2 entries",
      backSrcs: ["RE-2.jpg"],
      target: { scope: "series", seriesId: "game:RE", entryKey: "RE-1" },
    });
    expect(gameSets.collapsed[0].badge).toBeUndefined();
    expect(gameSets.collapsed[1]).toMatchObject({
      key: "series:game:RERemake",
      stacked: true,
      caption: "RERemake",
      captionSub: "4 entries",
      backSrcs: ["RERemake-2.jpg", "RERemake-3.jpg"],
      target: { scope: "series", seriesId: "game:RERemake", entryKey: "RERemake-1" },
    });
    expect(gameSets.collapsed[4]).toMatchObject({
      key: "re-solo",
      caption: "re-solo",
      target: { scope: "entry", entryKey: "re-solo" },
    });
    expect(gameSets.collapsed[4].captionSub).toBeUndefined();
    expect(gameSets.collapsed[4].stacked).toBeUndefined();
    expect(gameSets.uncollapsed.every((tile) => tile.caption === undefined && tile.hoverCaption === undefined)).toBe(
      true,
    );

    // Tiling collapsed stack decks records stack counts in rowConstraints.
    const collapsedLayout = tileArtworkRows(gameSets.collapsed);
    expect(collapsedLayout.rowConstraints.some((c) => (c.stacks ?? 0) > 0)).toBe(true);
  });

  it("collapses 2+ standalone items per medium into 'Other <Media>' or '<Media>' stacks with captions, leaving 1-item media unstacked", () => {
    const ot1 = makeEntry({
      key: "anh",
      franchise: "Star Wars",
      seriesId: "movie:OT",
      seriesNumber: 1,
      badge: "#1",
      medium: "movie",
      shape: "banner",
      start: day(2019, 1, 1),
      end: day(2019, 1, 1),
    });
    const ot2 = makeEntry({
      key: "esb",
      franchise: "Star Wars",
      seriesId: "movie:OT",
      seriesNumber: 2,
      badge: "#2",
      medium: "movie",
      shape: "banner",
      start: day(2019, 1, 2),
      end: day(2019, 1, 2),
    });
    const otSeries = makeSeries("movie:OT", "Original Trilogy", [ot1, ot2], "movie");

    // Dated earlier than Original Trilogy (2016 < 2019), yet "Other Movies" still always stands at the end!
    const rogue = makeEntry({
      key: "rogue",
      title: "Rogue One",
      franchise: "Star Wars",
      medium: "movie",
      shape: "banner",
      hours: 2.2,
      score: 9,
      start: day(2016, 12, 16),
      end: day(2016, 12, 16),
    });
    const solo = makeEntry({
      key: "solo",
      title: "Solo",
      franchise: "Star Wars",
      medium: "movie",
      shape: "banner",
      hours: 2.3,
      score: 7,
      start: day(2018, 5, 25),
      end: day(2018, 5, 25),
    });

    // 2 standalone books with NO book series in franchise -> collapses to "Books"
    const thrawn = makeEntry({
      key: "thrawn",
      title: "Thrawn",
      franchise: "Star Wars",
      medium: "book",
      shape: "cover",
      hours: 14,
      score: 8,
      start: day(2021, 1, 1),
      end: day(2021, 1, 10),
    });
    const kenobiBook = makeEntry({
      key: "kenobi-book",
      title: "Kenobi",
      franchise: "Star Wars",
      medium: "book",
      shape: "cover",
      hours: 12,
      score: 8,
      start: day(2021, 3, 1),
      end: day(2021, 3, 10),
    });

    // Only 1 standalone 1-season show -> stays unstacked with its own standaloneTitle ("Obi-Wan Kenobi")
    const obiShow = makeEntry({
      key: "obi-s1",
      title: "Obi-Wan Kenobi S1",
      standaloneTitle: "Obi-Wan Kenobi",
      badge: "S1",
      franchise: "Star Wars",
      medium: "show",
      shape: "poster",
      start: day(2022, 5, 1),
      end: day(2022, 6, 1),
    });

    const sw = makeFranchise("Star Wars", [rogue, solo, ot1, ot2, thrawn, kenobiBook, obiShow], [otSeries]);
    const groups = buildStandaloneGroups(sw);
    expect(groups.map((g) => [g.id, g.title, g.unitLabel])).toEqual([
      [standaloneGroupId("Star Wars", "movie"), "Other Movies", "2 films"],
      [standaloneGroupId("Star Wars", "book"), "Books", "2 books"],
    ]);

    const sets = buildFranchiseStageSets(sw, "series");
    expect(
      sets.collapsed.map((t) => ({
        caption: t.caption,
        captionSub: t.captionSub,
        medium: t.medium,
        badge: t.badge,
        stacked: t.stacked,
        scope: t.target.scope,
      })),
    ).toEqual([
      {
        caption: "Original Trilogy",
        captionSub: "2 entries",
        medium: "movie",
        badge: undefined,
        stacked: true,
        scope: "series",
      },
      { caption: "Books", captionSub: "2 books", medium: "book", badge: undefined, stacked: true, scope: "series" },
      {
        caption: "Obi-Wan Kenobi",
        captionSub: "Show",
        medium: "show",
        badge: undefined,
        stacked: undefined,
        scope: "entry",
      },
      {
        caption: "Other Movies",
        captionSub: "2 films",
        medium: "movie",
        badge: undefined,
        stacked: true,
        scope: "series",
      },
    ]);
    expect(sets.uncollapsed.every((t) => t.medium !== undefined && t.hoverCaption !== undefined)).toBe(true);
    expect(sets.uncollapsed[0].hoverCaption).toEqual({ title: "Rogue One", sub: "Movie" });
    expect(sets.uncollapsed[0].label).toBe("Rogue One (Movie)");
    expect(sets.uncollapsed.find((t) => t.key === "obi-s1")?.hoverCaption).toEqual({
      title: "Obi-Wan Kenobi",
      sub: "Show",
    });
    expect(sets.collapsed.find((t) => t.key === "obi-s1")?.label).toBe("Obi-Wan Kenobi (Show)");
    expect(buildFranchiseStageSets(sw, "chronological").collapsed.at(-1)?.caption).toBe("Other Movies");

    // Single-medium franchises omit `tile.medium` and `hoverCaption` on uncollapsed tiles.
    const singleMediumSets = buildFranchiseStageSets(makeFranchise("Ghibli", [rogue, solo], []));
    expect(singleMediumSets.uncollapsed.every((t) => t.medium === undefined && t.hoverCaption === undefined)).toBe(
      true,
    );

    // Zooming into "Other Movies" resolves its synthetic series descriptor, clean stage tiles, stats, and breadcrumbs.
    const otherMovies = findFranchiseSeries(sw, standaloneGroupId("Star Wars", "movie"))!;
    expect(otherMovies.standaloneGroup).toBe(true);
    expect(otherMovies.stats("light")).toEqual([
      { label: "Avg Score", value: "8/10", colour: expect.any(String) },
      { label: "Films", value: 2 },
      { label: "Hours", value: 4.5 },
    ]);
    const groupStage = buildSeriesStageTiles(otherMovies);
    expect(groupStage.map((t) => [t.key, t.badge, t.target])).toEqual([
      ["rogue", undefined, { scope: "entry", entryKey: "rogue", viaSeriesId: otherMovies.id }],
      ["solo", undefined, { scope: "entry", entryKey: "solo", viaSeriesId: otherMovies.id }],
    ]);

    // Breadcrumbs inside a standalone group name the entry's full title (never an "S1" badge) and preserve back-nav.
    const viaEntryState = { scope: "entry" as const, entryKey: "rogue", viaSeriesId: otherMovies.id };
    const crumbs = cardBreadcrumbs(viaEntryState, sw, otherMovies, rogue, "light");
    expect(crumbs.map((c) => [c.label, c.active])).toEqual([
      ["Star Wars", false],
      ["Other Movies", false],
      ["Rogue One", true],
    ]);

    // Stepping inside "Other Movies" keeps viaSeriesId within the group and drops it once crossing outside.
    const stepInside = stepCardZoom(viaEntryState, sw, otherMovies, rogue, "all", 1);
    expect(stepInside).toEqual({ scope: "entry", entryKey: "solo", viaSeriesId: otherMovies.id });
    const stepOut = stepCardZoom(
      { scope: "entry", entryKey: "solo", viaSeriesId: otherMovies.id },
      sw,
      otherMovies,
      solo,
      "all",
      1,
    );
    expect(stepOut).toEqual({ scope: "entry", entryKey: "anh" });

    // A 1-medium 0-series franchise never wraps 100% of itself into a single redundant standalone stack.
    const pureStandalones = makeFranchise("Ghibli", [rogue, solo], []);
    expect(buildStandaloneGroups(pureStandalones)).toEqual([]);

    // Stepping inside a standalone group visits every group member contiguously even when another
    // series or medium sits chronologically between its members.
    const lateSolo = makeEntry({
      ...solo,
      start: day(2024, 5, 25),
      end: day(2024, 5, 25),
    });
    const interleaved = makeFranchise("Star Wars", [rogue, ot1, ot2, thrawn, kenobiBook, lateSolo], [otSeries]);
    const interleavedMovies = findFranchiseSeries(interleaved, standaloneGroupId("Star Wars", "movie"))!;
    expect(
      stepCardZoom(
        { scope: "entry", entryKey: "rogue", viaSeriesId: interleavedMovies.id },
        interleaved,
        interleavedMovies,
        rogue,
        "all",
        1,
      ),
    ).toEqual({ scope: "entry", entryKey: "solo", viaSeriesId: interleavedMovies.id });
    expect(
      stepCardZoom(
        { scope: "entry", entryKey: "solo", viaSeriesId: interleavedMovies.id },
        interleaved,
        interleavedMovies,
        lateSolo,
        "all",
        1,
      ),
    ).toEqual({ scope: "entry", entryKey: "anh" });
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

    // Under "chronological" sort, roster, stage tiles, series ordering, and ←/→ stepping follow start dates.
    expect(orderEntriesChronologically([s2, rogue, s1]).map((e) => e.key)).toEqual([
      "andor-s1",
      "rogue-one",
      "andor-s2",
    ]);
    expect(
      franchiseRoster(franchise, "all", "chronological").map((item) => item.kind === "standalone" && item.entry.key),
    ).toEqual(["andor-s1", "rogue-one", "andor-s2"]);
    expect(orderedCardEntries(franchise, series, s1, "chronological").map((e) => e.key)).toEqual([
      "andor-s1",
      "rogue-one",
      "andor-s2",
    ]);
    expect(
      stepCardZoom({ scope: "entry", entryKey: "andor-s1" }, franchise, series, s1, "all", 1, "chronological"),
    ).toEqual({
      scope: "entry",
      entryKey: "rogue-one",
    });
    expect(
      stepCardZoom({ scope: "entry", entryKey: "rogue-one" }, franchise, undefined, rogue, "all", 1, "chronological"),
    ).toEqual({
      scope: "entry",
      entryKey: "andor-s2",
    });

    const prequelFirst = makeSeries(
      "movie:SW",
      "Star Wars",
      orderSeriesEntries([
        makeEntry({ key: "ep1", seriesNumber: 1, start: day(2024, 5, 1) }),
        makeEntry({ key: "ep4", seriesNumber: 4, start: day(2020, 5, 1) }),
      ]),
      "movie",
    );
    expect(sortSeriesEntries(prequelFirst, "series").map((e) => e.key)).toEqual(["ep1", "ep4"]);
    expect(sortSeriesEntries(prequelFirst, "chronological").map((e) => e.key)).toEqual(["ep4", "ep1"]);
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

    // Optical banner scaling keeps banner surface area close to portrait covers/posters (~1.21–1.26× instead of 2.74×).
    expect(stageShapeHeightScale("banner")).toBe(BANNER_STAGE_HEIGHT_SCALE);
    expect(stageShapeHeightScale("poster")).toBe(1);
    expect(stageShapeHeightScale("cover")).toBe(1);
    const bannerArea = stageEffectiveTileAspect("banner") * stageShapeHeightScale("banner");
    const posterArea = stageEffectiveTileAspect("poster") * stageShapeHeightScale("poster");
    expect(bannerArea / posterArea).toBeCloseTo(1.21, 1);

    const pairMixed = tileArtworkRows([
      { id: "game", shape: "banner" as const },
      { id: "book", shape: "cover" as const },
    ]);
    expect(pairMixed.rows.map((row) => row.length)).toEqual([2]);
    expect(pairMixed.rowConstraints).toEqual([
      {
        gaps: 1,
        aspect: Number((stageEffectiveTileAspect("banner") + stageEffectiveTileAspect("cover")).toFixed(4)),
      },
    ]);
  });
});

describe("zoomCardVertically", () => {
  const s1 = makeEntry({
    key: "andor-s1",
    franchise: "Star Wars",
    seriesId: "show:Andor",
    seriesNumber: 1,
    medium: "show",
    start: day(2022, 9, 21),
    end: day(2022, 11, 23),
  });
  const s2 = makeEntry({
    key: "andor-s2",
    franchise: "Star Wars",
    seriesId: "show:Andor",
    seriesNumber: 2,
    medium: "show",
    start: day(2025, 4, 22),
    end: day(2025, 5, 13),
  });
  const rogue = makeEntry({
    key: "rogue",
    franchise: "Star Wars",
    medium: "movie",
    start: day(2016, 12, 16),
    end: day(2016, 12, 16),
  });
  const andor = makeSeries("show:Andor", "Andor", [s1, s2], "show");
  const starWars = makeFranchise("Star Wars", [rogue, s1, s2], [andor]);

  it("zooms out from entry -> series -> franchise and stops at the top", () => {
    expect(zoomCardVertically({ scope: "entry", entryKey: "andor-s2" }, starWars, andor, s2, "all", "out")).toEqual({
      scope: "series",
      seriesId: "show:Andor",
      entryKey: "andor-s2",
    });
    expect(
      zoomCardVertically(
        { scope: "series", seriesId: "show:Andor", entryKey: "andor-s2" },
        starWars,
        andor,
        s2,
        "all",
        "out",
      ),
    ).toEqual({
      scope: "franchise",
      entryKey: "andor-s2",
    });
    expect(
      zoomCardVertically({ scope: "franchise", entryKey: "andor-s2" }, starWars, andor, s2, "all", "out"),
    ).toBeUndefined();
  });

  it("zooms in from franchise -> series -> entry and preserves the remembered entry", () => {
    expect(zoomCardVertically({ scope: "franchise", entryKey: "andor-s2" }, starWars, andor, s2, "all", "in")).toEqual({
      scope: "series",
      seriesId: "show:Andor",
      entryKey: "andor-s2",
    });
    expect(
      zoomCardVertically(
        { scope: "series", seriesId: "show:Andor", entryKey: "andor-s2" },
        starWars,
        andor,
        s2,
        "all",
        "in",
      ),
    ).toEqual({
      scope: "entry",
      entryKey: "andor-s2",
    });
    expect(
      zoomCardVertically({ scope: "entry", entryKey: "andor-s2" }, starWars, andor, s2, "all", "in"),
    ).toBeUndefined();
  });

  it("skips series for standalone entries inside a franchise and honours medium filters when zooming in", () => {
    expect(zoomCardVertically({ scope: "entry", entryKey: "rogue" }, starWars, undefined, rogue, "all", "out")).toEqual(
      {
        scope: "franchise",
        entryKey: "rogue",
      },
    );
    expect(
      zoomCardVertically({ scope: "franchise", entryKey: "rogue" }, starWars, undefined, rogue, "all", "in"),
    ).toEqual({
      scope: "entry",
      entryKey: "rogue",
    });
    // Filtering the franchise to Shows zooms down into Andor rather than the hidden movie.
    expect(
      zoomCardVertically({ scope: "franchise", entryKey: "rogue" }, starWars, undefined, rogue, "show", "in"),
    ).toEqual({
      scope: "series",
      seriesId: "show:Andor",
      entryKey: "andor-s1",
    });
  });

  it("stops at series when franchise.singleSeriesOnly collapses Franchise and Series", () => {
    const soloShow = makeFranchise("Andor", [s1, s2], [andor]);
    expect(soloShow.singleSeriesOnly).toBe(true);
    expect(
      zoomCardVertically(
        { scope: "series", seriesId: "show:Andor", entryKey: "andor-s1" },
        soloShow,
        andor,
        s1,
        "all",
        "out",
      ),
    ).toBeUndefined();
  });
});
