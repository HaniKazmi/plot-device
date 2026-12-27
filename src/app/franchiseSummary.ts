import { formatDate, type YearMonthDay } from "../common/date";
import { byDate } from "../common/finishedData";
import { franchiseIndex } from "../common/franchiseIndex";
import { spansMedia, type OmniItem } from "../common/medium";
import { measureOf } from "./library";
import { moduleOf } from "./media";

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
 * How many franchises the union holds, a standalone work's own name included — the Omnibus's own
 * franchise figure, and the population `franchiseRankings` ranks within — and how many of them were
 * met in more than one medium, the one figure about franchises no single tab can state.
 */
export const franchiseTally = (items: readonly OmniItem[]): { franchises: number; acrossMedia: number } => {
  const index = franchiseIndex(items, (item) => item.franchise);
  return {
    franchises: index.size,
    acrossMedia: [...index.values()].filter(spansMedia).length,
  };
};

/**
 * Every franchise ranked by hours (tie-broken by latest year met), returned as a 1-based rank map
 * and total count so expanded cards and franchise pages never drift on rank ordering.
 */
export const franchiseRankings = (
  items: readonly OmniItem[],
): { rankOf: Map<string, number>; total: number; byFranchise: Map<string, OmniItem[]> } => {
  const byFranchise = franchiseIndex(items, (item) => item.franchise);
  const ranked = [...byFranchise.entries()]
    .map(([franchise, group]) => ({
      franchise,
      hours: measureOf(group, "Hours"),
      to: Math.max(...group.map((item) => item.year)),
    }))
    .toSorted((a, b) => b.hours - a.hours || b.to - a.to);

  const rankOf = new Map<string, number>();
  ranked.forEach((entry, index) => rankOf.set(entry.franchise, index + 1));
  return { rankOf, total: ranked.length, byFranchise };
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
