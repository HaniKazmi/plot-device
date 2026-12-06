import { describe, expect, it } from "vitest";
import { CURRENT_YEAR, YearMonthDay, type YearNumber } from "../../src/common/date";
import { format } from "../../src/utils/mathUtils";
import {
  allTimeTotals,
  currentlyWatching,
  earliestYear,
  groupShowsBy,
  heroSeason,
  measureOf,
  minutesPerEpisode,
  perShowAverages,
  recentlyWatched,
  seasonFigures,
  seasonsInYear,
  showHeroStats,
  showSpans,
  statsCardLabelGroup,
  statsCardLabelRecentlyWatched,
  statsCardLabelSeason,
  statsCardLabelWatching,
  watchingProgress,
  yearlyAverages,
} from "../../src/show/statsData";
import type { Season } from "../../src/show/types";
import { season as buildSeason, showSeasons } from "../fixtures/shows";

const season = (overrides: Partial<Season> = {}): Season =>
  buildSeason({
    startDate: YearMonthDay.get(2022, 2, 18),
    endDate: YearMonthDay.get(2022, 4, 8),
    ...overrides,
  });

describe("allTimeTotals", () => {
  it("counts distinct shows alongside seasons, episodes and floored hours", () => {
    const data = [
      ...showSeasons({ name: "Severance" }, { e: 9, minutes: 405 }, { e: 10, minutes: 500 }),
      season({ name: "Andor", e: 12, minutes: 480 }),
    ];

    expect(allTimeTotals(data)).toEqual({ shows: 2, seasons: 3, episodes: 31, hours: 23 });
  });

  it("floors the hours rather than rounding them up", () => {
    expect(allTimeTotals([season({ minutes: 119 })]).hours).toBe(1);
  });

  it("returns zeroes for empty data", () => {
    expect(allTimeTotals([])).toEqual({ shows: 0, seasons: 0, episodes: 0, hours: 0 });
  });
});

describe("seasonsInYear", () => {
  const data = showSeasons(
    { name: "Severance" },
    { startDate: YearMonthDay.get(2022, 2, 18), e: 9, minutes: 405 },
    { startDate: YearMonthDay.get(2025, 1, 17), e: 10, minutes: 500 },
  );

  it("counts only the seasons that started in the year asked for", () => {
    expect(seasonsInYear(data, 2022 as YearNumber)).toEqual({ shows: 1, seasons: 1, episodes: 9, hours: 6 });
  });

  it("takes the year as an argument rather than reading the clock", () => {
    expect(seasonsInYear(data, 2025 as YearNumber).seasons).toBe(1);
    expect(seasonsInYear(data, 2023 as YearNumber).seasons).toBe(0);
  });

  it("returns zeroes for a year with nothing in it", () => {
    expect(seasonsInYear(data, 1999 as YearNumber)).toEqual({ shows: 0, seasons: 0, episodes: 0, hours: 0 });
  });

  it("counts every season of a show that began in the year, and counts the show once", () => {
    const twoSeasons = showSeasons(
      { name: "Severance" },
      { startDate: YearMonthDay.get(2024, 1, 1), e: 8, minutes: 400 },
      { startDate: YearMonthDay.get(2024, 9, 1), e: 8, minutes: 400 },
    );

    expect(seasonsInYear(twoSeasons, 2024 as YearNumber)).toMatchObject({ shows: 1, seasons: 2, episodes: 16 });
  });
});

