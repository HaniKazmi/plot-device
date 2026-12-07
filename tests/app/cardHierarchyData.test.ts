import { describe, expect, it } from "vitest";
import { buildCardHierarchy } from "../../src/app/cardHierarchyData";
import { toOmniItems } from "../../src/app/library";
import {
  franchiseRoster,
  orderedCardEntries,
  resolveInitialZoom,
  standaloneGroupId,
  stepCardZoom,
} from "../../src/common/cardHierarchy";
import { YearMonthDay } from "../../src/common/date";
import { bookItemKey } from "../../src/book/statsData";
import { seasonKey } from "../../src/show/cardData";
import { movieItemKey } from "../../src/movie/statsData";
import { book } from "../fixtures/books";
import { videoGame } from "../fixtures/gameRows";
import { library } from "../fixtures/library";
import { movie } from "../fixtures/movies";
import { showSeasons } from "../fixtures/shows";

const TODAY = YearMonthDay.get(2026, 9, 1);
const day = (year: number, month: number, date: number) => YearMonthDay.get(year, month, date);

describe("buildCardHierarchy", () => {
  it("composes cross-media franchises with per-medium series, mosaic works, rank and dossier rows", () => {
    const shows = showSeasons(
      { name: "The Witcher", franchise: "Witcher", network: "Netflix", artwork: "witcher-show.jpg" },
      { s: 1, startDate: day(2020, 1, 2), endDate: day(2020, 1, 20), minutes: 480 },
      { s: 2, startDate: day(2022, 1, 14), endDate: day(2022, 1, 30), minutes: 460 },
    );
    const books = [
      book({
        name: "Sword of Destiny",
        franchise: "Witcher",
        series: "Witcher",
        seriesNumber: 2,
        hours: 12,
        score: 9,
        startDate: day(2020, 3, 3),
        endDate: day(2020, 3, 26),
        artwork: "b2.jpg",
      }),
      book({
        name: "The Last Wish",
        franchise: "Witcher",
        series: "Witcher",
        seriesNumber: 1,
        hours: 10,
        score: 8,
        startDate: day(2020, 2, 20),
        endDate: day(2020, 2, 25),
        artwork: "b1.jpg",
      }),
    ];
    const games = [
      videoGame({
        name: "Witcher 2",
        franchise: "Witcher",
        series: "Witcher",
        seriesNumber: 2,
        hours: 40,
        startDate: day(2015, 5, 17),
        endDate: day(2015, 7, 12),
        artwork: "g2.jpg",
      }),
      videoGame({
        name: "Witcher 3",
        franchise: "Witcher",
        series: "Witcher",
        seriesNumber: 3,
        hours: 120,
        startDate: day(2017, 11, 28),
        endDate: day(2018, 7, 8),
        artwork: "g3.jpg",
      }),
    ];
    const films = [
      movie({
        name: "Nightmare of the Wolf",
        franchise: "Witcher",
        minutes: 83,
        score: 7,
        startDate: day(2021, 9, 23),
        artwork: "wolf.jpg",
      }),
      movie({
        name: "Arrival",
        franchise: "Arrival",
        minutes: 116,
        score: 9,
        startDate: day(2016, 11, 11),
        artwork: "arrival.jpg",
      }),
    ];

    const lib = library({ game: games, show: shows, movie: films, book: books });
    const items = toOmniItems(lib);
    const hierarchy = buildCardHierarchy(lib, items, TODAY);

    const witcher = hierarchy.forFranchise("Witcher")!;
    expect(witcher.entries).toHaveLength(7);
    expect(witcher.singleSeriesOnly).toBe(false);
    expect(witcher.media).toEqual(["game", "show", "movie", "book"]);
    expect(witcher.series.map((s) => [s.id, s.entries.length])).toEqual([
      ["game:Witcher", 2],
      ["show:The Witcher", 2],
      ["book:Witcher", 2],
    ]);

    // Books series entries are ordered by seriesNumber (#1 then #2), even though #2 was listed first.
    const bookSeries = hierarchy.forSeries("book:Witcher")!.series;
    expect(bookSeries.entries.map((e) => e.title)).toEqual(["The Last Wish", "Sword of Destiny"]);
    expect(bookSeries.distinctArt).toBe(true);

    // Franchise vitals include rank #1 of 2 (ahead of Arrival).
    expect(witcher.stats("light")).toContainEqual({ label: "Rank of 2", value: "#1" });
    const ledger = Object.fromEntries(witcher.rows("light").map((r) => [r.label, r.value]));
    expect(ledger["Best rated"]).toBe("Sword of Destiny, 9/10");
    expect(ledger["Longest game"]).toBe("Witcher 3, 120 hours");

    // Standalone Arrival opens directly at entry scope.
    const arrivalLookup = hierarchy.forEntry(movieItemKey(films[1]))!;
    expect(resolveInitialZoom(arrivalLookup.franchise, arrivalLookup.series, arrivalLookup.entry.key, "entry")).toEqual(
      { scope: "entry", entryKey: arrivalLookup.entry.key },
    );
  });

  it("marks a standalone multi-season show as singleSeriesOnly", () => {
    const severance = showSeasons(
      { name: "Severance", franchise: "Severance", artwork: "sev.jpg" },
      { s: 1, startDate: day(2022, 2, 18), endDate: day(2022, 4, 8) },
      { s: 2, startDate: day(2025, 1, 17), endDate: day(2025, 3, 21) },
    );
    const lib = library({ show: severance });
    const hierarchy = buildCardHierarchy(lib, toOmniItems(lib), TODAY);

    const resolved = hierarchy.forEntry(seasonKey(severance[1]))!;
    expect(resolved.franchise?.singleSeriesOnly).toBe(true);
    expect(resolved.series?.id).toBe("show:Severance");
    expect(resolveInitialZoom(resolved.franchise, resolved.series, resolved.entry.key, "franchise")).toEqual({
      scope: "series",
      seriesId: "show:Severance",
      entryKey: seasonKey(severance[1]),
    });
  });

  it("resolves a multi-book series even when each book fell back to its own title in the Franchise column", () => {
    const rev1 = book({
      name: "Revelation Space",
      franchise: "Revelation Space",
      series: "Inhibitor Sequence",
      seriesNumber: 1,
      startDate: day(2021, 1, 1),
      endDate: day(2021, 1, 15),
    });
    const rev2 = book({
      name: "Redemption Ark",
      franchise: "Redemption Ark",
      series: "Inhibitor Sequence",
      seriesNumber: 2,
      startDate: day(2021, 2, 1),
      endDate: day(2021, 2, 15),
    });
    const lib = library({ book: [rev2, rev1] });
    const hierarchy = buildCardHierarchy(lib, toOmniItems(lib), TODAY);

    const lookup = hierarchy.forEntry(bookItemKey(rev2))!;
    expect(lookup.series?.title).toBe("Inhibitor Sequence");
    expect(lookup.series?.entries.map((e) => e.title)).toEqual(["Revelation Space", "Redemption Ark"]);
    expect(hierarchy.forSeries("book:Inhibitor Sequence")?.franchise).toBeUndefined();
  });

  it("keeps rewatched seasons distinct in lookup and arrow stepping, and omits 0-hour Longest game", () => {
    const shows = showSeasons(
      { name: "Andor", franchise: "Star Wars", artwork: "andor.jpg" },
      { s: 1, startDate: day(2022, 9, 21), endDate: day(2022, 11, 23) },
      { s: 1, startDate: day(2025, 4, 1), endDate: day(2025, 4, 15) },
      { s: 2, startDate: day(2025, 4, 22), endDate: day(2025, 5, 13) },
    );
    const games = [
      videoGame({ name: "KOTOR", franchise: "Star Wars", hours: undefined, startDate: day(2020, 1, 1) }),
      videoGame({ name: "KOTOR II", franchise: "Star Wars", hours: 0, startDate: day(2020, 2, 1) }),
    ];
    const lib = library({ show: shows, game: games });
    const hierarchy = buildCardHierarchy(lib, toOmniItems(lib), TODAY);

    const firstWatch = hierarchy.forEntry(seasonKey(shows[0]))!;
    const secondWatch = hierarchy.forEntry(seasonKey(shows[1]))!;
    expect(firstWatch.entry.key).not.toBe(secondWatch.entry.key);

    const step1 = stepCardZoom(
      { scope: "entry", entryKey: firstWatch.entry.key },
      firstWatch.franchise,
      firstWatch.series,
      firstWatch.entry,
      "all",
      1,
    )!;
    expect(step1.entryKey).toBe(secondWatch.entry.key);

    const step2 = stepCardZoom(step1, secondWatch.franchise, secondWatch.series, secondWatch.entry, "all", 1)!;
    expect(step2.entryKey).toBe(seasonKey(shows[2]));

    expect(firstWatch.franchise!.rows("light").map((r) => r.label)).not.toContain("Longest game");
  });

  it("does not leak cross-franchise series into another franchise, deduplicates colliding keys, and keeps same-title shows apart", () => {
    const games = [
      videoGame({ name: "FF7", franchise: "Final Fantasy", series: "Final Fantasy", startDate: day(2020, 1, 1) }),
      videoGame({ name: "FF8", franchise: "Final Fantasy", series: "Final Fantasy", startDate: day(2020, 2, 1) }),
      // Crossover entry pointing at the Final Fantasy series while belonging to Kingdom Hearts (3 entries total in KH).
      videoGame({
        name: "KH: Melody",
        franchise: "Kingdom Hearts",
        series: "Final Fantasy",
        startDate: day(2021, 1, 1),
      }),
      videoGame({ name: "Kingdom Hearts", franchise: "Kingdom Hearts", startDate: day(2019, 1, 1) }),
      videoGame({ name: "Kingdom Hearts II", franchise: "Kingdom Hearts", startDate: day(2019, 6, 1) }),
    ];
    const duplicateMovies = [
      movie({ name: "Dune", franchise: "Dune", startDate: day(2021, 10, 22) }),
      movie({ name: "Dune", franchise: "Dune", startDate: day(2021, 10, 22) }),
    ];
    const sameTitleShows = [
      ...showSeasons(
        { name: "Avatar", showId: "Avatar", franchise: "Avatar" },
        { s: 1, startDate: day(2020, 5, 1), endDate: day(2020, 5, 10) },
        { s: 2, startDate: day(2020, 5, 11), endDate: day(2020, 5, 20) },
      ),
      ...showSeasons(
        { name: "Avatar", showId: "Avatar#2", franchise: "Avatar" },
        { s: 1, startDate: day(2024, 2, 22), endDate: day(2024, 3, 1) },
        { s: 2, startDate: day(2026, 3, 1), endDate: day(2026, 3, 15) },
      ),
    ];

    const lib = library({ game: games, movie: duplicateMovies, show: sameTitleShows });
    const hierarchy = buildCardHierarchy(lib, toOmniItems(lib), TODAY);

    const kh = hierarchy.forFranchise("Kingdom Hearts")!;
    expect(kh.series).toEqual([]);
    expect(kh.singleSeriesOnly).toBe(false);
    expect(franchiseRoster(kh, "all").every((item) => item.kind === "standalone")).toBe(true);
    expect(orderedCardEntries(kh, undefined, kh.entries[0]).map((e) => e.title)).toEqual([
      "Kingdom Hearts",
      "Kingdom Hearts II",
      "KH: Melody",
    ]);

    const dune = hierarchy.forFranchise("Dune")!;
    expect(dune.entries).toHaveLength(1);

    const avatar = hierarchy.forFranchise("Avatar")!;
    expect(avatar.series.map((s) => [s.id, s.entries.length])).toEqual([
      ["show:Avatar", 2],
      ["show:Avatar#2", 2],
    ]);
    expect(avatar.singleSeriesOnly).toBe(false);

    // Cross-media standalone groups are registered directly in lookup.forSeries.
    const mixedLib = library({
      game: [
        videoGame({ name: "Jedi 1", franchise: "SW", series: "Jedi", startDate: day(2020, 1, 1) }),
        videoGame({ name: "Jedi 2", franchise: "SW", series: "Jedi", startDate: day(2023, 1, 1) }),
      ],
      movie: [
        movie({ name: "Rogue One", franchise: "SW", startDate: day(2016, 12, 16), score: 9, minutes: 133 }),
        movie({ name: "Solo", franchise: "SW", startDate: day(2018, 5, 25), score: 7, minutes: 135 }),
      ],
    });
    const mixedHierarchy = buildCardHierarchy(mixedLib, toOmniItems(mixedLib), TODAY);
    const moviesBucket = mixedHierarchy.forSeries(standaloneGroupId("SW", "movie"));
    expect(moviesBucket?.series.title).toBe("Movies");
    expect(moviesBucket?.series.standaloneGroup).toBe(true);
    expect(moviesBucket?.franchise?.franchise).toBe("SW");
  });
});
