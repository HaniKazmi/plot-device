import type { CardStat, LedgerRow, PanelSubtitlePart } from "../common/Card";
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
import { ledgerParts, linked } from "../common/ledgerRow";
import { seriesRow } from "../common/series";
import type { ReactNode } from "react";
import { formatDate, formatDateRange } from "../common/date";
import { certificateToColour, franchiseToColour, genreToColour, type Scheme } from "../utils/types";
import "../utils/arrayUtils";
import "../utils/mapUtils";
import { format } from "../utils/mathUtils";
import {
  MOVIE_EPOCH,
  movieEntry,
  movieItemKey,
  movieSpan,
  scoreBand,
  scoreBandToColour,
  venueToColour,
  type Movie,
} from "./types";

export { movieEntry, movieSpan };

export const movieSeriesId = (series: string) => seriesIdentifier("movie", series);

/**
 * How a film is named wherever it is promoted: where it was watched, who directed it, then the
 * genre — the venue first, as every medium's hero names its own, and each part that has a colour
 * on the tab wearing it: the Seen In band's for the venue, every genre wedge's for the genre.
 *
 * Shared rather than assembled at each site, so the hero and the hover card cannot come to name
 * one film two ways.
 */
export const movieSubtitle = (movie: Movie, scheme: Scheme): PanelSubtitlePart[] => [
  { text: movie.venue, swatch: venueToColour(movie.venue, scheme) },
  ...movieCredit(movie, scheme),
];

/**
 * The subtitle less its venue, for the Omnibus's Now card: its banner panel sets the date and the
 * subtitle on one line of a fixed 136px, which a third part would wrap.
 */
export const movieCredit = (movie: Movie, scheme: Scheme): PanelSubtitlePart[] => [
  { text: movie.director },
  { text: movie.genre, swatch: genreToColour(movie.genre, scheme) },
];

/**
 * The facts that are not figures.
 *
 * A row carries a swatch exactly where the app speaks that field's colour somewhere else — the
 * genre shares the shows tab's vocabulary, the certificate the games tab's map.
 */
export const movieRows = (movie: Movie, scheme: Scheme): LedgerRow[] => {
  const rows: LedgerRow[] = [
    { label: "Watched", value: formatDate(movie.startDate) },
    { label: "Released", value: formatDate(movie.releaseDate) },
  ];

  rows.push(
    { label: "By", ...linked("director", movie.director) },
    // The primary genre leads and the rest follow it, which is the order the sheet holds them in
    // and the order the charts group by.
    {
      label: "Genre",
      // The primary genre alone is what the tab narrows by, so it leads to its layer and the rest
      // stand as words.
      ...ledgerParts([{ text: movie.genre, category: "genre" }, ...movie.otherGenres.map((text) => ({ text }))]),
      swatch: genreToColour(movie.genre, scheme),
    },
    {
      label: "BBFC",
      ...linked("certificate", movie.certificate),
      swatch: certificateToColour(movie.certificate, scheme),
    },
  );

  const series = seriesRow(movie);
  if (series) rows.push(series);

  // Every film stands in a franchise, a standalone in one of its own name, and the row is the way to its
  // page either way. Unknown franchises fall through to an empty colour, which is no swatch
  // rather than a black one — the table names the couple of dozen the app draws.
  rows.push({
    label: "Franchise",
    ...linked(FRANCHISE_KEY, movie.franchise),
    swatch: franchiseToColour(movie, scheme) || undefined,
  });

  return rows;
};

export const movieStats = (movie: Movie, scheme: Scheme): CardStat[] => [
  ...(movie.score !== undefined
    ? [{ label: "Score", value: `${movie.score}/10`, colour: scoreBandToColour(scoreBand(movie.score), scheme) }]
    : []),
  { label: "Minutes", value: movie.minutes },
  { label: "Seen in", value: movie.venue },
];

export const movieEntryDescriptor = (movie: Movie): CardEntryDescriptor => ({
  key: movieItemKey(movie),
  subject: movieItemKey(movie),
  workKey: `${movie.name}-${movie.releaseDate}`,
  medium: "movie",
  shape: "banner",
  franchise: movie.franchise,
  seriesId: movie.series ? movieSeriesId(movie.series) : undefined,
  seriesTitle: movie.series || undefined,
  seriesNumber: movie.seriesNumber,
  badge: movie.seriesNumber !== undefined ? `#${movie.seriesNumber}` : undefined,
  title: movie.name,
  rowTitle: movie.name,
  rowSubtitle: [movie.venue, formatDate(movie.startDate)].filter(Boolean).join(" · "),
  primaryFigure: movie.score !== undefined ? `${movie.score}/10` : `${format(movie.minutes)} min`,
  secondaryFigure: movie.score !== undefined ? `${format(movie.minutes)} min` : undefined,
  hours: movie.minutes / 60,
  score: movie.score,
  artwork: movie.artwork,
  workArtwork: movie.artwork,
  ...movieSpan(movie),
  epoch: MOVIE_EPOCH,
  stats: (scheme) => movieStats(movie, scheme),
  rows: (scheme) => movieRows(movie, scheme),
});

