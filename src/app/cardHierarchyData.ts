import {
  buildStandaloneGroups,
  presentMedia,
  type CardEntryDescriptor,
  type CardFranchiseDescriptor,
  type CardHierarchyLookup,
  type CardSeriesDescriptor,
} from "../common/cardHierarchy";
import { YearMonthDay } from "../common/date";
import { byDate } from "../common/finishedData";
import type { OmniItem } from "../common/medium";
import { bookEntryDescriptor, bookSeriesDescriptor } from "../book/cardData";
import { bookEpoch } from "../book/franchiseContext";
import { gameEntryDescriptor, gameSeriesDescriptor } from "../game/cardData";
import { movieEntryDescriptor, movieSeriesDescriptor } from "../movie/cardData";
import { seasonEntryDescriptor, showSeriesDescriptor } from "../show/cardData";
import "../utils/arrayUtils";
import "../utils/mapUtils";
import { franchiseRankings, franchiseSummaryRows, franchiseYears } from "./franchiseSummary";
import { worksIn } from "./galleryData";
import { measureOf, type Library } from "./library";
import type { LedgerRow } from "../common/Card";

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
  const registerSeries = <T>(
    rows: readonly T[],
    keyOf: (row: T) => string,
    build: (key: string, group: readonly T[]) => CardSeriesDescriptor,
  ) => {
    const grouped = new Map<string, T[]>();
    for (const row of rows) {
      const key = keyOf(row);
      if (key) grouped.setIfAbsent(key, []).push(row);
    }
    for (const [key, group] of grouped.entries()) {
      if (group.length > 1) {
        const descriptor = build(key, group);
        seriesById.set(descriptor.id, descriptor);
      }
    }
  };

  registerSeries(
    library.show,
    (s) => s.showId,
    (_id, group) => showSeriesDescriptor(group, today),
  );
  registerSeries(
    library.book,
    (b) => b.series,
    (name, group) => bookSeriesDescriptor(name, group, today, bEpoch),
  );
  registerSeries(
    library.game,
    (g) => g.series,
    (name, group) => gameSeriesDescriptor(name, group, today),
  );
  registerSeries(library.movie, (m) => m.series, movieSeriesDescriptor);

  const { rankOf: rankOfFranchise, total: totalFranchises, byFranchise } = franchiseRankings(items);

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
