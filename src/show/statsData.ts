import { formatDate, type YearMonthDay, type YearNumber } from "../common/date";
import { format } from "../utils/mathUtils";
import { asWork, daysWatching, seasonHours, type Measure, type Season } from "./types";
import { earliestYear as earliestYearOf, groupByCategory } from "../common/statsData";
import "../utils/arrayUtils";
import "../utils/mapUtils";

export { daysWatching, seasonHours };

/**
 * The library's own first year, so the rail's year picker offers a floor the data actually
 * reaches. A constant one year after the converter's own trust cutoff would answer the same thing
 * only as long as the earliest surviving season happens to sit right on that cutoff; read from the
 * data instead, the floor still tracks the actual earliest season if that cutoff or the sheet's
 * own oldest row ever moves.
 */
export const earliestYear = (data: readonly Season[]): YearNumber =>
  earliestYearOf(data, (season) => season.startDate.year);

/**
 * The categories the Top list offers, in the order its select box shows them.
 *
 * The order is load-bearing beyond presentation: `TopList` turns a category's index into a
 * Highcharts palette offset, so reordering this recolours those charts. `"show"` is appended at
 * the end so every existing category keeps its offset.
 */
export const showTopOptions = ["genre", "network", "franchise", "style", "status", "certificate", "show"] as const;

export type ShowTopOption = (typeof showTopOptions)[number];

/** How much a set of seasons counts for under the active measure — the one home of the /60 floor. */
export const measureOf = (seasons: Season[], measure: Measure) => {
  if (measure === "Hours") return seasonHours(seasons.sum("minutes"));
  if (measure === "Episodes") return seasons.sum("e");
  // The seasons on record, not the numbering: the sheet lists only the seasons watched, so a show
  // whose watched seasons are S5–S8 counts four.
  return seasons.length;
};

/**
 * Groups seasons by a category, ordered most-watched first.
 * The artwork scan is a reduce rather than a sort: only the most-watched season is wanted,
 * stepping back to the show's own poster through `asWork` when grouping by show.
 */
export const groupShowsBy = (data: Season[], key: ShowTopOption, measure: Measure) =>
  groupByCategory(
    data,
    (season) => (key === "show" ? season.name : season[key]),
    (seasons) => measureOf(seasons, measure),
    (seasons) => {
      const best = seasons.reduce((top, season) => (season.minutes > top.minutes ? season : top));
      return key === "show" ? asWork(best) : best;
    },
  );

/**
 * The honest progress figures for a season: pace, never a fraction. The sheet records episodes
 * *watched* and knows nothing about how many have aired, so a "6 of 10" would be a number the
 * data does not contain.
 *
 * `today` is a parameter rather than read from the clock, so the figures are a function of the
 * data alone — and it is only reached for a season still running, `daysWatching` measuring a
 * finished one to its own end. Each figure is dropped where the sheet cannot support it: no
 * runtime means no hours, a span the sheet typed backwards means no day count, and a pace is
 * stated only past a week, where a shorter run is too little of either kind of span to rate — a
 * projection while a season is open, and a handful of days that averages to a wild figure once it
 * has closed.
 */
export const watchingProgress = (season: Season, today: YearMonthDay) => {
  const days = daysWatching(season, today);
  return {
    episodes: season.e,
    hours: season.minutes ? seasonHours(season.minutes) : undefined,
    days,
    perWeek: days !== undefined && days >= 7 ? Math.round((season.e / (days / 7)) * 10) / 10 : undefined,
  };
};

/** All-time vitals: distinct shows alongside the tab's three measures. */
export const allTimeTotals = (data: Season[]) => ({
  shows: new Set(data.map((season) => season.showId)).size,
  seasons: data.length,
  episodes: data.sum("e"),
  hours: seasonHours(data.sum("minutes")),
});

/**
 * Totals for the seasons that started in `year`, matching the four figures `allTimeTotals` states
 * so the two vitals cards differ only in their values. The year is a parameter rather than read
 * from the clock, so the numbers are a function of the data alone.
 */
export const seasonsInYear = (data: Season[], year: YearNumber) => {
  const filtered = data.filter((season) => season.startDate.year === year);
  return {
    shows: new Set(filtered.map((season) => season.showId)).size,
    seasons: filtered.length,
    episodes: filtered.sum("e"),
    hours: seasonHours(filtered.sum("minutes")),
  };
};

/**
 * Seasons, episodes and hours per year, averaged over the years that have any watched season.
 * Seasons with no recorded runtime are skipped entirely, so a year of untimed viewing does not
 * appear at all rather than dragging the average down.
 */
