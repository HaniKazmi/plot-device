import { createContext } from "react";
import type { CardStat, LedgerRow } from "./Card";
import { shapeRatioValues, type ArtworkShape } from "./cardArrangement";
import { FRANCHISE_KEY } from "./filterSchema";
import { byDate } from "./finishedData";
import { formatDateRange, type YearMonthDay } from "./date";
import type { FranchiseEntry } from "./franchiseUnion";
import { linked } from "./ledgerRow";
import { franchiseToColour, MEDIA, mediumToLabel, type Colour, type Medium, type Scheme } from "../utils/types";
import "../utils/mapUtils";

/**
 * The three levels an expanded card can zoom between: one logged entry, the numbered/seasonal
 * series it stands in within its medium, or the whole cross-media franchise.
 */
export type CardZoomScope = "entry" | "series" | "franchise";

export const seriesIdentifier = (medium: Medium, seriesName: string) => `${medium}:${seriesName}`;

export interface CardEntryDescriptor {
  /** Matches `OmniItem.key` and `FranchiseEntry.key`. */
  key: string;
  /** Matches `FranchiseEntry.subject`. */
  subject: string;
  /** Identifies the whole work for deduplicating show seasons in a franchise strip. */
  workKey: unknown;
  medium: Medium;
  shape: ArtworkShape;
  franchise: string;
  seriesId?: string;
  seriesTitle?: string;
  seriesNumber?: number;
  /** Short position tag (`S1`, `#2`) where the entry stands in a numbered or seasonal run. */
  badge?: string;
  /** Full title shown in `SheetBar` at `Entry` scope (`Andor S2`, `Words of Radiance`). */
  title: string;
  /** Concise title shown on a roster row inside its series (`Season 2`, `Words of Radiance`). */
  rowTitle: string;
  /** Supporting line under `rowTitle` (venue/network/subtitle + dates). */
  rowSubtitle: string;
  primaryFigure: string;
  secondaryFigure?: string;
  open?: boolean;
  artwork: string;
  /** Poster/cover representing the parent work (`showArtwork` for a season, `artwork` otherwise). */
  workArtwork: string;
  start: YearMonthDay;
  end: YearMonthDay;
  epoch: YearMonthDay;
  stats: (scheme: Scheme) => CardStat[];
  rows: (scheme: Scheme) => LedgerRow[];
}

export interface CardSeriesDescriptor {
  id: string;
  medium: Medium;
  shape: ArtworkShape;
  /** Shared franchise name when every member of the series carries it, or `""` when unstated. */
  franchise: string;
  title: string;
  /** Domain noun for this line (`"Show"` vs `"Series"`). */
  kindLabel: string;
  /** Section heading over this line's entries (`"Seasons"` vs `"Series entries"`). */
  entriesHeading: string;
  /** True when the franchise shelf collapses this series to one work tile (`true` for shows). */
  collapsesToWork?: boolean;
  /** Stated population, e.g. `"2 seasons"`, `"5 books"`. */
  unitLabel: string;
  /** Primary artwork when all entries share one poster (`showArtwork`) or lead artwork. */
  artwork: string;
  /** True when the series' entries carry more than one distinct non-empty artwork URL. */
  distinctArt: boolean;
  entries: CardEntryDescriptor[];
  subjectKeys: ReadonlySet<string>;
  epoch: YearMonthDay;
  stats: (scheme: Scheme) => CardStat[];
  rows: (scheme: Scheme) => LedgerRow[];
}

export interface CardFranchiseDescriptor {
  franchise: string;
  entries: CardEntryDescriptor[];
  /** Multi-entry series within this franchise, ordered by when each line was first met. */
  series: CardSeriesDescriptor[];
  /**
   * True when the entire franchise consists of one single multi-entry series and nothing else
   * (e.g. a standalone 2-season show), in which case `Franchise` and `Series` collapse into one.
   */
  singleSeriesOnly: boolean;
  /** Media present in this franchise, in canonical `MEDIA` order. */
  media: Medium[];
  epoch: YearMonthDay;
  stats: (scheme: Scheme) => CardStat[];
  rows: (scheme: Scheme) => LedgerRow[];
}

export interface CardFallbackHierarchy {
  entry: CardEntryDescriptor;
  series?: CardSeriesDescriptor;
  franchise?: CardFranchiseDescriptor;
  stripEntries?: FranchiseEntry[];
}

