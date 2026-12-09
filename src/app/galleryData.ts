import type { CardZoomScope } from "../common/cardHierarchy";
import { groupByCategory, type DrilldownGroup } from "../common/statsData";
import { latestOf, type YearMonthDay } from "../common/date";
import { byDate } from "../common/finishedData";
import {
  certificateBandToColour,
  certificateBand,
  decadeToColour,
  franchiseToColour,
  genreToColour,
  mediumToColour,
  mediumToLabel,
  MEDIA,
  releaseDecade,
  styleToColour,
  type Colour,
  type Scheme,
} from "../utils/types";
import { IN_PROGRESS } from "../common/finishedData";
import { moduleOf, omniArtwork } from "./media";
import { measureOf } from "./library";
import type { OmniItem } from "../common/medium";
import type { Measure } from "./types";
import "../utils/arrayUtils";
import "../utils/mapUtils";

/**
 * The ways the gallery groups the union.
 *
 * Every one is a field all four media record, which is what a shelf shared between them has to be —
 * a category one medium answered `""` to would drop that medium out of the wall, since
 * `groupByCategory` skips empty values. "When" is the year each work was finished, the four tabs'
 * own libraries' first order, and "medium" the tab each came from. The certificate shelves by tier,
 * so a BBFC 15 film, a PEGI 16 game and a book rated 15 stand on one shelf.
 */
export const GALLERY_CATEGORIES = ["franchise", "when", "genre", "medium", "certificate", "decade"] as const;

export type GalleryCategory = (typeof GALLERY_CATEGORIES)[number];

/**
 * Every field the union is grouped on: the gallery's shelves, plus the style the By year chart, the
 * genre bridge and the filters split by, which the gallery does not shelve on. Each asks here, so a
 * field reads and paints one way wherever the union is cut by it.
 */
export type UnionKey = GalleryCategory | "style";

/**
 * The two questions the wall can be asked: what the library is mostly made of, and what it has been
 * made of lately.
 *
 * One order for both the shelves and the pictures on them. A gallery whose shelves came newest
 * first while every strip still led with a decade-old entry would be answering the two questions at
 * once, and the shelf's fronting card follows the same order for the same reason.
 *
 * The shelves are cut after the sort, not before it: the six the card holds are the six biggest or
 * the six most recent, and the header states the count either way. Selecting by size and only
 * reordering what survived would make Recent the recent among the biggest, which is the question
 * neither control asks.
 */
export const GALLERY_SORTS = ["size", "recent"] as const;

export type GallerySort = (typeof GALLERY_SORTS)[number];

/**
 * The shelf an item sits on.
 *
 * "Decade" is the decade the reader *met* it, not the decade it was made: shows carry no release
 * date anywhere in the model, so a release decade over the union would be a category two media
 * answer and the third vanishes from. The home tabs' own decade groupings mean the other thing,
 * which is why the label here says so.
 *
 * "Certificate" shelves on the band and not the cell: the two boards this library records name the
 * middle tier differently, so grouping on the cell would shelve a PEGI 16 game apart from the BBFC
 * 15 film it sits at the same age as. The cards themselves still state the certificate their own
 * row carries.
 */
export const galleryValue = (item: OmniItem, category: UnionKey): string => {
  switch (category) {
    case "genre":
      return item.genre;
    case "franchise":
      return item.franchise;
    case "certificate":
      return certificateBand(item.certificate);
    case "decade":
      return releaseDecade(item.year);
    case "when":
      // The year the work was finished, as every tab's own library shelves it, and whatever is still
      // going under one run of its own.
      return item.closeDate ? String(item.closeDate.year) : IN_PROGRESS;
    case "medium":
      return mediumToLabel(item.medium);
    case "style":
      // A book has no picture to have a style, and answers `""`, which drops it off the style rows.
      return item.style ?? "";
  }
};

/**
 * The colour a shelf is named in, from the vocabulary the app already speaks for that field — a
 * genre, a certificate, a decade, a franchise, a style. Each is the vocabulary its home tabs draw,
 * so a shelf here wears exactly what the same value wears there.
 */