describe("yearlyAverages", () => {
  it("averages seasons, episodes and hours over the years that have data", () => {
    const data = showSeasons(
      { name: "Severance" },
      { startDate: YearMonthDay.get(2022, 1, 1), e: 10, minutes: 600 },
      { startDate: YearMonthDay.get(2022, 6, 1), e: 10, minutes: 600 },
      { startDate: YearMonthDay.get(2023, 1, 1), e: 20, minutes: 1200 },
    );

    expect(yearlyAverages(data)).toEqual({ seasons: 2, episodes: 20, hours: 20 });
  });

  it("skips seasons with no recorded runtime entirely", () => {
    const data = showSeasons(
      { name: "Severance" },
      { startDate: YearMonthDay.get(2022, 1, 1), e: 10, minutes: 600 },
      { startDate: YearMonthDay.get(2023, 1, 1), e: 99, minutes: 0 },
    );

    expect(yearlyAverages(data)).toEqual({ seasons: 1, episodes: 10, hours: 10 });
  });

  it("rounds its counts to whole numbers, as every tab's yearly average does", () => {
    const data = showSeasons(
      { name: "Severance" },
      { startDate: YearMonthDay.get(2022, 1, 1), e: 10, minutes: 600 },
      { startDate: YearMonthDay.get(2022, 2, 1), e: 10, minutes: 600 },
      { startDate: YearMonthDay.get(2023, 1, 1), e: 10, minutes: 600 },
    );

    expect(yearlyAverages(data).seasons).toBe(2);
  });

  it("converts to hours after averaging, so it floors once at the end", () => {
    const data = [season({ startDate: YearMonthDay.get(2022, 1, 1), minutes: 90, e: 1 })];

    expect(yearlyAverages(data).hours).toBe(1);
  });

  it("averages to 0 over no active year, so the card draws a figure and not NaN", () => {
    expect(yearlyAverages([]).seasons).toBe(0);
  });
});

describe("perShowAverages", () => {
  it("divides season totals across every distinct show", () => {
    const data = [
      ...showSeasons({ name: "Severance" }, { e: 10, minutes: 600 }, { e: 10, minutes: 600 }),
      season({ name: "Andor", e: 20, minutes: 1200 }),
    ];

    expect(perShowAverages(data)).toEqual({ seasons: 2, episodes: 20, hours: 20 });
  });

  it("divides by the show count, not the season count", () => {
    const data = showSeasons({ name: "Severance" }, { e: 10, minutes: 600 }, { e: 10, minutes: 600 });

    expect(perShowAverages(data).episodes).toBe(20);
  });

  it("rounds seasons and episodes but floors hours", () => {
    const data = [
      ...showSeasons({ name: "Severance" }, { e: 2, minutes: 90 }, { e: 1, minutes: 0 }),
      season({ name: "Andor", e: 0, minutes: 0 }),
    ];

    expect(perShowAverages(data)).toEqual({ seasons: 2, episodes: 2, hours: 0 });
  });

  it("averages to 0 over no shows, so the card draws a figure and not NaN", () => {
    expect(perShowAverages([])).toEqual({ seasons: 0, episodes: 0, hours: 0 });
  });

  it("keeps two shows with the same title separate in totals, averages and timeline spans", () => {
    const today = YearMonthDay.get(2026, 1, 1);
    const data = [
      season({
        name: "The Office",
        showId: "The Office",
        e: 12,
        minutes: 360,
        startDate: YearMonthDay.get(2021, 1, 1),
        endDate: YearMonthDay.get(2021, 1, 10),
      }),
      season({
        name: "The Office",
        showId: "The Office#2",
        e: 24,
        minutes: 720,
        startDate: YearMonthDay.get(2022, 1, 1),
        endDate: YearMonthDay.get(2022, 2, 1),
      }),
    ];

    expect(allTimeTotals(data).shows).toBe(2);
    expect(perShowAverages(data)).toEqual({ seasons: 1, episodes: 18, hours: 9 });
    expect(showSpans(data, today)).toHaveLength(2);
  });
});

describe("recentlyWatched", () => {
  it("returns finished seasons newest first", () => {
    const data = showSeasons(
      { name: "Severance" },
      { s: 1, endDate: YearMonthDay.get(2022, 4, 8) },
      { s: 2, endDate: YearMonthDay.get(2025, 3, 21) },
    );

    expect(recentlyWatched(data).map((s) => s.s)).toEqual([2, 1]);
  });

  it("omits seasons still airing", () => {
    const data = showSeasons(
      { name: "Severance" },
      { s: 1, endDate: undefined },
      { s: 2, endDate: YearMonthDay.get(2025, 3, 21) },
    );

    expect(recentlyWatched(data).map((s) => s.s)).toEqual([2]);
  });

  it("returns every finished season, leaving the cap to the card that renders them", () => {
    const data = Array.from({ length: 25 }, (_, i) => season({ s: i + 1 }));

    expect(recentlyWatched(data)).toHaveLength(25);
  });
});