export interface CardHierarchyLookup {
  forEntry(entryKey: string):
    | {
        entry: CardEntryDescriptor;
        series?: CardSeriesDescriptor;
        franchise?: CardFranchiseDescriptor;
      }
    | undefined;
  forSeries(seriesId: string):
    | {
        series: CardSeriesDescriptor;
        franchise?: CardFranchiseDescriptor;
      }
    | undefined;
  forFranchise(franchise: string): CardFranchiseDescriptor | undefined;
}

export const CardHierarchyContext = createContext<CardHierarchyLookup | undefined>(undefined);

/** Cold-load fallback supplied by a tab's own `FranchiseContext` until all four libraries land. */
export const CardFallbackContext = createContext<CardFallbackHierarchy | undefined>(undefined);

/**
 * Provided inside an open card dialog so clicking any bead on `FranchiseStrip` (or its hover
 * preview card) switches the open card to that entry in place instead of stacking a second dialog.
 */
export const StripSelectContext = createContext<((entryKey: string) => void) | undefined>(undefined);

/** Carries the `FranchiseEntry.key` around a strip hover card rendered inside an open card dialog. */
export const HoverSelectEntryContext = createContext<string | undefined>(undefined);

/**
 * Provided inside an open card dialog so a `FranchiseLink` naming the card's own franchise zooms
 * that card in place (`"zoom"`) or renders plain words when already at its top scope (`"current"`),
 * instead of opening a second card over itself.
 */
export interface CardFranchiseSelect {
  status: (franchise: string) => "outside" | "zoom" | "current";
  select: (franchise: string) => void;
}

export const CardFranchiseSelectContext = createContext<CardFranchiseSelect | undefined>(undefined);

export type CardZoomState =
  | { scope: "entry"; entryKey: string }
  | { scope: "series"; seriesId: string; entryKey: string }
  | { scope: "franchise"; entryKey: string };

export interface CardBreadcrumb {
  id: string;
  label: string;
  count?: string;
  swatch?: Colour;
  medium?: Medium;
  active: boolean;
  target: CardZoomState;
}

export type FranchiseRosterItem =
  | {
      kind: "series";
      series: CardSeriesDescriptor;
      members: CardEntryDescriptor[];
    }
  | {
      kind: "standalone";
      entry: CardEntryDescriptor;
    };

/** Whether a set of entries carries at least two distinct non-empty artwork URLs. */
export const hasDistinctArt = (entries: readonly { artwork: string }[]): boolean =>
  new Set(entries.map((entry) => entry.artwork).filter(Boolean)).size > 1;

/**
 * Orders a series' entries by `seriesNumber` ascending (unnumbered after numbered), breaking ties
 * by `start` date ascending.
 */
export const orderSeriesEntries = <T extends { seriesNumber?: number; start: YearMonthDay }>(
  entries: readonly T[],
): T[] =>
  entries.toSorted((a, b) => (a.seriesNumber ?? Infinity) - (b.seriesNumber ?? Infinity) || byDate(a.start, b.start));

/**
 * Distinct works in a franchise carrying artwork, ordered oldest-first by when met, deduplicated by
 * `workKey` and stepping per-season art back to `workArtwork` so a show stands as its show poster.
 */
export const franchiseStripWorks = (entries: readonly CardEntryDescriptor[]): CardEntryDescriptor[] => {
  const ordered = entries.toSorted((a, b) => byDate(a.start, b.start) || byDate(a.end, b.end));
  const seen = new Set<unknown>();
  const picked: CardEntryDescriptor[] = [];

  for (const entry of ordered) {
    const art = entry.workArtwork || entry.artwork;
    if (!art || seen.has(entry.workKey)) continue;
    seen.add(entry.workKey);
    picked.push(art === entry.artwork ? entry : { ...entry, artwork: art });
  }

  return picked;
};

/** Distinct media present among `entries`, in canonical `MEDIA` order. */
export const presentMedia = (entries: readonly { medium: Medium }[]): Medium[] => {
  const seen = new Set(entries.map((entry) => entry.medium));
  return MEDIA.filter((medium) => seen.has(medium));
};

export interface TiledArtworkRowConstraint {
  gaps: number;
  aspect: number;
}

export interface TiledArtworkLayout<T> {
  rows: T[][];
  padSpacing: number;
  gapSpacing: number;
  rowConstraints: TiledArtworkRowConstraint[];
}

const NOMINAL_STAGE_HEIGHT = 500;
const NOMINAL_STAGE_WIDTH = (NOMINAL_STAGE_HEIGHT * 16) / 9;

