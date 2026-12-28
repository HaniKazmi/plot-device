import { describe, expect, it } from "vitest";
import { YearMonth, YearMonthDay } from "../../src/common/date";
import {
  assignRows,
  beneathRowOf,
  buildSteppedPillPath,
  buildTicks,
  combineSameDayMoments,
  decideMultiMomentPlacement,
  decidePlacement,
  dropOverlapping,
  groupMarks,
  groupSpans,
  latestEnd,
  overlaps,
  placeBandLabels,
  packRows,
  percentAtDate,
  percentAtScroll,
  percentOfSpan,
  scrollBehaviourFor,
  scrollAtPercent,
  snapSteppedRows,
  keptScrollLeft,
  axisDensity,
  scrollPlace,
  visibleYears,
  yearAtPercent,
  yearMarkers,
  type TimelineData,
} from "../../src/common/timelineLayout";
import type { Colour } from "../../src/utils/types";

const item = (name: string, start: [number, number, number], end: [number, number, number]): TimelineData => ({
  key: `${name}-${start.join("-")}`,
  name,
  tooltip: () => null,
  colour: "#ff0000" as Colour,
  start: YearMonthDay.get(...start),
  end: YearMonthDay.get(...end),
});

const interval = (start: [number, number, number], end: [number, number, number]) => ({
  start: YearMonthDay.get(...start),
  end: YearMonthDay.get(...end),
});

describe("assignRows", () => {
  // The rule both the full timeline and the card strip pack by, which is why it lives here.
  it("keeps items that do not overlap on one row", () => {
    expect(assignRows([interval([2024, 1, 1], [2024, 2, 1]), interval([2024, 3, 1], [2024, 4, 1])])).toEqual([0, 0]);
  });

  it("opens a row for an item that overlaps the one before it", () => {
    expect(assignRows([interval([2024, 1, 1], [2024, 6, 1]), interval([2024, 3, 1], [2024, 4, 1])])).toEqual([0, 1]);
  });

  it("keeps an item that starts the day another ends on the same row", () => {
    // A handoff, not concurrent activity: separating these would say both were going at once.
    expect(assignRows([interval([2024, 1, 1], [2024, 3, 1]), interval([2024, 3, 1], [2024, 4, 1])])).toEqual([0, 0]);
  });

  it("reuses a row that has freed up rather than always opening a new one", () => {
    expect(
      assignRows([
        interval([2024, 1, 1], [2024, 12, 1]),
        interval([2024, 2, 1], [2024, 3, 1]),
        interval([2024, 4, 1], [2024, 5, 1]),
      ]),
    ).toEqual([0, 1, 1]);
  });

  it("returns nothing for nothing", () => {
    expect(assignRows([])).toEqual([]);
  });
});

describe("overlaps", () => {
  it("reads two spans running at once as overlapping", () => {
    expect(overlaps(interval([2024, 1, 1], [2024, 6, 1]), interval([2024, 3, 1], [2024, 4, 1]))).toBe(true);
  });

  // The packing's own rule: a span is over on the day it ends, so a handoff shares a row.
  it("reads a span begun the day another ends as following it, as the packing does", () => {
    const first = interval([2024, 1, 1], [2024, 3, 1]);
    const next = interval([2024, 3, 1], [2024, 4, 1]);

    expect(overlaps(first, next)).toBe(false);
    expect(overlaps(next, first)).toBe(false);
    expect(assignRows([first, next])).toEqual([0, 0]);
  });

  it("reads a single day inside a longer span as overlapping it", () => {
    expect(overlaps(interval([2024, 2, 1], [2024, 2, 1]), interval([2024, 1, 1], [2024, 3, 1]))).toBe(true);
  });
});

describe("dropOverlapping", () => {
  const apart = (row: TimelineData) => row.name.startsWith("serial");

  it("leaves out an item set apart wherever it runs beside another", () => {
    const rows = [item("book", [2024, 1, 1], [2024, 2, 1]), item("serial", [2024, 1, 15], [2024, 6, 1])];

    expect(dropOverlapping(rows, apart).map((row) => row.name)).toEqual(["book"]);
  });

  it("keeps an item set apart that runs alone, which opens no second lane", () => {
    const rows = [item("book", [2024, 1, 1], [2024, 2, 1]), item("serial", [2024, 2, 1], [2024, 6, 1])];

    expect(dropOverlapping(rows, apart).map((row) => row.name)).toEqual(["book", "serial"]);
  });

  it("keeps every item not set apart, however they overlap", () => {
    const rows = [item("a", [2024, 1, 1], [2024, 6, 1]), item("b", [2024, 3, 1], [2024, 4, 1])];

    expect(dropOverlapping(rows, apart)).toEqual(rows);
  });

  it("leaves out two items set apart that overlap only each other, either one opening a lane", () => {
    const rows = [item("serial one", [2024, 1, 1], [2024, 6, 1]), item("serial two", [2024, 3, 1], [2024, 9, 1])];

    expect(dropOverlapping(rows, apart)).toEqual([]);
  });
});

