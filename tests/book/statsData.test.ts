import { describe, expect, it } from "vitest";
import { CURRENT_YEAR, YearMonthDay } from "../../src/common/date";
import {
  bookGroupValue,
  bookHeroStats,
  bookKey,
  bookTotals,
  booksInYear,
  bySeriesThenRelease,
  currentlyReading,
  daysReading,
  earliestYear,
  groupBooksBy,
  measureOf,
  perBookAverages,
  readAlongside,
  seriesSpans,
  statsCardLabelReading,
  yearlyAverages,
} from "../../src/book/statsData";
import { book } from "../fixtures/books";

const today = YearMonthDay.get(2026, 9, 2);

describe("measureOf", () => {
  const books = [book({ hours: 12.4, pages: 694 }), book({ hours: 1.5, pages: 299 })];

  it("counts books, floors the hours once over the sum, and sums pages exactly", () => {
    expect(measureOf(books, "Books")).toBe(2);
    // 13.9 floored once, not 12 + 1 floored per book.
    expect(measureOf(books, "Hours")).toBe(13);
    expect(measureOf(books, "Pages")).toBe(993);
  });
});

describe("bookGroupValue", () => {
  it("derives the decade from the release year and the band from the score", () => {
    expect(bookGroupValue(book({ releaseDate: YearMonthDay.get(2016, 9, 20) }), "decade")).toBe("2010s");
    expect(bookGroupValue(book({ score: 9 }), "score")).toBe("9–10");
    expect(bookGroupValue(book({ score: undefined }), "score")).toBe("Unscored");
  });

  it("reads every other key off the book", () => {
    expect(bookGroupValue(book({ author: "N. K. Jemisin" }), "author")).toBe("N. K. Jemisin");
    expect(bookGroupValue(book({ format: "Physical" }), "format")).toBe("Physical");
  });
});

describe("groupBooksBy", () => {
  it("orders groups by the measure, largest first, fronted by the longest read", () => {
    const groups = groupBooksBy(
      [
        book({ name: "A", author: "One", hours: 2 }),
        book({ name: "B", author: "Two", hours: 5 }),
        book({ name: "C", author: "Two", hours: 3 }),
      ],
      "author",
      "Hours",
    );

    expect(groups.map((group) => group.name)).toEqual(["Two", "One"]);
    expect(groups[0].top.name).toBe("B");
  });

  it("keeps a franchise of one, a standalone book being a franchise like any other, and a series of one", () => {
    const standalone = book({ name: "Project Hail Mary", franchise: "Project Hail Mary", series: "Solo" });

    expect(groupBooksBy([standalone], "franchise", "Books").map((group) => group.name)).toEqual(["Project Hail Mary"]);
    expect(groupBooksBy([standalone], "series", "Books").map((group) => group.name)).toEqual(["Solo"]);
  });
});

describe("totals and averages", () => {
  const library = [
    book({
      startDate: YearMonthDay.get(2024, 1, 1),
      endDate: YearMonthDay.get(2024, 1, 11),
      numDays: 10,
      pages: 300,
      hours: 6,
    }),
    book({
      startDate: YearMonthDay.get(2024, 6, 1),
      endDate: YearMonthDay.get(2024, 6, 21),
      numDays: 20,
      pages: 500,
      hours: 10.5,
    }),
    book({
      status: "Reading",
      startDate: YearMonthDay.get(2026, 5, 1),
      endDate: undefined,
      numDays: undefined,
      pages: 772,
      hours: 3.6,
    }),
  ];

  it("states books, floored hours and pages over the set it is given", () => {
    expect(bookTotals(library)).toEqual({ books: 3, hours: 20, pages: 1572 });
  });

  it("scopes a year's totals to the books begun in it", () => {
    expect(booksInYear(library, 2024 as typeof CURRENT_YEAR)).toEqual({ books: 2, hours: 16, pages: 800 });
    expect(booksInYear(library, 2025 as typeof CURRENT_YEAR)).toEqual({ books: 0, hours: 0, pages: 0 });
  });

  it("averages over the years anything was begun in, not over the span", () => {
    // 2024 and 2026 are active; 2025 is not counted as a zero.
    expect(yearlyAverages(library)).toEqual({ books: 2, hours: 10, pages: 786 });
  });

  it("averages per book over the finished ones only", () => {
    // The open book has no days to average and its hours are still climbing.
    expect(perBookAverages(library)).toEqual({ pages: 400, hours: 8.3, days: 15 });
    expect(perBookAverages([])).toEqual({ pages: 0, hours: 0, days: 0 });
  });
});

