import { describe, expect, it } from "vitest";
import { CURRENT_YEAR, YearMonthDay } from "../../src/common/date";
import {
  averageFigure,
  bucketFor,
  bucketGroups,
  bucketLabel,
  cardBucketFor,
  cardRuns,
  finishedCardRuns,
  finishedColumns,
  finishedCount,
  foldLabel,
  genreShelf,
  IN_PROGRESS,
  seriesGroup,
  sumFigure,
  wallPopulation,
  finishedItems,
  finishedKey,
  orderedBuckets,
  wordSort,
  type FinishedExtraSort,
  type FinishedFold,
  type FinishedItem,
} from "../../src/common/finishedData";
import { genreToColour } from "../../src/utils/types";

/** A work begun and finished on New Year's Day of `year`, or one with no dates at all. */
const item = (name: string, artwork: string | undefined, year?: number) => ({
  name,
  artwork,
  franchise: "",
  startDate: year === undefined ? undefined : YearMonthDay.get(year, 1, 1),
  endDate: year === undefined ? undefined : YearMonthDay.get(year, 1, 1),
});

/** A work begun and finished on the given days, or still going where `end` is left off. */
const read = (name: string, start: [number, number], end?: [number, number]) => ({
  name,
  artwork: "a.jpg",
  franchise: "",
  startDate: YearMonthDay.get(start[0], start[1], 1),
  endDate: end && YearMonthDay.get(end[0], end[1], 1),
});

/** A work in a series, for the franchise sort: its own title, its series, and when it came out. */
const entry = (name: string, franchise: string, release?: number, start?: number) => ({
  name,
  franchise,
  artwork: "a.jpg",
  releaseDate: release === undefined ? undefined : YearMonthDay.get(release, 1, 1),
  startDate: start === undefined ? undefined : YearMonthDay.get(start, 1, 1),
});

describe("finishedItems", () => {
  it("keeps only items that have artwork, since the grid is all pictures", () => {
    const data = [item("with", "a.jpg", 2020), item("without", undefined, 2021)];

    expect(finishedItems(data, "When").map((i) => i.name)).toEqual(["with"]);
  });

  it("treats an empty artwork string as no artwork", () => {
    expect(finishedItems([item("blank", "", 2020)], "When")).toEqual([]);
  });

  it("orders by when each work was finished, newest first", () => {
    const data = [item("old", "a.jpg", 2018), item("new", "b.jpg", 2024), item("mid", "c.jpg", 2021)];

    expect(finishedItems(data, "When").map((i) => i.name)).toEqual(["new", "mid", "old"]);
  });

  it("files a long read under the year it was finished rather than the year it was begun", () => {
    // A library is a record of what was finished: a game begun years ago and finished last month
    // is part of this year's shelf, ahead of one begun and finished in between.
    const data = [read("between", [2021, 3], [2021, 6]), read("long", [2019, 1], [2024, 2])];

    expect(finishedItems(data, "When").map((i) => i.name)).toEqual(["long", "between"]);
  });

  it("puts whatever is still going ahead of everything finished, newest begun first", () => {
    const data = [
      read("finished", [2024, 1], [2024, 5]),
      read("begun earlier", [2023, 1]),
      read("begun lately", [2024, 3]),
    ];

    expect(finishedItems(data, "When").map((i) => i.name)).toEqual(["begun lately", "begun earlier", "finished"]);
  });

  it("reads the close off the caller where the model has no end, as a film finished the day it is watched", () => {
    const film = (name: string, watched: number) => ({
      ...item(name, "a.jpg"),
      startDate: YearMonthDay.get(watched, 1, 1),
    });
    const data = [film("older", 2019), film("newer", 2023)];
    const watchedOn = (entry: FinishedItem) => entry.startDate;

    expect(finishedItems(data, "When", [], watchedOn).map((i) => i.name)).toEqual(["newer", "older"]);
    expect(bucketFor("When", [], watchedOn)(data[0])).toBe("2019");
  });

  it("gathers a series together and walks it in release order", () => {
    const data = [entry("Echoes", "Metroid", 2004), entry("Breath", "Zelda", 2017), entry("Prime", "Metroid", 2002)];

    expect(finishedItems(data, "Franchise").map((i) => i.name)).toEqual(["Prime", "Echoes", "Breath"]);
  });

  it("orders a series by release rather than by when the reader met it", () => {
    // A series has an order of its own, and the order it was watched in is not it: a reader who
    // came to a trilogy at its third film would otherwise see that film lead the shelf.
    const data = [entry("First", "Saga", 1977, 2020), entry("Second", "Saga", 1980, 2001)];

    expect(finishedItems(data, "Franchise").map((i) => i.name)).toEqual(["First", "Second"]);
  });

  it("falls through to the start date where nothing carries a release, which is a Shows wall", () => {
    const data = [entry("S2", "Severance", undefined, 2025), entry("S1", "Severance", undefined, 2022)];

    expect(finishedItems(data, "Franchise").map((i) => i.name)).toEqual(["S1", "S2"]);
  });

  it("sorts a work with no franchise under its own title, not under the empty string", () => {
    // Every sheet leaves a standalone work naming itself, so a blank cell is the one case where
    // the title is what the column would have held. Collecting blanks under "" instead would put
    // every unaffiliated work in one block at the front of the wall.
    const data = [entry("Braid", "", 2008), entry("Prime", "Metroid", 2002), entry("Alan Wake", "", 2010)];

    expect(finishedItems(data, "Franchise").map((i) => i.name)).toEqual(["Alan Wake", "Braid", "Prime"]);
  });

  it("reads a whitespace-only franchise cell as blank, not as a series called space", () => {
    // Untrimmed it sorts ahead of every letter and gives the jump rail a chip with nothing on it.
    const data = [entry("Braid", " ", 2008), entry("Alan Wake", "", 2010)];

    expect(finishedItems(data, "Franchise").map((i) => i.name)).toEqual(["Alan Wake", "Braid"]);
  });

  it("still filters by artwork under the franchise sort", () => {
    const data = [item("with", "a.jpg"), item("without", undefined)];

    expect(finishedItems(data, "Franchise").map((i) => i.name)).toEqual(["with"]);
  });

  it("leaves the caller's array untouched", () => {
    const data = [item("old", "a.jpg", 2018), item("new", "b.jpg", 2024)];
    finishedItems(data, "When");

    expect(data.map((i) => i.name)).toEqual(["old", "new"]);
  });

  it("returns nothing for empty data", () => {
    expect(finishedItems([], "When")).toEqual([]);
  });
});

