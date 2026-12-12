import { PlainDate, YearMonthDay, shortYear } from "./date";
import { stated } from "./population";
import { genreToColour, type Scheme } from "../utils/types";
import "../utils/arrayUtils";

export type FinishedItem = {
  artwork?: string;
  startDate?: YearMonthDay;
  /** When the reader finished it, absent while it is still going; a caller can say otherwise through `CloseOf`. */
  endDate?: YearMonthDay;
  /** Optional because only some domains date the work itself; see `finishedKey`. */
  releaseDate?: YearMonthDay;
  franchise: string;
  name: string;
};

/** The two orders every wall offers; a caller adds its own through `FinishedExtraSort`. */
export type FinishedSort = "When" | "Franchise";

export const FINISHED_SORTS: readonly FinishedSort[] = ["When", "Franchise"];

/** The run anything still going stands in, first under When. */
export const IN_PROGRESS = "In progress";

/**
 * When an item was finished, or `undefined` while it is still going.
 *
 * A caller's answer rather than a field the wall reads for itself, because one model has no end at
 * all: a film is finished the day it is watched, so its one date is its close, where every other
 * sheet leaves an end blank for exactly as long as the work is in hand. Read as a missing
 * `endDate`, every film on the wall would stand under In progress.
 */
export type CloseOf<U> = (item: U) => YearMonthDay | undefined;

/** The close three of the four sheets write: the end date, blank while the work is in hand. */
export const endDateOf = (item: FinishedItem): YearMonthDay | undefined => item.endDate;

const isBuiltIn = (sort: string): sort is FinishedSort => (FINISHED_SORTS as readonly string[]).includes(sort);

/**
 * The caller's sort a name means, if any. The built-ins answer first here for the order and the
 * marker alike, so the wall and its marker cannot part company over a name.
 */
const resolveExtra = <U>(sort: string, extras: readonly FinishedExtraSort<U>[]): FinishedExtraSort<U> | undefined =>
  isBuiltIn(sort) ? undefined : extras.find((candidate) => candidate.label === sort);

/**
 * An order a caller adds to its wall, over something only its domain holds, in one of two kinds.
 *
 * A **figure** — a film's score, a book's pages — runs highest first, and an item with no figure
 * last rather than first: a wall sorted by score opens on the best, and a film never scored is not
 * the best of anything. `bucket` names the marker's chip for a figure; left off, the figure names
 * itself, which suits a score and not a page count, where every book would be a chip of its own.
 *
 * A **word** — a genre, a platform, a network — shelves the wall by that value, biggest shelf
 * first: the question a shelf of words answers is what the library is mostly made of, which the
 * gallery's own Largest order answers the same way. `colour` is the vocabulary's own swatch for a
 * value, where the tab paints that field elsewhere.
 *
 * The two built-in labels are reserved: an extra named for one of them is refused by the wall
 * rather than shadowing it in one consumer and not the other.
 */
export type FinishedExtraSort<U> = FinishedFigureSort<U> | FinishedWordSort<U>;

export interface FinishedFigureSort<U> {
  label: string;
  value: (item: U) => number | undefined;
  /**
   * How a folded series combines its members' figures (e.g. average score, total pages). Left off,
   * a folded card reads `value` off its fronting entry.
   */
  groupValue?: (members: readonly U[]) => number | undefined;
  bucket?: (value: number) => string;
}

/** Average of a numeric figure across a folded group's defined members. */
export const averageFigure =
  <U>(value: (item: U) => number | undefined) =>
  (members: readonly U[]): number | undefined => {
    const defined = members.map(value).filter((figure): figure is number => figure !== undefined);
    return defined.length > 0 ? defined.sum() / defined.length : undefined;
  };

/** Sum of a numeric figure across a folded group's defined members. */
export const sumFigure =
  <U>(value: (item: U) => number | undefined) =>
  (members: readonly U[]): number | undefined => {
    const defined = members.map(value).filter((figure): figure is number => figure !== undefined);
    return defined.length > 0 ? defined.sum() : undefined;
  };