describe("packRows", () => {
  it("leaves off an item whose start is after its end, which a start typed ahead of today produces", () => {
    // An open item runs to today, so a future start arrives as a bar the wrong way round, and
    // measuring it would throw.
    const [rows, maxRow] = packRows([item("a", [2024, 1, 1], [2024, 2, 1]), item("b", [2030, 1, 1], [2026, 9, 28])]);

    expect(rows.map((r) => r.name)).toEqual(["a"]);
    expect(maxRow).toBe(0);
  });

  it("keeps non-overlapping items on one row, so the chart stays shallow", () => {
    const [rows, maxRow] = packRows([item("a", [2024, 1, 1], [2024, 2, 1]), item("b", [2024, 3, 1], [2024, 4, 1])]);

    expect(rows.map((r) => r.rowNumber)).toEqual([0, 0]);
    expect(maxRow).toBe(0);
  });

  // A read begun and finished in one day frees its row that same day, so something begun the same
  // morning hands off into it. Placed after the longer item instead, it has nowhere to go and opens
  // a row of its own — which is a whole second lane on a chart whose shape is its density.
  it("hands a row from a single-day item to a longer one begun the same day, whichever order they arrive in", () => {
    const oneDay = item("a", [2024, 1, 1], [2024, 1, 1]);
    const longer = item("b", [2024, 1, 1], [2024, 1, 9]);

    for (const given of [
      [oneDay, longer],
      [longer, oneDay],
    ]) {
      const [rows, maxRow] = packRows(given);

      expect(maxRow).toBe(0);
      expect(rows.map((r) => r.name)).toEqual(["a", "b"]);
    }
  });

  it("opens a new row for an item that overlaps the one before it", () => {
    const [rows, maxRow] = packRows([item("a", [2024, 1, 1], [2024, 6, 1]), item("b", [2024, 3, 1], [2024, 4, 1])]);

    expect(rows.map((r) => r.rowNumber)).toEqual([0, 1]);
    expect(maxRow).toBe(1);
  });

  it("reuses the first row that has freed up rather than always opening a new one", () => {
    const [rows] = packRows([
      item("long", [2024, 1, 1], [2024, 12, 1]),
      item("short", [2024, 2, 1], [2024, 3, 1]),
      item("later", [2024, 4, 1], [2024, 5, 1]),
    ]);

    // "later" starts after "short" ends, so it packs back into row 1 instead of opening row 2.
    expect(rows.map((r) => [r.name, r.rowNumber])).toEqual([
      ["long", 0],
      ["short", 1],
      ["later", 1],
    ]);
  });

  it("lets an item start exactly where the previous one ended", () => {
    const [, maxRow] = packRows([item("a", [2024, 1, 1], [2024, 2, 1]), item("b", [2024, 2, 1], [2024, 3, 1])]);

    expect(maxRow).toBe(0);
  });

  it("sorts by start date, so input order does not change the packing", () => {
    const [rows] = packRows([item("late", [2024, 6, 1], [2024, 7, 1]), item("early", [2024, 1, 1], [2024, 2, 1])]);

    expect(rows.map((r) => r.name)).toEqual(["early", "late"]);
  });

  it("links each item to its row neighbours, which is what tells the labels where the gaps are", () => {
    const [rows] = packRows([item("a", [2024, 1, 1], [2024, 2, 1]), item("b", [2024, 3, 1], [2024, 4, 1])]);
    const [a, b] = rows;

    expect(a.previousDate).toBeUndefined();
    expect(a.nextDate).toBe(b.start);
    expect(b.previousDate).toBe(a.end);
    expect(b.nextDate).toBeUndefined();
  });

  it("links only within a row, not across rows", () => {
    const [rows] = packRows([item("a", [2024, 1, 1], [2024, 6, 1]), item("b", [2024, 3, 1], [2024, 4, 1])]);

    expect(rows[0].nextDate).toBeUndefined();
    expect(rows[1].previousDate).toBeUndefined();
  });

  describe("an item packed beneath", () => {
    const beneath = (row: TimelineData): TimelineData => ({ ...row, beneath: true });

    it("stands below every row the rest take, even where it began first", () => {
      const [rows, maxRow] = packRows([
        beneath(item("serial", [2024, 1, 1], [2024, 12, 1])),
        item("a", [2024, 2, 1], [2024, 6, 1]),
        item("b", [2024, 3, 1], [2024, 4, 1]),
      ]);

      expect(rows.map((r) => [r.name, r.rowNumber])).toEqual([
        ["serial", 2],
        ["a", 0],
        ["b", 1],
      ]);
      expect(maxRow).toBe(2);
    });

    it("packs against the others beneath alone, sharing a row where they follow one another", () => {
      const [rows, maxRow] = packRows([
        item("a", [2024, 1, 1], [2024, 12, 1]),
        beneath(item("serial one", [2024, 1, 1], [2024, 3, 1])),
        beneath(item("serial two", [2024, 3, 1], [2024, 9, 1])),
        beneath(item("serial three", [2024, 4, 1], [2024, 5, 1])),
      ]);

      expect(rows.map((r) => [r.name, r.rowNumber])).toEqual([
        ["serial one", 1],
        ["a", 0],
        ["serial two", 1],
        ["serial three", 2],
      ]);
      expect(maxRow).toBe(2);
    });

    it("takes the top row where nothing else is drawn", () => {
      const [rows, maxRow] = packRows([beneath(item("serial", [2024, 1, 1], [2024, 12, 1]))]);

      expect(rows[0].rowNumber).toBe(0);
      expect(maxRow).toBe(0);
    });

    it("leaves the rest packed exactly as they would be without it", () => {
      const rest = [item("a", [2024, 1, 1], [2024, 6, 1]), item("b", [2024, 3, 1], [2024, 4, 1])];
      const [alone] = packRows(rest);
      const [beside] = packRows([...rest, beneath(item("serial", [2024, 2, 1], [2024, 5, 1]))]);

      expect(beside.filter((r) => !r.beneath).map((r) => [r.name, r.rowNumber])).toEqual(
        alone.map((r) => [r.name, r.rowNumber]),
      );
    });
  });

  it("copies each item rather than annotating the caller's objects", () => {
    const input = [item("a", [2024, 1, 1], [2024, 2, 1])];
    const [rows] = packRows(input);

    expect(rows[0]).not.toBe(input[0]);
    expect(input[0]).not.toHaveProperty("rowNumber");
  });

  it("returns no rows for empty data", () => {
    expect(packRows([])[0]).toEqual([]);
  });

  describe("moment visual padding", () => {
    it("separates a moment from a bar ending within its padded radius", () => {
      const [rows, maxRow] = packRows(
        [item("bar", [2024, 1, 1], [2024, 2, 1]), item("film", [2024, 2, 3], [2024, 2, 3])],
        5,
      );
      expect(maxRow).toBe(1);
      expect(rows.map((r) => [r.name, r.rowNumber])).toEqual([
        ["bar", 0],
        ["film", 1],
      ]);
    });

    it("separates two moments within twice the padded radius and keeps distant moments on one row", () => {
      const [rows, maxRow] = packRows(
        [
          item("film 1", [2024, 1, 10], [2024, 1, 10]),
          item("film 2", [2024, 1, 14], [2024, 1, 14]),
          item("film 3", [2024, 1, 25], [2024, 1, 25]),
        ],
        5,
      );
      expect(maxRow).toBe(1);
      expect(rows.map((r) => [r.name, r.rowNumber])).toEqual([
        ["film 1", 0],
        ["film 2", 1],
        ["film 3", 0],
      ]);
    });
  });
});

