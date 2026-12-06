import { describe, expect, it } from "vitest";
import { YearMonthDay, type YearNumber } from "../../src/common/date";
import { toOmniItems } from "../../src/app/library";
import {
  calendarDayOf,
  formatCalendarDay,
  onThisDay,
  onThisDayLabels,
  sameCalendarDay,
  stepCalendarDay,
  stepperYear,
} from "../../src/omnibus/onThisDayData";
import { book } from "../fixtures/books";
import { library } from "../fixtures/library";
import { movie } from "../fixtures/movies";
import { season } from "../fixtures/shows";
import { videoGame } from "../fixtures/gameRows";

const TODAY = YearMonthDay.get(2026, 12, 4);
const DEC_4 = calendarDayOf(TODAY);

describe("calendar day helpers", () => {
  it("formats a day as day-space-short-month", () => {
    expect(formatCalendarDay({ month: 12, day: 4 })).toBe("4 Dec");
    expect(formatCalendarDay({ month: 2, day: 29 })).toBe("29 Feb");
  });

  it("compares calendar days by month and day", () => {
    expect(sameCalendarDay({ month: 12, day: 4 }, DEC_4)).toBe(true);
    expect(sameCalendarDay({ month: 12, day: 5 }, DEC_4)).toBe(false);
  });

  it("steps across month and year boundaries, respecting leap years", () => {
    expect(stepCalendarDay({ month: 12, day: 31 }, 1, 2026)).toEqual({ month: 1, day: 1 });
    expect(stepCalendarDay({ month: 1, day: 1 }, -1, 2026)).toEqual({ month: 12, day: 31 });
    expect(stepCalendarDay({ month: 2, day: 28 }, 1, 2026)).toEqual({ month: 3, day: 1 });
    expect(stepCalendarDay({ month: 3, day: 1 }, -1, 2026)).toEqual({ month: 2, day: 28 });
    expect(stepCalendarDay({ month: 2, day: 28 }, 1, 2024)).toEqual({ month: 2, day: 29 });
    expect(stepCalendarDay({ month: 3, day: 1 }, -1, 2024)).toEqual({ month: 2, day: 29 });
  });

  it("includes 29 Feb in stepperYear during a non-leap year whenever prior-year items match 29 Feb", () => {
    const withLeap = toOmniItems(
      library({ movie: [movie({ name: "Leap Film", startDate: YearMonthDay.get(2020, 2, 29) })] }),
    );
    const withoutLeap = toOmniItems(
      library({ movie: [movie({ name: "Normal Film", startDate: YearMonthDay.get(2020, 3, 1) })] }),
    );

    expect(stepCalendarDay({ month: 2, day: 28 }, 1, stepperYear(withLeap, TODAY))).toEqual({ month: 2, day: 29 });
    expect(stepCalendarDay({ month: 2, day: 28 }, 1, stepperYear(withoutLeap, TODAY))).toEqual({ month: 3, day: 1 });
  });
});