export interface FinishedWordSort<U> {
  label: string;
  word: (item: U) => string;
  colour?: (word: string) => string | undefined;
}

/**
 * The genre shelf every tab offers, over the one ramp all four sheets share, so a shelf of Horror
 * wears the red a Horror wedge does on any tab.
 */
export const genreShelf = <U extends { genre: string }>(scheme: Scheme): FinishedWordSort<U> => ({
  label: "Genre",
  word: (item) => item.genre,
  colour: (genre) => genreToColour(genre, scheme),
});

const isWordSort = <U>(extra: FinishedExtraSort<U>): extra is FinishedWordSort<U> => "word" in extra;

/**
 * The caller's word sort a name means, if any — what a heading asks for its swatch, since only a
 * word shelf has a vocabulary to paint.
 */
export const wordSort = <U>(sort: string, extras: readonly FinishedExtraSort<U>[]): FinishedWordSort<U> | undefined => {
  const extra = resolveExtra(sort, extras);
  return extra && isWordSort(extra) ? extra : undefined;
};

/**
 * The two ways the library lays its runs out. `Wall` is one wrapped grid read top to bottom, its
 * runs named beside it rather than between them; `Shelves` gives each run a row of its own that
 * scrolls sideways, so every run starts on screen and the page is as long as the runs are many
 * rather than as the library is big.
 */
export type FinishedLayout = "Shelves" | "Wall";

/**
 * How big a card the wall draws. `Compact` is the wall as a library — as many works on a screen as
 * stay legible — `Large` is the wall as a showcase, a card at the size the hero draws one, and
 * `Full` is one card a row at every width: the wall read one item at a time.
 */
export type FinishedDensity = "Compact" | "Large" | "Full";

/** One card's share of the grid's twelve columns, at each width the wall changes its mind at. */
type GridColumns = Partial<Record<"xs" | "sm" | "md" | "lg" | "xl", number>>;

/**
 * A banner card's columns. Landscape artwork is the widest thing on the wall — 16:9 means a card's
 * height is a ninth of its width times sixteen, so the column count alone decides how tall the
 * whole wall stands.
 *
 * `Compact` at `xl` is a fifth of the grid, about 220px of artwork, which is the width at which a
 * banner still reads as the picture it is while a screen holds fifteen of them: a wall the reader
 * travels rather than a slideshow they page through. Three to a row at `md` and up — `Large` — puts
 * a banner at 473px in a 1,728px window, a size that says one card at a time.
 *
 * Two to a row is the floor, and it is a phone's: at 390px each card is about 190px, where three to
 * a row is 95px and a banner's own title, which is part of the artwork rather than type the card
 * sets, is no longer readable at all. `Large` gives a phone one card the full width, which is the
 * showcase reading of the same wall.
 *
 * A fifth of twelve is 2.4 and a whole number is not needed: Grid resolves a size as
 * `calc(100% * size / columns)`, so any divisor of the row lands exactly.
 */
const bannerColumns: Record<FinishedDensity, GridColumns> = {
  Compact: { xs: 6, sm: 4, md: 3, lg: 12 / 5, xl: 2 },
  Large: { xs: 12, sm: 6, md: 4 },
  Full: { xs: 12 },
};

/**
 * A poster or a cover's columns, one step denser than a banner's at every width.
 *
 * Portrait artwork is two thirds as wide as it is tall against a banner's sixteen ninths, so a
 * card of the same width stands two and a half times as tall — a wall of them at a banner's column
 * count is a wall two and a half times as long. One more card to the row is what holds the two
 * walls to comparable heights, and a poster is still legible there: its title is set large on the
 * artwork precisely because a poster is read at a distance.
 */