describe("currentlyWatching", () => {
  it("returns the seasons the sheet has left open", () => {
    const data = showSeasons(
      { name: "Severance" },
      { s: 1, endDate: YearMonthDay.get(2022, 4, 8) },
      { s: 2, endDate: undefined, lastWatchedDate: YearMonthDay.get(2026, 8, 28) },
    );

    expect(currentlyWatching(data).map((s) => s.s)).toEqual([2]);
  });

  it("drops a show marked Watching whose latest season has closed", () => {
    const data = [season({ status: "Watching", endDate: YearMonthDay.get(2022, 4, 8) })];

    expect(currentlyWatching(data)).toEqual([]);
  });

  it("keeps an open season whatever its show's status says", () => {
    const data = [season({ status: "Ended", endDate: undefined, lastWatchedDate: YearMonthDay.get(2026, 8, 1) })];

    expect(currentlyWatching(data).map((s) => s.status)).toEqual(["Ended"]);
  });

  it("returns both seasons where one show has two open at once", () => {
    const data = showSeasons(
      { name: "Severance" },
      { s: 1, endDate: undefined, lastWatchedDate: YearMonthDay.get(2026, 8, 1) },
      { s: 2, endDate: undefined, lastWatchedDate: YearMonthDay.get(2026, 8, 28) },
    );

    expect(currentlyWatching(data).map((s) => s.s)).toEqual([2, 1]);
  });

  it("orders by the season's own last watch, newest first", () => {
    const data = [
      season({ name: "Andor", endDate: undefined, lastWatchedDate: YearMonthDay.get(2026, 8, 1) }),
      season({ name: "Severance", endDate: undefined, lastWatchedDate: YearMonthDay.get(2026, 8, 28) }),
    ];

    expect(currentlyWatching(data).map((s) => s.name)).toEqual(["Severance", "Andor"]);
  });

  it("puts a season the sheet dates neither way after every dated one, however old that date is", () => {
    const data = [
      season({ name: "One Piece", endDate: undefined }),
      season({ name: "Severance", endDate: undefined, lastWatchedDate: YearMonthDay.get(2020, 1, 1) }),
    ];

    expect(currentlyWatching(data).map((s) => s.name)).toEqual(["Severance", "One Piece"]);
  });

  it("leaves the undated tail in the order the sheet lists those seasons", () => {
    const data = [
      season({ name: "One Piece", startDate: YearMonthDay.get(2022, 1, 1), endDate: undefined }),
      season({ name: "Severance", startDate: YearMonthDay.get(2025, 1, 1), endDate: undefined }),
    ];

    expect(currentlyWatching(data).map((s) => s.name)).toEqual(["One Piece", "Severance"]);
    expect(currentlyWatching(data.toReversed()).map((s) => s.name)).toEqual(["Severance", "One Piece"]);
  });

  it("returns nothing for empty data", () => {
    expect(currentlyWatching([])).toEqual([]);
  });

  it("partitions the library with recentlyWatched, every season in exactly one", () => {
    const data = [
      ...showSeasons(
        { name: "Severance" },
        { s: 1, endDate: YearMonthDay.get(2022, 4, 8) },
        { s: 2, endDate: undefined, lastWatchedDate: YearMonthDay.get(2026, 8, 28) },
      ),
      ...showSeasons({ name: "Andor", status: "Ended" }, { endDate: undefined }, { endDate: undefined }),
      season({ name: "Veep", status: "Cancelled", endDate: YearMonthDay.get(2019, 5, 12) }),
    ];

    const open = currentlyWatching(data);
    const closed = recentlyWatched(data);

    expect(data.filter((s) => open.includes(s) !== closed.includes(s))).toHaveLength(data.length);
    expect(open.length + closed.length).toBe(data.length);
  });
});