describe("what is being read", () => {
  it("lists the books in progress, most recently started first", () => {
    const older = book({
      name: "Older",
      status: "Reading",
      startDate: YearMonthDay.get(2026, 1, 1),
      endDate: undefined,
    });
    const newer = book({
      name: "Newer",
      status: "Reading",
      startDate: YearMonthDay.get(2026, 5, 1),
      endDate: undefined,
    });

    expect(currentlyReading([older, book(), newer]).map((entry) => entry.name)).toEqual(["Newer", "Older"]);
  });

  it("counts days from the sheet once finished and from the start until today while not", () => {
    expect(daysReading(book({ numDays: 12 }), today)).toBe(12);
    // Both ends counted, the way the converter counts a finished read.
    expect(daysReading(book({ endDate: undefined, startDate: YearMonthDay.get(2026, 5, 1) }), today)).toBe(125);
    // A start typed ahead of itself has no day count rather than a negative one.
    expect(daysReading(book({ endDate: undefined, startDate: YearMonthDay.get(2027, 1, 1) }), today)).toBeUndefined();
  });

  it("labels a book in hand by how long it has been open, and leaves a start ahead of today blank", () => {
    const open = book({ endDate: undefined, startDate: YearMonthDay.get(2026, 5, 1) });
    expect(statsCardLabelReading(open, today)[1]).toEqual(["125 days in"]);
    const ahead = book({ endDate: undefined, startDate: YearMonthDay.get(2027, 1, 1) });
    expect(statsCardLabelReading(ahead, today)[1]).toEqual([""]);
  });
});

describe("bookHeroStats", () => {
  it("carries the days, hours, pages and score in the heroes' order: how long, how much, how good", () => {
    // The series place is the strip's to state, beside the franchise it places the book in.
    expect(bookHeroStats(book(), today, "hero")).toEqual([
      { label: "Days", value: 13 },
      { label: "Hours", value: 12.4 },
      { label: "Pages", value: 694 },
      { label: "Score", value: "8/10" },
    ]);
  });

  it("drops every tile the sheet does not hold rather than reading zero", () => {
    const fresh = book({
      status: "Reading",
      score: undefined,
      hours: 0,
      endDate: undefined,
      numDays: undefined,
      startDate: YearMonthDay.get(2026, 9, 1),
      series: "",
      seriesNumber: undefined,
    });

    expect(bookHeroStats(fresh, today, "hero")).toEqual([
      { label: "Days In", value: 2 },
      { label: "Pages", value: 694 },
    ]);
  });

  it("keeps two tiles for a card whose column holds two: the days, and the hours or the pages", () => {
    expect(bookHeroStats(book(), today, "card")).toEqual([
      { label: "Days", value: 13 },
      { label: "Hours", value: 12.4 },
    ]);
    // Pages stand in for hours until any are logged, so the card never opens on one tile.
    expect(bookHeroStats(book({ hours: 0 }), today, "card")).toEqual([
      { label: "Days", value: 13 },
      { label: "Pages", value: 694 },
    ]);
  });
});

describe("keys and floors", () => {
  it("tells books sharing a title apart by release date rather than read date", () => {
    expect(bookKey(book({ releaseDate: YearMonthDay.get(1990, 1, 1) }))).not.toBe(
      bookKey(book({ releaseDate: YearMonthDay.get(2020, 1, 1) })),
    );
    expect(bookKey(book({ startDate: YearMonthDay.get(2020, 1, 1) }))).toBe(
      bookKey(book({ startDate: YearMonthDay.get(2024, 1, 1) })),
    );
  });

  it("reads the earliest start from the data, and falls back to the current year when empty", () => {
    expect(earliestYear([book({ startDate: YearMonthDay.get(2015, 10, 14) }), book()])).toBe(2015);
    expect(earliestYear([])).toBe(CURRENT_YEAR);
  });
});

