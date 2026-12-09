import { formatDateRange, YearMonthDay } from "../common/date";
import {
  buildSameMediumFranchise,
  hasDistinctArt,
  orderSeriesEntries,
  seriesIdentifier,
  type CardEntryDescriptor,
  type CardFallbackHierarchy,
  type CardSeriesDescriptor,
} from "../common/cardHierarchy";
import { FRANCHISE_KEY } from "../common/filterSchema";
import { byDate, type FinishedFold } from "../common/finishedData";
import { ledgerParts, linked } from "../common/ledgerRow";
import type { CardStat, LedgerRow, PanelSubtitlePart } from "../common/Card";
import { spanUntil } from "../common/medium";
import type { ReactNode } from "react";
import { certificateToColour, franchiseToColour, genreToColour, statusToColour, type Scheme } from "../utils/types";
import "../utils/arrayUtils";
import "../utils/mapUtils";
import { format } from "../utils/mathUtils";
import {
  asWork,
  daysWatching,
  networkToColour,
  seasonEntry,
  seasonHours,
  seasonKey,
  showSubject,
  spanKey,
  type Season,
} from "./types";

export const SHOW_EPOCH = YearMonthDay.get(2008, 1, 1);

export const showSeriesId = (name: string) => seriesIdentifier("show", name);

export { asWork, seasonEntry, seasonKey, showSubject, spanKey };

/**
 * How a show is named wherever it is promoted: the network it's on — the venue first, as every
 * medium's hero names its own — then the genre, each wearing the swatch its ledger row wears.
 *
 * Shared rather than assembled at each site, so the hero, the hover card and the Omnibus's Now
 * card cannot come to name one show two ways.
 */
export const showSubtitle = (season: Season, scheme: Scheme): PanelSubtitlePart[] => [
  // The network's own fill where its table holds one; most of the column's long tail has none.
  { text: season.network, swatch: networkToColour(season, scheme) || undefined },
  { text: season.genre, swatch: genreToColour(season.genre, scheme) },
];

/**
 * The figures a Season card leads with: this season's own episodes, hours, days, and the show's
 * status tile. Hours and days are dropped where the sheet cannot support them.
 */
export const seasonStats = (season: Season, today: YearMonthDay, scheme: Scheme): CardStat[] => {
  const days = daysWatching(season, today);
  return [
    { label: "Episodes", value: season.e },
    ...(season.minutes ? [{ label: "Hours", value: seasonHours(season.minutes) }] : []),
    ...(days !== undefined ? [{ label: season.endDate ? "Days" : "Days In", value: days }] : []),
    { label: "Status", value: season.status, colour: statusToColour(season, scheme) },
  ];
};

/**
 * The ledger rows of a Season detail card: this season's own identity, dates and episode length,
 * and the show's shared metadata.
 */
export const seasonRows = (season: Season, scheme: Scheme): LedgerRow[] => {
  const rows: LedgerRow[] = [
    { label: "Season", value: season.subtitle ? `S${season.s} · ${season.subtitle}` : `S${season.s}` },
    { label: "Watched", value: formatDateRange(season.startDate, season.endDate) },
    {
      label: "Genre",
      // The primary genre alone is what the tab narrows by, so it leads to its layer and the rest
      // stand as words.
      ...ledgerParts([{ text: season.genre, category: "genre" }, ...season.otherGenres.map((text) => ({ text }))]),
      swatch: genreToColour(season.genre, scheme),
    },
    {
      label: "Network",
      ...linked("network", season.network),
      swatch: networkToColour(season, scheme) || undefined,
    },
    {
      label: "BBFC",
      ...linked("certificate", season.certificate),
      swatch: certificateToColour(season.certificate, scheme),
    },
  ];

  if (season.episodeLength) rows.push({ label: "Episode", value: `${season.episodeLength} min` });

  // Every show stands in a franchise, a standalone in one of its own name, and the row is the way
  // to its page either way. Unknown franchises fall through to an empty colour, which is no swatch
  // rather than a black one — the table names the couple of dozen the app draws.
  rows.push({
    label: "Franchise",
    ...linked(FRANCHISE_KEY, season.franchise),
    swatch: franchiseToColour(season, scheme) || undefined,
  });

  return rows;
};