const posterColumns: Record<FinishedDensity, GridColumns> = {
  Compact: { xs: 4, sm: 3, md: 2, xl: 12 / 8 },
  Large: { xs: 6, sm: 4, md: 3 },
  Full: { xs: 12 },
};

/**
 * What one card takes of the grid, from the shape of its artwork and how big the reader asked for
 * it — the whole of the wall's responsive layout, and the shell's own rather than a column count
 * each of the four tabs passes in.
 *
 * The shape is already known here, since it is what the wall reserves its height at, and a tab
 * that stated a number could only restate the same two answers. Every table is a floor-to-ceiling
 * pair on one shape: `Compact` is never wider than `Large` at any width, so the toggle only ever
 * adds size.
 */
export const finishedColumns = (landscape: boolean, density: FinishedDensity): GridColumns =>
  (landscape ? bannerColumns : posterColumns)[density];

// Hoisted rather than calling localeCompare per comparison — the wall runs to a thousand cards and
// a sort touches each of them several times over.
const collator = new Intl.Collator();

/**
 * The series a work belongs to, falling back to its own title.
 *
 * All three sheets record the franchise raw, leaving a standalone work naming itself — "Dune" sits
 * in the Dune franchise. Where a cell is blank the title is what that column would have held, so
 * the fallback puts an unaffiliated work exactly where the sorted wall already puts its neighbours
 * rather than collecting every one of them under the empty string at the front. Trimmed first: a
 * cell holding a space is blank to a reader, and untrimmed it sorts ahead of every letter and hands
 * the jump rail a chip with nothing written on it.
 *
 * The raw cell, deliberately: what a work sorts beside is what groups a series whose first entry
 * shares its name. Normalising here would file "The Chronicles of Narnia" under its
 * title and its sequels under the franchise, splitting the shelf this sort exists to build.
 */
const franchiseKey = (item: FinishedItem) => item.franchise.trim() || item.name;

/**
 * The franchise a work groups under for a card per franchise, or none where its cell is blank: a
 * standalone work names itself there and keeps a card of its own.
 */
export const franchiseGroup = (item: { franchise: string }) => item.franchise.trim() || undefined;

/**
 * The series a work groups under for a card per series (`FinishedFold.of`), or none where its cell
 * is blank: a standalone work keeps a card of its own.
 */
export const seriesGroup = (item: { series: string }) => item.series.trim() || undefined;

/**
 * Two dates in calendar order, with an undated item last.
 *
 * Compared rather than subtracted: `PlainDate.valueOf` answers the zero-padded ISO form, so `<`
 * orders any two dates, where `daysTo` throws on an inverted pair and cannot order anything.
 */