describe("decidePlacement", () => {
  const base = { textWidth: 100, rectWidth: 10, leftWidth: 0, rightWidth: 0, rightUsed: false };

  it("centres a label that fits inside its bar", () => {
    expect(decidePlacement({ ...base, textWidth: 10, rectWidth: 50 })).toEqual({
      placement: "center",
      rightUsed: false,
    });
  });

  it("centres a label exactly as wide as its bar", () => {
    expect(decidePlacement({ ...base, textWidth: 50, rectWidth: 50 }).placement).toBe("center");
  });

  it("spills left when the label overflows the bar and the left gap can hold it", () => {
    expect(decidePlacement({ ...base, leftWidth: 200 })).toEqual({ placement: "left", rightUsed: false });
  });

  it("prefers left over right, so labels do not drift away from their bars", () => {
    expect(decidePlacement({ ...base, leftWidth: 200, rightWidth: 200 }).placement).toBe("left");
  });

  it("spills right when an earlier item in the row already claimed the left gap", () => {
    // The gap to this item's left is the same gap as the previous item's right.
    expect(decidePlacement({ ...base, leftWidth: 200, rightWidth: 200, rightUsed: true })).toEqual({
      placement: "right",
      rightUsed: true,
    });
  });

  it("spills right when the left gap is too small", () => {
    expect(decidePlacement({ ...base, leftWidth: 10, rightWidth: 200 }).placement).toBe("right");
  });

  it("spans the bar and the gap together when neither holds the label alone", () => {
    // 60px of text over a 40px bar with a 30px gap: too wide for either, whole across both.
    expect(decidePlacement({ ...base, textWidth: 60, rectWidth: 40, leftWidth: 10, rightWidth: 30 })).toEqual({
      placement: "span",
      rightUsed: true,
    });
  });

  it("leaves the gap to the neighbour when spanning would still not fit the label", () => {
    // Claiming a gap and clipping anyway spends it for nothing; the next event may fit there whole.
    expect(decidePlacement({ ...base, textWidth: 200, rectWidth: 40, leftWidth: 10, rightWidth: 30 })).toEqual({
      placement: "center",
      rightUsed: false,
    });
  });

  it("does not span into a gap an earlier event has already claimed", () => {
    expect(
      decidePlacement({ ...base, textWidth: 60, rectWidth: 40, leftWidth: 10, rightWidth: 30, rightUsed: true })
        .placement,
    ).toBe("center");
  });

  it("centres and overflows when neither gap can hold the label", () => {
    // Better a label that spills over its neighbours than one that vanishes.
    expect(decidePlacement({ ...base, leftWidth: 10, rightWidth: 10 })).toEqual({
      placement: "center",
      rightUsed: false,
    });
  });

  it("leaves a claimed right gap claimed when nothing fits", () => {
    expect(decidePlacement({ ...base, leftWidth: 10, rightWidth: 10, rightUsed: true }).rightUsed).toBe(true);
  });

  it("releases the right gap whenever the label lands inside its own bar", () => {
    expect(decidePlacement({ ...base, textWidth: 10, rectWidth: 50, rightUsed: true }).rightUsed).toBe(false);
  });
});

describe("decideMultiMomentPlacement (single row)", () => {
  const place = (row: { pillWidth?: number; leftWidth: number; rightWidth: number; rightUsed?: boolean }) =>
    decideMultiMomentPlacement(
      [
        {
          pillWidth: row.pillWidth ?? 120,
          leftWidth: row.leftWidth,
          rightWidth: row.rightWidth,
          rightUsed: row.rightUsed ?? false,
        },
      ],
      58,
      10,
    )[0];

  it("places a moment pill on the left when the left gap holds it whole", () => {
    expect(place({ leftWidth: 130, rightWidth: 130 })).toEqual({
      placement: "left",
      widthPx: 120,
      rightUsed: false,
    });
  });

  it("spills right when the preceding item already claimed the left gap", () => {
    expect(place({ leftWidth: 130, rightWidth: 130, rightUsed: true })).toEqual({
      placement: "right",
      widthPx: 120,
      rightUsed: true,
    });
  });

  it("splits a same-day pair cleanly left and right when packed independently", () => {
    const first = place({ leftWidth: 130, rightWidth: 0, rightUsed: false });
    const second = place({ leftWidth: 0, rightWidth: 130, rightUsed: first.rightUsed });
    expect(first).toEqual({ placement: "left", widthPx: 120, rightUsed: false });
    expect(second).toEqual({ placement: "right", widthPx: 120, rightUsed: true });
  });

  it("truncates the pill into whichever usable gap has more room when above minPillWidth", () => {
    expect(place({ leftWidth: 70, rightWidth: 90 })).toEqual({
      placement: "right",
      widthPx: 100,
      rightUsed: true,
    });
    expect(place({ leftWidth: 90, rightWidth: 60 })).toEqual({
      placement: "left",
      widthPx: 100,
      rightUsed: false,
    });
  });

  it("falls back to a bare dot when neither gap meets minPillWidth", () => {
    expect(place({ leftWidth: 20, rightWidth: 20, rightUsed: true })).toEqual({
      placement: "dot",
      widthPx: 0,
      rightUsed: true,
    });
  });
});

describe("percentAtDate", () => {
  const origin = YearMonthDay.get(2024, 1, 1);
  const last = YearMonthDay.get(2024, 12, 31);
  const totalDays = origin.daysTo(last)!;

  it("has nothing elapsed before the origin, so it opens on the grid's left edge", () => {
    expect(percentAtDate(origin, origin, totalDays)).toBe(0);
  });

  it("moves on by one day's width per day, which is the day it leaves behind", () => {
    expect(percentAtDate(origin, YearMonthDay.get(2024, 1, 2), totalDays)).toBeCloseTo((1 / totalDays) * 100);
  });

  it("leaves the closing date its own day, so an offset and a width fill the scale exactly", () => {
    // The two measures a timeline is drawn from, on the same date: where the last day starts, and
    // how wide a span covering only that day is. A tick and a bar are placed by the first and sized
    // by the second, which is why one has to end where the other begins.
    expect(percentAtDate(origin, last, totalDays) + percentOfSpan(last, last, totalDays)).toBeCloseTo(100, 10);
  });
});