describe("finishedCount", () => {
  it("counts the population the grid renders rather than the data handed in", () => {
    const data = [item("with", "a.jpg", 2020), item("blank", "", 2021), item("without", undefined, 2022)];

    expect(finishedCount(data)).toBe(1);
    expect(finishedCount(data)).toBe(finishedItems(data, "When").length);
  });
});

describe("wallPopulation", () => {
  it("says what the wall is over where the wall is shorter than the library", () => {
    const data = [item("with", "a.jpg", 2020), item("blank", "", 2021), item("without", undefined, 2022)];

    expect(wallPopulation(data, "games")).toBe("1 games");
  });

  it("says nothing where the wall draws the whole library, which the rail already states", () => {
    const data = [item("one", "a.jpg", 2020), item("two", "b.jpg", 2021)];

    expect(wallPopulation(data, "games")).toBeUndefined();
    expect(wallPopulation([], "games")).toBeUndefined();
  });
});

/** One item's bucket, the sort resolved per call: the wall resolves it once and reads every card from that. */
const finishedBucket = <U extends FinishedItem>(item: U, sort: string, extras: readonly FinishedExtraSort<U>[] = []) =>
  bucketFor(sort, extras)(item);

describe("bucketFor", () => {
  it("reads the year a work was finished under When", () => {
    expect(finishedBucket(read("Zelda", [2022, 11], [2023, 2]), "When")).toBe("2023");
  });

  it("files a work still going under In progress, the run When opens on", () => {
    expect(finishedBucket(read("Reading", [2024, 1]), "When")).toBe(IN_PROGRESS);
  });

  it("reads a leading letter off the franchise under the franchise sort", () => {
    // The franchise and not the title, or an entry would light a chip beside the run it sits in:
    // "Breath of the Wild" sorts under Zelda and would otherwise label itself B.
    expect(finishedBucket(entry("Breath of the Wild", "Zelda", 2017), "Franchise")).toBe("Z");
  });

  it("falls back to the title where no franchise is recorded, as the sort does", () => {
    expect(finishedBucket(entry("Braid", "", 2008), "Franchise")).toBe("B");
  });

  it("uppercases a lowercase leading letter, so one section has one label", () => {
    expect(finishedBucket(entry("iO", "", 2013), "Franchise")).toBe("I");
  });

  it("keeps a leading digit or symbol as itself rather than dropping it", () => {
    expect(finishedBucket(entry("1080 Snowboarding", "", 1998), "Franchise")).toBe("1");
  });

  it("has no bucket where neither franchise nor title has a letter to show", () => {
    expect(finishedBucket(item("", "a.jpg"), "Franchise")).toBeNull();
  });

  it("ignores the field the other sort would have read", () => {
    // The bucket follows the sort, so the same item answers differently under each.
    const both = { ...item("Metroid Prime", "a.jpg", 2023), franchise: "Metroid" };

    expect(finishedBucket(both, "When")).toBe("2023");
    expect(finishedBucket(both, "Franchise")).toBe("M");
  });
});