describe("statsCardLabel", () => {
  it("prints dates in the reader's voice, not the machine's", () => {
    expect(statsCardLabelRecentlyWatched(season({ endDate: YearMonthDay.get(2022, 4, 8) }))[0][1]).toBe("8 Apr 2022");
  });

  it("leaves the date blank rather than printing nothing-in-particular when a season is unfinished", () => {
    expect(statsCardLabelRecentlyWatched(season({ endDate: undefined }))[0][1]).toBe("");
  });

  it("floors the hours instead of rounding them, the same way every other hours figure on the tab does", () => {
    expect(statsCardLabelRecentlyWatched(season({ minutes: 455 }))[1][1]).toBe("7 Hours");
  });

  it("formats a season's Most Watched card and strip caption consistently", () => {
    const s = season({ s: 2, e: 12, minutes: 455, endDate: YearMonthDay.get(2025, 3, 21) });
    expect(statsCardLabelSeason(s)).toEqual([
      ["S2", "21 Mar 2025"],
      [`${format(12)} Eps`, "7 Hours"],
    ]);
    expect(seasonFigures(s)).toEqual(["S2", "7 Hours"]);
  });

  it("writes a group's card in as many lines as a season, its figure closing it", () => {
    const group = statsCardLabelGroup("Drama", "12 seasons");
    expect(group).toHaveLength(statsCardLabelRecentlyWatched(season()).length);
    expect(group.at(-1)).toEqual(["12 seasons"]);
  });
});

describe("groupShowsBy", () => {
  it("orders groups by count, most-watched first", () => {
    const data = [
      season({ genre: "Drama" }),
      season({ name: "Andor", genre: "Drama" }),
      season({ name: "Alien", genre: "Horror" }),
    ];

    expect(groupShowsBy(data, "genre", "Seasons").map((g) => g.name)).toEqual(["Drama", "Horror"]);
  });

  it("counts Hours as the floor of the group's total minutes over sixty", () => {
    const data = [season({ genre: "Drama", minutes: 90 }), season({ name: "Andor", genre: "Drama", minutes: 90 })];

    expect(groupShowsBy(data, "genre", "Hours")[0].count).toBe(3);
  });

  it("counts Episodes as the group's summed episode total", () => {
    const data = [season({ genre: "Drama", e: 9 }), season({ name: "Andor", genre: "Drama", e: 12 })];

    expect(groupShowsBy(data, "genre", "Episodes")[0].count).toBe(21);
  });

  it("groups by show and fronts a show group with the show's own poster", () => {
    const data = showSeasons(
      { name: "Andor", artwork: "andor.jpg" },
      { s: 1, minutes: 100 },
      { s: 2, minutes: 500, artwork: "andor-s2.jpg" },
    );

    const [group] = groupShowsBy(data, "show", "Seasons");
    expect(group.name).toBe("Andor");
    expect(group.count).toBe(2);
    expect(group.top.artwork).toBe("andor.jpg");
  });

  it("picks the season with the most minutes as a category group's artwork", () => {
    const data = [season({ genre: "Drama", minutes: 100 }), season({ name: "Andor", genre: "Drama", minutes: 500 })];

    expect(groupShowsBy(data, "genre", "Seasons")[0].top.name).toBe("Andor");
  });

  it("keeps a franchise of one beside a series, a standalone being a franchise of one", () => {
    const data = [
      season({ name: "Severance", franchise: "Severance" }),
      season({ name: "The Boys", franchise: "The Boys" }),
      season({ name: "Gen V", franchise: "The Boys" }),
    ];

    const groups = groupShowsBy(data, "franchise", "Seasons");
    expect(groups.map((g) => g.name)).toEqual(["The Boys", "Severance"]);
    expect(groups[0].all.map((s) => s.name)).toEqual(["The Boys", "Gen V"]);
  });

  it("groups by style under the shared vocabulary's own words", () => {
    const data = [season({ style: "Anime" }), season({ name: "Andor", style: "Realistic" })];

    expect(
      groupShowsBy(data, "style", "Seasons")
        .map((g) => g.name)
        .toSorted(),
    ).toEqual(["Anime", "Realistic"]);
  });
});