export const galleryColour = (name: string, category: UnionKey, scheme: Scheme): Colour | undefined => {
  switch (category) {
    case "genre":
      return genreToColour(name, scheme);
    case "certificate":
      return certificateBandToColour(name, scheme);
    case "decade":
      return decadeToColour(name, scheme);
    case "style":
      return styleToColour(name, scheme);
    case "medium": {
      // Named by its label, so the medium is found back by the word the shelf wears.
      const medium = MEDIA.find((each) => mediumToLabel(each) === name);
      return medium && mediumToColour(medium, scheme);
    }
    case "when":
      // A year is no vocabulary the page colours, and a swatch on one would teach a legend nothing
      // else on the page honours.
      return undefined;
    case "franchise":
      // Empty off the table, which is most of them: a franchise column is mostly works naming
      // themselves, and `undefined` leaves the shelf heading without a swatch rather than
      // inventing one.
      return franchiseToColour({ franchise: name }, scheme) || undefined;
  }
};

/**
 * The items the gallery can draw: the ones with artwork.
 *
 * A wall of pictures has nothing to say about an item that has none, which is the rule every
 * domain's library grid already applies. Answered once and handed to both the section and the
 * rail's chip, so a chip cannot offer a shelf with nothing on it.
 */
export const galleryItems = (items: OmniItem[]): OmniItem[] => items.filter((item) => Boolean(omniArtwork(item)));

/**
 * The work an item belongs to, which is what a shelf lists one picture of, asked of the item's own
 * module.
 *
 * A season is the unit the union counts in everywhere else — it is the thing actually watched in a
 * year — but a wall of pictures draws one picture per show, so a six-season show would stand on its
 * genre shelf as six copies of the same artwork and crowd every other show off the strip. Each
 * medium answers with whatever collapses its own rewatches and rereads without joining two works
 * that merely share a title.
 */
export const workOf = (item: OmniItem): unknown => moduleOf(item).work(item.source);

/** How many works a set of rows holds: a show's seasons are one show, a rewatch is the film once. */
export const worksIn = (items: OmniItem[]) => new Set(items.map(workOf)).size;

/**
 * A work as it stands on a shelf: the union's own item, plus when the reader was last in it.
 *
 * A date rather than the `year` the item already carries. Twelve genres over a library this size
 * nearly all hold something from the current year, so a recency read in years leaves almost every
 * shelf tied and the order is whatever the previous sort left — a control that visibly does
 * nothing. A close date separates them by the day.
 *
 * It is carried beside `year` rather than written over it in any case: `galleryGroups` re-derives a
 * shelf from the collapsed item and the decade category reads `year`, so a show whose seasons
 * closed in two decades — which stands once on each shelf — would have both copies claim the later
 * decade and leave the earlier shelf empty.
 */
export interface ShelfItem extends OmniItem {
  metDate: YearMonthDay;
  /** Whether multiple distinct numbered entries of this work folded into this shared-artwork card. */
  folded?: boolean;
  /** Whether this work stands as more than one distinct-artwork card on the shelf. */
  splitWork?: boolean;
}

/**
 * Zoom scope to open for a shelf card: the medium's whole-work scope (`"series"` for shows) when
 * multiple seasons folded into one shared poster, and `"entry"` (`undefined`) when a card stands
 * for an individual season with its own poster.
 */
export const shelfItemScope = (item: ShelfItem): CardZoomScope | undefined =>
  item.folded ? moduleOf(item).workScope : undefined;

/**
 * One item per `(work, artwork)` per shelf, carrying that poster group's whole time on that shelf.
 *
 * Collapsing by work *and* artwork folds seasons of a show that share a poster into one card so
 * identical posters never repeat side by side, while keeping seasons that carry unique posters of
 * their own standing individually on the shelf. Collapsing per shelf rather than over the union
 * keeps a shelf's own meaning: a show whose seasons closed in two decades genuinely met the reader
 * in both, and stands on each. The representative is the biggest member, and its hours are the
 * group's sum — leaving both measures honest through `measureOf`.
 */