describe("buildTicks", () => {
  const totalDays = YearMonthDay.get(2024, 1, 1).daysTo(YearMonthDay.get(2025, 1, 1))!;
  const ticks = buildTicks(YearMonth.get(2024, 1), YearMonth.get(2025, 1), totalDays);

  it("opens on the grid's own left edge, and leaves the closing month its width", () => {
    // A tick is the days elapsed before its month, which is the convention every band and bar is
    // offset by: the first month has none before it, so the axis starts where the grid does. The
    // last tick stops a day short of the full width because that day is the month it names, which
    // still has to fit to the right of its own line.
    expect(ticks[0].percent).toBe(0);
    expect(ticks.at(-1)!.percent).toBeCloseTo(((totalDays - 1) / totalDays) * 100);
  });

  it("rises monotonically, so a later month never renders left of an earlier one", () => {
    expect(ticks.every((tick, i) => i === 0 || tick.percent > ticks[i - 1].percent)).toBe(true);
  });

  it("ranks January above the other quarter months, and those above the rest", () => {
    expect(ticks.map((tick) => tick.level).slice(0, 5)).toEqual(["year", "month", "month", "quarter", "month"]);
  });

  it("walks every month inclusive of both ends", () => {
    expect(ticks).toHaveLength(13);
    expect(ticks.at(-1)).toMatchObject({ level: "year", yearLabel: "2025" });
  });

  it("carries the month and year labels the axis renders", () => {
    expect(ticks[0]).toMatchObject({ monthLabel: "Jan", yearLabel: "2024", year: 2024 });
  });
});

describe("yearMarkers", () => {
  const markersFrom = (start: [number, number], end: [number, number]) => {
    const totalDays = YearMonthDay.get(start[0], start[1], 1).daysTo(YearMonthDay.get(end[0], end[1], 1))!;
    return yearMarkers(buildTicks(YearMonth.get(...start), YearMonth.get(...end), totalDays));
  };

  it("pins the opening year to the left edge, so a chart starting mid-year still owns it", () => {
    const markers = markersFrom([2022, 6], [2024, 6]);
    expect(markers[0]).toEqual({ year: 2022, percent: 0 });
  });

  it("names each year once when the data itself starts in January", () => {
    // The January tick and the pinned opening are the same marker. Two of them would give the
    // shading a zero-width band and the nav two chips for one year.
    const markers = markersFrom([2022, 1], [2024, 6]);
    expect(markers.map((marker) => marker.year)).toEqual([2022, 2023, 2024]);
    expect(markers[0].percent).toBe(0);
  });

  it("puts every later year on its own January", () => {
    const markers = markersFrom([2022, 6], [2024, 6]);
    expect(markers.map((marker) => marker.year)).toEqual([2022, 2023, 2024]);
    expect(markers[1].percent).toBeGreaterThan(0);
    expect(markers[2].percent).toBeGreaterThan(markers[1].percent);
  });

  it("has nothing to mark on an empty tick list", () => {
    expect(yearMarkers([])).toEqual([]);
  });
});

describe("yearAtPercent", () => {
  const markers = [
    { year: 2022, percent: 0 },
    { year: 2023, percent: 25 },
    { year: 2024, percent: 60 },
  ];

  it("reads a position inside a year as that year rather than the next", () => {
    expect(yearAtPercent(markers, 40)).toBe(2023);
  });

  it("takes a year's own edge as that year, which is where a chip scrolls to", () => {
    expect(yearAtPercent(markers, 25)).toBe(2023);
  });

  it("holds the last year to the right-hand end", () => {
    expect(yearAtPercent(markers, 100)).toBe(2024);
  });

  it("has no answer before the first marker, which is only reachable with no data", () => {
    expect(yearAtPercent([], 0)).toBeUndefined();
  });
});

describe("the year nav's scroll mapping", () => {
  // Spread so the last marker is well past the three quarters of the grid a 400vw chart can
  // scroll to, which is the range the naive mapping cannot reach.
  const markers = [
    { year: 2020, percent: 0 },
    { year: 2022, percent: 40 },
    { year: 2024, percent: 80 },
    { year: 2026, percent: 95 },
  ];
  /** A four-viewport chart: three quarters of the grid width is all `scrollLeft` can reach. */
  const gridWidth = 4000;
  const maxScroll = gridWidth * 0.75;

  /**
   * The invariant the whole mapping exists to hold: the two directions are inverses, so a chip
   * lights itself. It has to hold for the first and last years as well as the ones between, and
   * for the tail past the three quarters of the grid `scrollLeft` can reach — reading a marker's
   * own percentage as a scroll fraction satisfies the middle and silently fails there.
   */
  const roundTrips = (against: number) =>
    markers.map((marker) =>
      yearAtPercent(markers, percentAtScroll(markers, scrollAtPercent(markers, marker.percent, against), against)),
    );

  it("lights the chip that was clicked, for every year including the unreachable tail", () => {
    expect(roundTrips(maxScroll)).toEqual([2020, 2022, 2024, 2026]);
  });

  it("holds however much less than the grid the reachable range is", () => {
    // A container a third of the grid wide, and one barely narrower than it: the mapping is over
    // whatever `scrollLeft` can reach, so neither ratio may change which chip answers.
    expect(roundTrips(gridWidth * 0.67)).toEqual([2020, 2022, 2024, 2026]);
    expect(roundTrips(gridWidth * 0.05)).toEqual([2020, 2022, 2024, 2026]);
  });

  it("still names the year when a smooth scroll settles a fraction short of its target", () => {
    const landed = scrollAtPercent(markers, 40, maxScroll) - 0.5;
    expect(yearAtPercent(markers, percentAtScroll(markers, landed, maxScroll))).toBe(2022);
  });

  it("opens on the latest year, because the chart opens at its right-hand end", () => {
    expect(yearAtPercent(markers, percentAtScroll(markers, maxScroll, maxScroll))).toBe(2026);
  });

  it("starts on the earliest year at the left edge", () => {
    expect(scrollAtPercent(markers, 0, maxScroll)).toBe(0);
    expect(yearAtPercent(markers, percentAtScroll(markers, 0, maxScroll))).toBe(2020);
  });

  it("moves the highlight through every year in turn as the chart is dragged", () => {
    const seen: number[] = [];
    for (let scroll = 0; scroll <= maxScroll; scroll += maxScroll / 200) {
      const year = yearAtPercent(markers, percentAtScroll(markers, scroll, maxScroll));
      if (year !== undefined && year !== seen.at(-1)) seen.push(year);
    }
    expect(seen).toEqual([2020, 2022, 2024, 2026]);
  });

  it("reads a chart that fits its container as being at its latest year", () => {
    expect(percentAtScroll(markers, 0, 0)).toBe(95);
    expect(scrollAtPercent(markers, 40, 0)).toBe(0);
  });

  it("has nothing to map with no data, rather than dividing by an empty span", () => {
    expect(percentAtScroll([], 0, maxScroll)).toBe(0);
    expect(scrollAtPercent([], 50, maxScroll)).toBe(0);
  });
});