describe("orderedBuckets", () => {
  it("keeps wall order rather than sorting, deduped to each bucket's first appearance", () => {
    expect(orderedBuckets(["2024", "2024", "2023", "2021"])).toEqual(["2024", "2023", "2021"]);
  });

  it("collapses a run of one bucket to a single entry, which is what both sorts produce", () => {
    // Each sort's key opens a bucket once — a year is unique, and franchise-ordered initials are
    // non-decreasing — so a rail's highlight travels one way down the page under either.
    expect(orderedBuckets(["2024", "2023", "2023", "2022"])).toEqual(["2024", "2023", "2022"]);
  });

  it("holds a bucket at its first appearance when the wall returns to it later", () => {
    // Neither sort produces this today. It is what keeps the rail's labels unique, and so what a
    // key that did return to a value it had passed would still be held together by.
    expect(orderedBuckets(["Z", "A", "Z", "B"])).toEqual(["Z", "A", "B"]);
  });

  it("contributes nothing for a card with no bucket, which carries no attribute at all", () => {
    expect(orderedBuckets(["2024", undefined, null, "", "2023"])).toEqual(["2024", "2023"]);
  });
});

describe("bucketLabel", () => {
  it("shortens a year to two digits, since the rail is one chip wide", () => {
    expect(bucketLabel("2024")).toBe("\u201924");
  });

  it("shows anything that is not a year as itself", () => {
    expect(bucketLabel("M")).toBe("M");
    expect(bucketLabel("1")).toBe("1");
  });

  it("names the run still going Now, which a chip one wide has room for", () => {
    expect(bucketLabel(IN_PROGRESS)).toBe("Now");
  });
});

describe("finishedKey", () => {
  const released = (name: string, year: number) => ({
    name,
    artwork: "a.jpg",
    franchise: "",
    startDate: YearMonthDay.get(2020, 1, 1),
    releaseDate: YearMonthDay.get(year, 1, 1),
  });

  it("tells a remake apart from the film it remakes", () => {
    // Three pairs on the movies wall share a title exactly. Keyed on the name alone React cannot
    // tell the two cards apart and may render one of the pair in place of the other.
    expect(finishedKey(released("The Lion King", 1994))).not.toBe(finishedKey(released("The Lion King", 2019)));
  });

  it("names the year a reader would disambiguate by", () => {
    expect(finishedKey(released("Rebecca", 1940))).toBe("Rebecca (1940)");
  });

  it("does not move when the watching does", () => {
    // Watching something again rewrites its watch date. A key built on that would change with it,
    // remounting the card and dropping the colour extracted from its artwork.
    const first = { ...released("Peter Pan", 1953), startDate: YearMonthDay.get(2002, 9, 11) };
    const rewatched = { ...first, startDate: YearMonthDay.get(2024, 3, 1) };

    expect(finishedKey(rewatched)).toBe(finishedKey(first));
  });

  it("falls back to the bare name where a domain dates only the watching", () => {
    // Shows carry no release date, and no two shows on record share a title.
    expect(finishedKey({ name: "Severance", artwork: "a.jpg", franchise: "" })).toBe("Severance");
  });

  it("keys on the release year, whichever day of it the sheet records", () => {
    expect(
      finishedKey({
        name: "Ocarina of Time",
        artwork: "a.jpg",
        franchise: "Zelda",
        releaseDate: YearMonthDay.get(1998, 11, 21),
      }),
    ).toBe("Ocarina of Time (1998)");
  });
});

