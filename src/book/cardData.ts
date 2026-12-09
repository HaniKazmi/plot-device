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
import { spanUntil } from "../common/medium";
import type { ReactNode } from "react";
import { formatDate, formatDateRange, type YearMonthDay } from "../common/date";
import {
  certificateToColour,
  franchiseToColour,
  genreToColour,
  scoreBand,
  scoreBandToColour,
  statusToColour,
  type Scheme,
} from "../utils/types";
import "../utils/arrayUtils";
import "../utils/mapUtils";
import { format } from "../utils/mathUtils";
import { daysReading } from "./statsData";
import { bookEntry, bookItemKey, formatToColour, roundHours, type Book } from "./types";

export { bookEntry };

export const bookSeriesId = (series: string) => seriesIdentifier("book", series);

/**
 * How a book is named wherever it is promoted: the format it was read in, who wrote it, then the
 * genre — the venue first, as every medium's hero names its own, and the format and the genre
 * wearing the swatches their ledger rows and bands wear.
 *
 * Shared rather than assembled at each site, so the hero and the hover card cannot come to name
 * one book two ways.
 */
export const bookSubtitle = (book: Book, scheme: Scheme): PanelSubtitlePart[] => [
  { text: book.format, swatch: formatToColour(book.format, scheme) },
  ...bookCredit(book, scheme),
];

/**
 * The subtitle less its format, for the Omnibus's Now card, which names a book by who wrote it as
 * the card beside it names a film by who directed it.
 */
export const bookCredit = (book: Book, scheme: Scheme): PanelSubtitlePart[] => [
  { text: book.author },
  { text: book.genre, swatch: genreToColour(book.genre, scheme) },
];

/** The span a book was read over, in the reader's voice, running to "present" while it is open. */
export const readRange = (book: Book): string => formatDateRange(book.startDate, book.endDate);

/**
 * The facts that are not figures.
 *
 * A row carries a swatch exactly where the app speaks that field's colour somewhere else — the
 * genre, the certificate and the status share the other tabs' vocabularies, the format the Games
 * tab's.
 */
export const bookRows = (book: Book, scheme: Scheme): LedgerRow[] => {
  const rows: LedgerRow[] = [
    { label: "Read", value: readRange(book) },
    { label: "Released", value: formatDate(book.releaseDate) },
    { label: "By", ...linked("author", book.author) },
    {
      label: "Genre",
      ...linked("genre", book.genre),
      swatch: genreToColour(book.genre, scheme),
    },
    {
      label: "Format",
      ...linked("format", book.format),
      swatch: formatToColour(book.format, scheme),
    },
    {
      label: "Certificate",
      ...linked("certificate", book.certificate),
      swatch: certificateToColour(book.certificate, scheme),
    },
    { label: "Status", value: book.status, swatch: statusToColour(book, scheme) },
  ];

  const series = seriesRow(book);
  if (series) rows.push(series);

  // Every book stands in a franchise, a standalone in one of its own name, and the row is the way to its
  // page either way. Unknown franchises fall through to an empty colour, which is no swatch
  // rather than a black one — the table names the couple of dozen the app draws.
  rows.push({
    label: "Franchise",
    ...linked(FRANCHISE_KEY, book.franchise),
    swatch: franchiseToColour(book, scheme) || undefined,
  });

  return rows;
};

export const bookStats = (book: Book, today: YearMonthDay, scheme: Scheme): CardStat[] => {
  const days = daysReading(book, today);
  return [
    ...(book.score !== undefined
      ? [{ label: "Score", value: `${book.score}/10`, colour: scoreBandToColour(scoreBand(book.score), scheme) }]
      : []),
    { label: "Pages", value: book.pages },
    ...(book.hours ? [{ label: "Hours", value: roundHours(book.hours) }] : []),
    ...(days !== undefined ? [{ label: book.endDate ? "Days" : "Days In", value: days }] : []),
  ];
};

export const bookEntryDescriptor = (book: Book, today: YearMonthDay, epoch: YearMonthDay): CardEntryDescriptor => ({
  key: bookItemKey(book),
  subject: bookItemKey(book),
  workKey: `${book.name}-${book.releaseDate}`,
  medium: "book",
  shape: "cover",
  franchise: book.franchise,
  seriesId: book.series ? bookSeriesId(book.series) : undefined,
  seriesTitle: book.series || undefined,
  seriesNumber: book.seriesNumber,
  badge: book.seriesNumber !== undefined ? `#${book.seriesNumber}` : undefined,
  title: book.name,
  rowTitle: book.name,
  rowSubtitle: [book.format, readRange(book)].filter(Boolean).join(" · "),
  primaryFigure: book.score !== undefined ? `${book.score}/10` : `${format(book.pages)} pp`,
  secondaryFigure:
    book.score !== undefined
      ? `${format(book.pages)} pp`
      : book.hours
        ? `${format(roundHours(book.hours))} hrs`
        : undefined,
  hours: book.hours,
  formatHours: roundHours,
  score: book.score,
  open: !book.endDate,
  artwork: book.artwork,
  workArtwork: book.artwork,
  ...spanUntil(book, today),
  epoch,
  stats: (scheme) => bookStats(book, today, scheme),
  rows: (scheme) => bookRows(book, scheme),
});