export const yearlyAverages = (data: Season[]) => {
  const grouped = data.reduce(
    (tree, s) => {
      if (!s.minutes) return tree;
      const year = s.startDate.year;
      // Written out rather than `??=` because the React Compiler cannot lower that operator yet.
      tree[year] = tree[year] ?? { seasons: 0, episodes: 0, minutes: 0 };
      tree[year].seasons += 1;
      tree[year].episodes += s.e;
      tree[year].minutes += s.minutes;
      return tree;
    },
    {} as Record<YearNumber, { seasons: number; episodes: number; minutes: number }>,
  );

  const totals = Object.values(grouped);
  // Over no active year the average is 0 rather than NaN: a page narrowed to seasons with no
  // runtime logged still draws the card.
  const years = totals.length || 1;
  return {
    // Counts rounded and hours floored, as every tab's yearly average states them.
    seasons: Math.round(totals.sum("seasons") / years),
    episodes: Math.round(totals.sum("episodes") / years),
    // Minutes are averaged first and converted second, so this is the floor of the average
    // hours rather than the average of per-year floored hours.
    hours: Math.floor(totals.sum("minutes") / years / 60),
  };
};

/**
 * Seasons, episodes and hours divided across every distinct show in the set. Over no shows the
 * average is 0 rather than NaN, matching `yearlyAverages` above so an emptied page draws 0s.
 */
export const perShowAverages = (data: Season[]) => {
  const shows = new Set(data.map((season) => season.showId)).size || 1;
  return {
    seasons: Math.round(data.length / shows),
    episodes: Math.round(data.sum("e") / shows),
    hours: Math.floor(data.sum("minutes") / 60 / shows),
  };
};

/**
 * Minutes per episode over everything watched — the one place `episodeLength` reaches a figure.
 * Derived from total minutes over total episodes rather than averaging the per-season lengths,
 * so a twenty-episode season counts twenty times and a two-episode one twice.
 */
export const minutesPerEpisode = (data: Season[]) => {
  const episodes = data.sum("e");
  return episodes ? Math.round(data.sum("minutes") / episodes) : 0;
};

/**
 * Newest watch first, and a season the sheet dates neither way last — a season with no date behind
 * it is not what a reader is in the middle of. A full tie compares equal, so the order the sheet
 * lists its rows in survives one.
 *
 * Two watched the same day are separated by the finished one leading: finishing something is the
 * more notable of two watches made on one day, and day precision is all the sheet records, so
 * ties are as common as watching two shows in an evening. That clause only ever decides anything
 * where the two kinds meet, which is a `newestWatched` election — the hero, over the whole
 * library: inside either of the lists below every season answers the closed test the same way, so
 * the pair falls through to the sheet's own order there.
 */
const byLastWatched = (a: Season, b: Season) => {
  const aDate = a.lastWatchedDate;
  const bDate = b.lastWatchedDate;
  if (!aDate || !bDate) return aDate ? -1 : bDate ? 1 : 0;
  if (aDate > bDate) return -1;
  if (bDate > aDate) return 1;
  if (!!a.endDate === !!b.endDate) return 0;
  return a.endDate ? -1 : 1;
};

/**
 * The season of a list holding the newest watch, and nothing where the sheet dates none of them.
 *
 * A reduce rather than a sort: only the one season is wanted. Strictly `< 0`, so a full tie keeps
 * the season the sheet lists first, which is the answer the strip's own stable sort gives. The
 * closing test is what keeps the undated rule in one place: `byLastWatched` sorts an undated
 * season last, so the winner is dated whenever anything is, and no caller has to know that.
 */
const newestWatched = (seasons: Season[]) => {
  const best = seasons.reduce<Season | undefined>(
    (best, season) => (!best || byLastWatched(season, best) < 0 ? season : best),
    undefined,
  );

  return best?.lastWatchedDate ? best : undefined;
};

/**
 * The season holding the last episode watched, which is the page's hero. Every season in the
 * library is a candidate whatever its show's status — Ended, Cancelled and Abandoned alike: a
 * status says what the reader has decided about a show's future, where the hero states what they
 * last watched, so pinning the election to what is still in flight puts the finale watched
 * yesterday out of reach of the one surface meant to name it. The card carries no status chip, so
 * a show given up on leads exactly as one still running does.
 *
 * Answers nothing where the sheet dates no season at all — the column predates the rows and
 * nothing has finished — and the page then falls back to the plain strip rather than promoting a
 * season by a tie-break the data does not hold.
 */
export const heroSeason = (data: Season[]) => newestWatched(data);

/** Which of the optional figures a caller has room for. */
interface ShowHeroStatOptions {
  /** The episodes-per-week tile. */
  pace?: boolean;
}

/**
 * The figures the hero carries about the season it is showing, in the order every hero states its
 * own: how long it has been in hand, how much of it there has been, and how fast it is going —
 * the same honest set the strip's footers use. Each is dropped where the sheet cannot support it.
 * Where the show stands in its franchise is the strip's to say.
 *
 * `pace` is what a caller with less room to spend turns off — the Omnibus's Now band, where the
 * card's words sit in a column beside a poster and hold two figures comfortably. Asked for by
 * name rather than filtered out of the result afterwards, so rewording a label cannot quietly put
 * the tile back.
 */
