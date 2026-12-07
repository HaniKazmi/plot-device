import { YearMonthDay, formatDate, formatDateRange } from "../common/date";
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
import { byDate } from "../common/finishedData";
import { LEDGER_SEPARATOR, ledgerParts, linked } from "../common/ledgerRow";
import { seriesRow } from "../common/series";
import { spanUntil } from "../common/medium";
import type { ReactNode } from "react";
import type { CardStat, LedgerRow, PanelSubtitlePart } from "../common/Card";
import { franchiseToColour, genreToColour, statusToColour, type Scheme } from "../utils/types";
import "../utils/arrayUtils";
import "../utils/mapUtils";
import { format } from "../utils/mathUtils";
import {
  certificateColour,
  companyToAccent,
  gameEntry,
  gameKey,
  gameplayToColour,
  platformToColor,
  spanKey,
  type VideoGame,
} from "./types";

export { gameEntry, gameKey, spanKey };

export const VG_EPOCH = YearMonthDay.get(2004, 1, 1);

export const gameSeriesId = (series: string) => seriesIdentifier("game", series);

/**
 * How a game is named wherever it is promoted: where it was played, then the two vocabularies the
 * sheet records it under, each wearing the swatch its own ledger row and charts wear.
 *
 * Shared rather than assembled at each site, so the hero and the hover card cannot come to name one
 * game two ways. The Omnibus states its own two parts instead, because a Now card there names the
 * medium where this names the platform.
 */
export const gameSubtitle = (game: VideoGame, scheme: Scheme): PanelSubtitlePart[] => [
  // The platform wears the fill its wedge and its bar wear. A thumbnail says the platform in a
  // corner chip because it has no room for the word; a panel has the word, and the swatch is what
  // ties it to the charts.
  { text: game.platform, swatch: platformToColor(game, scheme) },
  { text: game.gameplay, swatch: gameplayToColour(game, scheme) },
  { text: game.genre, swatch: genreToColour(game.genre, scheme) },
];

/**
 * Everything else the sheet records, one fact per line, with related facts on the same line: a
 * release is a date and a format, and a game is made by a developer for a publisher.
 *
 * A swatch appears only where the colour is one the app already speaks — the platform's brand
 * accent is the badge in this card's own corner, and franchise, gameplay, genre and certificate each
 * fill a ring or a bar on the tab behind it. The rest are text, because inventing a colour for a
 * publisher teaches the reader a legend no chart honours.
 */
export const gameRows = (game: VideoGame, scheme: Scheme): LedgerRow[] => {
  const rows: LedgerRow[] = [
    { label: "Played", value: formatDateRange(game.startDate, game.endDate) },
    // The brand hex rather than the chart fill, on the same rule the corner chip follows: this is
    // a badge at a badge's size, not a value being compared against its neighbours.
    {
      label: "Platform",
      ...linked("platform", game.platform),
      swatch: companyToAccent(game),
    },
    {
      label: "Released",
      ...ledgerParts([{ text: formatDate(game.releaseDate) }, { text: game.format, category: "format" }]),
    },
  ];

  // One name where the studio published itself, rather than the same word twice. The publisher is
  // what the tab narrows by, so it is the part that leads anywhere; the developer stands as words.
  const by = ledgerParts([
    game.developer !== game.publisher ? { text: game.developer } : undefined,
    { text: game.publisher, category: "publisher" },
  ]);
  if (by.value) rows.push({ label: "By", ...by });

  const series = seriesRow(game);
  if (series) rows.push(series);

  if (game.franchise) {
    // Unknown franchises fall through to an empty colour, which is no swatch rather than a black
    // square standing for nothing.
    rows.push({
      label: "Franchise",
      ...linked(FRANCHISE_KEY, game.franchise),
      swatch: franchiseToColour(game, scheme) || undefined,
    });
  }

  // Pushed together because the pair is the point: how it is played, then what it is about.
  rows.push(
    {
      label: "Gameplay",
      ...linked("gameplay", game.gameplay),
      swatch: gameplayToColour(game, scheme),
    },
    {
      label: "Genre",
      ...linked("genre", game.genre),
      swatch: genreToColour(game.genre, scheme),
    },
  );

  // Themes get a line of their own rather than riding on either of the two above: they are the one
  // vocabulary here no chart on the tab colours, so a swatch would name a legend that does not
  // exist — and half of them read as genres, which would make the Gameplay line say two things.
  const themes = game.themes.join(LEDGER_SEPARATOR);
  if (themes) rows.push({ label: "Themes", value: themes });

  rows.push({
    label: "PEGI",
    ...linked("certificate", game.certificate),
    swatch: certificateColour(game, scheme),
  });

  return rows;
};

export const gameStats = (game: VideoGame, scheme: Scheme): CardStat[] => {
  const stats: CardStat[] = [];
  if (game.hours) stats.push({ label: "Hours", value: game.hours });
  if (game.numDays) stats.push({ label: "Days To Beat", value: game.numDays });
  stats.push({ label: "Status", value: game.status, colour: statusToColour(game, scheme) });
  return stats;
};