const stageSpacingForRows = (rowCount: number): { padSpacing: number; gapSpacing: number } =>
  rowCount <= 2
    ? { padSpacing: 2, gapSpacing: 1.5 }
    : rowCount === 3
      ? { padSpacing: 1.5, gapSpacing: 1 }
      : { padSpacing: 1, gapSpacing: 0.75 };

const partitionForRowCount = <T>(
  items: readonly T[],
  prefix: readonly number[],
  rowCount: number,
  gapWeight: number,
): T[][] => {
  const n = items.length;
  if (rowCount <= 1) return [items.slice()];

  const rowWeight = (start: number, end: number) => prefix[end] - prefix[start] + (end - start - 1) * gapWeight;

  const minMax = Array.from({ length: rowCount + 1 }, () => Array<number>(n + 1).fill(Infinity));
  for (let j = 1; j <= n - (rowCount - 1); j++) {
    minMax[1][j] = rowWeight(0, j);
  }
  for (let r = 2; r <= rowCount; r++) {
    for (let j = r; j <= n - (rowCount - r); j++) {
      for (let p = r - 1; p < j; p++) {
        const worst = Math.max(minMax[r - 1][p], rowWeight(p, j));
        if (worst < minMax[r][j]) minMax[r][j] = worst;
      }
    }
  }

  const limit = minMax[rowCount][n] * (1 + 1e-9);
  const bestSq = Array.from({ length: rowCount + 1 }, () => Array<number>(n + 1).fill(Infinity));
  const split = Array.from({ length: rowCount + 1 }, () => Array<number>(n + 1).fill(0));

  for (let j = 1; j <= n - (rowCount - 1); j++) {
    const w = rowWeight(0, j);
    if (w <= limit) bestSq[1][j] = w * w + 1e-6 * w;
  }
  for (let r = 2; r <= rowCount; r++) {
    for (let j = r; j <= n - (rowCount - r); j++) {
      for (let p = r - 1; p < j; p++) {
        if (bestSq[r - 1][p] === Infinity) continue;
        const w = rowWeight(p, j);
        if (w > limit) continue;
        const score = bestSq[r - 1][p] + w * w + r * 1e-6 * w;
        if (score < bestSq[r][j]) {
          bestSq[r][j] = score;
          split[r][j] = p;
        }
      }
    }
  }

  const rows: T[][] = [];
  let end = n;
  for (let r = rowCount; r >= 2; r--) {
    const start = split[r][end];
    rows.unshift(items.slice(start, end));
    end = start;
  }
  rows.unshift(items.slice(0, end));
  return rows;
};

/**
 * Partitions all `items` in order into centered aspect-preserving rows maximizing rendered tile
 * height inside the universal `16:9` card stage without cropping or `+N` truncation.
 */
export const tileArtworkRows = <T extends { shape: ArtworkShape }>(items: readonly T[]): TiledArtworkLayout<T> => {
  const n = items.length;
  if (n === 0) {
    return { rows: [], padSpacing: 2, gapSpacing: 1.5, rowConstraints: [] };
  }

  const prefix = [0];
  for (let i = 0; i < n; i++) {
    prefix.push(prefix[i] + shapeRatioValues[items[i].shape]);
  }

  const maxRows = Math.min(n, Math.max(4, Math.ceil(Math.sqrt(n))));
  let bestRows: T[][] = [items.slice()];
  let bestTileHeight = -1;

  for (let r = 1; r <= maxRows; r++) {
    const { padSpacing, gapSpacing } = stageSpacingForRows(r);
    const padPx = padSpacing * 8;
    const gapPx = gapSpacing * 8;
    const availW = NOMINAL_STAGE_WIDTH - 2 * padPx;
    const availH = NOMINAL_STAGE_HEIGHT - 2 * padPx;
    const hVert = (availH - (r - 1) * gapPx) / r;
    const rows = partitionForRowCount(items, prefix, r, gapPx / hVert);

    let tileHeight = hVert;
    for (const row of rows) {
      const rowAspect = row.reduce((sum, item) => sum + shapeRatioValues[item.shape], 0);
      const hHoriz = (availW - (row.length - 1) * gapPx) / rowAspect;
      if (hHoriz < tileHeight) tileHeight = hHoriz;
    }

    if (tileHeight > bestTileHeight + 0.25) {
      bestTileHeight = tileHeight;
      bestRows = rows;
    }
  }

  const { padSpacing, gapSpacing } = stageSpacingForRows(bestRows.length);
  const rawConstraints = bestRows.map((row) => ({
    gaps: row.length - 1,
    aspect: Number(row.reduce((sum, item) => sum + shapeRatioValues[item.shape], 0).toFixed(4)),
  }));

  const unique = new Map<string, TiledArtworkRowConstraint>();
  for (const c of rawConstraints) {
    unique.set(`${c.gaps}:${c.aspect}`, c);
  }
  const deduped = [...unique.values()];
  const rowConstraints = deduped.filter(
    (c, idx) =>
      !deduped.some((other, otherIdx) => otherIdx !== idx && other.gaps >= c.gaps && other.aspect >= c.aspect),
  );

  return { rows: bestRows, padSpacing, gapSpacing, rowConstraints };
};