describe("onThisDay matching", () => {
  it("matches finishes, starts, and single-day watches from prior years, excluding the current year", () => {
    const severance = season({
      name: "Severance",
      s: 1,
      startDate: YearMonthDay.get(2023, 12, 4),
      endDate: YearMonthDay.get(2023, 12, 20),
    });

    const items = toOmniItems(
      library({
        game: [
          videoGame({
            name: "Hades",
            startDate: YearMonthDay.get(2021, 11, 1),
            endDate: YearMonthDay.get(2021, 12, 4),
          }),
          // Same day in the current year — excluded as not a past anniversary.
          videoGame({
            name: "Today Game",
            startDate: YearMonthDay.get(2026, 11, 1),
            endDate: YearMonthDay.get(2026, 12, 4),
          }),
        ],
        movie: [
          movie({ name: "Parasite", startDate: YearMonthDay.get(2019, 12, 4) }),
          movie({ name: "Today Film", startDate: YearMonthDay.get(2026, 12, 4) }),
        ],
        show: [severance],
        book: [
          book({
            name: "Dune",
            startDate: YearMonthDay.get(2022, 12, 4),
            endDate: YearMonthDay.get(2022, 12, 4),
          }),
        ],
      }),
    );

    const { moments, everything } = onThisDay(items, DEC_4, TODAY);

    expect(moments.map((entry) => [entry.item.name, entry.kind, entry.endYear])).toEqual([
      ["Severance", "started", 2023],
      // Single-day book counts once as finished, never twice.
      ["Dune", "finished", 2022],
      ["Hades", "finished", 2021],
      ["Parasite", "finished", 2019],
    ]);
    expect(everything).toEqual(moments);
  });

  it("gives finished priority over started when a multi-year span starts and ends on the same day", () => {
    const items = toOmniItems(
      library({
        game: [
          videoGame({
            name: "Elden Ring",
            startDate: YearMonthDay.get(2022, 12, 4),
            endDate: YearMonthDay.get(2023, 12, 4),
          }),
        ],
      }),
    );

    const { moments } = onThisDay(items, DEC_4, TODAY);

    expect(moments).toHaveLength(1);
    expect(moments[0].kind).toBe("finished");
    expect(moments[0].startYear).toBe(2023);
    expect(moments[0].endYear).toBe(2023);
  });

  it("matches in-progress spans across closed and open items, collapsing multi-year spans to one card", () => {
    const items = toOmniItems(
      library({
        game: [
          // Closed span covering Dec 4, 2024 only.
          videoGame({
            name: "Metaphor",
            startDate: YearMonthDay.get(2024, 11, 10),
            endDate: YearMonthDay.get(2024, 12, 20),
          }),
          // Open span covering Dec 4 in 2023, 2024, and 2025 (2026 excluded as current year).
          videoGame({
            name: "Factorio",
            status: "Endless",
            startDate: YearMonthDay.get(2023, 6, 1),
            endDate: undefined,
          }),
          // Open span started in the current year — no prior years.
          videoGame({
            name: "Current Open",
            status: "Playing",
            startDate: YearMonthDay.get(2026, 2, 1),
            endDate: undefined,
          }),
        ],
      }),
    );

    const { moments, everything } = onThisDay(items, DEC_4, TODAY);

    expect(moments).toEqual([]);
    expect(everything.map((entry) => [entry.item.name, entry.kind, entry.startYear, entry.endYear])).toEqual([
      ["Factorio", "active", 2023, 2025],
      ["Metaphor", "active", 2024, 2024],
    ]);
  });

  it("orders exact moments ahead of in-progress works, newest year first within each tier", () => {
    const items = toOmniItems(
      library({
        game: [
          videoGame({
            name: "Old Finish",
            startDate: YearMonthDay.get(2018, 11, 1),
            endDate: YearMonthDay.get(2018, 12, 4),
          }),
          videoGame({
            name: "Recent Active",
            startDate: YearMonthDay.get(2025, 11, 1),
            endDate: YearMonthDay.get(2025, 12, 20),
          }),
          videoGame({
            name: "Same Year Start",
            startDate: YearMonthDay.get(2020, 12, 4),
            endDate: YearMonthDay.get(2020, 12, 20),
          }),
        ],
        movie: [movie({ name: "Same Year Finish", startDate: YearMonthDay.get(2020, 12, 4) })],
      }),
    );

    const { everything } = onThisDay(items, DEC_4, TODAY);

    expect(everything.map((entry) => entry.item.name)).toEqual([
      "Same Year Finish",
      "Same Year Start",
      "Old Finish",
      "Recent Active",
    ]);
  });

  it("caps open spans against the active YearScope", () => {
    const items = toOmniItems(
      library({
        game: [
          videoGame({
            name: "Endless",
            status: "Endless",
            startDate: YearMonthDay.get(2021, 5, 1),
            endDate: undefined,
          }),
        ],
      }),
    );

    const upTo2023 = onThisDay(items, DEC_4, TODAY, { yearType: "upto", yearTo: 2023 as YearNumber });
    expect(upTo2023.everything.map((entry) => [entry.startYear, entry.endYear])).toEqual([[2021, 2023]]);

    const in2022 = onThisDay(items, DEC_4, TODAY, { yearType: "matching", yearTo: 2022 as YearNumber });
    expect(in2022.everything.map((entry) => [entry.startYear, entry.endYear])).toEqual([[2022, 2022]]);

    const inCurrentYear = onThisDay(items, DEC_4, TODAY, { yearType: "matching", yearTo: 2026 as YearNumber });
    expect(inCurrentYear.everything).toEqual([]);
  });

  it("handles leap day (29 Feb) only on leap years", () => {
    const items = toOmniItems(
      library({
        game: [
          // Spans 2022–2025; only 2024 has a Feb 29.
          videoGame({
            name: "Long RPG",
            startDate: YearMonthDay.get(2022, 1, 1),
            endDate: YearMonthDay.get(2025, 12, 31),
          }),
        ],
        movie: [movie({ name: "Leap Film", startDate: YearMonthDay.get(2020, 2, 29) })],
      }),
    );

    const { moments, everything } = onThisDay(items, { month: 2, day: 29 }, TODAY);

    expect(moments.map((entry) => [entry.item.name, entry.endYear])).toEqual([["Leap Film", 2020]]);
    expect(everything.map((entry) => [entry.item.name, entry.startYear, entry.endYear])).toEqual([
      ["Leap Film", 2020, 2020],
      ["Long RPG", 2024, 2024],
    ]);
  });
});

describe("onThisDayLabels", () => {
  it("formats single-year and multi-year kickers over the item's title", () => {
    const andor = season({
      name: "Andor",
      s: 1,
      startDate: YearMonthDay.get(2022, 11, 1),
      endDate: YearMonthDay.get(2024, 12, 31),
    });

    const [gameItem, seasonItem] = toOmniItems(
      library({
        game: [
          videoGame({
            name: "Hades",
            startDate: YearMonthDay.get(2021, 11, 1),
            endDate: YearMonthDay.get(2021, 12, 4),
          }),
        ],
        show: [andor],
      }),
    );

    const { everything } = onThisDay([gameItem, seasonItem], DEC_4, TODAY);

    expect(onThisDayLabels(everything[0])).toEqual([["2021 · Finished"], ["Hades"]]);
    expect(onThisDayLabels(everything[1])).toEqual([["2022–2024 · In progress"], ["Andor S1"]]);
  });
});