describe("scrollBehaviourFor", () => {
  const viewport = 1000;

  it("animates a hop short enough that the movement says the view scrolled", () => {
    expect(scrollBehaviourFor(200, viewport)).toBe("smooth");
    expect(scrollBehaviourFor(-200, viewport)).toBe("smooth");
  });

  it("goes straight there past a viewport and a half, where the animation is only a wait", () => {
    expect(scrollBehaviourFor(1501, viewport)).toBe("auto");
    expect(scrollBehaviourFor(-1501, viewport)).toBe("auto");
  });

  it("keeps the animation exactly at the threshold, which is the last distance worth following", () => {
    expect(scrollBehaviourFor(1500, viewport)).toBe("smooth");
  });
});

describe("latestEnd", () => {
  const item = (start: [number, number, number], end: [number, number, number]) => ({
    start: YearMonthDay.get(...start),
    end: YearMonthDay.get(...end),
  });

  it("answers the last day anything runs to, not the end of the last thing to start", () => {
    // The case the packed rows produce constantly: something still in progress carries today as
    // its end, and anything shorter that started after it finishes first.
    const ongoing = item([2018, 1, 1], [2026, 9, 1]);
    const recent = item([2026, 8, 20], [2026, 8, 25]);

    expect(latestEnd([ongoing, recent])).toBe(YearMonthDay.get(2026, 9, 1));
  });

  it("agrees with the last item where the ends do run in start order", () => {
    expect(latestEnd([item([2020, 1, 1], [2020, 6, 1]), item([2021, 1, 1], [2021, 6, 1])])).toBe(
      YearMonthDay.get(2021, 6, 1),
    );
  });

  it("answers undefined for no items, so a caller cannot measure a grid over nothing", () => {
    expect(latestEnd([])).toBeUndefined();
  });
});

describe("groupSpans", () => {
  const entry = (name: string, series: string, start: [number, number, number], end: [number, number, number]) => ({
    ...interval(start, end),
    name,
    series,
  });

  it("draws a series as one span from its first start to its last end", () => {
    const spans = groupSpans(
      [entry("two", "Saga", [2021, 5, 1], [2021, 9, 1]), entry("one", "Saga", [2020, 1, 1], [2020, 3, 1])],
      (book) => book.series || undefined,
      (book) => book.name,
    );

    expect(spans.map((span) => [span.start.toString(), span.end.toString(), span.members.length])).toEqual([
      ["2020-01-01", "2021-09-01", 2],
    ]);
  });

  it("keeps a work in no series as a span of its own, however many stand alone", () => {
    const spans = groupSpans(
      [entry("a", "", [2020, 1, 1], [2020, 2, 1]), entry("b", "", [2020, 1, 1], [2020, 2, 1])],
      (book) => book.series || undefined,
      (book) => book.name,
    );

    expect(spans).toHaveLength(2);
  });

  it("ends where the last member ends, not where the last one handed in does", () => {
    const [span] = groupSpans(
      [entry("long", "Saga", [2020, 1, 1], [2023, 1, 1]), entry("late", "Saga", [2021, 1, 1], [2021, 2, 1])],
      (book) => book.series,
      (book) => book.name,
    );

    expect(span.end.toString()).toBe("2023-01-01");
  });
});

describe("groupMarks", () => {
  const work = (name: string, franchise: string, start: [number, number, number], end: [number, number, number]) => ({
    name,
    franchise,
    start,
    end,
  });
  // Every thunk answers the entry's name, so a mark says which entry it was built from.
  const markOf = (entry: ReturnType<typeof work>): TimelineData => ({
    ...item(entry.name, entry.start, entry.end),
    tooltip: () => entry.name,
    picture: () => entry.name,
    open: entry.name.startsWith("open"),
    colour: `#${entry.name}` as Colour,
  });
  const marks = (entries: ReturnType<typeof work>[]) => groupMarks(entries, markOf, (entry) => entry.franchise);

  it("draws a franchise as one mark from its first start to its last end, named for the franchise", () => {
    const [{ mark }] = marks([
      work("two", "Saga", [2021, 5, 1], [2021, 9, 1]),
      work("one", "Saga", [2020, 1, 1], [2020, 3, 1]),
    ]);

    expect([mark.name, mark.start.toString(), mark.end.toString()]).toEqual(["Saga", "2020-01-01", "2021-09-01"]);
  });

  it("wears the colour of the entry that opened it, and names that entry as the one the key reads", () => {
    const [{ mark, lead }] = marks([
      work("late", "Saga", [2022, 1, 1], [2022, 2, 1]),
      work("first", "Saga", [2020, 1, 1], [2020, 2, 1]),
    ]);

    expect([mark.colour, lead.name]).toEqual(["#first", "first"]);
  });

  it("opens the card and wears the picture of the entry met last", () => {
    const [{ mark }] = marks([
      work("last", "Saga", [2022, 1, 1], [2022, 2, 1]),
      work("first", "Saga", [2020, 1, 1], [2020, 2, 1]),
    ]);

    expect([mark.tooltip(), mark.picture?.(0, { onOpen: () => {}, openLabel: "" })]).toEqual(["last", "last"]);
  });

  it("fronts a group of several with the picture its last entry draws as a front, where one is given", () => {
    const press = { onOpen: () => {}, openLabel: "" };
    const front = (entry: ReturnType<typeof work>) => () => `front of ${entry.name}`;
    const [group, alone] = groupMarks(
      [
        work("first", "Saga", [2020, 1, 1], [2020, 2, 1]),
        work("last", "Saga", [2022, 1, 1], [2022, 2, 1]),
        work("Dune", "Dune Saga", [2023, 1, 1], [2023, 2, 1]),
      ],
      markOf,
      (entry) => entry.franchise,
      front,
    );

    expect(group.mark.picture?.(0, press)).toBe("front of last");
    // A group of one is that entry's own mark, so it keeps the entry's own picture.
    expect(alone.mark.picture?.(0, press)).toBe("Dune");
  });

  it("is still going if any entry in it is", () => {
    const [{ mark }] = marks([
      work("done", "Saga", [2020, 1, 1], [2020, 2, 1]),
      work("open", "Saga", [2021, 1, 1], [2021, 2, 1]),
    ]);

    expect(mark.open).toBe(true);
  });

  it("keeps an entry naming no franchise, or only whitespace, as a mark of its own under its own name", () => {
    const grouped = marks([
      work("alone", " ", [2020, 1, 1], [2020, 2, 1]),
      work("solo", "", [2020, 1, 1], [2020, 2, 1]),
    ]);

    expect(grouped.map(({ mark }) => mark.name)).toEqual(["alone", "solo"]);
  });

  it("names a franchise of one entry for the entry rather than the franchise", () => {
    const [{ mark }] = marks([work("Dune", "Dune Saga", [2020, 1, 1], [2020, 2, 1])]);

    expect(mark.name).toBe("Dune");
  });
});