/**
 * Resolves the initial zoom state for an opened card, collapsing redundant tiers:
 * - A standalone work (`<= 1` franchise entry and `<= 1` series entry) opens at `entry`.
 * - A `franchise` request on a single-series franchise collapses to `series`.
 * - A `series` request on a 1-entry series / 1-season show collapses to `entry`.
 */
export const resolveInitialZoom = (
  franchise: CardFranchiseDescriptor | undefined,
  series: CardSeriesDescriptor | undefined,
  entryKey: string,
  requested: CardZoomScope,
): CardZoomState => {
  const multiSeries = series !== undefined && series.entries.length > 1;
  const multiFranchise = franchise !== undefined && franchise.entries.length > 1;

  if (!multiSeries && !multiFranchise) {
    return { scope: "entry", entryKey };
  }

  if (requested === "franchise") {
    if (!multiFranchise) {
      return multiSeries ? { scope: "series", seriesId: series.id, entryKey } : { scope: "entry", entryKey };
    }
    if (franchise.singleSeriesOnly) {
      return { scope: "series", seriesId: franchise.series[0].id, entryKey };
    }
    return { scope: "franchise", entryKey };
  }

  if (requested === "series") {
    if (multiSeries) return { scope: "series", seriesId: series.id, entryKey };
    return { scope: "entry", entryKey };
  }

  return { scope: "entry", entryKey };
};

/**
 * Builds the scope breadcrumbs shown in the card's bar across every scope, including standalone works.
 * Merges `Franchise` and `Series` into one pill when `franchise.singleSeriesOnly` is true.
 */
export const cardBreadcrumbs = (
  state: CardZoomState,
  franchise: CardFranchiseDescriptor | undefined,
  series: CardSeriesDescriptor | undefined,
  entry: CardEntryDescriptor,
  scheme: Scheme,
): CardBreadcrumb[] => {
  const crumbs: CardBreadcrumb[] = [];
  const multiFranchise = franchise !== undefined && franchise.entries.length > 1;
  const multiSeries = series !== undefined && series.entries.length > 1;

  if (multiFranchise && !franchise.singleSeriesOnly) {
    const swatch = franchiseToColour({ franchise: franchise.franchise }, scheme) || undefined;
    crumbs.push({
      id: `franchise:${franchise.franchise}`,
      label: franchise.franchise,
      count: String(franchise.entries.length),
      swatch,
      active: state.scope === "franchise",
      target: { scope: "franchise", entryKey: entry.key },
    });
  }

  if (multiSeries && (state.scope === "series" || state.scope === "entry")) {
    crumbs.push({
      id: `series:${series.id}`,
      label: series.title,
      count: series.unitLabel,
      medium: series.medium,
      active: state.scope === "series",
      target: { scope: "series", seriesId: series.id, entryKey: entry.key },
    });
  }

  if (state.scope === "entry") {
    crumbs.push({
      id: `entry:${entry.key}`,
      label: multiSeries ? (entry.badge ?? entry.rowTitle) : entry.title,
      medium: !multiSeries ? entry.medium : undefined,
      active: true,
      target: { scope: "entry", entryKey: entry.key },
    });
  }

  return crumbs;
};

/**
 * Organises a franchise's entries into Series groups (all members expanded) and Standalone entries,
 * respecting an optional `mediumFilter`.
 */
export const franchiseRoster = (
  franchise: CardFranchiseDescriptor,
  mediumFilter: Medium | "all",
): FranchiseRosterItem[] => {
  const seriesById = new Map(franchise.series.map((s) => [s.id, s]));
  const franchiseEntryKeys = new Set(franchise.entries.map((entry) => entry.key));
  const filtered =
    mediumFilter === "all" ? franchise.entries : franchise.entries.filter((entry) => entry.medium === mediumFilter);

  const items: FranchiseRosterItem[] = [];
  const seenSeries = new Set<string>();

  for (const entry of filtered) {
    const parent = entry.seriesId ? seriesById.get(entry.seriesId) : undefined;
    if (parent) {
      if (seenSeries.has(parent.id)) continue;
      seenSeries.add(parent.id);
      const members = parent.entries.filter(
        (member) => franchiseEntryKeys.has(member.key) && (mediumFilter === "all" || member.medium === mediumFilter),
      );
      if (members.length > 0) {
        items.push({
          kind: "series",
          series: parent,
          members,
        });
      }
    } else {
      items.push({ kind: "standalone", entry });
    }
  }

  return items;
};