describe("seriesSpans", () => {
  const first = book({
    name: "Revelation Space",
    series: "Revelation Space",
    startDate: YearMonthDay.get(2025, 2, 1),
    endDate: YearMonthDay.get(2025, 3, 4),
  });
  const second = book({
    name: "Chasm City",
    series: "Revelation Space",
    startDate: YearMonthDay.get(2025, 6, 10),
    endDate: YearMonthDay.get(2025, 7, 20),
  });

  // Started last and finished first, so the latest end is neither the last to start nor the last
  // in any order the sheet could list: a span that read the end off its final book would miss it.
  const shortest = book({
    name: "Diamond Dogs",
    series: "Revelation Space",
    startDate: YearMonthDay.get(2025, 6, 20),
    endDate: YearMonthDay.get(2025, 6, 24),
  });

  it("collapses a series into one span running from its first start to its last end", () => {
    // Handed out of read order, since the sheet's rows are in neither.
    const [span, ...rest] = seriesSpans([second, first]);

    expect(rest).toEqual([]);
    expect(span.name).toBe("Revelation Space");
    expect(span.lead.startDate).toBe(first.startDate);
    expect(span.end).toBe(second.endDate);
    expect(span.books.map((b) => b.name)).toEqual(["Revelation Space", "Chasm City"]);
  });

  it("ends the span at the latest end, not at the end of the book read last", () => {
    const [span] = seriesSpans([first, shortest, second]);

    expect(span.books.at(-1)).toBe(shortest);
    expect(span.end).toBe(second.endDate);
  });

  it("fronts the span with the book that opens it, whatever order it arrives in", () => {
    expect(seriesSpans([second, first])[0].lead).toBe(first);
  });

  it("leaves a series still running where any book in it is open, however many have ended", () => {
    // The shape the converter builds for a book in hand: `Reading` with neither an end nor a day
    // count, which it rejects a row for carrying together with `Finished`.
    // Begun between the two finished reads, so it is neither the last to start nor the last in
    // the sheet's order: a span reading the end off its final book would miss that it is open.
    const open = book({
      name: "Redemption Ark",
      series: "Revelation Space",
      status: "Reading",
      startDate: YearMonthDay.get(2025, 4, 2),
      endDate: undefined,
      numDays: undefined,
    });

    expect(seriesSpans([first, open, second])[0].end).toBeUndefined();
  });

  it("keeps a standalone as its own span, under its own name", () => {
    const alone = book({ name: "Piranesi", series: "", startDate: YearMonthDay.get(2024, 1, 2) });
    const spans = seriesSpans([first, second, alone]);

    expect(spans.map((span) => span.name).sort()).toEqual(["Piranesi", "Revelation Space"]);
    const [standalone] = spans.filter((span) => span.name === "Piranesi");
    expect(standalone.books).toEqual([alone]);
    expect(standalone.lead.startDate).toBe(alone.startDate);
  });

  it("does not pool the standalones the sheet named no series for", () => {
    const one = book({ name: "Piranesi", series: "" });
    const other = book({ name: "Klara and the Sun", series: "" });

    expect(seriesSpans([one, other])).toHaveLength(2);
  });

  it("keeps standalone books sharing a title with different release dates as separate spans", () => {
    const original = book({
      name: "Dune",
      series: "",
      releaseDate: YearMonthDay.get(1965, 8, 1),
      startDate: YearMonthDay.get(2023, 4, 1),
      endDate: YearMonthDay.get(2023, 4, 14),
    });
    const other = book({
      name: "Dune",
      series: "",
      releaseDate: YearMonthDay.get(2020, 1, 1),
      startDate: YearMonthDay.get(2026, 4, 1),
      endDate: YearMonthDay.get(2026, 4, 12),
    });
    const spans = seriesSpans([original, other]);

    expect(spans).toHaveLength(2);
    expect(spans.map((span) => span.lead.startDate)).toEqual([original.startDate, other.startDate]);
  });
});

describe("readAlongside", () => {
  it("answers for a web serial and an Abstract book, and for nothing else", () => {
    expect(readAlongside(book({ format: "Web Serial", genre: "Action" }))).toBe(true);
    expect(readAlongside(book({ format: "Physical", genre: "Abstract" }))).toBe(true);
    expect(readAlongside(book({ format: "eBook", genre: "Sci-Fi" }))).toBe(false);
  });
});

describe("bySeriesThenRelease", () => {
  it("reads each series through in the order it was published, whatever the series numbers it", () => {
    const lion = book({
      name: "The Lion, the Witch and the Wardrobe",
      series: "Chronicles of Narnia",
      seriesNumber: 2,
      releaseDate: YearMonthDay.get(1950, 10, 16),
    });
    const nephew = book({
      name: "The Magician's Nephew",
      series: "Chronicles of Narnia",
      seriesNumber: 1,
      releaseDate: YearMonthDay.get(1955, 5, 2),
    });
    const space = book({
      name: "Revelation Space",
      series: "Revelation Space",
      seriesNumber: 1,
      releaseDate: YearMonthDay.get(2000, 3, 1),
    });

    expect([nephew, space, lion].toSorted(bySeriesThenRelease).map((each) => each.name)).toEqual([
      "The Lion, the Witch and the Wardrobe",
      "The Magician's Nephew",
      "Revelation Space",
    ]);
  });

  it("puts standalones after every series", () => {
    const standalone = book({ name: "Project Hail Mary", series: "", releaseDate: YearMonthDay.get(2021, 5, 4) });
    const series = book({
      name: "Revelation Space",
      series: "Revelation Space",
      releaseDate: YearMonthDay.get(2000, 3, 1),
    });

    expect([standalone, series].toSorted(bySeriesThenRelease).map((each) => each.name)).toEqual([
      "Revelation Space",
      "Project Hail Mary",
    ]);
  });
});