describe("placeBandLabels", () => {
  // A track 1,000px wide, so a percent is ten pixels, and a name ten pixels a character.
  const measure = (text: string) => text.length * 10;
  const band = (key: string, startPercent: number, widthPercent: number, label?: string) => ({
    key,
    startPercent,
    widthPercent,
    label,
  });
  const placements = (bands: ReturnType<typeof band>[]) =>
    [...placeBandLabels(bands, 1000, measure)].map(([key, label]) => [key, label.placement]);

  it("writes a name on its band where it fits there", () => {
    expect(placements([band("a", 10, 20, "Dune")])).toEqual([["a", "center"]]);
  });

  it("puts a name too long for its band in the gap before it, as the packed chart prefers", () => {
    expect(placements([band("a", 50, 1, "Chasm City")])).toEqual([["a", "left"]]);
  });

  it("puts it in the gap after where the gap before is too short", () => {
    expect(placements([band("a", 2, 1, "Chasm City"), band("b", 60, 1)])).toEqual([["a", "right"]]);
  });

  it("does not spill left into a gap the band before has spilled right into", () => {
    const placed = placements([band("a", 2, 1, "Chasm City"), band("b", 20, 1, "Dune"), band("c", 60, 1)]);

    expect(placed).toEqual([
      ["a", "right"],
      ["b", "right"],
    ]);
  });

  it("runs a name from its band on into the gap where neither gap holds it alone", () => {
    const [[, label]] = placeBandLabels([band("a", 5, 4, "The Hydrogen Sonata"), band("b", 26, 1)], 1000, measure);

    expect(label.placement).toBe("span");
    expect(label.roomPx).toBeCloseTo(210);
  });

  it("leaves a name centred on its band, cut short, where nothing holds it", () => {
    const placed = placements([band("a", 1, 1, "Chasm City"), band("b", 3, 1, "x"), band("c", 5, 1)]);

    expect(placed[0]).toEqual(["a", "center"]);
  });

  it("names nothing for a band handed no name", () => {
    expect(placements([band("a", 10, 20)])).toEqual([]);
  });
});

describe("keptScrollLeft", () => {
  // A 1,000px card: four screens is a 4,000px grid, two screens a 2,000px one.
  const card = 1000;

  it("keeps the date at the middle of the card at its middle when the scale changes", () => {
    // The middle at 1,500px of 4,000 is 37.5% of the grid, which on 2,000px is 750px.
    expect(keptScrollLeft(scrollPlace(1000, card, 4000), card, 2000)).toBe(250);
    // And back: 37.5% of 4,000px is 1,500px, its middle at the card's.
    expect(keptScrollLeft(scrollPlace(250, card, 2000), card, 4000)).toBe(1000);
  });

  it("keeps a reader at the latest end at the latest end, whichever way the scale goes", () => {
    expect(keptScrollLeft(scrollPlace(3000, card, 4000), card, 2000)).toBe(1000);
    expect(keptScrollLeft(scrollPlace(1000, card, 2000), card, 4000)).toBe(3000);
  });

  it("never scrolls before the start of the redrawn grid", () => {
    // The middle at 12.5% of a 2,000px grid is 250px, half a card short of the start.
    expect(keptScrollLeft(scrollPlace(0, card, 4000), card, 2000)).toBe(0);
  });
});

describe("axisDensity", () => {
  it("states every mark at a desktop's five years to a card", () => {
    // About 270px a year on a 1,358px card.
    expect(axisDensity(270)).toEqual({ monthTicks: true, quarterTicks: true, quarterLabels: true, yearLabelEvery: 1 });
  });

  it("drops the quarters' names before their ticks, and the months' ticks before either", () => {
    // Two years to a phone's 309px card.
    expect(axisDensity(155)).toEqual({ monthTicks: true, quarterTicks: true, quarterLabels: false, yearLabelEvery: 1 });
    // Ten years to a desktop card.
    expect(axisDensity(80)).toMatchObject({ monthTicks: false, quarterTicks: true, quarterLabels: false });
  });

  it("names only round years where a year is narrower than its own number", () => {
    // Ten years to a phone's card, about 31px a year.
    expect(axisDensity(31)).toEqual({
      monthTicks: false,
      quarterTicks: false,
      quarterLabels: false,
      yearLabelEvery: 2,
    });
    // Every year of a quarter-century library on a phone.
    expect(axisDensity(12).yearLabelEvery).toBe(5);
    expect(axisDensity(4).yearLabelEvery).toBe(10);
  });
});

describe("visibleYears", () => {
  const markers = [
    { year: 2020, percent: 0 },
    { year: 2021, percent: 20 },
    { year: 2022, percent: 40 },
    { year: 2023, percent: 60 },
    { year: 2024, percent: 80 },
  ];

  it("returns every year when the whole chart fits the viewport", () => {
    expect(visibleYears(markers, 0, 1000, 1000)).toEqual([2020, 2021, 2022, 2023, 2024]);
  });

  it("returns only the years overlapping the current scroll window", () => {
    // Viewport is 40% of the grid: 40%..80% covers 2022 and 2023 cleanly.
    expect(visibleYears(markers, 400, 400, 1000)).toEqual([2022, 2023]);
  });

  it("ignores a hairline sliver peeking in at an edge", () => {
    // 39.8%..79.8% has only 0.2% of 2021 on the left edge (well inside the 2% viewport margin).
    expect(visibleYears(markers, 398, 400, 1000)).toEqual([2022, 2023]);
  });

  it("returns nothing for empty markers", () => {
    expect(visibleYears([], 0, 400, 1000)).toEqual([]);
  });
});