/**
 * Builds a single-medium `CardFranchiseDescriptor` during the cold-load window before the
 * cross-media union has arrived.
 */
export const buildSameMediumFranchise = (
  franchise: string,
  entries: CardEntryDescriptor[],
  series: CardSeriesDescriptor[],
  epoch: YearMonthDay,
  totalHours: number,
): CardFranchiseDescriptor => {
  const seenKeys = new Set<string>();
  const ordered = entries
    .filter((entry) => {
      if (seenKeys.has(entry.key)) return false;
      seenKeys.add(entry.key);
      return true;
    })
    .toSorted((a, b) => byDate(a.start, b.start));
  const firstStart = ordered[0].start;
  const anyOpen = ordered.some((entry) => entry.open);
  const lastEnd = ordered.reduce((latest, entry) => (entry.end > latest ? entry.end : latest), ordered[0].end);
  const singleSeriesOnly =
    series.length === 1 &&
    ordered.every((entry) => entry.seriesId === series[0].id) &&
    series[0].entries.length === ordered.length;
  const media = presentMedia(ordered);
  const roundedHours = Math.round(totalHours * 10) / 10;

  return {
    franchise,
    entries: ordered,
    series,
    singleSeriesOnly,
    media,
    epoch,
    stats: () => [
      { label: ordered.length === 1 ? "Entry" : "Entries", value: ordered.length },
      ...(roundedHours ? [{ label: "Hours", value: roundedHours }] : []),
    ],
    rows: (scheme) => [
      { label: "Active", value: formatDateRange(firstStart, anyOpen ? undefined : lastEnd) },
      ...(media.length > 0 ? [{ label: "Media", value: media.map(mediumToLabel).join(" · ") }] : []),
      {
        label: "Franchise",
        ...linked(FRANCHISE_KEY, franchise),
        swatch: franchiseToColour({ franchise }, scheme) || undefined,
      },
    ],
  };
};

/**
 * All entries of an open card in the order `←` and `→` walk them: each series' own numbered/seasonal
 * run kept together in the chronological order the franchise met its works.
 */
export const orderedCardEntries = (
  franchise: CardFranchiseDescriptor | undefined,
  series: CardSeriesDescriptor | undefined,
  entry: CardEntryDescriptor,
): CardEntryDescriptor[] => {
  if (franchise && franchise.entries.length > 1) {
    return franchiseRoster(franchise, "all").flatMap((item) => (item.kind === "series" ? item.members : [item.entry]));
  }
  if (series && series.entries.length > 1) return series.entries;
  return [entry];
};

/**
 * Target zoom state when stepping backward (`-1`) or forward (`+1`) inside a multi-entry card, or
 * `undefined` at the start/end boundary. From `Franchise` or `Series` overview, `→` enters the first
 * entry in scope and `←` enters the last.
 */
export const stepCardZoom = (
  state: CardZoomState,
  franchise: CardFranchiseDescriptor | undefined,
  series: CardSeriesDescriptor | undefined,
  entry: CardEntryDescriptor,
  mediumFilter: Medium | "all",
  delta: 1 | -1,
): CardZoomState | undefined => {
  const all = orderedCardEntries(franchise, series, entry);
  if (all.length <= 1) return undefined;

  if (state.scope === "franchise") {
    const pool = mediumFilter === "all" ? all : all.filter((candidate) => candidate.medium === mediumFilter);
    const target = delta === 1 ? pool[0] : pool[pool.length - 1];
    return target ? { scope: "entry", entryKey: target.key } : undefined;
  }

  if (state.scope === "series") {
    const pool = series && series.entries.length > 0 ? series.entries : all;
    const target = delta === 1 ? pool[0] : pool[pool.length - 1];
    return target ? { scope: "entry", entryKey: target.key } : undefined;
  }

  const at = all.findIndex((candidate) => candidate.key === entry.key);
  const next = at < 0 ? undefined : all[at + delta];
  return next ? { scope: "entry", entryKey: next.key } : undefined;
};