describe("watchingProgress", () => {
  it("returns hours undefined when the season has no recorded runtime", () => {
    const today = YearMonthDay.get(2022, 3, 1);

    expect(watchingProgress(season({ minutes: 0 }), today).hours).toBeUndefined();
  });

  it("floors hours from minutes when the season has a runtime", () => {
    const today = YearMonthDay.get(2022, 3, 1);

    expect(watchingProgress(season({ minutes: 130 }), today).hours).toBe(2);
  });

  it("leaves days undefined instead of calling the backwards comparison daysTo throws on", () => {
    const today = YearMonthDay.get(2022, 1, 1);
    const notYetStarted = season({ startDate: YearMonthDay.get(2022, 4, 1), endDate: undefined });

    expect(() => watchingProgress(notYetStarted, today)).not.toThrow();
    expect(watchingProgress(notYetStarted, today).days).toBeUndefined();
  });

  it("counts the days elapsed since the season started, the start day itself included", () => {
    const today = YearMonthDay.get(2022, 1, 10);
    const s = season({ startDate: YearMonthDay.get(2022, 1, 1), endDate: undefined });

    expect(watchingProgress(s, today).days).toBe(10);
  });

  it("leaves days undefined for a season the sheet typed backwards, rather than throwing mid-render", () => {
    const today = YearMonthDay.get(2026, 1, 1);
    const transposed = season({
      startDate: YearMonthDay.get(2022, 4, 8),
      endDate: YearMonthDay.get(2022, 1, 1),
    });

    expect(() => watchingProgress(transposed, today)).not.toThrow();
    expect(watchingProgress(transposed, today).days).toBeUndefined();
    expect(watchingProgress(transposed, today).perWeek).toBeUndefined();
  });

  it("measures a finished season to its own end, not to today", () => {
    const today = YearMonthDay.get(2026, 1, 1);
    const s = season({
      startDate: YearMonthDay.get(2022, 1, 1),
      endDate: YearMonthDay.get(2022, 1, 28),
      e: 14,
    });

    expect(watchingProgress(s, today).days).toBe(28);
    expect(watchingProgress(s, today).perWeek).toBe(3.5);
  });

  it("leaves the pace undefined under a week of watching, since it would be a projection rather than a rate", () => {
    const today = YearMonthDay.get(2022, 1, 3);
    const s = season({ startDate: YearMonthDay.get(2022, 1, 1), endDate: undefined });

    expect(watchingProgress(s, today).perWeek).toBeUndefined();
  });

  it("rounds the weekly pace to one decimal place", () => {
    const today = YearMonthDay.get(2022, 1, 28);
    const s = season({ startDate: YearMonthDay.get(2022, 1, 1), e: 14, endDate: undefined });

    expect(watchingProgress(s, today).perWeek).toBe(3.5);
  });
});

describe("minutesPerEpisode", () => {
  it("weights by episode count rather than averaging the per-season lengths", () => {
    const data = [season({ e: 20, minutes: 600 }), season({ name: "Andor", e: 1, minutes: 120 })];

    expect(minutesPerEpisode(data)).toBe(34);
  });

  it("returns zero when nothing has been watched, rather than dividing by zero", () => {
    expect(minutesPerEpisode([])).toBe(0);
  });
});

