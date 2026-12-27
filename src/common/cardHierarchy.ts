import { createContext } from "react";
import type { CardStat, LedgerRow } from "./Card";
import { shapeRatioValues, type ArtworkShape } from "./cardArrangement";
import { FRANCHISE_KEY } from "./filterSchema";
import { byDate } from "./finishedData";
import { formatDateRange, type YearMonthDay } from "./date";
import type { FranchiseEntry } from "./franchiseUnion";
import { linked } from "./ledgerRow";
import {
  franchiseToColour,
  MEDIA,
  mediumToColour,
  mediumToLabel,
  mediumToName,
  mediumUnit,
  mediumWorkLabel,
  mediumWorkUnit,
  scoreBand,
  scoreBandToColour,
  type Colour,
  type Medium,
  type Scheme,
} from "../utils/types";
import "../utils/arrayUtils";
import "../utils/mapUtils";

/**
 * The three levels an expanded card can zoom between: one logged entry, the numbered/seasonal
 * series it stands in within its medium, or the whole cross-media franchise.
 */
export type CardZoomScope = "entry" | "series" | "franchise";

/** How a multi-entry card orders its entries, stage tiles, and `←`/`→` stepping. */
export type CardEntrySort = "series" | "chronological";

/** Whether a franchise's `16:9` stage collapses multi-entry series into stack decks or shows all art. */
export type FranchiseStageMode = "series" | "all";

/** Maximum row lines an uncollapsed franchise stage may occupy before collapsing multi-entry series. */
export const MAX_FRANCHISE_STAGE_LINES = 3;

export interface StageArtworkTile {
  key: string;
  label: string;
  src: string;
  shape: ArtworkShape;
  /** Set on cross-media franchise stages (`franchise.media.length > 1`) for hover border tinting. */
  medium?: Medium;
  badge?: string;
  /** Bottom caption bar overlaid inside each tile when the franchise stage is in collapsed mode. */
  caption?: string;
  /** Muted unit/medium subtitle under `caption` on collapsed tiles (`"3 films"`, `"2 games"`, `"Game"`). */
  captionSub?: string;
  /** Hover-only bottom caption revealed on cross-media uncollapsed (`All art`) tiles. */
  hoverCaption?: { title: string; sub: string };
  /** True when this tile is a collapsed multi-entry series stack deck (with peeking layers). */
  stacked?: boolean;
  /** Up to two backing artwork URLs peeking behind `src` when `stacked` is true. */
  backSrcs?: readonly string[];
  target: CardZoomState;
}

export interface FranchiseStageSets {
  uncollapsed: StageArtworkTile[];
  collapsed: StageArtworkTile[];
  uncollapsedLayout: TiledArtworkLayout<StageArtworkTile>;
  collapsedLayout: TiledArtworkLayout<StageArtworkTile>;
  uncollapsedLines: number;
  collapsedLines: number;
  /** True when collapsing multi-entry series reduces the stage tile count (`collapsed < uncollapsed`). */
  canCollapse: boolean;
  /** True when `canCollapse` and the uncollapsed stage exceeds `MAX_FRANCHISE_STAGE_LINES`. */
  autoCollapse: boolean;
  defaultMode: FranchiseStageMode;
}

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
  /** Work-level title used when a standalone 1-season show stands alone on a collapsed stage (`Obi-Wan Kenobi`). */
  standaloneTitle?: string;
  /** Concise title shown on a roster row inside its series (`Season 2`, `Words of Radiance`). */
  rowTitle: string;
  /** Supporting line under `rowTitle` (venue/network/subtitle + dates). */
  rowSubtitle: string;
  primaryFigure: string;
  secondaryFigure?: string;
  /** Hours contributed by this entry, for rolling up synthetic standalone-medium group stats. */
  hours?: number;
  /** Domain hours formatter for standalone-medium group stats (`Math.floor` on shows, 1-dp default). */
  formatHours?: (hours: number) => number;
  /** Numeric `/10` rating where the medium records one, for rolling up standalone-medium group averages. */
  score?: number;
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
  /** Formats a compact pill for a shared-poster group of entries (`"S1"`, `"S1–S3"` on shows). */
  groupBadge?: (entries: readonly CardEntryDescriptor[]) => string | undefined;
  /** True when this descriptor is a synthetic per-medium bucket of standalone franchise entries. */
  standaloneGroup?: boolean;
  /** True when `standaloneGroup` is an `"Other <Media>"` remainder bucket alongside series in that medium. */
  otherGroup?: boolean;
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
  /** Precomputed synthetic per-medium groups of `2+` standalone works in this franchise. */
  standaloneGroups?: CardSeriesDescriptor[];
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