export const byDate = (a?: PlainDate, b?: PlainDate) => {
  if (a === b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  return a < b ? -1 : a > b ? 1 : 0;
};

/** Two dates newest first, with an undated item still last rather than jumping ahead of dated ones. */
const byDateDesc = (a?: PlainDate, b?: PlainDate) => {
  if (a === b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  return a > b ? -1 : a < b ? 1 : 0;
};

/** When the reader first met an item: its start date, falling back to its close if start is absent. */
const firstMetOf = <U extends FinishedItem>(item: U, closeOf: CloseOf<U>): YearMonthDay | undefined =>
  item.startDate ?? closeOf(item);

/**
 * A stable identity for one card on the wall.
 *
 * A title is not unique: a remake carries its original's exactly, and three pairs on the movies
 * wall do — Rebecca, The Lion King, Peter Pan. Keyed on the name alone React cannot tell the two
 * apart and may render one of each pair in place of the other, or drop it.
 *
 * The release year is the half added because it is what a reader tells them apart by, and because
 * it never moves. A watch date separates the same three pairs today, but watching something again
 * rewrites it, and a key that changes remounts the card and loses its extracted artwork colour.
 * Any domain whose model names a field `releaseDate` is picked up here without touching this
 * module, which is how games get the same treatment. One that dates only the watching supplies
 * none and keeps the bare name — no two shows on record share a title.
 */
export const finishedKey = (item: FinishedItem) =>
  item.releaseDate ? `${item.name} (${item.releaseDate.year})` : item.name;

/**
 * When order: anything still going first, newest start first among those, then the rest by when
 * they were finished, newest first, a start breaking a tie.
 *
 * By the close rather than the start, because a library is a record of what was finished: a game
 * begun in 2019 and finished in 2024 is part of 2024's shelf, which is where a reader looking back
 * at a year expects it. `byDate` compared the wrong way round puts an absent date first, which is
 * exactly the open work leading the wall.
 */
const whenOrder =
  <U extends FinishedItem>(closeOf: CloseOf<U>) =>
  (a: U, b: U): number =>
    byDate(closeOf(b), closeOf(a)) || byDate(b.startDate, a.startDate);

/**
 * The items a Finished grid shows: only those with artwork, in the order the reader asked for.
 *
 * "When" is when the reader finished each work, newest first, with whatever is still going ahead of
 * all of it. "Franchise" is the library as a shelf instead: a series' entries together, in the
 * order they were released, so a wall read top to bottom walks each series through in turn. Release
 * date rather than the reader's own start date, because a series has an order of its own and the
 * order it was watched in is not it — a reader who came to Star Wars at the fourth film would
 * otherwise see it lead.
 *
 * The franchise sort's last step is the start date, which is what settles a Shows wall: that model
 * dates only the watching, so every pair in it ties on release and falls through to here. Every
 * other order settles a tie by When, so a shelf of one genre or one score reads newest first.
 */
export const finishedItems = <U extends FinishedItem>(
  data: readonly U[],
  sort: string,
  extras: readonly FinishedExtraSort<U>[] = [],
  closeOf: CloseOf<U> = endDateOf,
): U[] => {
  const withArtwork = data.filter(hasArtwork);
  const when = whenOrder(closeOf);
  if (sort === "When") return withArtwork.toSorted(when);

  const extra = resolveExtra(sort, extras);
  if (extra && isWordSort(extra)) {
    // Sized over the cards the wall draws, so the biggest shelf is the biggest on screen. A blank
    // cell is no shelf at all and goes last, where the unbucketed run stands under every order.
    const sizes = new Map<string, number>();
    for (const item of withArtwork) sizes.set(extra.word(item), (sizes.get(extra.word(item)) ?? 0) + 1);
    return withArtwork.toSorted((a, b) => {
      const [x, y] = [extra.word(a), extra.word(b)];
      return Number(!x) - Number(!y) || sizes.get(y)! - sizes.get(x)! || collator.compare(x, y) || when(a, b);
    });
  }
  if (extra) {
    // A numeric sort rather than `sortByKey`, which puts falsy values first in both directions —
    // a film honestly scored 0 would head a wall sorted by score. When breaks a tie: many films
    // share a nine, and the recent ones say more.
    return withArtwork.toSorted((a, b) => {
      const [x, y] = [extra.value(a), extra.value(b)];
      if (x === undefined || y === undefined)
        return (x === undefined ? 1 : 0) - (y === undefined ? 1 : 0) || when(a, b);
      return y - x || when(a, b);
    });
  }

  return withArtwork.toSorted(
    (a, b) =>
      collator.compare(franchiseKey(a), franchiseKey(b)) ||
      byDate(a.releaseDate, b.releaseDate) ||
      byDate(a.startDate, b.startDate),
  );
};

/** What the grid shows: artwork is the whole card, so an item without it is not on the wall. */
const hasArtwork = (item: FinishedItem): boolean => !!item.artwork;

/**
 * How many items a Finished grid holds, for a header that has to answer for the wall below it.
 *
 * It shares `finishedItems`' own filter rather than restating it, so a count and a wall cannot come
 * to disagree about what is on screen. The sort does not change the population, so none is asked
 * for.
 */
export const finishedCount = (data: readonly FinishedItem[]): number => data.filter(hasArtwork).length;

/**
 * What the wall is over, in the caller's own noun — and nothing at all where that is what the page
 * is over.
 *
 * The page states its population once, on the section rail's filter chip, so a wall header
 * repeating it is one number printed twice a screen apart. The thing the chip cannot say is that
 * the wall is *shorter* than the page, which it is wherever the sheet holds a row with no artwork:
 * the card is the picture, so an item without one is not on the wall at all.
 */
export const wallPopulation = (data: readonly FinishedItem[], noun: string): string | undefined => {
  const count = finishedCount(data);
  return count < data.length ? stated(count, noun) : undefined;
};

/**
 * Where an item falls in the current sort, as the short label a position marker can show: the year
 * it was finished under When, or In progress; a leading letter under the franchise sort; the value
 * itself under a word.
 *
 * The value read is the one `finishedItems` orders by — the franchise sort's leading key, through
 * the same `franchiseKey` the comparator uses, and the same close — so the marker and the wall
 * cannot come to disagree about which field is in play or about how a blank cell answers.
 *
 * `null` is a real answer and not a fallback: a value kind with no short form has none — a film
 * nobody scored, a show with no network — and the orders that hold such items put them last, where
 * they stand under a heading naming what they lack.
 */
export const bucketFor = <U extends FinishedItem>(
  sort: string,
  extras: readonly FinishedExtraSort<U>[] = [],
  closeOf: CloseOf<U> = endDateOf,
): ((item: U) => string | null) => {
  const extra = resolveExtra(sort, extras);
  if (extra && isWordSort(extra)) return (item) => extra.word(item) || null;
  if (extra) {
    return (item) => {
      const figure = extra.value(item);
      return figure === undefined ? null : extra.bucket ? extra.bucket(figure) : String(figure);
    };
  }
  if (sort === "When") {
    return (item) => {
      const close = closeOf(item);
      return close ? String(close.year) : IN_PROGRESS;
    };
  }
  return (item) => franchiseKey(item).charAt(0).toUpperCase() || null;
};

/**
 * The buckets a wall contains, each at its first appearance and in the order the wall presents
 * them — In progress then years descending under When, initials ascending under the franchise sort,
 * the biggest shelf first under a word.
 *
 * What it guarantees is wall order, deduped to first appearance, which is what keeps the rail
 * agreeing with the page rather than with a second derivation of it. Every order happens to open
 * each bucket once — a year is unique, franchise-ordered initials are non-decreasing, and a word
 * sort groups each value before ordering within it — so the highlight only ever travels downwards
 * as the reader scrolls down. Neither property is assumed
 * here: taking first appearances is correct for a key that returns to a value it has passed, and
 * re-sorting the labels would buy nothing while costing the agreement.
 *
 * Cards with no bucket carry no label at all, so an undated item contributes nothing rather than
 * an empty entry.
 */
export const orderedBuckets = (labels: readonly (string | null | undefined)[]): string[] => [
  ...new Set(labels.filter((label): label is string => !!label)),
];

/**
 * A bucket as a jump rail draws it: a year in the two-digit form the timeline's year chips use, the
 * run still going as "Now", anything else as itself.
 *
 * The rail is a column a chip wide in the page's gutter, so a four-digit year and a two-word run are
 * the labels that would set that column's width by themselves.
 */
export const bucketLabel = (bucket: string): string =>
  bucket === IN_PROGRESS ? "Now" : /^\d{4}$/.test(bucket) ? shortYear(Number(bucket)) : bucket;

/** One run of the wall under a heading of its own: the bucket's label and the cards in it. */
export interface FinishedBucketGroup<U> {
  label: string;
  items: U[];
}

/**
 * The heading items with no bucket stand under, named after whatever the wall is ordered by.
 *
 * `bucketFor` answers `null` for a value kind with no short form, and which kind that is follows
 * the sort: a film nobody scored under Score, a book with no page count under Pages, a show with no
 * network under Network. A fixed wording would name the wrong field on most walls, and those items
 * are not a stray few — every extra sort puts each item without its value last, so the group is a
 * real part of the order and reads as one.
 */
const unbucketedLabel = <U extends FinishedItem>(sort: string, extras: readonly FinishedExtraSort<U>[]): string =>
  `No ${(resolveExtra(sort, extras)?.label ?? sort).toLowerCase()}`;

/**
 * The wall cut into the runs a heading can stand over, in the order it already holds.
 *
 * A phone has no gutter for the jump rail and no room for a pill that does not cover the cards it
 * names, so the derivation the marker draws beside the wall is drawn inside it instead: the same
 * `bucketFor` the marker reads, grouped where its answer changes.
 *
 * Runs rather than a keyed grouping, because a run is what a heading can honestly stand over. Both
 * built-in sorts happen to open each bucket once, but a sort that returned to a value it had passed
 * would have a keyed grouping lift those cards out of the order the wall is in and file them under
 * a heading hundreds of cards above. The shelves are these same runs, so a shelf and a heading
 * cannot disagree about where a card stands — with one difference, under the franchise sort.
 *
 * There a shelf is a franchise (`shelves`), where a heading and the marker read its initial. A
 * shelf is read by name, so a shelf of every franchise under one letter is a shelf of strangers,
 * where a heading only says how far down the wall the reader is, and one per franchise would put
 * a hundred and seventy headings on a wall of games and a marker no gutter can hold. The runs fall
 * where they would anyway, the sort holding each franchise's entries together.
 */
export const bucketGroups = <U extends FinishedItem>(
  items: readonly U[],
  sort: string,
  extras: readonly FinishedExtraSort<U>[] = [],
  closeOf: CloseOf<U> = endDateOf,
  shelves = false,
): FinishedBucketGroup<U>[] => {
  const bucket = shelves && sort === "Franchise" ? franchiseKey : bucketFor<U>(sort, extras, closeOf);
  const unbucketed = unbucketedLabel(sort, extras);
  const groups: FinishedBucketGroup<U>[] = [];
  for (const item of items) {
    const label = bucket(item) ?? unbucketed;
    const open = groups.at(-1);
    if (open?.label === label) open.items.push(item);
    else groups.push({ label, items: [item] });
  }
  return groups;
};

/**
 * One card per series or show rather than one per item. `of` names the group key an item folds
 * under (`undefined` for one that stands alone and stays a card of its own); `labelOf` supplies
 * the human-readable name where the group key carries an identifier (such as a `showId`), falling
 * back to `of`. `workOf` transforms the displayed item in folded mode (such as swapping a season's
 * poster for its show's poster), `hasDedicatedArtwork` marks folded units that carry their own
 * series poster and therefore need no inline caption, and `defaultFolded` opens the wall folded.
 */
export interface FinishedFold<U> {
  labels: readonly [string, string];
  of: (item: U) => string | undefined;
  labelOf?: (item: U) => string;
  workOf?: (item: U) => U;
  hasDedicatedArtwork?: (item: U) => boolean;
  defaultFolded?: boolean;
  scope?: "series" | "franchise";
}

/** The human-readable name of a folded group, falling back to its grouping key. */
export const foldLabel = <U>(fold: FinishedFold<U>, item: U): string | undefined =>
  fold.labelOf ? fold.labelOf(item) : fold.of(item);

/** One card on the wall or a shelf: the item whose picture it wears, and everything it stands for. */
export interface FinishedCard<U> {
  item: U;
  /** The item alone, or the group it fronts, the fronting item first. */
  members: readonly U[];
}

/**
 * A run's items as the cards drawn for them: one per item, or, given a grouping, one per group —
 * the card taking the place of the group's first member and wearing its picture, the run keeping
 * the order it was handed.
 */
export const cardsOf = <U>(items: readonly U[], groupOf?: (item: U) => string | undefined): FinishedCard<U>[] => {
  const cards: FinishedCard<U>[] = [];
  const held = new Map<string, U[]>();
  for (const item of items) {
    const key = groupOf?.(item);
    const members = key === undefined ? undefined : held.get(key);
    if (members) {
      members.push(item);
      continue;
    }
    const own = [item];
    if (key !== undefined) held.set(key, own);
    cards.push({ item, members: own });
  }
  return cards;
};

/**
 * The runs as the cards drawn in them (`cardsOf`), one per group per run.
 */
export const cardRuns = <U>(
  groups: readonly FinishedBucketGroup<U>[],
  groupOf?: (item: U) => string | undefined,
): FinishedBucketGroup<FinishedCard<U>>[] =>
  groups.map((group) => ({ label: group.label, items: cardsOf(group.items, groupOf) }));

/** Earliest-met order inside a folded series, so the first entry met fronts the series card. */
const earliestMetOrder =
  <U extends FinishedItem>(closeOf: CloseOf<U>) =>
  (a: U, b: U): number =>
    byDate(firstMetOf(a, closeOf), firstMetOf(b, closeOf)) ||
    byDate(closeOf(a), closeOf(b)) ||
    byDate(a.releaseDate, b.releaseDate);

/**
 * Fold items with artwork globally into one card per series (or one per standalone item), fronted
 * by the earliest entry the reader met.
 */
const foldCardsGlobally = <U extends FinishedItem>(
  data: readonly U[],
  groupOf: (item: U) => string | undefined,
  closeOf: CloseOf<U>,
): FinishedCard<U>[] => {
  const grouped = new Map<string, U[]>();
  const cards: FinishedCard<U>[] = [];
  for (const item of data) {
    if (!hasArtwork(item)) continue;
    const key = groupOf(item);
    if (key === undefined) {
      cards.push({ item, members: [item] });
      continue;
    }
    const existing = grouped.get(key);
    if (existing) existing.push(item);
    else grouped.set(key, [item]);
  }
  const earliest = earliestMetOrder(closeOf);
  for (const members of grouped.values()) {
    const ordered = members.length > 1 ? members.toSorted(earliest) : members;
    cards.push({ item: ordered[0], members: ordered });
  }
  return cards;
};

/** The figure a card sorts and buckets by: aggregated across a folded series where supported. */
const cardFigure = <U>(card: FinishedCard<U>, extra: FinishedFigureSort<U>, folded: boolean): number | undefined =>
  folded && extra.groupValue ? extra.groupValue(card.members) : extra.value(card.item);

/**
 * Where a card falls in the current sort, sharing every rule with `finishedCardRuns` so the scroll
 * marker, phone headings and shelves cannot disagree about a card's bucket.
 *
 * In folded (Series / Shows) mode, `When` places every card strictly by when it was first met
 * (earliest start date, with no `In progress` run), and figure sorts read the series aggregate
 * (average score, total pages). Word sorts and `Franchise` read the fronting (earliest-met) entry.
 */
export const cardBucketFor = <U extends FinishedItem>(
  sort: string,
  extras: readonly FinishedExtraSort<U>[] = [],
  closeOf: CloseOf<U> = endDateOf,
  folded = false,
): ((card: FinishedCard<U>) => string | null) => {
  const extra = resolveExtra(sort, extras);
  if (extra && isWordSort(extra)) return (card) => extra.word(card.item) || null;
  if (extra) {
    return (card) => {
      const figure = cardFigure(card, extra, folded);
      return figure === undefined ? null : extra.bucket ? extra.bucket(figure) : String(figure);
    };
  }
  if (sort === "When") {
    if (folded) {
      return (card) => {
        const met = firstMetOf(card.item, closeOf);
        return met ? String(met.year) : null;
      };
    }
    return (card) => {
      const close = closeOf(card.item);
      return close ? String(close.year) : IN_PROGRESS;
    };
  }
  return (card) => franchiseKey(card.item).charAt(0).toUpperCase() || null;
};

/**
 * The library's cards cut into ordered runs for both layouts:
 *
 * - Entry mode (`fold` omitted): filters to items with artwork, orders them through `finishedItems`,
 *   and cuts runs through `bucketGroups`, wrapping each item in a 1-member card.
 * - Series / Shows mode (`fold` provided): folds globally across the whole library first — one card
 *   per series, fronted by the earliest entry met — then orders and buckets the folded cards. Under
 *   `When`, every card stands strictly at when it was first met (newest first, no `In progress`
 *   run); figure sorts (`Score`, `Pages`) aggregate across the series' members; word sorts and
 *   `Franchise` read the fronting entry.
 */
export const finishedCardRuns = <U extends FinishedItem>(
  data: readonly U[],
  sort: string,
  extras: readonly FinishedExtraSort<U>[] = [],
  closeOf: CloseOf<U> = endDateOf,
  shelves = false,
  fold?: FinishedFold<U>,
): FinishedBucketGroup<FinishedCard<U>>[] => {
  if (!fold) {
    const items = finishedItems(data, sort, extras, closeOf);
    return cardRuns(bucketGroups(items, sort, extras, closeOf, shelves));
  }

  const cards = foldCardsGlobally(data, fold.of, closeOf);
  const when = (a: FinishedCard<U>, b: FinishedCard<U>): number =>
    byDateDesc(firstMetOf(a.item, closeOf), firstMetOf(b.item, closeOf)) ||
    byDateDesc(closeOf(a.item), closeOf(b.item));

  let ordered: FinishedCard<U>[];
  if (sort === "When") {
    ordered = cards.toSorted(when);
  } else {
    const extra = resolveExtra(sort, extras);
    if (extra && isWordSort(extra)) {
      const sizes = new Map<string, number>();
      for (const card of cards) sizes.set(extra.word(card.item), (sizes.get(extra.word(card.item)) ?? 0) + 1);
      ordered = cards.toSorted((a, b) => {
        const [x, y] = [extra.word(a.item), extra.word(b.item)];
        return Number(!x) - Number(!y) || sizes.get(y)! - sizes.get(x)! || collator.compare(x, y) || when(a, b);
      });
    } else if (extra) {
      // Pre-evaluate aggregated figures once per card rather than re-summing inside every comparison.
      const figures = new Map<FinishedCard<U>, number | undefined>();
      for (const card of cards) figures.set(card, cardFigure(card, extra, true));
      ordered = cards.toSorted((a, b) => {
        const [x, y] = [figures.get(a), figures.get(b)];
        if (x === undefined || y === undefined)
          return (x === undefined ? 1 : 0) - (y === undefined ? 1 : 0) || when(a, b);
        return y - x || when(a, b);
      });
    } else {
      ordered = cards.toSorted(
        (a, b) =>
          collator.compare(franchiseKey(a.item), franchiseKey(b.item)) ||
          byDate(a.item.releaseDate, b.item.releaseDate) ||
          byDate(firstMetOf(a.item, closeOf), firstMetOf(b.item, closeOf)),
      );
    }
  }

  const bucket =
    shelves && sort === "Franchise"
      ? (card: FinishedCard<U>) => franchiseKey(card.item)
      : cardBucketFor(sort, extras, closeOf, true);
  const unbucketed = unbucketedLabel(sort, extras);
  const groups: FinishedBucketGroup<FinishedCard<U>>[] = [];
  for (const card of ordered) {
    const label = bucket(card) ?? unbucketed;
    const open = groups.at(-1);
    if (open?.label === label) open.items.push(card);
    else groups.push({ label, items: [card] });
  }
  return groups;
};