export const gameEntryDescriptor = (game: VideoGame, today: YearMonthDay): CardEntryDescriptor => ({
  key: gameKey(game),
  subject: gameKey(game),
  workKey: game,
  medium: "game",
  shape: "banner",
  franchise: game.franchise,
  seriesId: game.series ? gameSeriesId(game.series) : undefined,
  seriesTitle: game.series || undefined,
  seriesNumber: game.seriesNumber,
  badge: game.seriesNumber !== undefined ? `#${game.seriesNumber}` : undefined,
  title: game.name,
  rowTitle: game.name,
  rowSubtitle: [game.platform, formatDateRange(game.startDate, game.endDate)].filter(Boolean).join(" · "),
  primaryFigure: game.hours ? `${format(game.hours)} hrs` : game.status,
  secondaryFigure: game.hours ? game.status : undefined,
  hours: game.hours,
  open: !game.endDate,
  artwork: game.artwork ?? "",
  workArtwork: game.artwork ?? "",
  ...spanUntil(game, today),
  epoch: VG_EPOCH,
  stats: (scheme) => gameStats(game, scheme),
  rows: (scheme) => gameRows(game, scheme),
});

export const gameSeriesStats = (games: readonly VideoGame[], scheme: Scheme): CardStat[] => {
  const ordered = games.toSorted((a, b) => byDate(a.startDate, b.startDate));
  const latest = ordered[ordered.length - 1];
  const totalHours = Math.round(games.map((g) => g.hours ?? 0).sum() * 10) / 10;

  return [
    { label: games.length === 1 ? "Game" : "Games", value: games.length },
    ...(totalHours ? [{ label: "Hours", value: totalHours }] : []),
    { label: "Status", value: latest.status, colour: statusToColour(latest, scheme) },
  ];
};

export const gameSeriesRows = (games: readonly VideoGame[], scheme: Scheme): LedgerRow[] => {
  const ordered = games.toSorted((a, b) => byDate(a.startDate, b.startDate));
  const latest = ordered[ordered.length - 1];
  const firstStart = ordered[0].startDate;
  const anyOpen = ordered.some((g) => !g.endDate);
  const lastEnd = anyOpen
    ? undefined
    : ordered.reduce<YearMonthDay>((max, g) => (g.endDate && g.endDate > max ? g.endDate : max), firstStart);
  const platforms = [...new Set(ordered.map((g) => g.platform).filter(Boolean))];
  const publishers = [...new Set(ordered.map((g) => g.publisher).filter(Boolean))];

  const rows: LedgerRow[] = [
    { label: "Played", value: formatDateRange(firstStart, lastEnd) },
    {
      label: "Platform",
      ...ledgerParts(platforms.map((text) => ({ text, category: "platform" }))),
      swatch: platforms.length === 1 ? companyToAccent(latest) : undefined,
    },
  ];

  if (publishers.length > 0) {
    rows.push({
      label: "By",
      ...ledgerParts(publishers.map((text) => ({ text, category: "publisher" }))),
    });
  }

  if (latest.franchise && ordered.every((g) => g.franchise === latest.franchise)) {
    rows.push({
      label: "Franchise",
      ...linked(FRANCHISE_KEY, latest.franchise),
      swatch: franchiseToColour(latest, scheme) || undefined,
    });
  }

  rows.push(
    {
      label: "Gameplay",
      ...linked("gameplay", latest.gameplay),
      swatch: gameplayToColour(latest, scheme),
    },
    {
      label: "Genre",
      ...linked("genre", latest.genre),
      swatch: genreToColour(latest.genre, scheme),
    },
  );

  return rows;
};

export const gameSeriesDescriptor = (
  seriesName: string,
  games: readonly VideoGame[],
  today: YearMonthDay,
): CardSeriesDescriptor => {
  const entries = orderSeriesEntries(games.map((g) => gameEntryDescriptor(g, today)));
  const leadArtwork = entries.find((e) => e.artwork)?.artwork ?? "";
  const sharedFranchise = games.every((g) => g.franchise === games[0].franchise) ? games[0].franchise : "";

  return {
    id: gameSeriesId(seriesName),
    medium: "game",
    shape: "banner",
    franchise: sharedFranchise,
    title: seriesName,
    kindLabel: "Series",
    entriesHeading: "Series entries",
    unitLabel: `${entries.length} ${entries.length === 1 ? "game" : "games"}`,
    artwork: leadArtwork,
    distinctArt: hasDistinctArt(entries),
    entries,
    subjectKeys: new Set(entries.map((e) => e.key)),
    epoch: VG_EPOCH,
    stats: (scheme) => gameSeriesStats(games, scheme),
    rows: (scheme) => gameSeriesRows(games, scheme),
  };
};

export const gameFallbackHierarchy = (
  game: VideoGame,
  own: readonly VideoGame[],
  seriesOwn: readonly VideoGame[],
  today: YearMonthDay,
  hoverCard: (g: VideoGame) => ReactNode,
): CardFallbackHierarchy => {
  const combined = [...new Set([...own, ...seriesOwn])];
  const bySeries = new Map<string, VideoGame[]>();
  for (const g of combined) {
    if (g.series) bySeries.setIfAbsent(g.series, []).push(g);
  }

  const entry = gameEntryDescriptor(game, today);
  const allSeries = [...bySeries.entries()]
    .filter(([, group]) => group.length > 1)
    .map(([name, group]) => gameSeriesDescriptor(name, group, today));
  const series = entry.seriesId ? allSeries.find((s) => s.id === entry.seriesId) : undefined;
  const franchiseSeries = allSeries.filter((s) => s.franchise === game.franchise);
  const allEntries = own.map((g) => gameEntryDescriptor(g, today));
  const totalHours = own.map((g) => g.hours ?? 0).sum();
  const franchise =
    own.length > 1
      ? buildSameMediumFranchise(game.franchise, allEntries, franchiseSeries, VG_EPOCH, totalHours)
      : undefined;

  return {
    entry,
    series,
    franchise,
    stripEntries: own.length > 1 ? own.map((g) => gameEntry(g, today, () => hoverCard(g))) : undefined,
  };
};