export const movieSeriesStats = (movies: readonly Movie[], scheme: Scheme): CardStat[] => {
  const scored = movies.filter((m): m is Movie & { score: number } => m.score !== undefined);
  const avgScore =
    scored.length > 0 ? Math.round((scored.map((m) => m.score).sum() / scored.length) * 10) / 10 : undefined;
  const totalMinutes = movies.map((m) => m.minutes).sum();
  const hours = Math.round((totalMinutes / 60) * 10) / 10;

  return [
    ...(avgScore !== undefined
      ? [
          {
            label: "Avg Score",
            value: `${avgScore}/10`,
            colour: scoreBandToColour(scoreBand(Math.round(avgScore)), scheme),
          },
        ]
      : []),
    { label: movies.length === 1 ? "Film" : "Films", value: movies.length },
    ...(hours ? [{ label: "Hours", value: hours }] : [{ label: "Minutes", value: totalMinutes }]),
  ];
};

export const movieSeriesRows = (movies: readonly Movie[], scheme: Scheme): LedgerRow[] => {
  const ordered = movies.toSorted((a, b) => byDate(a.startDate, b.startDate));
  const latest = ordered[ordered.length - 1];
  const firstStart = ordered[0].startDate;
  const lastEnd = ordered[ordered.length - 1].startDate;
  const directors = [...new Set(ordered.map((m) => m.director).filter(Boolean))];

  const rows: LedgerRow[] = [
    { label: "Watched", value: formatDateRange(firstStart, lastEnd) },
    { label: "By", ...ledgerParts(directors.map((text) => ({ text, category: "director" }))) },
    {
      label: "Genre",
      ...linked("genre", latest.genre),
      swatch: genreToColour(latest.genre, scheme),
    },
  ];
  if (latest.franchise && ordered.every((m) => m.franchise === latest.franchise)) {
    rows.push({
      label: "Franchise",
      ...linked(FRANCHISE_KEY, latest.franchise),
      swatch: franchiseToColour(latest, scheme) || undefined,
    });
  }
  return rows;
};

export const movieSeriesDescriptor = (seriesName: string, movies: readonly Movie[]): CardSeriesDescriptor => {
  const entries = orderSeriesEntries(movies.map(movieEntryDescriptor));
  const leadArtwork = entries.find((e) => e.artwork)?.artwork ?? "";
  const sharedFranchise = movies.every((m) => m.franchise === movies[0].franchise) ? movies[0].franchise : "";

  return {
    id: movieSeriesId(seriesName),
    medium: "movie",
    shape: "banner",
    franchise: sharedFranchise,
    title: seriesName,
    kindLabel: "Series",
    entriesHeading: "Series entries",
    unitLabel: `${entries.length} ${entries.length === 1 ? "film" : "films"}`,
    artwork: leadArtwork,
    distinctArt: hasDistinctArt(entries),
    entries,
    subjectKeys: new Set(entries.map((e) => e.key)),
    epoch: MOVIE_EPOCH,
    stats: (scheme) => movieSeriesStats(movies, scheme),
    rows: (scheme) => movieSeriesRows(movies, scheme),
  };
};

export const movieFallbackHierarchy = (
  movie: Movie,
  own: readonly Movie[],
  seriesOwn: readonly Movie[],
  hoverCard: (m: Movie) => ReactNode,
): CardFallbackHierarchy => {
  const combined = [...new Set([...own, ...seriesOwn])];
  const bySeries = new Map<string, Movie[]>();
  for (const m of combined) {
    if (m.series) bySeries.setIfAbsent(m.series, []).push(m);
  }

  const entry = movieEntryDescriptor(movie);
  const allSeries = [...bySeries.entries()]
    .filter(([, group]) => group.length > 1)
    .map(([name, group]) => movieSeriesDescriptor(name, group));
  const series = entry.seriesId ? allSeries.find((s) => s.id === entry.seriesId) : undefined;
  const franchiseSeries = allSeries.filter((s) => s.franchise === movie.franchise);
  const allEntries = own.map(movieEntryDescriptor);
  const totalHours = own.map((m) => m.minutes).sum() / 60;
  const franchise =
    own.length > 1
      ? buildSameMediumFranchise(movie.franchise, allEntries, franchiseSeries, MOVIE_EPOCH, totalHours)
      : undefined;

  return {
    entry,
    series,
    franchise,
    stripEntries: own.length > 1 ? own.map((m) => movieEntry(m, () => hoverCard(m))) : undefined,
  };
};