/** Carries the `FranchiseEntry.key` around a strip hover card rendered inside an open card dialog. */
export const HoverSelectEntryContext = createContext<string | undefined>(undefined);

/**
 * Provided inside an open card dialog so clicking any bead/hover card switches entries in place and
 * clicking a `FranchiseLink` naming the card's own franchise zooms in place instead of stacking.
 */
export interface CardFranchiseSelect {
  status: (franchise: string) => "outside" | "zoom" | "current";
  select: (franchise: string) => void;
}

export interface CardDialogNav {
  selectEntry: (entryKey: string) => void;
  franchise: CardFranchiseSelect;
}

export const CardDialogNavContext = createContext<CardDialogNav | undefined>(undefined);

/**
 * Provided inside an open card dialog so a `SeriesLink` in the entry's ledger zooms that card in
 * place to its `"series"` scope when the series holds `2+` entries, and renders plain words
 * otherwise.
 */
export interface CardSeriesSelect {
  status: (series: string) => "zoom" | "current";
  select: (series: string) => void;
}

export const CardSeriesSelectContext = createContext<CardSeriesSelect | undefined>(undefined);

export type CardZoomState =
  | { scope: "entry"; entryKey: string; viaSeriesId?: string }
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
 * Orders entries chronologically oldest-first by `start` date, breaking ties by `end` date and
 * then `seriesNumber`.
 */
export const orderEntriesChronologically = <
  T extends { start: YearMonthDay; end: YearMonthDay; seriesNumber?: number },
>(
  entries: readonly T[],
): T[] =>
  entries.toSorted(
    (a, b) =>
      byDate(a.start, b.start) || byDate(a.end, b.end) || (a.seriesNumber ?? Infinity) - (b.seriesNumber ?? Infinity),
  );

/** Returns a series' entries ordered according to `sort` (`"series"` numbered order vs `"chronological"`). */
export const sortSeriesEntries = (
  series: CardSeriesDescriptor,
  sort: CardEntrySort = "series",
): CardEntryDescriptor[] => (sort === "chronological" ? orderEntriesChronologically(series.entries) : series.entries);

const uniqueNonEmpty = (values: readonly string[]): string[] => {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    if (!value || seen.has(value)) continue;
    seen.add(value);
    out.push(value);
  }
  return out;
};

/** Distinct media present among `entries`, in canonical `MEDIA` order. */
export const presentMedia = (entries: readonly { medium: Medium }[]): Medium[] => {
  const seen = new Set(entries.map((entry) => entry.medium));
  return MEDIA.filter((medium) => seen.has(medium));
};

export interface TiledArtworkRowConstraint {
  gaps: number;
  aspect: number;
  /** Number of `stacked` series deck tiles in this row when non-zero. */
  stacks?: number;
}

export interface TiledArtworkLayout<T> {
  rows: T[][];
  padSpacing: number;
  gapSpacing: number;
  rowConstraints: TiledArtworkRowConstraint[];
}

/** Horizontal and vertical room (in CSS px) reserved per stacked series deck for its peeking layers. */
export const STACK_TILE_EXTRA_WIDTH = 10;
export const STACK_TILE_EXTRA_HEIGHT = 8;

/**
 * Optical height multiplier for `16:9` banners relative to portrait posters/covers on a tiled stage,
 * bringing banner surface area (~`1.25×`) close to portrait area instead of `2.6×–2.74×` at equal height.
 * Pure-banner stages cancel this factor out and remain full-bleed.
 */
export const BANNER_STAGE_HEIGHT_SCALE = 0.68;

export const stageShapeHeightScale = (shape: ArtworkShape): number =>
  shape === "banner" ? BANNER_STAGE_HEIGHT_SCALE : 1;

