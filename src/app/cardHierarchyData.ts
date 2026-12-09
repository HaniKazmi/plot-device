import {
  buildStandaloneGroups,
  presentMedia,
  type CardEntryDescriptor,
  type CardFranchiseDescriptor,
  type CardHierarchyLookup,
  type CardSeriesDescriptor,
} from "../common/cardHierarchy";
import { formatDate, YearMonthDay } from "../common/date";
import { byDate } from "../common/finishedData";
import { franchiseIndex } from "../common/franchiseIndex";
import type { OmniItem } from "../common/medium";
import { bookEntryDescriptor, bookSeriesDescriptor } from "../book/cardData";
import { bookEpoch } from "../book/franchiseContext";
import type { Book } from "../book/types";
import { gameEntryDescriptor, gameSeriesDescriptor } from "../game/cardData";
import type { VideoGame } from "../game/types";
import { movieEntryDescriptor, movieSeriesDescriptor } from "../movie/cardData";
import type { Movie } from "../movie/types";
import { seasonEntryDescriptor, showSeriesDescriptor } from "../show/cardData";
import type { Season } from "../show/types";
import "../utils/arrayUtils";
import "../utils/mapUtils";
import { worksIn } from "./galleryData";
import { measureOf, type Library } from "./library";
import { moduleOf } from "./media";
import type { LedgerRow } from "../common/Card";

/** The day an item was first met, from its module's own span. */
export const startOf = (item: OmniItem, today: YearMonthDay): YearMonthDay =>
  moduleOf(item).span(item.source, today).start;

/** Oldest first by when each was begun, every start read once rather than once per comparison. */
export const byStart = <T extends OmniItem>(items: readonly T[], today: YearMonthDay): T[] => {
  const starts = new Map(items.map((item) => [item, startOf(item, today)]));
  return items.toSorted((a, b) => byDate(starts.get(a), starts.get(b)));
};

/** How many calendar years a franchise spans, first meeting to last, both ends counted. */
export const franchiseYears = (items: OmniItem[], today: YearMonthDay): number => {
  const starts = items.map((item) => startOf(item, today).year);
  const ends = items.map((item) => (item.closeDate ?? today).year);
  return Math.max(...ends) - Math.min(...starts) + 1;
};

/**
 * Shared summary lines for both a Franchise card's dossier and a Franchise full page's dossier:
 * First, In progress, Latest, Biggest series, Best rated, and Longest game (only when `>= 1` hour).
 */
export const franchiseSummaryRows = (
  items: OmniItem[],
  biggestSeries: { name: string; label: string } | undefined,
  today: YearMonthDay,
): { label: string; value: string }[] => {
  const ordered = byStart(items, today);
  const first = ordered[0];
  const open = items.filter((item) => !item.closeDate);
  const closed = items.filter((item) => item.closeDate);
  const latest = closed.length
    ? closed.reduce((best, item) => (byDate(item.closeDate, best.closeDate) > 0 ? item : best))
    : undefined;

  const rows: { label: string; value: string }[] = [
    { label: "First", value: `${first.name}, ${formatDate(startOf(first, today))}` },
  ];
  if (open.length) rows.push({ label: "In progress", value: [...new Set(open.map((item) => item.name))].join(", ") });
  if (latest) rows.push({ label: "Latest", value: `${latest.name}, ${formatDate(latest.closeDate!)}` });

  if (biggestSeries) rows.push({ label: "Biggest series", value: `${biggestSeries.name}, ${biggestSeries.label}` });

  const scored = items.filter((item) => item.score !== undefined);
  if (scored.length) {
    const best = scored.reduce((top, item) => (item.score! >= top.score! ? item : top));
    rows.push({ label: "Best rated", value: `${best.name}, ${best.score}/10` });
  }

  const games = items.filter((item) => item.medium === "game");
  if (games.length > 1) {
    const longest = games.reduce((top, item) => (item.hours > top.hours ? item : top));
    const hours = Math.floor(longest.hours);
    if (hours >= 1) {
      rows.push({ label: "Longest game", value: `${longest.name}, ${hours} ${hours === 1 ? "hour" : "hours"}` });
    }
  }

  return rows;
};

const franchiseLedgerRows = (
  items: OmniItem[],
  seriesList: CardSeriesDescriptor[],
  today: YearMonthDay,
): LedgerRow[] => {
  const biggest = seriesList.toSorted((a, b) => b.entries.length - a.entries.length)[0];
  return franchiseSummaryRows(items, biggest && { name: biggest.title, label: biggest.unitLabel }, today);
};

/**
 * Builds the cross-media `Franchise ↔ Series ↔ Entry` hierarchy lookup over the complete library.
 *
 * Series are indexed directly by `${medium}:${series}` so multi-entry series remain grouped even
 * where a sheet row left `Franchise` blank and fell back to the entry's own title.
 */