describe("finishedColumns", () => {
  const BREAKPOINTS = ["xs", "sm", "md", "lg", "xl"] as const;

  /**
   * What Grid actually applies at each width. A size object states a value only where the count
   * changes and MUI carries the last one upward, so a table naming no `xl` is still answering
   * there — and a comparison that read the objects key by key would compare a number against
   * nothing.
   */
  const resolved = (columns: ReturnType<typeof finishedColumns>): number[] => {
    let carried = 12;
    return BREAKPOINTS.map((breakpoint) => {
      carried = columns[breakpoint] ?? carried;
      return carried;
    });
  };

  it("gives a banner two to a row on a phone and five at the widest, compact", () => {
    // Two is the floor: at 390px each card is about 190px, where three is 95px and the title
    // drawn into the artwork stops being readable.
    expect(resolved(finishedColumns(true, "Compact"))).toEqual([6, 4, 3, 12 / 5, 2]);
  });

  it("gives a banner the whole width on a phone and three to a row from md up, large", () => {
    expect(resolved(finishedColumns(true, "Large"))).toEqual([12, 6, 4, 4, 4]);
  });

  it("steps a poster one card denser than a banner at every width", () => {
    // Portrait artwork is two thirds as wide as it is tall against a banner's sixteen ninths, so
    // one more to the row is what holds the two walls to comparable heights.
    for (const density of ["Compact", "Large"] as const) {
      const banners = resolved(finishedColumns(true, density));
      const posters = resolved(finishedColumns(false, density));

      posters.forEach((poster, index) => expect(poster).toBeLessThan(banners[index]));
    }
  });

  it("never draws a compact card wider than a large one, at any width or either shape", () => {
    // The two densities are a floor and a ceiling on one wall rather than two independent
    // layouts: the toggle only ever adds size, whichever width the reader is at.
    for (const landscape of [true, false]) {
      const compact = resolved(finishedColumns(landscape, "Compact"));
      const large = resolved(finishedColumns(landscape, "Large"));

      compact.forEach((columns, index) => expect(columns).toBeLessThanOrEqual(large[index]));
    }
  });

  it("fills every row with a whole number of cards, so no row ends in a part card", () => {
    // A fractional size is fine — Grid resolves one as `calc(100% * size / columns)` — but a
    // count that does not divide twelve leaves a gap the width of the remainder on every row.
    // Compared with a tolerance because a twelfth of five is not exact in binary.
    for (const landscape of [true, false]) {
      for (const density of ["Compact", "Large"] as const) {
        for (const columns of resolved(finishedColumns(landscape, density))) {
          expect(12 / columns).toBeCloseTo(Math.round(12 / columns), 10);
        }
      }
    }
  });
});

describe("a caller's own sort", () => {
  const scored = (name: string, score: number | undefined, year: number) => ({ ...item(name, "a.jpg", year), score });
  const byScore = [{ label: "Score", value: (entry: { score?: number }) => entry.score }];

  it("orders highest first, breaking a tie by the newer date", () => {
    const items = [scored("old nine", 9, 2010), scored("seven", 7, 2020), scored("new nine", 9, 2024)];
    expect(finishedItems(items, "Score", byScore).map((entry) => entry.name)).toEqual([
      "new nine",
      "old nine",
      "seven",
    ]);
  });

  it("puts an item with no figure last rather than first, and keeps a figure of zero in its place", () => {
    const items = [scored("unscored", undefined, 2024), scored("zero", 0, 2020), scored("five", 5, 2018)];
    expect(finishedItems(items, "Score", byScore).map((entry) => entry.name)).toEqual(["five", "zero", "unscored"]);
  });

  it("orders the items with no figure newest first among themselves, as every order settles a tie", () => {
    const items = [scored("old", undefined, 2010), scored("scored", 5, 2018), scored("new", undefined, 2024)];
    expect(finishedItems(items, "Score", byScore).map((entry) => entry.name)).toEqual(["scored", "new", "old"]);
  });

  it("still filters by artwork", () => {
    const items = [scored("shown", 8, 2020), { ...scored("hidden", 9, 2021), artwork: undefined }];
    expect(finishedItems(items, "Score", byScore).map((entry) => entry.name)).toEqual(["shown"]);
  });

  it("buckets on the figure itself unless the sort names a coarser bucket", () => {
    expect(finishedBucket(scored("nine", 9, 2020), "Score", byScore)).toBe("9");
    expect(finishedBucket(scored("unscored", undefined, 2020), "Score", byScore)).toBeNull();
    const byPages = [
      {
        label: "Pages",
        value: (entry: { score?: number }) => entry.score,
        bucket: (v: number) => `${Math.floor(v / 100) * 100}+`,
      },
    ];
    expect(finishedBucket(scored("long", 772, 2020), "Pages", byPages)).toBe("700+");
  });

  it("falls through to the built-in orders when the sort is not one of the caller's", () => {
    const items = [scored("a", 1, 2010), scored("b", 2, 2020)];
    expect(finishedItems(items, "When", byScore).map((entry) => entry.name)).toEqual(["b", "a"]);
  });
});