export const showHeroStats = (season: Season, today: YearMonthDay, options?: ShowHeroStatOptions) => {
  const { episodes, days, perWeek } = watchingProgress(season, today);
  const stats: { label: string; value: number | string }[] = [];

  // "In" only while the season is: on one that has ended the figure is a span the sheet closed.
  if (days !== undefined) stats.push({ label: season.endDate ? "Days" : "Days In", value: days });
  stats.push({ label: "Episodes", value: episodes });
  if (perWeek !== undefined && (options?.pace ?? true)) stats.push({ label: "Eps / Week", value: perWeek });

  return stats;
};

/** Two footer rows: when the watch started and how long it has run, then how much and how fast. */
export const statsCardLabelWatching = (season: Season, today: YearMonthDay) => {
  const { episodes, days, perWeek } = watchingProgress(season, today);
  return [
    // "In", unqualified: every season this labels is one the sheet has left open, so the count is
    // a span still running rather than one it closed.
    [formatDate(season.startDate), days !== undefined ? `${format(days)} days in` : ""],
    [`${episodes} eps`, perWeek !== undefined ? `${perWeek}/wk` : ""],
  ];
};

/**
 * Every season the sheet has closed, newest first by the day it closed. How many of them fit is
 * the card's decision.
 *
 * Ordered through `byLastWatched` like the open half, which here *is* ordering by end date: the
 * converter dates a finished season by its own end, so the two fields hold one value on every
 * season in this list. One comparator over one field is what keeps the two lists and the hero
 * above them from disagreeing about when a season was last watched.
 */
export const recentlyWatched = (data: Season[]) => data.filter((season) => season.endDate).toSorted(byLastWatched);

/**
 * Every season the sheet has left open, most recently watched first, and the seasons it cannot
 * date after them in the order the sheet lists them.
 *
 * The End Date column is the whole test and the Status cell is not consulted, the two answering
 * different questions: a status is what the reader has decided about a show's *future*, where a
 * season without an end date is what is in hand *now*. So a show marked Watching whose latest
 * season has closed has nothing in flight and stands under `recentlyWatched` instead — its next
 * season being still to come is a fact about the show, which the status band and the wall's own
 * border already carry — and a season left open under any other status appears here, where the
 * card's status chip is the one mark on the page saying the sheet has a row still hanging.
 *
 * The two lists are complements: one column decides both, so every season stands in exactly one
 * and none in both, and one comparator orders them, so they are one reading of the library cut in
 * two rather than two orders that could drift. The hero is the head of that same reading taken
 * over all of it, which is how the Omnibus band names a season from either list.
 */
export const currentlyWatching = (data: Season[]) => data.filter((season) => !season.endDate).toSorted(byLastWatched);

// Dates are in the reader's voice and not the machine's, which is the same one the card behind
// the thumbnail speaks.
export const statsCardLabelRecentlyWatched = (season: Season) => [
  [`S${season.s}`, season.endDate ? formatDate(season.endDate) : ""],
  [`${season.e} Eps`, `${format(seasonHours(season.minutes))} Hours`],
];

/** A single season's figures: its season number and its hours, for the Most Watched strip caption. */
export const seasonFigures = (season: Season) => [`S${season.s}`, `${format(seasonHours(season.minutes))} Hours`];

/**
 * A single season's card in Most Watched and category drill-downs: its season number and date over
 * its episodes and hours, matching Recently Watched's two-line card geometry.
 */
export const statsCardLabelSeason = (season: Season) => [
  [`S${season.s}`, formatDate(season.endDate ?? season.startDate)],
  [`${format(season.e)} Eps`, `${format(seasonHours(season.minutes))} Hours`],
];

/**
 * A group's card in Most Watched: its name over its figure, a cell a row, matching the two-line
 * cards standing beside it.
 */
export const statsCardLabelGroup = (name: string, figure: string) => [[name], [figure]];

/** One show's combined span across its seasons, for the Timeline's "Shows" mode. */
export interface ShowSpan {
  key: string;
  name: string;
  seasons: Season[];
  /** Highest-numbered season, opened directly when the combined bar is clicked. */
  latest: Season;
  start: YearMonthDay;
  end: YearMonthDay;
  open: boolean;
  episodes: number;
  minutes: number;
}

/**
 * Groups seasons by show into combined spans for the Timeline's "Shows" bar mode.
 */
export const showSpans = (data: Season[], today: YearMonthDay): ShowSpan[] => {
  const byShow = new Map<string, Season[]>();
  for (const season of data) byShow.setIfAbsent(season.showId, []).push(season);

  return [...byShow.entries()].map(([showId, seasons]) => {
    const ordered = seasons.toSorted((a, b) => a.s - b.s);
    const latest = ordered.at(-1)!;
    const start = seasons.reduce(
      (earliest, s) => (s.startDate < earliest ? s.startDate : earliest),
      seasons[0].startDate,
    );
    const open = seasons.some((s) => !s.endDate);
    const end = open
      ? today
      : seasons.reduce((last, s) => (s.endDate! > last ? s.endDate! : last), seasons[0].endDate!);

    return {
      key: `${showId}-${start}`,
      name: latest.name,
      seasons: ordered,
      latest,
      start,
      end,
      open,
      episodes: seasons.sum("e"),
      minutes: seasons.sum("minutes"),
    };
  });
};