export const stageEffectiveTileAspect = (shape: ArtworkShape): number =>
  stageShapeHeightScale(shape) * shapeRatioValues[shape];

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
export const tileArtworkRows = <T extends { shape: ArtworkShape; stacked?: boolean }>(
  items: readonly T[],
): TiledArtworkLayout<T> => {
  const n = items.length;
  if (n === 0) {
    return { rows: [], padSpacing: 2, gapSpacing: 1.5, rowConstraints: [] };
  }

  const prefix = [0];
  let scaleSum = 0;
  for (let i = 0; i < n; i++) {
    const shape = items[i].shape;
    prefix.push(prefix[i] + stageEffectiveTileAspect(shape));
    scaleSum += stageShapeHeightScale(shape);
  }
  const avgScale = scaleSum / n;

  const maxRows = Math.min(n, Math.max(4, Math.ceil(Math.sqrt(n))));
  let bestRows: T[][] = [items.slice()];
  let bestTileHeight = -1;

  for (let r = 1; r <= maxRows; r++) {
    const { padSpacing, gapSpacing } = stageSpacingForRows(r);
    const padPx = padSpacing * 8;
    const gapPx = gapSpacing * 8;
    const availW = NOMINAL_STAGE_WIDTH - 2 * padPx;
    const availH = NOMINAL_STAGE_HEIGHT - 2 * padPx;
    const hVertNominal = (availH - (r - 1) * gapPx) / (r * avgScale);
    const rows = partitionForRowCount(items, prefix, r, gapPx / hVertNominal);

    let totalHeightScale = 0;
    let stackRowCount = 0;
    for (const row of rows) {
      const rowScale = row.reduce((max, item) => Math.max(max, stageShapeHeightScale(item.shape)), 0);
      totalHeightScale += rowScale;
      if (row.some((item) => item.stacked && stageShapeHeightScale(item.shape) === rowScale)) {
        stackRowCount += 1;
      }
    }
    const hVert = (availH - (r - 1) * gapPx - stackRowCount * STACK_TILE_EXTRA_HEIGHT) / totalHeightScale;

    let tileHeight = hVert;
    for (const row of rows) {
      const rowAspect = row.reduce((sum, item) => sum + stageEffectiveTileAspect(item.shape), 0);
      const rowStacks = row.filter((item) => item.stacked).length;
      const hHoriz = (availW - (row.length - 1) * gapPx - rowStacks * STACK_TILE_EXTRA_WIDTH) / rowAspect;
      if (hHoriz < tileHeight) tileHeight = hHoriz;
    }

    if (tileHeight > bestTileHeight + 0.25) {
      bestTileHeight = tileHeight;
      bestRows = rows;
    }
  }

  const { padSpacing, gapSpacing } = stageSpacingForRows(bestRows.length);
  const rawConstraints = bestRows.map((row) => {
    const stacks = row.filter((item) => item.stacked).length;
    return {
      gaps: row.length - 1,
      aspect: Number(row.reduce((sum, item) => sum + stageEffectiveTileAspect(item.shape), 0).toFixed(4)),
      ...(stacks > 0 ? { stacks } : {}),
    };
  });

  const unique = new Map<string, TiledArtworkRowConstraint>();
  for (const c of rawConstraints) {
    unique.set(`${c.gaps}:${c.aspect}:${c.stacks ?? 0}`, c);
  }
  const deduped = [...unique.values()];
  const rowConstraints = deduped.filter(
    (c, idx) =>
      !deduped.some(
        (other, otherIdx) =>
          otherIdx !== idx &&
          other.gaps >= c.gaps &&
          other.aspect >= c.aspect &&
          (other.stacks ?? 0) >= (c.stacks ?? 0),
      ),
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
      label: multiSeries && !series.standaloneGroup ? (entry.badge ?? entry.rowTitle) : entry.title,
      medium: !multiSeries ? entry.medium : undefined,
      active: true,
      target: state.viaSeriesId
        ? { scope: "entry", entryKey: entry.key, viaSeriesId: state.viaSeriesId }
        : { scope: "entry", entryKey: entry.key },
    });
  }

  return crumbs;
};

/**
 * Organises a franchise's entries into Series groups (all members expanded) and Standalone entries
 * under `"series"` sort, or a flat chronological stream under `"chronological"` sort, respecting an
 * optional `mediumFilter`.
 */