describe("a caller's word shelf", () => {
  const networked = (name: string, network: string, year: number) => ({ ...item(name, "a.jpg", year), network });
  const byNetwork: readonly FinishedExtraSort<ReturnType<typeof networked>>[] = [
    { label: "Network", word: (show) => show.network },
  ];

  it("puts the biggest shelf first, newest first within it", () => {
    const shows = [networked("bbc old", "BBC", 2018), networked("hbo", "HBO", 2024), networked("bbc new", "BBC", 2022)];

    expect(finishedItems(shows, "Network", byNetwork).map((show) => show.name)).toEqual(["bbc new", "bbc old", "hbo"]);
  });

  it("breaks a tie between shelves by name, so two walls of one library shelve alike", () => {
    const shows = [networked("hbo", "HBO", 2024), networked("amc", "AMC", 2020)];

    expect(finishedItems(shows, "Network", byNetwork).map((show) => show.name)).toEqual(["amc", "hbo"]);
  });

  it("puts a blank cell last whatever its count, under a heading naming what it lacks", () => {
    const shows = [networked("none a", "", 2024), networked("none b", "", 2023), networked("bbc", "BBC", 2020)];
    const wall = finishedItems(shows, "Network", byNetwork);

    expect(wall.map((show) => show.name)).toEqual(["bbc", "none a", "none b"]);
    expect(bucketGroups(wall, "Network", byNetwork).map((group) => group.label)).toEqual(["BBC", "No network"]);
  });

  it("opens each shelf once, so the rail's highlight only travels down the page", () => {
    const shows = [
      networked("a", "BBC", 2020),
      networked("b", "HBO", 2021),
      networked("c", "BBC", 2022),
      networked("d", "HBO", 2023),
      networked("e", "AMC", 2024),
    ];
    const wall = finishedItems(shows, "Network", byNetwork);
    const labels = wall.map(bucketFor("Network", byNetwork));

    expect(orderedBuckets(labels)).toEqual(bucketGroups(wall, "Network", byNetwork).map((group) => group.label));
  });

  it("is what a heading asks for its swatch, and a figure sort is not", () => {
    const genres = [genreShelf<{ genre: string }>("light"), { label: "Pages", value: () => 1 }];

    expect(wordSort("Genre", genres)?.colour?.("Horror")).toBe(genreToColour("Horror", "light"));
    expect(wordSort("Pages", genres)).toBeUndefined();
    expect(wordSort("When", genres)).toBeUndefined();
  });
});

describe("the built-in sort names", () => {
  const scored = (name: string, score: number | undefined, year: number) => ({ ...item(name, "a.jpg", year), score });
  const shadowing = [{ label: "When", value: (entry: { score?: number }) => entry.score }];

  it("answer for the wall and the marker alike, whatever a caller's sort is named", () => {
    const items = [scored("old ten", 10, 2010), scored("new one", 1, 2024)];
    expect(finishedItems(items, "When", shadowing).map((entry) => entry.name)).toEqual(["new one", "old ten"]);
    expect(finishedBucket(scored("old ten", 10, 2010), "When", shadowing)).toBe("2010");
  });
});