describe("beneathRowOf", () => {
  it("returns the first beneath row when both normal and beneath rows exist", () => {
    const [rows] = packRows([
      item("a", [2024, 1, 1], [2024, 6, 1]),
      item("b", [2024, 2, 1], [2024, 4, 1]),
      { ...item("serial", [2024, 1, 1], [2024, 12, 1]), beneath: true },
    ]);
    expect(beneathRowOf(rows)).toBe(2);
  });

  it("returns undefined when all rows are normal or all rows are beneath", () => {
    const [normal] = packRows([item("a", [2024, 1, 1], [2024, 6, 1])]);
    const [onlyBeneath] = packRows([{ ...item("serial", [2024, 1, 1], [2024, 6, 1]), beneath: true }]);
    expect(beneathRowOf(normal)).toBeUndefined();
    expect(beneathRowOf(onlyBeneath)).toBeUndefined();
  });
});

describe("combineSameDayMoments", () => {
  const coloured = (
    name: string,
    start: [number, number, number],
    end: [number, number, number],
    colour: string,
    colourGroup: string,
  ): TimelineData => ({
    ...item(name, start, end),
    key: `${name}-${colourGroup}`,
    colour: colour as Colour,
    colourGroup,
  });

  it("merges same-day moments with the same colour and group into one mark with members", () => {
    const combined = combineSameDayMoments([
      coloured("Dune", [2024, 3, 1], [2024, 3, 1], "#c00", "Movies"),
      coloured("Oppenheimer", [2024, 3, 1], [2024, 3, 1], "#c00", "Movies"),
    ]);

    expect(combined).toHaveLength(1);
    expect(combined[0].name).toBe("Dune · Oppenheimer");
    expect(combined[0].members?.map((m) => m.name)).toEqual(["Dune", "Oppenheimer"]);
  });

  it("keeps same-day moments of different types separate, and never merges multi-day spans", () => {
    const combined = combineSameDayMoments([
      coloured("Dune", [2024, 3, 1], [2024, 3, 1], "#c00", "Movies"),
      coloured("Short Book", [2024, 3, 1], [2024, 3, 1], "#0a0", "Books"),
      coloured("Long Game", [2024, 3, 1], [2024, 3, 10], "#c00", "Movies"),
    ]);

    expect(combined).toHaveLength(3);
    expect(combined.every((entry) => entry.members === undefined)).toBe(true);
  });

  it("leaves solo moments unchanged with no members array", () => {
    const solo = coloured("Akira", [2024, 3, 1], [2024, 3, 1], "#c00", "Movies");
    const [result] = combineSameDayMoments([solo]);

    expect(result).toBe(solo);
  });

  it("packs a combined multi-member moment across consecutive free rows and links per-row neighbours", () => {
    const combined = combineSameDayMoments([
      item("top-blocker", [2024, 1, 1], [2024, 4, 1]),
      item("row1-before", [2024, 1, 2], [2024, 2, 1]),
      item("row2-before", [2024, 1, 2], [2024, 2, 15]),
      coloured("Dune", [2024, 3, 1], [2024, 3, 1], "#c00", "Movies"),
      coloured("Oppenheimer", [2024, 3, 1], [2024, 3, 1], "#c00", "Movies"),
      item("row1-after", [2024, 3, 20], [2024, 4, 1]),
      item("row2-after", [2024, 3, 25], [2024, 4, 1]),
    ]);

    const [rows, maxRow] = packRows(combined, 5);
    const pill = rows.find((r) => r.members?.length === 2)!;
    const row1Before = rows.find((r) => r.name === "row1-before")!;
    const row2Before = rows.find((r) => r.name === "row2-before")!;
    const row1After = rows.find((r) => r.name === "row1-after")!;
    const row2After = rows.find((r) => r.name === "row2-after")!;

    // Row 0 is occupied through April, so the 2-row pill lands on rows 1 and 2.
    expect(pill.rowNumber).toBe(1);
    expect(pill.rowSpan).toBe(2);
    expect(maxRow).toBe(2);

    // Both preceding bars see the multi-row pill as their right moment neighbour.
    expect(row1Before.nextDate?.toString()).toBe("2024-03-01");
    expect(row1Before.nextIsMoment).toBe(true);
    expect(row2Before.nextDate?.toString()).toBe("2024-03-01");
    expect(row2Before.nextIsMoment).toBe(true);

    // Both following bars see the multi-row pill as their left moment neighbour.
    expect(row1After.rowNumber).toBe(1);
    expect(row1After.previousDate?.toString()).toBe("2024-03-01");
    expect(row1After.previousIsMoment).toBe(true);
    expect(row2After.rowNumber).toBe(2);
    expect(row2After.previousDate?.toString()).toBe("2024-03-01");
    expect(row2After.previousIsMoment).toBe(true);

    // Per-row neighbours preserve the exact previous/next dates on each occupied row.
    expect(pill.rowNeighbours?.map((n) => [n.previousDate?.toString(), n.nextDate?.toString()])).toEqual([
      ["2024-02-01", "2024-03-20"],
      ["2024-02-15", "2024-03-25"],
    ]);
  });

  it("places beneath rows strictly after all rows spanned by a combined moment above", () => {
    const combined = combineSameDayMoments([
      coloured("Dune", [2024, 3, 1], [2024, 3, 1], "#c00", "Movies"),
      coloured("Oppenheimer", [2024, 3, 1], [2024, 3, 1], "#c00", "Movies"),
      { ...item("serial", [2024, 1, 1], [2024, 12, 1]), beneath: true },
    ]);

    const [rows, maxRow] = packRows(combined);
    const pill = rows.find((r) => r.members?.length === 2)!;
    const serial = rows.find((r) => r.name === "serial")!;

    expect(pill.rowNumber).toBe(0);
    expect(pill.rowSpan).toBe(2);
    expect(serial.rowNumber).toBe(2);
    expect(beneathRowOf(rows)).toBe(2);
    expect(maxRow).toBe(2);
  });
});

