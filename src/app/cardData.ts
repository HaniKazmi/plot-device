import { formatDate } from "../common/date";
import { shapeRatioValues } from "../common/cardArrangement";
import type { OmniItem } from "../common/medium";
import type { CardRowSizing } from "../common/Stats";
import type { ShelfItem } from "./galleryData";
import { moduleOf } from "./media";

/**
 * How a card is sized in a mixed-media list — Recently Finished, the gallery's drill-downs, a
 * franchise page's — which is the Now band's rule at strip scale: every card in a row one size, the
 * picture sized by its shape, and the words taking what it leaves.
 *
 * A grid gives every card one width and a row is then as tall as its tallest card: a banner's
 * footer stands under a picture the width of the cell, a poster's words sit beside a picture half
 * that wide, and the two come out a dozen pixels apart, the shorter carrying that much of its own
 * ground. Sizing every card the same and letting the words give way is what leaves every picture
 * whole and every row flush.
 *
 * The narrowest a card may be is a poster tall enough to read as one — 206px, a third of the
 * height a hero draws it at — beside a column wide enough for a date and a two-line title. The row
 * then shares its width between as many of those as fit (`rowCardSize`), and the picture is the
 * banner's at that width, 16:9 across it, which cannot give; the list adds the medium band over
 * it, the footer under it and the border round it, all of them its own. A poster inside that
 * height stands a little taller than the one the minimum was solved from, and its column takes
 * the rest — that column is exactly what the words absorb, whichever way the row's width falls.
 */
const POSTER_PICTURE_HEIGHT = 206;
const POSTER_TEXT_WIDTH = 140;

export const MIXED_CARD_SIZING: CardRowSizing = {
  minWidth: Math.round(POSTER_PICTURE_HEIGHT * shapeRatioValues.poster) + POSTER_TEXT_WIDTH,
  pictureHeightFor: (width) => Math.round(width / shapeRatioValues.banner),
};

const datedLabels = (item: Pick<OmniItem, "closeDate">, title: string): string[][] => [
  [item.closeDate ? formatDate(item.closeDate) : "In progress"],
  [title],
];

/**
 * The strip under a shelf card in a drill-down: the work's name when the card stands for the whole
 * work (or a folded shared-poster run), and the entry's own disambiguated title (`Show S2`) when a
 * show's seasons carry unique posters and stand individually beside one another.
 */
export const workLabels = (item: ShelfItem): string[][] =>
  datedLabels(item, item.posterEntry ? moduleOf(item).title(item.source) : item.name);

/** The strip under an individual union entry thumbnail: when it closed, over its medium-specific title. */
export const omniLabels = (item: OmniItem): string[][] => datedLabels(item, moduleOf(item).title(item.source));