describe("bucketGroups", () => {
  it("cuts franchise shelves by franchise, where the wall's headings read the initial", () => {
    const wall = finishedItems(
      [entry("Halo 3", "Halo", 2007), entry("Hades", "", 2020), entry("Halo 2", "Halo", 2004)],
      "Franchise",
    );

    expect(bucketGroups(wall, "Franchise").map((group) => [group.label, group.items.length])).toEqual([["H", 3]]);
    expect(
      bucketGroups(wall, "Franchise", [], undefined, true).map((group) => [group.label, group.items.length]),
    ).toEqual([
      ["Hades", 1],
      ["Halo", 2],
    ]);
  });

  it("cuts the wall where the bucket changes, keeping the order it was handed", () => {
    const wall = [item("a", "a.jpg", CURRENT_YEAR), item("b", "b.jpg", CURRENT_YEAR), item("c", "c.jpg", 2019)];

    expect(bucketGroups(wall, "When").map((group) => [group.label, group.items.length])).toEqual([
      [String(CURRENT_YEAR), 2],
      ["2019", 1],
    ]);
  });

  it("opens a second group where a sort returns to a bucket it has passed, rather than filing the cards hundreds above", () => {
    const wall = [item("a", "a.jpg", 2020), item("b", "b.jpg", 2019), item("c", "c.jpg", 2020)];

    expect(bucketGroups(wall, "When").map((group) => group.label)).toEqual(["2020", "2019", "2020"]);
  });

  it("stands everything still going under one run ahead of the years", () => {
    const wall = finishedItems(
      [read("done", [2023, 1], [2023, 4]), read("a", [2024, 1]), read("b", [2024, 2])],
      "When",
    );

    expect(bucketGroups(wall, "When").map((group) => [group.label, group.items.length])).toEqual([
      [IN_PROGRESS, 2],
      ["2023", 1],
    ]);
  });

  it("names the unbucketed group after the field the wall is ordered by", () => {
    // Neither a franchise nor a title to take a letter from.
    const wall = [item("", "a.jpg")];

    expect(bucketGroups(wall, "Franchise")[0].label).toBe("No franchise");
  });

  it("names it after a caller's own order when that is what is in play", () => {
    const scored: readonly FinishedExtraSort<ReturnType<typeof item>>[] = [{ label: "Score", value: () => undefined }];
    const wall = [item("a", "a.jpg", CURRENT_YEAR)];

    expect(bucketGroups(wall, "Score", scored)[0].label).toBe("No score");
  });
});

describe("cardRuns", () => {
  const entry = (name: string, series: string, year: number) => ({ ...item(name, "a.jpg", year), series });
  const seriesOf = (book: { series: string }) => book.series || undefined;
  const cards = (runs: ReturnType<typeof cardRuns<ReturnType<typeof entry>>>) =>
    runs.map((run) => [run.label, run.items.map((card) => card.members.map((member) => member.name).join("+"))]);

  it("draws a card per item where nothing groups them", () => {
    const wall = [entry("a", "Saga", 2024), entry("b", "Saga", 2024)];

    expect(cards(cardRuns(bucketGroups(wall, "When")))).toEqual([["2024", ["a", "b"]]]);
  });

  it("folds a series into one card at its first entry's place, fronted by that entry", () => {
    const wall = [entry("one", "Saga", 2024), entry("solo", "", 2024), entry("two", "Saga", 2024)];

    expect(cards(cardRuns(bucketGroups(wall, "When"), seriesOf))).toEqual([["2024", ["one+two", "solo"]]]);
  });

  it("keeps a series on every run it reaches rather than filing it under one", () => {
    // A series finished across two years belongs to both years' shelves.
    const wall = finishedItems(
      [entry("new", "Saga", 2024), entry("old", "Saga", 2023), entry("older", "Saga", 2023)],
      "When",
    );

    expect(cards(cardRuns(bucketGroups(wall, "When"), seriesOf))).toEqual([
      ["2024", ["new"]],
      ["2023", ["old+older"]],
    ]);
  });

  it("leaves an item standing alone as a card of its own, however many stand alone beside it", () => {
    const wall = [entry("a", "", 2024), entry("b", "", 2024)];

    expect(cards(cardRuns(bucketGroups(wall, "When"), seriesOf))).toEqual([["2024", ["a", "b"]]]);
  });
});

describe("foldLabel", () => {
  it("uses labelOf where provided, falling back to the grouping key", () => {
    const plain = { labels: ["Books", "Series"] as const, of: (x: { series: string }) => x.series };
    const disambiguated = {
      labels: ["Seasons", "Shows"] as const,
      of: (x: { name: string; art: string }) => `${x.name}\0${x.art}`,
      labelOf: (x: { name: string }) => x.name,
    };

    expect(foldLabel(plain, { series: "Saga" })).toBe("Saga");
    expect(foldLabel(disambiguated, { name: "Andor", art: "a.jpg" })).toBe("Andor");
  });
});