export const franchiseRoster = (
  franchise: CardFranchiseDescriptor,
  mediumFilter: Medium | "all",
  sort: CardEntrySort = "series",
): FranchiseRosterItem[] => {
  const filtered =
    mediumFilter === "all" ? franchise.entries : franchise.entries.filter((entry) => entry.medium === mediumFilter);

  if (sort === "chronological") {
    return orderEntriesChronologically(filtered).map((entry): FranchiseRosterItem => ({
      kind: "standalone",
      entry,
    }));
  }

  const seriesById = new Map(franchise.series.map((s) => [s.id, s]));
  const franchiseEntryKeys = new Set(franchise.entries.map((entry) => entry.key));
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

export const standaloneGroupId = (franchise: string, medium: Medium) => `standalone:${franchise}:${medium}`;

/**
 * Builds synthetic `CardSeriesDescriptor` buckets for each medium that has `2+` distinct standalone
 * works in `franchise` (and fewer entries than the whole franchise, so a 1-medium 0-series franchise
 * never wraps 100% of itself into a redundant single stack). Named `"Other <Media>"` when that medium
 * also has at least one multi-entry series in `franchise`, and `"<Media>"` when it has none.
 */
export const buildStandaloneGroups = (franchise: CardFranchiseDescriptor): CardSeriesDescriptor[] => {
  const realSeriesIds = new Set(franchise.series.map((s) => s.id));
  const byMedium = new Map<Medium, CardEntryDescriptor[]>();

  for (const entry of franchise.entries) {
    if (entry.seriesId && realSeriesIds.has(entry.seriesId)) continue;
    byMedium.setIfAbsent(entry.medium, []).push(entry);
  }

  const groups: CardSeriesDescriptor[] = [];
  for (const medium of MEDIA) {
    const raw = byMedium.get(medium);
    if (!raw || raw.length < 2 || raw.length >= franchise.entries.length) continue;

    const ordered = orderEntriesChronologically(raw);
    const hasSeriesInMedium = franchise.series.some((s) => s.medium === medium);
    const title = hasSeriesInMedium ? `Other ${mediumToLabel(medium)}` : mediumToLabel(medium);
    const firstStart = ordered[0].start;
    const anyOpen = ordered.some((entry) => entry.open);
    const lastEnd = ordered.reduce((latest, entry) => (entry.end > latest ? entry.end : latest), ordered[0].end);
    const earliestEpoch = ordered.reduce((min, entry) => (entry.epoch < min ? entry.epoch : min), ordered[0].epoch);
    const leadArt = ordered.map((entry) => entry.artwork || entry.workArtwork).find(Boolean) ?? "";
    const formatGroupHours = ordered[0].formatHours ?? ((hours: number) => Math.round(hours * 10) / 10);
    const roundedHours = formatGroupHours(ordered.sum("hours"));
    const scored = ordered.filter(
      (entry): entry is CardEntryDescriptor & { score: number } => entry.score !== undefined,
    );
    const avgScore = scored.length > 0 ? Math.round((scored.sum("score") / scored.length) * 10) / 10 : undefined;
    const countLabel = mediumWorkLabel(medium, ordered.length);

    groups.push({
      id: standaloneGroupId(franchise.franchise, medium),
      medium,
      shape: ordered[0].shape,
      franchise: franchise.franchise,
      title,
      kindLabel: title,
      entriesHeading: "Entries",
      standaloneGroup: true,
      otherGroup: hasSeriesInMedium || undefined,
      unitLabel: mediumWorkUnit(medium, ordered.length),
      artwork: leadArt,
      distinctArt: hasDistinctArt(ordered),
      entries: ordered,
      subjectKeys: new Set(ordered.map((entry) => entry.key)),
      epoch: earliestEpoch,
      stats: (scheme) => [
        ...(avgScore !== undefined
          ? [
              {
                label: "Avg Score",
                value: `${avgScore}/10`,
                colour: scoreBandToColour(scoreBand(Math.round(avgScore)), scheme),
              },
            ]
          : []),
        { label: countLabel, value: ordered.length },
        ...(roundedHours ? [{ label: "Hours", value: roundedHours }] : []),
      ],
      rows: (scheme) => [
        { label: "Active", value: formatDateRange(firstStart, anyOpen ? undefined : lastEnd) },
        { label: "Medium", value: mediumToLabel(medium), swatch: mediumToColour(medium, scheme) },
        {
          label: "Franchise",
          ...linked(FRANCHISE_KEY, franchise.franchise),
          swatch: franchiseToColour({ franchise: franchise.franchise }, scheme) || undefined,
        },
      ],
    });
  }

  return groups;
};

/** Looks up either a real multi-entry series or a synthetic standalone-medium group on `franchise`. */
export const findFranchiseSeries = (
  franchise: CardFranchiseDescriptor | undefined,
  seriesId: string | undefined,
): CardSeriesDescriptor | undefined => {
  if (!franchise || !seriesId) return undefined;
  return (
    franchise.series.find((s) => s.id === seriesId) ??
    (franchise.standaloneGroups ?? buildStandaloneGroups(franchise)).find((group) => group.id === seriesId)
  );
};

/**
 * Builds the `16:9` stage tiles for a `Series` overview (`series.distinctArt === true`), respecting
 * `sort`. Entries with distinct custom artwork (`artwork !== workArtwork`) render as clean
 * artwork-only tiles; entries falling back to the work-level poster wear `series.groupBadge`.
 */
export const buildSeriesStageTiles = (
  series: CardSeriesDescriptor,
  sort: CardEntrySort = "series",
): StageArtworkTile[] => {
  const ordered = sortSeriesEntries(series, sort);

  if (series.collapsesToWork) {
    const groupsByArt = new Map<string, CardEntryDescriptor[]>();
    for (const entry of ordered) {
      const art = entry.artwork || entry.workArtwork;
      if (!art) continue;
      groupsByArt.setIfAbsent(art, []).push(entry);
    }

    const tiles: StageArtworkTile[] = [];
    for (const [art, group] of groupsByArt.entries()) {
      const first = group[0];
      const multiSeasonGroup = group.length > 1;
      const usesWorkPoster = !first.artwork || first.artwork === first.workArtwork || multiSeasonGroup;
      const pill = series.groupBadge?.(group);
      const groupSummary = pill ?? mediumUnit(series.medium, group.length);
      tiles.push({
        key: first.key,
        label: multiSeasonGroup ? `${series.title} (${groupSummary})` : first.title,
        src: art,
        shape: series.shape,
        badge: usesWorkPoster ? pill : undefined,
        target: { scope: "entry", entryKey: first.key },
      });
    }
    return tiles;
  }

  const tiles: StageArtworkTile[] = [];
  for (const entry of ordered) {
    const art = entry.artwork || entry.workArtwork;
    if (!art) continue;
    tiles.push({
      key: entry.key,
      label: entry.title,
      src: art,
      shape: entry.shape,
      badge: series.standaloneGroup ? undefined : entry.badge,
      target: series.standaloneGroup
        ? { scope: "entry", entryKey: entry.key, viaSeriesId: series.id }
        : { scope: "entry", entryKey: entry.key },
    });
  }
  return tiles;
};

/**
 * Builds both the uncollapsed (`"all"`) and series-collapsed (`"series"`, fanned stack decks with
 * overlaid bottom caption bars and per-medium standalone groups) `16:9` stage tile sets for a
 * `Franchise` card in `sort` order, auto-collapsing whenever the uncollapsed stage exceeds
 * `MAX_FRANCHISE_STAGE_LINES` (`3` lines).
 */
export const buildFranchiseStageSets = (
  franchise: CardFranchiseDescriptor,
  sort: CardEntrySort = "series",
): FranchiseStageSets => {
  const seriesById = new Map(franchise.series.map((s) => [s.id, s]));
  const standaloneGroups = franchise.standaloneGroups ?? buildStandaloneGroups(franchise);
  const standaloneByMedium = new Map(standaloneGroups.map((group) => [group.medium, group]));
  const franchiseEntryKeys = new Set(franchise.entries.map((entry) => entry.key));
  const crossMedia = franchise.media.length > 1;
  const ordered = franchiseRoster(franchise, "all", sort).flatMap((item) =>
    item.kind === "series" ? item.members : [item.entry],
  );

  // Pre-collect entries sharing `(workKey, art)` so a multi-season show group knows every season
  // sharing its show-level poster even when `sort === "chronological"` interleaves other works.
  const groupsByWorkArt = new Map<unknown, Map<string, CardEntryDescriptor[]>>();
  for (const entry of ordered) {
    const art = entry.artwork || entry.workArtwork;
    if (!art) continue;
    groupsByWorkArt.setIfAbsent(entry.workKey, new Map()).setIfAbsent(art, []).push(entry);
  }

  const emittedUncollapsed = new Map<unknown, Set<string>>();
  const uncollapsed: StageArtworkTile[] = [];

  for (const entry of ordered) {
    const art = entry.artwork || entry.workArtwork;
    if (!art) continue;
    const seenArts = emittedUncollapsed.setIfAbsent(entry.workKey, new Set());
    if (seenArts.has(art)) continue;
    seenArts.add(art);

    const parentSeries = entry.seriesId ? seriesById.get(entry.seriesId) : undefined;
    if (parentSeries?.collapsesToWork) {
      const group = groupsByWorkArt.get(entry.workKey)?.get(art) ?? [entry];
      const first = group[0];
      const opensSeries = group.length > 1;
      const usesWorkPoster =
        !first.artwork || first.artwork === first.workArtwork || !parentSeries.distinctArt || opensSeries;
      const pill = usesWorkPoster ? parentSeries.groupBadge?.(group) : undefined;
      const groupSummary = pill ?? mediumUnit(first.medium, group.length);
      const mediumName = mediumToName(first.medium);
      const baseLabel = opensSeries ? `${parentSeries.title} (${groupSummary})` : first.title;

      uncollapsed.push({
        key: opensSeries ? `series:${parentSeries.id}:${art}` : first.key,
        label: crossMedia ? `${baseLabel} (${mediumName})` : baseLabel,
        src: art,
        shape: first.shape,
        ...(crossMedia
          ? {
              medium: first.medium,
              hoverCaption: opensSeries
                ? {
                    title: parentSeries.title,
                    sub: `${mediumName} · ${groupSummary}`,
                  }
                : { title: first.title, sub: mediumName },
            }
          : {}),
        badge: pill,
        target: opensSeries
          ? { scope: "series", seriesId: parentSeries.id, entryKey: first.key }
          : { scope: "entry", entryKey: first.key },
      });
      continue;
    }

    const mediumName = mediumToName(entry.medium);
    const displayTitle = parentSeries ? entry.title : (entry.standaloneTitle ?? entry.title);
    uncollapsed.push({
      key: entry.key,
      label: crossMedia ? `${displayTitle} (${mediumName})` : displayTitle,
      src: art,
      shape: entry.shape,
      ...(crossMedia
        ? {
            medium: entry.medium,
            hoverCaption: { title: displayTitle, sub: mediumName },
          }
        : {}),
      target: { scope: "entry", entryKey: entry.key },
    });
  }

  const seenSeries = new Set<string>();
  const primaryCollapsed: StageArtworkTile[] = [];
  const trailingOtherCollapsed: StageArtworkTile[] = [];

  const pushCollapsedSeriesTile = (
    targetList: StageArtworkTile[],
    group: CardSeriesDescriptor,
    members: readonly CardEntryDescriptor[],
  ) => {
    if (members.length === 0) return;

    let leadSrc: string;
    let otherArts: string[];
    if (group.collapsesToWork) {
      leadSrc = group.artwork || members.map((m) => m.artwork || m.workArtwork).find(Boolean) || "";
      otherArts = uniqueNonEmpty(members.map((m) => m.artwork || m.workArtwork).filter((a) => a !== leadSrc));
    } else {
      const memberArts = uniqueNonEmpty(members.map((m) => m.artwork || m.workArtwork));
      leadSrc = memberArts[0] ?? group.artwork;
      otherArts = memberArts.slice(1);
    }
    if (!leadSrc) return;

    const backSrcs = otherArts.slice(0, members.length >= 3 ? 2 : 1);

    targetList.push({
      key: `series:${group.id}`,
      label: `${group.title} (${group.unitLabel})`,
      src: leadSrc,
      shape: group.shape,
      ...(crossMedia ? { medium: group.medium } : {}),
      caption: group.title,
      captionSub: group.unitLabel,
      ...(backSrcs.length > 0 ? { stacked: true, backSrcs } : {}),
      target: { scope: "series", seriesId: group.id, entryKey: members[0].key },
    });
  };

  for (const entry of ordered) {
    const parentSeries = entry.seriesId ? seriesById.get(entry.seriesId) : undefined;
    if (parentSeries) {
      if (seenSeries.has(parentSeries.id)) continue;
      seenSeries.add(parentSeries.id);
      const members = parentSeries.entries.filter((member) => franchiseEntryKeys.has(member.key));
      pushCollapsedSeriesTile(primaryCollapsed, parentSeries, members);
      continue;
    }

    const standaloneGroup = standaloneByMedium.get(entry.medium);
    if (standaloneGroup) {
      if (seenSeries.has(standaloneGroup.id)) continue;
      seenSeries.add(standaloneGroup.id);
      pushCollapsedSeriesTile(
        standaloneGroup.otherGroup ? trailingOtherCollapsed : primaryCollapsed,
        standaloneGroup,
        standaloneGroup.entries,
      );
      continue;
    }

    const art = entry.artwork || entry.workArtwork;
    if (!art) continue;
    const visibleTitle = entry.standaloneTitle ?? entry.title;
    const mediumName = mediumToName(entry.medium);
    primaryCollapsed.push({
      key: entry.key,
      label: crossMedia ? `${visibleTitle} (${mediumName})` : visibleTitle,
      src: art,
      shape: entry.shape,
      ...(crossMedia
        ? {
            medium: entry.medium,
            captionSub: mediumName,
          }
        : {}),
      caption: visibleTitle,
      target: { scope: "entry", entryKey: entry.key },
    });
  }

  const collapsed = [...primaryCollapsed, ...trailingOtherCollapsed];

  const uncollapsedLayout = tileArtworkRows(uncollapsed);
  const collapsedLayout = tileArtworkRows(collapsed);
  const uncollapsedLines = uncollapsedLayout.rows.length;
  const collapsedLines = collapsedLayout.rows.length;
  const canCollapse = collapsed.length < uncollapsed.length;
  const autoCollapse = canCollapse && uncollapsedLines > MAX_FRANCHISE_STAGE_LINES;

  return {
    uncollapsed,
    collapsed,
    uncollapsedLayout,
    collapsedLayout,
    uncollapsedLines,
    collapsedLines,
    canCollapse,
    autoCollapse,
    defaultMode: autoCollapse ? "series" : "all",
  };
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

  const descriptor: CardFranchiseDescriptor = {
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
  descriptor.standaloneGroups = buildStandaloneGroups(descriptor);
  return descriptor;
};

/**
 * Shared builder for a domain's multi-entry `CardSeriesDescriptor` (numbered series or multi-season
 * show), standardising entry ordering, shared-franchise check, artwork fallback, `distinctArt`,
 * `subjectKeys`, and canonical `mediumUnit` counts.
 */
export const buildSeriesDescriptor = <T extends { franchise: string }>({
  id,
  medium,
  shape,
  title,
  items,
  toEntry,
  epoch,
  stats,
  rows,
  kindLabel,
  entriesHeading,
  collapsesToWork,
  groupBadge,
  artwork,
}: {
  id: string;
  medium: Medium;
  shape: ArtworkShape;
  title: string;
  items: readonly T[];
  toEntry: (item: T) => CardEntryDescriptor;
  epoch: YearMonthDay;
  stats: (scheme: Scheme) => CardStat[];
  rows: (scheme: Scheme) => LedgerRow[];
  kindLabel?: string;
  entriesHeading?: string;
  collapsesToWork?: boolean;
  groupBadge?: (entries: readonly CardEntryDescriptor[]) => string | undefined;
  artwork?: string;
}): CardSeriesDescriptor => {
  const entries = orderSeriesEntries(items.map(toEntry));
  const firstFranchise = items[0].franchise;
  const sharedFranchise = items.every((item) => item.franchise === firstFranchise) ? firstFranchise : "";

  return {
    id,
    medium,
    shape,
    franchise: sharedFranchise,
    title,
    kindLabel: kindLabel ?? "Series",
    entriesHeading: entriesHeading ?? "Series entries",
    ...(collapsesToWork ? { collapsesToWork } : {}),
    ...(groupBadge ? { groupBadge } : {}),
    unitLabel: mediumUnit(medium, entries.length),
    artwork: artwork || entries.find((e) => e.artwork)?.artwork || "",
    distinctArt: hasDistinctArt(entries),
    entries,
    subjectKeys: new Set(entries.map((e) => e.key)),
    epoch,
    stats,
    rows,
  };
};

/**
 * Shared cold-load `CardFallbackHierarchy` builder for a single domain before the cross-media union
 * arrives: groups `own ∪ seriesOwn` by `seriesKey`, resolves the active entry's series and
 * same-medium franchise descriptor, and maps strip entries when the franchise holds `2+` items.
 */
export const buildDomainFallbackHierarchy = <T extends { franchise: string }>({
  item,
  own,
  seriesOwn,
  seriesKey,
  toEntry,
  toSeries,
  toStripEntry,
  hoursOf,
  epoch,
}: {
  item: T;
  own: readonly T[];
  seriesOwn: readonly T[];
  seriesKey: (candidate: T) => string;
  toEntry: (candidate: T) => CardEntryDescriptor;
  toSeries: (key: string, group: readonly T[]) => CardSeriesDescriptor;
  toStripEntry: (candidate: T) => FranchiseEntry;
  hoursOf: (candidate: T) => number;
  epoch: YearMonthDay;
}): CardFallbackHierarchy => {
  const combined = [...new Set([...own, ...seriesOwn])];
  const bySeries = new Map<string, T[]>();
  for (const candidate of combined) {
    const key = seriesKey(candidate);
    if (key) bySeries.setIfAbsent(key, []).push(candidate);
  }

  const entry = toEntry(item);
  const allSeries = [...bySeries.entries()]
    .filter(([, group]) => group.length > 1)
    .map(([key, group]) => toSeries(key, group));
  const series = entry.seriesId ? allSeries.find((s) => s.id === entry.seriesId) : undefined;
  const franchiseSeries = allSeries.filter((s) => s.franchise === item.franchise);
  const allEntries = own.map(toEntry);
  const totalHours = own.map(hoursOf).sum();
  const franchise =
    own.length > 1
      ? buildSameMediumFranchise(item.franchise, allEntries, franchiseSeries, epoch, totalHours)
      : undefined;

  return {
    entry,
    series,
    franchise,
    stripEntries: own.length > 1 ? own.map(toStripEntry) : undefined,
  };
};

/**
 * Date range across an already-chronological series of dated items, leaving the end open if any
 * item in the series is still in progress.
 */
export const seriesDateRange = (ordered: readonly { startDate: YearMonthDay; endDate?: YearMonthDay }[]): string => {
  const firstStart = ordered[0].startDate;
  const anyOpen = ordered.some((item) => !item.endDate);
  const lastEnd = anyOpen
    ? undefined
    : ordered.reduce<YearMonthDay>(
        (max, item) => (item.endDate && item.endDate > max ? item.endDate : max),
        firstStart,
      );
  return formatDateRange(firstStart, lastEnd);
};

/** A franchise ledger row when every entry in `ordered` shares the same non-empty franchise. */
export const sharedFranchiseRow = (
  ordered: readonly { franchise: string }[],
  scheme: Scheme,
): LedgerRow | undefined => {
  const latest = ordered[ordered.length - 1];
  if (!latest?.franchise || !ordered.every((item) => item.franchise === latest.franchise)) return undefined;
  return {
    label: "Franchise",
    ...linked(FRANCHISE_KEY, latest.franchise),
    swatch: franchiseToColour(latest, scheme) || undefined,
  };
};

/** Average score stat tile over items with an optional 1–10 score, or `undefined` if none are scored. */
export const avgScoreStat = (items: readonly { score?: number }[], scheme: Scheme): CardStat | undefined => {
  const scored = items.filter((item): item is { score: number } => item.score !== undefined);
  if (scored.length === 0) return undefined;
  const avg = Math.round((scored.map((item) => item.score).sum() / scored.length) * 10) / 10;
  return {
    label: "Avg Score",
    value: `${avg}/10`,
    colour: scoreBandToColour(scoreBand(Math.round(avg)), scheme),
  };
};

/**
 * All entries of an open card in the order `←` and `→` walk them: under `"series"` sort each
 * series' numbered/seasonal run is kept together in the order the franchise met its works; under
 * `"chronological"` sort entries walk strictly oldest-first by start date.
 */
export const orderedCardEntries = (
  franchise: CardFranchiseDescriptor | undefined,
  series: CardSeriesDescriptor | undefined,
  entry: CardEntryDescriptor,
  sort: CardEntrySort = "series",
): CardEntryDescriptor[] => {
  if (franchise && franchise.entries.length > 1) {
    return franchiseRoster(franchise, "all", sort).flatMap((item) =>
      item.kind === "series" ? item.members : [item.entry],
    );
  }
  if (series && series.entries.length > 1) return sortSeriesEntries(series, sort);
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
  sort: CardEntrySort = "series",
): CardZoomState | undefined => {
  const all = orderedCardEntries(franchise, series, entry, sort);
  if (all.length <= 1) return undefined;

  if (state.scope === "franchise") {
    const pool = mediumFilter === "all" ? all : all.filter((candidate) => candidate.medium === mediumFilter);
    const target = delta === 1 ? pool[0] : pool[pool.length - 1];
    return target ? { scope: "entry", entryKey: target.key } : undefined;
  }

  if (state.scope === "series") {
    const pool = series && series.entries.length > 0 ? sortSeriesEntries(series, sort) : all;
    const target = delta === 1 ? pool[0] : pool[pool.length - 1];
    if (!target) return undefined;
    return series?.standaloneGroup
      ? { scope: "entry", entryKey: target.key, viaSeriesId: series.id }
      : { scope: "entry", entryKey: target.key };
  }

  let sequence = all;
  if (state.viaSeriesId && series?.standaloneGroup) {
    const groupEntries = sortSeriesEntries(series, sort);
    const reordered: CardEntryDescriptor[] = [];
    let inserted = false;
    for (const candidate of all) {
      if (series.subjectKeys.has(candidate.key)) {
        if (!inserted) {
          reordered.push(...groupEntries);
          inserted = true;
        }
      } else {
        reordered.push(candidate);
      }
    }
    if (inserted) sequence = reordered;
  }

  const at = sequence.findIndex((candidate) => candidate.key === entry.key);
  const next = at < 0 ? undefined : sequence[at + delta];
  if (!next) return undefined;
  const keepVia = state.viaSeriesId && series?.standaloneGroup && series.subjectKeys.has(next.key);
  return keepVia
    ? { scope: "entry", entryKey: next.key, viaSeriesId: state.viaSeriesId }
    : { scope: "entry", entryKey: next.key };
};

/**
 * Target zoom state when zooming out a level (`Backspace`: `entry → series → franchise`) inside an
 * open card dialog, or `undefined` when already at the outermost scope.
 */
export const zoomCardOut = (
  state: CardZoomState,
  franchise: CardFranchiseDescriptor | undefined,
  series: CardSeriesDescriptor | undefined,
  entry: CardEntryDescriptor,
): CardZoomState | undefined => {
  const multiFranchise = franchise !== undefined && franchise.entries.length > 1 && !franchise.singleSeriesOnly;
  const multiSeries = series !== undefined && series.entries.length > 1;

  if (state.scope === "entry") {
    if (multiSeries) return { scope: "series", seriesId: series.id, entryKey: entry.key };
    if (multiFranchise) return { scope: "franchise", entryKey: entry.key };
    return undefined;
  }
  if (state.scope === "series") {
    return multiFranchise ? { scope: "franchise", entryKey: entry.key } : undefined;
  }
  return undefined;
};