/**
 * The library wall's folding unit: folds seasons of the same show that share the same poster into
 * one card (defaulting to folded so identical posters do not repeat), while leaving custom-artwork
 * anthology seasons as separate cards. Visual poster walls distinguish cards by artwork, whereas
 * named aggregations (`groupShowsBy`, `showSpans`) group by show title alone so anthology entries
 * sharing one sheet Title do not produce duplicate identically-named rows.
 */
export const SHOW_UNIT: FinishedFold<Season> = {
  labels: ["Seasons", "Shows"],
  of: (season) => `${season.showId}\0${season.artwork}`,
  labelOf: (season) => season.name,
  defaultFolded: true,
  scope: "series",
};

export const seasonEntryDescriptor = (season: Season, today: YearMonthDay): CardEntryDescriptor => ({
  key: seasonKey(season),
  subject: showSubject(season),
  workKey: season.showId,
  medium: "show",
  shape: "poster",
  franchise: season.franchise,
  seriesId: showSeriesId(season.showId),
  seriesTitle: season.name,
  seriesNumber: season.s,
  badge: `S${season.s}`,
  title: `${season.name} S${season.s}`,
  standaloneTitle: season.name,
  rowTitle: season.subtitle ? `Season ${season.s} · ${season.subtitle}` : `Season ${season.s}`,
  rowSubtitle: formatDateRange(season.startDate, season.endDate),
  primaryFigure: `${format(season.e)} ${season.e === 1 ? "ep" : "eps"}`,
  secondaryFigure: season.minutes ? `${format(seasonHours(season.minutes))} hrs` : undefined,
  hours: season.minutes / 60,
  formatHours: Math.floor,
  open: !season.endDate,
  artwork: season.artwork,
  workArtwork: season.showArtwork,
  ...spanUntil(season, today),
  epoch: SHOW_EPOCH,
  stats: (scheme) => seasonStats(season, today, scheme),
  rows: (scheme) => seasonRows(season, scheme),
});

export const showSeriesStats = (seasons: readonly Season[], scheme: Scheme): CardStat[] => {
  const latest = seasons[seasons.length - 1];
  const episodes = seasons.map((s) => s.e).sum();
  const minutes = seasons.map((s) => s.minutes).sum();

  return [
    { label: seasons.length === 1 ? "Season" : "Seasons", value: seasons.length },
    { label: "Episodes", value: episodes },
    ...(minutes ? [{ label: "Hours", value: seasonHours(minutes) }] : []),
    { label: "Status", value: latest.status, colour: statusToColour(latest, scheme) },
  ];
};

export const showSeriesRows = (seasons: readonly Season[], scheme: Scheme): LedgerRow[] => {
  const ordered = seasons.toSorted((a, b) => byDate(a.startDate, b.startDate) || a.s - b.s);
  const latest = ordered[ordered.length - 1];
  const firstStart = ordered[0].startDate;
  const anyOpen = ordered.some((s) => !s.endDate);
  const lastEnd = anyOpen
    ? undefined
    : ordered.reduce<YearMonthDay>((max, s) => (s.endDate && s.endDate > max ? s.endDate : max), firstStart);
  const networks = [...new Set(ordered.map((s) => s.network).filter(Boolean))];

  const rows: LedgerRow[] = [
    { label: "Watched", value: formatDateRange(firstStart, lastEnd) },
    {
      label: "Genre",
      ...ledgerParts([{ text: latest.genre, category: "genre" }, ...latest.otherGenres.map((text) => ({ text }))]),
      swatch: genreToColour(latest.genre, scheme),
    },
    {
      label: "Network",
      ...ledgerParts(networks.map((text) => ({ text, category: "network" }))),
      swatch: networks.length === 1 ? networkToColour(latest, scheme) || undefined : undefined,
    },
    {
      label: "BBFC",
      ...linked("certificate", latest.certificate),
      swatch: certificateToColour(latest.certificate, scheme),
    },
  ];

  if (latest.episodeLength) rows.push({ label: "Episode", value: `${latest.episodeLength} min` });

  if (latest.franchise && ordered.every((s) => s.franchise === latest.franchise)) {
    rows.push({
      label: "Franchise",
      ...linked(FRANCHISE_KEY, latest.franchise),
      swatch: franchiseToColour(latest, scheme) || undefined,
    });
  }

  return rows;
};

