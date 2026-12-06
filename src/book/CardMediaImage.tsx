import type { ReactNode } from "react";
import {
  CardColdFallback,
  CardMediaImage,
  CardPanel,
  TypedCardMediaImage,
  type PanelStat,
  type PanelSubtitlePart,
} from "../common/Card";
import type { CardZoomScope } from "../common/cardHierarchy";
import type { Book } from "./types";
import { CURRENT_PLAINDATE, type YearMonthDay } from "../common/date";
import { hoverCardArtworkSx } from "../common/cardArrangement";
import { FranchiseStrip, type StripVariant } from "../common/FranchiseStrip";
import type { FranchiseEntry } from "../common/franchiseUnion";
import { bookEntry, bookFallbackHierarchy, bookSubtitle, readRange } from "./cardData";
import { useBookEpoch, useBookStripSource, useFranchiseBooks, useSeriesBooks } from "./franchiseContext";
import { bookItemKey, daysReading } from "./statsData";
import { useScheme } from "../common/useScheme";

const BookColdFallback = ({ book, children }: { book: Book; children: ReactNode }) => {
  const own = useFranchiseBooks(book);
  const seriesOwn = useSeriesBooks(book);
  const epoch = useBookEpoch();
  return (
    <CardColdFallback
      entryKey={bookItemKey(book)}
      build={() =>
        bookFallbackHierarchy(book, own, seriesOwn, CURRENT_PLAINDATE, epoch, (b) => <BookHoverCard item={b} />)
      }
    >
      {children}
    </CardColdFallback>
  );
};

const BookCardMediaImage: TypedCardMediaImage<Book> = ({ item, ...props }) => (
  <CardMediaImage
    alt={item.name}
    image={item.artwork}
    entryKey={bookItemKey(item)}
    franchiseName={item.franchise}
    fallbackProvider={(children) => <BookColdFallback book={item}>{children}</BookColdFallback>}
    {...props}
  />
);

/**
 * The tab's own franchise in the strip's vocabulary, for the moment before the other three
 * libraries have landed, through the mapper the union draws with.
 */
const bookEntries = (books: Book[], today: YearMonthDay): FranchiseEntry[] =>
  books.map((book) => bookEntry(book, today, () => <BookHoverCard item={book} />));

/**
 * The book's franchise across every medium it was met in, with this book as the subject; nothing
 * for a standalone. The union answers once all four libraries are here, and the tab's own index
 * answers until then. The strip places its beads by date, so a series read out of order is drawn
 * in the order it was read; `Series #` is the drill-down's order, not the strip's.
 */
export const BookFranchiseStrip = ({ book, variant }: { book: Book; variant?: StripVariant }) => {
  const source = useBookStripSource(book);
  const epoch = useBookEpoch();
  if (!source) return null;

  const entries = source.union ?? bookEntries(source.own, CURRENT_PLAINDATE);

  return (
    <FranchiseStrip
      entries={entries}
      subject={bookItemKey(book)}
      franchise={book.franchise}
      epoch={epoch}
      today={CURRENT_PLAINDATE}
      variant={variant}
      series={book}
    />
  );
};

/**
 * The shape every hover card on this tab takes: the cover at the hover card's own size, and the
 * panel beside it.
 *
 * One shell rather than one per card, because the tab shows two — a book's, and the series bar's
 * on the timeline — and what varies between them is the words, not the chrome. Written twice, the
 * artwork shape and the panel's layout drift apart between two cards a reader flips between with
 * one control.
 *
 * `onOpen` is for a card whose picture stands for more than the book whose cover it shows: given,
 * `CardMediaImage` never opens that book's own dialog, and the caller owns what does open. The
 * artwork takes the cover shape, whose ratio is a reservation rather than a size (see
 * `cardArrangement`).
 */
export const BookPanelCard = ({
  item,
  title,
  subtitle,
  dateRange,
  stats,
  initialScope,
  onOpen,
  openLabel,
}: {
  item: Book;
  title: string;
  subtitle: PanelSubtitlePart[];
  dateRange: string;
  stats: PanelStat[];
  initialScope?: CardZoomScope;
  onOpen?: () => void;
  openLabel?: string;
}) => (
  <BookCardMediaImage
    item={item}
    initialScope={initialScope}
    landscape
    extractColour
    sx={hoverCardArtworkSx("cover")}
    onOpen={onOpen}
    openLabel={openLabel}
    footerComponent={
      <CardPanel
        layout="beside"
        title={title}
        subtitle={subtitle}
        dateRange={dateRange}
        stats={stats}
      />
    }
  />
);

/**
 * The card a hovered bar shows: the artwork, what the book is, when it was read, and its figures.
 *
 * A component rather than a shape each chart assembles, because the Omnibus shows the same card
 * for a book and a second assembly of it is a second thing to keep in step.
 */
export const BookHoverCard = ({ item, initialScope }: { item: Book; initialScope?: CardZoomScope }) => {
  const scheme = useScheme();

  const days = daysReading(item, CURRENT_PLAINDATE);

  return (
    <BookPanelCard
      item={item}
      initialScope={initialScope}
      title={item.name}
      subtitle={bookSubtitle(item, scheme)}
      dateRange={readRange(item)}
      stats={[
        ...(item.score !== undefined ? [{ value: item.score, label: "Score" }] : []),
        { value: item.pages, label: "Pages" },
        ...(days !== undefined ? [{ value: days, label: "Days" }] : []),
      ]}
    />
  );
};

export default BookCardMediaImage;