describe("statsCardLabelWatching", () => {
  it("prints the start date and days-in on the first row, episodes and pace on the second", () => {
    const today = YearMonthDay.get(2022, 1, 28);
    const s = season({ startDate: YearMonthDay.get(2022, 1, 1), e: 14, minutes: 0, endDate: undefined });

    expect(statsCardLabelWatching(s, today)).toEqual([
      ["1 Jan 2022", "28 days in"],
      ["14 eps", "3.5/wk"],
    ]);
  });

  it("leaves the days-in cell blank when the season has not started yet", () => {
    const today = YearMonthDay.get(2022, 1, 1);
    const notYetStarted = season({ startDate: YearMonthDay.get(2022, 4, 1), endDate: undefined });

    expect(statsCardLabelWatching(notYetStarted, today)[0][1]).toBe("");
  });

  it("leaves the pace cell blank when fewer than a week has passed", () => {
    const today = YearMonthDay.get(2022, 1, 3);
    const s = season({ startDate: YearMonthDay.get(2022, 1, 1), endDate: undefined });

    expect(statsCardLabelWatching(s, today)[1][1]).toBe("");
  });
});

describe("heroSeason", () => {
  const watchingSeason = (name: string, dates: { cell?: YearMonthDay; finale?: YearMonthDay } = {}) => {
    const entries: Partial<Season>[] = [];
    if (dates.finale) entries.push({ s: 1, endDate: dates.finale });
    entries.push({
      s: entries.length + 1,
      startDate: YearMonthDay.get(2026, 1, 5),
      endDate: undefined,
      lastWatchedDate: dates.cell,
    });
    return showSeasons({ name }, ...entries);
  };

  const endedSeason = (name: string, finale: YearMonthDay) =>
    season({ name, status: "Ended", s: 1, endDate: finale, lastWatchedDate: finale });

  it("picks the season watched most recently", () => {
    const [older] = watchingSeason("The Expanse", { cell: YearMonthDay.get(2026, 8, 1) });
    const [newer] = watchingSeason("Severance", { cell: YearMonthDay.get(2026, 8, 28) });

    expect(heroSeason([older, newer])).toBe(newer);
    expect(heroSeason([newer, older])).toBe(newer);
  });

  it("elects a finished season of a show that is over, the finale being a watch like any other", () => {
    const [watching] = watchingSeason("The Expanse", { cell: YearMonthDay.get(2026, 8, 1) });
    const finished = endedSeason("Black Bird", YearMonthDay.get(2026, 8, 28));

    expect(heroSeason([watching, finished])).toBe(finished);
    expect(heroSeason([finished, watching])).toBe(finished);
  });

  it("names a show's finale where the season it has moved on to is one the sheet has not dated", () => {
    const between = watchingSeason("Fargo", { finale: YearMonthDay.get(2026, 8, 28) });

    expect(heroSeason(between)).toBe(between[0]);
  });

  it("names the season a show is on once the sheet dates it, over that show's own earlier finale", () => {
    const onIt = watchingSeason("Fargo", {
      finale: YearMonthDay.get(2026, 8, 28),
      cell: YearMonthDay.get(2026, 9, 4),
    });

    expect(heroSeason(onIt)).toBe(onIt[1]);
  });

  it("leads with the finished season where two were watched on one day", () => {
    const day = YearMonthDay.get(2026, 9, 6);
    const [watching] = watchingSeason("Malcolm in the Middle", { cell: day });
    const finished = endedSeason("Black Bird", day);

    expect(heroSeason([watching, finished])).toBe(finished);
    expect(heroSeason([finished, watching])).toBe(finished);
  });

  it("ignores a season the sheet dates neither way", () => {
    const [unmarked] = watchingSeason("One Piece");
    const [marked] = watchingSeason("Severance", { cell: YearMonthDay.get(2026, 8, 28) });

    expect(heroSeason([unmarked, marked])).toBe(marked);
  });

  it("elects nobody when the sheet dates no season at all, rather than inventing a tie-break", () => {
    expect(heroSeason([...watchingSeason("A"), ...watchingSeason("B")])).toBeUndefined();
  });

  it("elects nobody for an empty library", () => {
    expect(heroSeason([])).toBeUndefined();
  });

  it("elects out of the two lists, from whichever holds the newest watch", () => {
    const [open] = watchingSeason("Severance", { cell: YearMonthDay.get(2026, 8, 28) });
    const closed = endedSeason("Black Bird", YearMonthDay.get(2026, 8, 1));

    expect(currentlyWatching([open, closed])).toContain(heroSeason([open, closed]));
    expect(recentlyWatched([open, closed])[0]).not.toBe(heroSeason([open, closed]));

    const laterFinale = endedSeason("Black Bird", YearMonthDay.get(2026, 9, 4));

    expect(recentlyWatched([open, laterFinale])).toContain(heroSeason([open, laterFinale]));
  });

  it("favours the finished season where both lists hold the same newest date", () => {
    const day = YearMonthDay.get(2026, 9, 6);
    const [open] = watchingSeason("Malcolm in the Middle", { cell: day });
    const closed = endedSeason("Black Bird", day);

    expect(heroSeason([open, closed])).toBe(recentlyWatched([open, closed])[0]);
    expect(heroSeason([closed, open])).toBe(recentlyWatched([closed, open])[0]);
  });
});