export const formatSeasonPill = (entries: readonly CardEntryDescriptor[]): string | undefined => {
  const nums = [
    ...new Set(entries.map((entry) => entry.seriesNumber).filter((n): n is number => n !== undefined)),
  ].toSorted((a, b) => a - b);
  if (nums.length === 0) return entries[0]?.badge;
  if (nums.length === 1) return entries[0]?.badge ?? `S${nums[0]}`;
  const contiguous = nums.every((n, idx) => idx === 0 || n === nums[idx - 1] + 1);
  if (contiguous) return `S${nums[0]}–S${nums[nums.length - 1]}`;
  return nums.length <= 3 ? nums.map((n) => `S${n}`).join(", ") : `${nums.length} seasons`;
};

export const showSeriesDescriptor = (seasons: readonly Season[], today: YearMonthDay): CardSeriesDescriptor => {
  const sortedSeasons = seasons.toSorted((a, b) => a.s - b.s || byDate(a.startDate, b.startDate));
  const entries = orderSeriesEntries(sortedSeasons.map((s) => seasonEntryDescriptor(s, today)));
  const latest = sortedSeasons[sortedSeasons.length - 1];
  const sharedFranchise = sortedSeasons.every((s) => s.franchise === latest.franchise) ? latest.franchise : "";

  return {
    id: showSeriesId(latest.showId),
    medium: "show",
    shape: "poster",
    franchise: sharedFranchise,
    title: latest.name,
    kindLabel: "Show",
    entriesHeading: "Seasons",
    collapsesToWork: true,
    groupBadge: formatSeasonPill,
    unitLabel: `${entries.length} ${entries.length === 1 ? "season" : "seasons"}`,
    artwork: latest.showArtwork || latest.artwork || entries.find((e) => e.artwork)?.artwork || "",
    distinctArt: hasDistinctArt(entries),
    entries,
    subjectKeys: new Set(entries.map((entry) => entry.key)),
    epoch: SHOW_EPOCH,
    stats: (scheme) => showSeriesStats(sortedSeasons, scheme),
    rows: (scheme) => showSeriesRows(sortedSeasons, scheme),
  };
};

export const showFallbackHierarchy = (
  season: Season,
  own: readonly Season[],
  seriesOwn: readonly Season[],
  today: YearMonthDay,
  hoverCard: (s: Season) => ReactNode,
): CardFallbackHierarchy => {
  const combined = [...new Set([...own, ...seriesOwn])];
  const byShow = new Map<string, Season[]>();
  for (const s of combined) byShow.setIfAbsent(s.showId, []).push(s);

  const entry = seasonEntryDescriptor(season, today);
  const allSeries = [...byShow.values()]
    .filter((group) => group.length > 1)
    .map((group) => showSeriesDescriptor(group, today));
  const series = allSeries.find((s) => s.id === entry.seriesId);
  const franchiseSeries = allSeries.filter((s) => s.franchise === season.franchise);
  const allEntries = own.map((s) => seasonEntryDescriptor(s, today));
  const totalHours = own.map((s) => s.minutes).sum() / 60;
  const franchise =
    own.length > 1
      ? buildSameMediumFranchise(season.franchise, allEntries, franchiseSeries, SHOW_EPOCH, totalHours)
      : undefined;

  return {
    entry,
    series,
    franchise,
    stripEntries: own.length > 1 ? own.map((s) => seasonEntry(s, today, () => hoverCard(s))) : undefined,
  };
};