describe("snapSteppedRows", () => {
  const row = (
    left: number,
    right: number,
    overrides?: Partial<{ minLeft: number; maxRight: number; isDot: boolean }>,
  ) => ({
    left,
    right,
    minLeft: overrides?.minLeft ?? -200,
    maxRight: overrides?.maxRight ?? 200,
    isDot: overrides?.isDot ?? false,
  });

  it("flushes small width differences between adjacent expanded rows when room allows", () => {
    const snapped = snapSteppedRows([row(-10, 84), row(-10, 92)]);
    expect(snapped.map((r) => [r.left, r.right])).toEqual([
      [-10, 92],
      [-10, 92],
    ]);
  });

  it("refuses to snap across a neighbour guard or stretch a collapsed dot row", () => {
    const blocked = snapSteppedRows([row(-10, 84, { maxRight: 88 }), row(-10, 92)]);
    expect(blocked[0].right).toBe(84);

    const withDot = snapSteppedRows([row(-10, 10, { isDot: true }), row(-10, 18)]);
    expect(withDot[0].right).toBe(10);
  });

  it("leaves genuine width steps above the threshold untouched", () => {
    const stepped = snapSteppedRows([row(-10, 60), row(-10, 140)]);
    expect(stepped.map((r) => [r.left, r.right])).toEqual([
      [-10, 60],
      [-10, 140],
    ]);
  });
});

describe("buildSteppedPillPath", () => {
  const arcsIn = (d: string) =>
    [...d.matchAll(/A ([\d.]+) ([\d.]+) 0 0 ([01]) (-?[\d.]+) (-?[\d.]+)/g)].map((m) => ({
      r: Number(m[1]),
      sweep: Number(m[3]),
      x: Number(m[4]),
      y: Number(m[5]),
    }));

  it("builds a clean 4-corner capsule with only convex arcs when all rows share the same width", () => {
    const d = buildSteppedPillPath(
      [
        { left: -10, right: 10 },
        { left: -10, right: 10 },
      ],
      23,
      20,
    );
    const arcs = arcsIn(d);
    expect(d.endsWith("Z")).toBe(true);
    expect(arcs).toHaveLength(4);
    expect(arcs.every((a) => a.sweep === 1 && a.r === 9.5)).toBe(true);
  });

  it("adds a concave inner fillet (sweep=0) and convex outer cap (sweep=1) at a step", () => {
    const d = buildSteppedPillPath(
      [
        { left: -10, right: 70 },
        { left: -10, right: 150 },
      ],
      23,
      20,
    );
    const arcs = arcsIn(d);
    // 6 corners: 5 convex outer corners (r=9.5, sweep=1) and 1 concave step fillet (r=6, sweep=0).
    expect(arcs).toHaveLength(6);
    expect(arcs.filter((a) => a.sweep === 0)).toEqual([{ r: 6, sweep: 0, x: 76, y: 21.5 }]);
    expect(arcs.filter((a) => a.sweep === 1)).toHaveLength(5);
  });

  it("handles opposite-side L/Z stepped rows with concave fillets on both sides", () => {
    const d = buildSteppedPillPath(
      [
        { left: -110, right: 10 },
        { left: -10, right: 130 },
      ],
      23,
      20,
    );
    const arcs = arcsIn(d);
    expect(arcs).toHaveLength(8);
    expect(arcs.filter((a) => a.sweep === 0)).toHaveLength(2);
    expect(arcs.filter((a) => a.sweep === 1)).toHaveLength(6);
  });

  it("clamps radii proportionally on a narrow step so adjacent arcs never overlap", () => {
    // 6px step < 6 (inner) + 9.5 (outer) = 15.5, so the pair scales down to sum to 6.
    const d = buildSteppedPillPath(
      [
        { left: -10, right: 90 },
        { left: -10, right: 96 },
      ],
      23,
      20,
    );
    const arcs = arcsIn(d);
    const concave = arcs.find((a) => a.sweep === 0)!;
    const stepOuter = arcs[3];
    expect(concave.r + stepOuter.r).toBeLessThanOrEqual(6.02);
    expect(concave.r).toBeGreaterThan(0);
    expect(stepOuter.r).toBeGreaterThan(0);
  });
});

describe("decideMultiMomentPlacement", () => {
  it("keeps all expanded titles on one shared side and never alternates left and right", () => {
    // Row 0 only fits on the left; row 1 only fits on the right. Must pick one side rather than zigzag.
    const decisions = decideMultiMomentPlacement(
      [
        { pillWidth: 100, leftWidth: 140, rightWidth: 20, rightUsed: false },
        { pillWidth: 100, leftWidth: 20, rightWidth: 140, rightUsed: false },
      ],
      58,
      10,
    );
    const sides = new Set(decisions.map((d) => d.placement).filter((p) => p !== "dot"));
    expect(sides.size).toBe(1);
    // Tie (1 full fit each) prefers left: row 0 expands left, row 1 collapses to dot.
    expect(decisions.map((d) => d.placement)).toEqual(["left", "dot"]);
  });

  it("picks right when right fits more titles than left", () => {
    const decisions = decideMultiMomentPlacement(
      [
        { pillWidth: 100, leftWidth: 20, rightWidth: 140, rightUsed: false },
        { pillWidth: 120, leftWidth: 140, rightWidth: 140, rightUsed: false },
      ],
      58,
      10,
    );
    expect(decisions).toEqual([
      { placement: "right", widthPx: 100, rightUsed: true },
      { placement: "right", widthPx: 120, rightUsed: true },
    ]);
  });

  it("picks the side that exposes more total width when both sides truncate", () => {
    const decisions = decideMultiMomentPlacement(
      [
        { pillWidth: 160, leftWidth: 70, rightWidth: 95, rightUsed: false },
        { pillWidth: 160, leftWidth: 75, rightWidth: 105, rightUsed: false },
      ],
      58,
      10,
    );
    expect(decisions.map((d) => [d.placement, d.widthPx])).toEqual([
      ["right", 105],
      ["right", 115],
    ]);
  });

  it("honours rightUsed on individual rows when scoring the left side", () => {
    const decisions = decideMultiMomentPlacement(
      [
        { pillWidth: 90, leftWidth: 140, rightWidth: 140, rightUsed: true },
        { pillWidth: 90, leftWidth: 140, rightWidth: 140, rightUsed: false },
      ],
      58,
      10,
    );
    // Row 0 cannot use left because rightUsed is true, so right fits 2 vs left's 1.
    expect(decisions.map((d) => d.placement)).toEqual(["right", "right"]);
  });
});