export const bookSeriesStats = (books: readonly Book[], scheme: Scheme): CardStat[] => {
  const scored = books.filter((b): b is Book & { score: number } => b.score !== undefined);
  const avgScore =
    scored.length > 0 ? Math.round((scored.map((b) => b.score).sum() / scored.length) * 10) / 10 : undefined;
  const pages = books.map((b) => b.pages).sum();
  const hours = roundHours(books.map((b) => b.hours).sum());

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
    { label: books.length === 1 ? "Book" : "Books", value: books.length },
    { label: "Pages", value: pages },
    ...(hours ? [{ label: "Hours", value: hours }] : []),
  ];
};

export const bookSeriesRows = (books: readonly Book[], scheme: Scheme): LedgerRow[] => {
  const ordered = books.toSorted((a, b) => byDate(a.startDate, b.startDate));
  const latest = ordered[ordered.length - 1];
  const firstStart = ordered[0].startDate;
  const anyOpen = ordered.some((b) => !b.endDate);
  const lastEnd = anyOpen
    ? undefined
    : ordered.reduce<YearMonthDay>((max, b) => (b.endDate && b.endDate > max ? b.endDate : max), firstStart);
  const authors = [...new Set(ordered.map((b) => b.author).filter(Boolean))];
  const formats = [...new Set(ordered.map((b) => b.format).filter(Boolean))];

  const rows: LedgerRow[] = [
    { label: "Read", value: formatDateRange(firstStart, lastEnd) },
    { label: "By", ...ledgerParts(authors.map((text) => ({ text, category: "author" }))) },
    {
      label: "Genre",
      ...linked("genre", latest.genre),
      swatch: genreToColour(latest.genre, scheme),
    },
    {
      label: "Format",
      ...ledgerParts(formats.map((text) => ({ text, category: "format" }))),
      swatch: formats.length === 1 ? formatToColour(latest.format, scheme) : undefined,
    },
  ];
  if (latest.franchise && ordered.every((b) => b.franchise === latest.franchise)) {
    rows.push({
      label: "Franchise",
      ...linked(FRANCHISE_KEY, latest.franchise),
      swatch: franchiseToColour(latest, scheme) || undefined,
    });
  }
  return rows;
};

export const bookSeriesDescriptor = (
  seriesName: string,
  books: readonly Book[],
  today: YearMonthDay,
  epoch: YearMonthDay,
): CardSeriesDescriptor => {
  const entries = orderSeriesEntries(books.map((b) => bookEntryDescriptor(b, today, epoch)));
  const leadArtwork = entries.find((e) => e.artwork)?.artwork ?? "";
  const sharedFranchise = books.every((b) => b.franchise === books[0].franchise) ? books[0].franchise : "";

  return {
    id: bookSeriesId(seriesName),
    medium: "book",
    shape: "cover",
    franchise: sharedFranchise,
    title: seriesName,
    kindLabel: "Series",
    entriesHeading: "Series entries",
    unitLabel: `${entries.length} ${entries.length === 1 ? "book" : "books"}`,
    artwork: leadArtwork,
    distinctArt: hasDistinctArt(entries),
    entries,
    subjectKeys: new Set(entries.map((e) => e.key)),
    epoch,
    stats: (scheme) => bookSeriesStats(books, scheme),
    rows: (scheme) => bookSeriesRows(books, scheme),
  };
};

export const bookFallbackHierarchy = (
  book: Book,
  own: readonly Book[],
  seriesOwn: readonly Book[],
  today: YearMonthDay,
  epoch: YearMonthDay,
  hoverCard: (b: Book) => ReactNode,
): CardFallbackHierarchy => {
  const combined = [...new Set([...own, ...seriesOwn])];
  const bySeries = new Map<string, Book[]>();
  for (const b of combined) {
    if (b.series) bySeries.setIfAbsent(b.series, []).push(b);
  }

  const entry = bookEntryDescriptor(book, today, epoch);
  const allSeries = [...bySeries.entries()]
    .filter(([, group]) => group.length > 1)
    .map(([name, group]) => bookSeriesDescriptor(name, group, today, epoch));
  const series = entry.seriesId ? allSeries.find((s) => s.id === entry.seriesId) : undefined;
  const franchiseSeries = allSeries.filter((s) => s.franchise === book.franchise);
  const allEntries = own.map((b) => bookEntryDescriptor(b, today, epoch));
  const franchise =
    own.length > 1
      ? buildSameMediumFranchise(book.franchise, allEntries, franchiseSeries, epoch, own.map((b) => b.hours).sum())
      : undefined;

  return {
    entry,
    series,
    franchise,
    stripEntries: own.length > 1 ? own.map((b) => bookEntry(b, today, () => hoverCard(b))) : undefined,
  };
};
