import type { ReactNode } from "react";
import { seriesIdentifier } from "../common/cardHierarchy";
import type { YearMonthDay } from "../common/date";
import { groupMarks, type PicturePress, type TimelineData } from "../common/timelineLayout";
import type { Colour } from "../utils/types";
import { omniTitle } from "./adapter";
import type { OmniItem } from "../common/medium";
import { mediumToShape, moduleOf, omniWork } from "../app/media";

/** How one mark of the union is drawn: its colour, its hover card and its picture. */
interface MarkDrawing {
  colourOf: (item: OmniItem) => Colour;
  groupOf?: (item: OmniItem) => string | undefined;
  hoverCard: (item: OmniItem) => () => ReactNode;
  picture: (item: OmniItem) => (height: number, press: PicturePress) => ReactNode;
}

/**
 * One item of the union as a mark of the timeline.
 *
 * The span is the one the item's own module answers (`span`), which its card's franchise strip
 * places it by too, so the two cannot disagree about when an entry ran: a film is a point, a season
 * or a book its logged dates, a game in play runs to today, and an entry with no close is still
 * going.
 */
const omniMark = (item: OmniItem, today: YearMonthDay, drawing: MarkDrawing): TimelineData => {
  const { start, end } = moduleOf(item).span(item.source, today);
  return {
    // The union's key already tells a replay from its first run and a season from its show.
    key: `${item.medium}-${item.key}`,
    name: omniTitle(item),
    tooltip: drawing.hoverCard(item),
    colour: drawing.colourOf(item),
    colourGroup: drawing.groupOf?.(item),
    start,
    end,
    open: !item.closeDate,
    picture: drawing.picture(item),
    shape: mediumToShape(item.medium),
  };
};

/** Every item of the union as one mark, the reading the four tabs' own timelines give one medium at a time. */
export const omniTimeline = (items: OmniItem[], today: YearMonthDay, drawing: MarkDrawing): TimelineData[] =>
  items.map((item) => omniMark(item, today, drawing));

/**
 * Every franchise of the union as one span, across whichever media it was met in (`groupMarks`).
 *
 * Grouped on the raw franchise column, as the Omnibus's franchise figure is, so a work naming itself is a franchise
 * of its own entries — a show's seasons one span — and a series met in two media is one span across
 * both.
 */
export const omniFranchiseTimeline = (items: OmniItem[], today: YearMonthDay, drawing: MarkDrawing): TimelineData[] =>
  groupMarks(
    items,
    (item) => omniMark(item, today, drawing),
    (item) => item.franchise,
    (item) => drawing.picture(omniWork(item)),
  ).map(({ mark }) => mark);

/**
 * The line an item stands on inside its franchise: its own medium's series, a season's being its
 * show. Keyed by medium as well as name, since a series never joins across media however it is
 * called. A standalone answers `""`, which `groupMarks` leaves a mark of its own.
 */
export const lineOf = (item: OmniItem): string => (item.series ? seriesIdentifier(item.medium, item.series) : "");

/** Every series of a set of items as one span, and every standalone work as its own mark. */
export const omniSeriesTimeline = (items: OmniItem[], today: YearMonthDay, drawing: MarkDrawing): TimelineData[] =>
  groupMarks(
    items,
    (item) => omniMark(item, today, drawing),
    lineOf,
    (item) => drawing.picture(omniWork(item)),
  ).map(({ mark }) => mark);