describe("seriesGroup and figure aggregators", () => {
  it("trims whitespace and treats blank series as standalone", () => {
    expect(seriesGroup({ series: " Stormlight " })).toBe("Stormlight");
    expect(seriesGroup({ series: "   " })).toBeUndefined();
    expect(seriesGroup({ series: "" })).toBeUndefined();
  });

  it("averages defined figures and ignores undefined entries, preserving zero", () => {
    const avg = averageFigure((x: { score?: number }) => x.score);
    expect(avg([{ score: 8 }, { score: undefined }, { score: 10 }])).toBe(9);
    expect(avg([{ score: 0 }, { score: 4 }])).toBe(2);
    expect(avg([{ score: undefined }])).toBeUndefined();
  });

  it("sums defined figures and returns undefined when none are defined", () => {
    const total = sumFigure((x: { pages?: number }) => x.pages);
    expect(total([{ pages: 300 }, { pages: undefined }, { pages: 450 }])).toBe(750);
    expect(total([{ pages: 0 }])).toBe(0);
    expect(total([{ pages: undefined }])).toBeUndefined();
  });
});

describe("finishedCardRuns (global Series mode)", () => {
  interface SeriesEntry extends FinishedItem {
    series: string;
    genre: string;
    score?: number;
    pages?: number;
  }

  const work = (
    name: string,
    opts: {
      series?: string;
      franchise?: string;
      genre?: string;
      start?: [number, number];
      end?: [number, number];
      release?: number;
      score?: number;
      pages?: number;
      artwork?: string;
    } = {},
  ): SeriesEntry => ({
    name,
    artwork: opts.artwork === undefined ? "a.jpg" : opts.artwork,
    franchise: opts.franchise ?? "",
    series: opts.series ?? "",
    genre: opts.genre ?? "Fantasy",
    startDate: opts.start ? YearMonthDay.get(opts.start[0], opts.start[1], 1) : undefined,
    endDate: opts.end ? YearMonthDay.get(opts.end[0], opts.end[1], 1) : undefined,
    releaseDate: opts.release !== undefined ? YearMonthDay.get(opts.release, 1, 1) : undefined,
    score: opts.score,
    pages: opts.pages,
  });

  const fold: FinishedFold<SeriesEntry> = {
    labels: ["Books", "Series"],
    of: seriesGroup,
    scope: "series",
  };

  it("folds a multi-year series into one card placed strictly at when it was first met, fronted by the earliest entry met", () => {
    const data = [
      work("Book 3", { series: "Saga", start: [2024, 2], end: [2024, 4], release: 2020 }),
      // Reader started mid-series in 2021 — Book 2 fronts the series and dates it to 2021.
      work("Book 2", { series: "Saga", start: [2021, 5], end: [2021, 6], release: 2018 }),
      work("Book 1", { series: "Saga", start: [2022, 1], end: [2022, 2], release: 2015 }),
      work("Standalone", { start: [2023, 3], end: [2023, 4] }),
    ];

    const runs = finishedCardRuns(data, "When", [], undefined, false, fold);
    expect(runs.map((r) => [r.label, r.items.map((c) => c.item.name)])).toEqual([
      ["2023", ["Standalone"]],
      ["2021", ["Book 2"]],
    ]);
    expect(runs[1].items[0].members.map((m) => m.name)).toEqual(["Book 2", "Book 1", "Book 3"]);
  });

  it("has no In progress bucket in Series mode, placing open series and open standalones under their first-met year", () => {
    const data = [
      work("Saga 1", { series: "Saga", start: [2020, 4], end: [2020, 5] }),
      work("Saga 2 (open)", { series: "Saga", start: [2025, 1] }),
      work("Solo (open)", { start: [2024, 6] }),
      work("Undated", {}),
    ];

    const runs = finishedCardRuns(data, "When", [], undefined, false, fold);
    expect(runs.map((r) => [r.label, r.items.map((c) => c.item.name)])).toEqual([
      ["2024", ["Solo (open)"]],
      ["2020", ["Saga 1"]],
      ["No when", ["Undated"]],
    ]);
    // cardBucketFor agrees with finishedCardRuns for the scroll marker.
    const bucket = cardBucketFor<SeriesEntry>("When", [], undefined, true);
    expect(runs.flatMap((r) => r.items).map(bucket)).toEqual(["2024", "2020", null]);
  });

  it("aggregates figure sorts across folded series members (average Score, total Pages) for both order and buckets", () => {
    const sorts: readonly FinishedExtraSort<SeriesEntry>[] = [
      {
        label: "Score",
        value: (b) => b.score,
        groupValue: averageFigure((b: SeriesEntry) => b.score),
        bucket: (v) => String(Math.round(v)),
      },
      {
        label: "Pages",
        value: (b) => b.pages,
        groupValue: sumFigure((b: SeriesEntry) => b.pages),
        bucket: (p) => (p >= 1000 ? `${Math.floor(p / 1000)}k+` : `${Math.floor(p / 100) * 100}+`),
      },
    ];
    const data = [
      // Series A: avg score 8.5 (buckets to "9"), total pages 1200 (buckets to "1k+").
      work("A1", { series: "Series A", start: [2020, 1], score: 7, pages: 500 }),
      work("A2", { series: "Series A", start: [2021, 1], score: 10, pages: 700 }),
      // Solo B: score 9 (beats 8.5), pages 800 (below 1200).
      work("Solo B", { start: [2022, 1], score: 9, pages: 800 }),
    ];

    const byScore = finishedCardRuns(data, "Score", sorts, undefined, false, fold);
    expect(byScore.map((r) => [r.label, r.items.map((c) => c.item.name)])).toEqual([["9", ["Solo B", "A1"]]]);

    const byPages = finishedCardRuns(data, "Pages", sorts, undefined, false, fold);
    expect(byPages.map((r) => [r.label, r.items.map((c) => c.item.name)])).toEqual([
      ["1k+", ["A1"]],
      ["800+", ["Solo B"]],
    ]);

    const pageBucket = cardBucketFor<SeriesEntry>("Pages", sorts, undefined, true);
    expect(byPages.flatMap((r) => r.items).map(pageBucket)).toEqual(["1k+", "800+"]);
  });

  it("resolves word sorts from the fronting (earliest met) entry and sizes shelves by folded card count", () => {
    const sorts: readonly FinishedExtraSort<SeriesEntry>[] = [{ label: "Genre", word: (b) => b.genre }];
    const data = [
      // One 3-book Fantasy series (1 folded card) vs two Sci-Fi standalones (2 folded cards).
      work("F1", { series: "Epic", genre: "Fantasy", start: [2020, 1] }),
      work("F2", { series: "Epic", genre: "Horror", start: [2021, 1] }),
      work("F3", { series: "Epic", genre: "Horror", start: [2022, 1] }),
      work("S1", { genre: "Sci-Fi", start: [2023, 1] }),
      work("S2", { genre: "Sci-Fi", start: [2024, 1] }),
    ];

    const runs = finishedCardRuns(data, "Genre", sorts, undefined, false, fold);
    expect(runs.map((r) => [r.label, r.items.map((c) => c.item.name)])).toEqual([
      ["Sci-Fi", ["S2", "S1"]],
      ["Fantasy", ["F1"]],
    ]);
  });

  it("keeps Franchise shelves grouping related series together", () => {
    const data = [
      work("OT 1", { series: "Original", franchise: "Star Wars", start: [2015, 1], release: 1977 }),
      work("OT 2", { series: "Original", franchise: "Star Wars", start: [2016, 1], release: 1980 }),
      work("PT 1", { series: "Prequels", franchise: "Star Wars", start: [2017, 1], release: 1999 }),
      work("Dune", { franchise: "Dune", start: [2021, 1], release: 2021 }),
    ];

    const shelves = finishedCardRuns(data, "Franchise", [], undefined, true, fold);
    expect(shelves.map((r) => [r.label, r.items.map((c) => c.item.name)])).toEqual([
      ["Dune", ["Dune"]],
      ["Star Wars", ["OT 1", "PT 1"]],
    ]);
  });

  it("drops entries without artwork before electing the fronting entry and preserves Entry mode when fold is omitted", () => {
    const data = [
      work("Missing art", { series: "Saga", start: [2018, 1], end: [2018, 2], artwork: "" }),
      work("Has art", { series: "Saga", start: [2020, 1], end: [2020, 2] }),
      work("Open entry", { series: "Saga", start: [2024, 1] }),
    ];

    const foldedRuns = finishedCardRuns(data, "When", [], undefined, false, fold);
    expect(foldedRuns.map((r) => [r.label, r.items.map((c) => c.item.name)])).toEqual([["2020", ["Has art"]]]);
    expect(foldedRuns[0].items[0].members.map((m) => m.name)).toEqual(["Has art", "Open entry"]);

    const entryRuns = finishedCardRuns(data, "When");
    expect(entryRuns.map((r) => [r.label, r.items.map((c) => c.item.name)])).toEqual([
      [IN_PROGRESS, ["Open entry"]],
      ["2020", ["Has art"]],
    ]);
    const entryBucket = cardBucketFor<SeriesEntry>("When");
    expect(entryRuns.flatMap((r) => r.items).map(entryBucket)).toEqual([IN_PROGRESS, "2020"]);
  });
});
