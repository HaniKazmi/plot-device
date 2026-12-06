import { describe, expect, it } from "vitest";
import { YearMonthDay } from "../../src/common/date";
import { dateReviver } from "../../src/common/useData";
import { jsonConverter } from "../../src/show/converter";
import { seasonRow, showRow } from "../fixtures/showRows";

const rows = [
  showRow({ Title: "Severance" }),
  seasonRow({
    Season: "1",
    Episodes: "9",
    "Start Date": "2022-02-18",
    "End Date": "2022-04-08",
    "Episode Length (min)": "45",
  }),
  seasonRow({
    Season: "2",
    Episodes: "10",
    "Start Date": "2025-01-17",
    "End Date": "",
    "Episode Length (min)": "50",
    "Seasons / Last Watched": "2025-03-02",
  }),
  showRow({ Title: "Andor", Style: "Anime" }),
  seasonRow({
    Season: "1",
    Episodes: "12",
    "Start Date": "2022-09-21",
    "End Date": "2022-11-23",
    "Episode Length (min)": "40",
  }),
];

/** Exactly what `useData` does across a reload: plain JSON round trip with `dateReviver`. */
const roundTrip = (seasons: ReturnType<typeof jsonConverter>) =>
  JSON.parse(JSON.stringify(seasons), dateReviver) as ReturnType<typeof jsonConverter>;

describe("the localStorage round trip", () => {
  it("restores the data unchanged, so a cached visit renders what a fresh fetch would", () => {
    const original = jsonConverter(rows);

    expect(roundTrip(original)).toEqual(original);
  });

  it("serialises cleanly with plain JSON.stringify (no cyclic parent pointers)", () => {
    const original = jsonConverter(rows);

    expect(() => JSON.stringify(original)).not.toThrow();
  });

  it("revives dates as interned PlainDates, not strings", () => {
    const [s1] = roundTrip(jsonConverter(rows));

    expect(s1.startDate).toBe(YearMonthDay.get(2022, 2, 18));
    expect(s1.endDate).toBe(YearMonthDay.get(2022, 4, 8));
  });

  it("revives a running season's last watch, the one value no sibling field carries", () => {
    const [, s2] = roundTrip(jsonConverter(rows));

    expect(s2.endDate).toBeUndefined();
    expect(s2.lastWatchedDate).toBe(YearMonthDay.get(2025, 3, 2));
  });

  it("keeps an absent end date absent instead of reviving a null", () => {
    const [, s2] = roundTrip(jsonConverter(rows));

    expect(s2.endDate).toBeUndefined();
  });

  it("preserves the non-date scalars and rolled-up show totals", () => {
    const [s1, s2, andor] = roundTrip(jsonConverter(rows));

    expect(s1.e).toBe(9);
    expect(s2.e).toBe(10);
    expect(s1.showSeasons).toBe(2);
    expect(s1.showEpisodes).toBe(19);
    expect(s1.showMinutes).toBe(9 * 45 + 10 * 50);
    expect(andor.style).toBe("Anime");
    expect(s1.style).toBe("Realistic");
    expect(s1.genre).toBe("Sci-Fi");
    expect(s1.otherGenres).toEqual(["Drama", "Thriller"]);
    expect(s1.network).toBe("Apple TV+");
    expect(s1.certificate).toBe("15");
    expect(s1.franchise).toBe("Severance");
  });
});

describe("dateReviver", () => {
  it("converts any key containing Date, at any depth", () => {
    expect(dateReviver("startDate", "2022-02-18")).toBe(YearMonthDay.get(2022, 2, 18));
    expect(dateReviver("releaseDate", "2022-02-18")).toBe(YearMonthDay.get(2022, 2, 18));
  });

  it("matches on the substring, so any future non-date field named *Date is corrupted", () => {
    expect(() => dateReviver("lastUpdateDate", "2022-02-18T10:00:00Z")).toThrow("Unkown Date Format");
  });

  it("is case sensitive, so a lowercase date key passes through untouched", () => {
    expect(dateReviver("startdate", "2022-02-18")).toBe("2022-02-18");
  });

  it("leaves every other key alone", () => {
    expect(dateReviver("name", "Severance")).toBe("Severance");
    expect(dateReviver("e", 9)).toBe(9);
  });
});