describe("showHeroStats", () => {
  const today = YearMonthDay.get(2026, 2, 2);
  const openSeason = () =>
    season({ franchise: "Star Trek", startDate: YearMonthDay.get(2026, 1, 5), e: 8, endDate: undefined });

  it("carries the strip's own honest figures in the heroes' order: how long, how much, how fast", () => {
    const labels = showHeroStats(openSeason(), today).map((stat) => stat.label);

    expect(labels).toEqual(["Days In", "Episodes", "Eps / Week"]);
  });

  it("labels a finished season's figure Days, the span the sheet closed rather than one still open", () => {
    const finished = season({
      franchise: "Star Trek",
      startDate: YearMonthDay.get(2026, 1, 5),
      endDate: YearMonthDay.get(2026, 1, 18),
      e: 8,
    });

    expect(showHeroStats(finished, today)).toContainEqual({ label: "Days", value: 14 });
  });

  it("drops the pace where the caller has no room for it, and never counts the franchise", () => {
    expect(showHeroStats(openSeason(), today, { pace: false }).map((stat) => stat.label)).toEqual([
      "Days In",
      "Episodes",
    ]);
  });
});

describe("earliestYear", () => {
  it("reads the earliest start from the data, and falls back to the current year when empty", () => {
    expect(earliestYear([season({ startDate: YearMonthDay.get(2009, 6, 1) }), season()])).toBe(2009);
    expect(earliestYear([])).toBe(CURRENT_YEAR);
  });
});

describe("measureOf", () => {
  const seasons = [
    ...showSeasons({ name: "Severance" }, { s: 5, e: 10, minutes: 300 }, { s: 6, e: 10, minutes: 300 }),
    season({ name: "Andor", s: 1, e: 8, minutes: 90 }),
  ];

  it("counts seasons, episodes and floored hours under those measures", () => {
    expect(measureOf(seasons, "Seasons")).toBe(3);
    expect(measureOf(seasons, "Episodes")).toBe(28);
    expect(measureOf(seasons, "Hours")).toBe(11);
  });
});

describe("showSpans", () => {
  const today = YearMonthDay.get(2026, 9, 1);

  it("combines a show's seasons into one span and picks its highest season as latest", () => {
    const data = showSeasons(
      { name: "Severance" },
      { s: 1, startDate: YearMonthDay.get(2022, 2, 18), endDate: YearMonthDay.get(2022, 4, 8), e: 9, minutes: 405 },
      { s: 2, startDate: YearMonthDay.get(2025, 1, 17), endDate: undefined, e: 10, minutes: 500 },
    );

    const [span] = showSpans(data, today);
    expect(span.name).toBe("Severance");
    expect(span.start).toBe(YearMonthDay.get(2022, 2, 18));
    expect(span.end).toBe(today);
    expect(span.open).toBe(true);
    expect(span.latest).toBe(data[1]);
    expect(span.episodes).toBe(19);
    expect(span.minutes).toBe(905);
  });
});