export const galleryWorks = (items: OmniItem[], category: GalleryCategory, today: YearMonthDay): ShelfItem[] => {
  const shelves = new Map<string, Map<unknown, Map<string, OmniItem[]>>>();
  for (const item of items) {
    shelves
      .setIfAbsent(galleryValue(item, category), new Map<unknown, Map<string, OmniItem[]>>())
      .setIfAbsent(workOf(item), new Map<string, OmniItem[]>())
      .setIfAbsent(omniArtwork(item) ?? "", [])
      .push(item);
  }

  return [...shelves.values()].flatMap((works) =>
    [...works.values()].flatMap((byPoster) => {
      const splitWork = byPoster.size > 1;
      return [...byPoster.values()].map((entries) => ({
        ...galleryTop(entries),
        hours: entries.sum("hours"),
        // The group's last date, not the representative's. The representative is the biggest
        // entry, so a show that was huge in its first season and closed quietly years later would
        // otherwise date from the season it was big in rather than from the one that ended it.
        metDate: latestOf(entries, (entry) => entry.closeDate ?? today),
        // The group's own close, not the representative's: absent while any entry is still going,
        // else the latest, so a caption or a sort reading `closeDate` reads the folded group.
        closeDate: entries.some((entry) => !entry.closeDate)
          ? undefined
          : latestOf(entries, (entry) => entry.closeDate!),
        folded: entries.some((entry) => entry.seriesNumber !== entries[0].seriesNumber),
        splitWork,
      }));
    }),
  );
};

/**
 * The shelves for a category, ordered by the sort, each keeping its members for the drill-down.
 *
 * Under `size` that is the page's own measure, so switching to Items reorders the shelves the way
 * it reorders every other ranking here; under `recent` it is the last year anything on the shelf
 * was met, which every record answers where a close date does not. A franchise shelf holding one
 * work stands like any other, a work met once being a franchise of one.
 */
export const galleryGroups = (
  items: OmniItem[],
  category: GalleryCategory,
  measure: Measure,
  sort: GallerySort,
  /** Taken as the date of anything still open: an item with no close is the one being met now. */
  today: YearMonthDay,
): Shelf[] =>
  groupByCategory(
    galleryWorks(items, category, today),
    (item) => galleryValue(item, category),
    (group) => measureOf(group, measure),
    // No picker: the shelf reorders its own members below and fronts itself with the first of
    // them, so one chosen here would be reduced over every group and then thrown away.
    undefined,
  )
    // Ordered once here rather than again at each surface: the shelf, its drill-down and the card
    // fronting it all read one array, so the strip cannot open with a different picture than the
    // one the group claims. `top` is taken from that array rather than from `groupByCategory`'s own
    // pick, because the two agree only while the strip is ordered by size.
    .map((group) => {
      const all = galleryStripOrder(group.all, sort);
      // A shelf's date is the latest `metDate` among its works, not the latest close: a close read
      // here would be each work's representative's, and a representative is the biggest entry
      // rather than the last one.
      return { ...group, all, top: all[0], metDate: latestOf(all, (item) => item.metDate) };
    })
    // Re-sorted rather than left as `groupByCategory` ordered it, so the one rule that decides the
    // shelves' order is stated here whichever sort is on.
    .toSorted(sort === "recent" ? byLatestMet : byMeasure);

/** A shelf, and when anything standing on it was last met. */
export interface Shelf extends DrilldownGroup<ShelfItem> {
  metDate: YearMonthDay;
}

/** A shelf's own order, which is the order its fronting card claims. */
export const galleryStripOrder = (items: ShelfItem[], sort: GallerySort): ShelfItem[] =>
  items.toSorted(sort === "recent" ? byLatestMet : (a, b) => b.hours - a.hours);

/** Newest first. */
const byLatestMet = <T extends { metDate: YearMonthDay }>(a: T, b: T) => byDate(b.metDate, a.metDate);

/**
 * Biggest first, subtracted rather than compared through `sortByKey`.
 *
 * That helper sends a falsy value to the front whichever way it is sorting, and both figures here
 * reach zero honestly: an unrecorded playtime is `0` hours, and a shelf measured in Hours whose
 * members are all unrecorded counts `0`. Either would otherwise lead the order it is least
 * entitled to lead — and `top` is the first of this array, so a shelf would front itself with the
 * one item that has nothing to show.
 */
const byMeasure = (a: { count: number }, b: { count: number }) => b.count - a.count;

/**
 * The biggest of a set, read in one pass rather than by sorting the whole of it to look at the
 * front. `>` keeps the first of equals, which is the order a stable sort would have left them in.
 */
const galleryTop = <T extends OmniItem>(items: T[]): T =>
  items.reduce((best, item) => (item.hours > best.hours ? item : best));