export const buildCardHierarchy = (library: Library, items: OmniItem[], today: YearMonthDay): CardHierarchyLookup => {
  const bEpoch = library.book.length > 0 ? bookEpoch(library.book) : YearMonthDay.get(today.year, 1, 1);

  const entriesByKey = new Map<string, CardEntryDescriptor>();
  const registerEntry = (entry: CardEntryDescriptor) => {
    entriesByKey.set(entry.key, entry);
  };

  for (const game of library.game) registerEntry(gameEntryDescriptor(game, today));
  for (const season of library.show) registerEntry(seasonEntryDescriptor(season, today));
  for (const movie of library.movie) registerEntry(movieEntryDescriptor(movie));
  for (const book of library.book) registerEntry(bookEntryDescriptor(book, today, bEpoch));

  const seriesById = new Map<string, CardSeriesDescriptor>();

  const showsById = new Map<string, Season[]>();
  for (const season of library.show) showsById.setIfAbsent(season.showId, []).push(season);
  for (const seasons of showsById.values()) {
    if (seasons.length > 1) {
      const descriptor = showSeriesDescriptor(seasons, today);
      seriesById.set(descriptor.id, descriptor);
    }
  }

  const booksBySeries = new Map<string, Book[]>();
  for (const book of library.book) {
    if (book.series) booksBySeries.setIfAbsent(book.series, []).push(book);
  }
  for (const [name, group] of booksBySeries.entries()) {
    if (group.length > 1) {
      const descriptor = bookSeriesDescriptor(name, group, today, bEpoch);
      seriesById.set(descriptor.id, descriptor);
    }
  }

  const gamesBySeries = new Map<string, VideoGame[]>();
  for (const game of library.game) {
    if (game.series) gamesBySeries.setIfAbsent(game.series, []).push(game);
  }
  for (const [name, group] of gamesBySeries.entries()) {
    if (group.length > 1) {
      const descriptor = gameSeriesDescriptor(name, group, today);
      seriesById.set(descriptor.id, descriptor);
    }
  }

  const moviesBySeries = new Map<string, Movie[]>();
  for (const movie of library.movie) {
    if (movie.series) moviesBySeries.setIfAbsent(movie.series, []).push(movie);
  }
  for (const [name, group] of moviesBySeries.entries()) {
    if (group.length > 1) {
      const descriptor = movieSeriesDescriptor(name, group);
      seriesById.set(descriptor.id, descriptor);
    }
  }

  const byFranchise = franchiseIndex(items, (item) => item.franchise);
  const rankedFranchises = [...byFranchise.entries()]
    .map(([franchise, group]) => ({
      franchise,
      hours: measureOf(group, "Hours"),
      to: Math.max(...group.map((item) => item.year)),
    }))
    .toSorted((a, b) => b.hours - a.hours || b.to - a.to);

  const rankOfFranchise = new Map<string, number>();
  rankedFranchises.forEach((entry, index) => {
    rankOfFranchise.set(entry.franchise, index + 1);
  });
  const totalFranchises = rankedFranchises.length;

  const franchisesByName = new Map<string, CardFranchiseDescriptor>();
  for (const [franchise, group] of byFranchise.entries()) {
    const seenKeys = new Set<string>();
    const entries = group
      .map((item) => entriesByKey.get(item.key))
      .filter((entry): entry is CardEntryDescriptor => {
        if (!entry || seenKeys.has(entry.key)) return false;
        seenKeys.add(entry.key);
        return true;
      })
      .toSorted((a, b) => byDate(a.start, b.start));
    if (entries.length === 0) continue;

    const seenSeries = new Set<string>();
    const seriesList: CardSeriesDescriptor[] = [];
    for (const entry of entries) {
      if (!entry.seriesId || seenSeries.has(entry.seriesId)) continue;
      const parent = seriesById.get(entry.seriesId);
      if (parent && parent.franchise === franchise) {
        seenSeries.add(parent.id);
        seriesList.push(parent);
      }
    }

    const singleSeriesOnly =
      seriesList.length === 1 &&
      entries.every((entry) => entry.seriesId === seriesList[0].id) &&
      seriesList[0].entries.length === entries.length;
    const earliestEpoch = entries.reduce((min, entry) => (entry.epoch < min ? entry.epoch : min), entries[0].epoch);
    const hours = measureOf(group, "Hours");
    const works = worksIn(group);
    const years = franchiseYears(group, today);
    const rank = rankOfFranchise.get(franchise) ?? totalFranchises;

    const descriptor: CardFranchiseDescriptor = {
      franchise,
      entries,
      series: seriesList,
      singleSeriesOnly,
      media: presentMedia(entries),
      epoch: earliestEpoch,
      stats: () => [
        { label: "Hours", value: hours },
        { label: works === 1 ? "Work" : "Works", value: works },
        { label: years === 1 ? "Year" : "Years", value: years },
        { label: `Rank of ${totalFranchises}`, value: `#${rank}` },
      ],
      rows: () => franchiseLedgerRows(group, seriesList, today),
    };
    const standaloneGroups = buildStandaloneGroups(descriptor);
    descriptor.standaloneGroups = standaloneGroups;
    franchisesByName.set(franchise, descriptor);
    for (const standaloneGroup of standaloneGroups) {
      seriesById.set(standaloneGroup.id, standaloneGroup);
    }
  }

  return {
    forEntry: (entryKey) => {
      const entry = entriesByKey.get(entryKey);
      if (!entry) return undefined;
      const series = entry.seriesId ? seriesById.get(entry.seriesId) : undefined;
      const franchise = franchisesByName.get(entry.franchise);
      return { entry, series, franchise };
    },
    forSeries: (seriesId) => {
      const series = seriesById.get(seriesId);
      if (!series) return undefined;
      const franchise = series.franchise ? franchisesByName.get(series.franchise) : undefined;
      return { series, franchise };
    },
    forFranchise: (franchise) => franchisesByName.get(franchise),
  };
};
