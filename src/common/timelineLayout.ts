import type { Colour } from "../utils/types";
import type { ArtworkShape } from "./cardArrangement";
import type { YearMonth, YearMonthDay } from "./date";
import { latestOf } from "./date";
import "../utils/arrayUtils";
import "../utils/mapUtils";

export interface TimelineData {
  /**
   * What tells this row from every other, which the name cannot.
   *
   * A title repeats: a replay is a second row for the same game, a remake carries its original's
   * exactly, and the same game logged on two platforms is two rows word for word. Two rows under
   * one React key are reconciled as one, so a bar and its label go missing — and adding the start
   * date does not close it, because two rows sharing a name *and* a date are exactly the pair that
   * overlaps, which is what puts them in different lanes rather than the same one.
   *
   * Required rather than optional: a row that forgot to answer would silently take the name back.
   */
  key: string;
  name: string;
  /**
   * Built lazily: the timeline positions every row it is given, and the hover card is only ever
   * mounted for the one the pointer is over. As a node, each row's card and its footer labels
   * would be constructed up front and then held for the life of the layout, because `packRows`
   * copies every row and `placeLabels` copies those copies again.
   *
   * Must return something to show. Being a thunk, it cannot be inspected before the pointer
   * arrives, so MUI's "don't open an empty tooltip" check sees a wrapper that is always present
   * — a row with no card gets a blank box on hover rather than no tooltip at all.
   */
  tooltip: () => React.ReactNode;
  colour: Colour;
  /**
   * The legend bucket this mark's colour came from (e.g. a genre, company or medium name), used
   * by the interactive colour key to highlight or isolate matching marks without conflating two
   * buckets that happen to share a hex value.
   */
  colourGroup?: string;
  start: YearMonthDay;
  end: YearMonthDay;
  /** Still going: `end` is today rather than a day it ended. */
  open?: boolean;
  /**
   * Single-day point event (e.g. a film), drawn as a dot or tinted capsule pill rather than a
   * span bar. When omitted, `Across` infers it for closed single-day entries (`start === end`).
   */
  moment?: boolean;
  /** Underlying items when two or more same-day, same-type moments were combined into one mark. */
  members?: readonly TimelineData[];
  /**
   * Packed into rows of its own beneath every other mark's, for an item running beside the rest
   * rather than among them: in the rows the rest share, it takes the row a later item would have
   * stood in and pushes that one down. Read by the packed chart alone — every other layout places
   * a mark by its dates.
   */
  beneath?: boolean;
  /**
   * The item's own artwork at a height, for a layout drawn in pictures: the domain's own card,
   * handed the press the layout gives every mark, so a picture opens what the mark's hover card
   * would. A thunk for the tooltip's reason — a year's pictures are built only while it is drawn.
   */
  picture?: (height: number, press: PicturePress) => React.ReactNode;
  /**
   * That picture's shape, which the grid pairs posters and covers by (`pairPortraits`). Absent on a
   * timeline whose pictures are all one shape.
   */
  shape?: ArtworkShape;
}

/**
 * What pressing a mark's picture does: open the mark's item as a press on its bar would, named for
 * the mark — a series' picture is its first book's cover, and the press opens the series.
 */
export interface PicturePress {
  onOpen: () => void;
  openLabel: string;
}

export interface RowNeighbour {
  previousDate?: YearMonthDay;
  previousIsMoment?: boolean;
  nextDate?: YearMonthDay;
  nextIsMoment?: boolean;
}

export interface PositionedTimelineData extends TimelineData {
  rowNumber: number;
  /** Consecutive rows occupied by a vertically stacked combined moment (omitted for single-row items). */
  rowSpan?: number;
  nextDate?: YearMonthDay;
  previousDate?: YearMonthDay;
  previousIsMoment?: boolean;
  nextIsMoment?: boolean;
  /** Per-row neighbours for multi-row marks (`length === rowSpan`). */
  rowNeighbours?: RowNeighbour[];
}

/** Whether a timeline item is a single-day moment (dot/pill) rather than a multi-day span bar. */
export const isMomentMark = (item: Pick<TimelineData, "start" | "end" | "open" | "moment">) =>
  item.moment ?? (!item.open && item.start.dayNumber === item.end.dayNumber);

/**
 * Merges single-day moments that share the same calendar day, colour/type bucket, and `beneath`
 * band into a single count-badged moment carrying its `members`.
 *
 * Non-moments and solo moments pass through untouched, preserving original input order.
 */
export const combineSameDayMoments = (items: readonly TimelineData[]): TimelineData[] => {
  const groups = new Map<string, TimelineData[]>();
  const slots: ({ kind: "item"; item: TimelineData } | { kind: "group"; groupKey: string })[] = [];

  for (const item of items) {
    if (!isMomentMark(item)) {
      slots.push({ kind: "item", item });
      continue;
    }
    const groupKey = `${item.start.dayNumber}\0${item.colour}\0${item.colourGroup ?? ""}\0${item.beneath ? 1 : 0}`;
    const existing = groups.get(groupKey);
    if (existing) {
      existing.push(item);
    } else {
      groups.set(groupKey, [item]);
      slots.push({ kind: "group", groupKey });
    }
  }

  return slots.map((slot) => {
    if (slot.kind === "item") return slot.item;
    const members = groups.get(slot.groupKey)!;
    if (members.length === 1) return members[0];
    const first = members[0];
    return {
      key: `combined:${members.map((m) => m.key).join("|")}`,
      name: members.map((m) => m.name).join(" · "),
      tooltip: first.tooltip,
      colour: first.colour,
      colourGroup: first.colourGroup,
      start: first.start,
      end: first.end,
      moment: true,
      beneath: first.beneath,
      members,
    };
  });
};

/**
 * The span from `start` to `end` as a percentage of the whole timeline grid, which is the width
 * every element is drawn at — where it is drawn is `percentAtDate` below. A negative `padding`
 * shrinks the span, which is how a bar leaves a gap before the next one.
 */
export const percentOfSpan = (start: YearMonthDay, end: YearMonthDay, totalDays: number, padding: number = 0) =>
  ((start.daysTo(end) + padding) / totalDays) * 100;

/**
 * Where a date sits on the grid: the days elapsed *before* it, as a percentage of the whole.
 *
 * This is the one convention every offset is measured in — an axis tick, a band on a strip, a bar
 * on the full chart — which is what lets a gridline for a day and a bar opening on that day land on
 * the same pixel. Measuring an offset with `percentOfSpan` instead puts it a day to the right of
 * every offset measured this way, because `daysTo` counts inclusively: that count is the width a
 * bar covering those days draws at, and one more than the distance to the first of them, the origin
 * being day one of itself with nothing elapsed before it.
 *
 * `padding` is added on top, in days, for a caller insetting a bar from its own date.
 */
export const percentAtDate = (origin: YearMonthDay, date: YearMonthDay, totalDays: number, padding: number = 0) =>
  percentOfSpan(origin, date, totalDays, padding - 1);

type TickLevel = "year" | "quarter" | "month";

export interface TimelineTick {
  /** Offset from the left edge of the grid, as a percentage of its full width. */
  percent: number;
  level: TickLevel;
  monthLabel: string;
  yearLabel: string;
  year: number;
}

/**
 * One walk of the month range, shared by the axis and by the gridlines drawn behind the bars.
 *
 * Both consume the same array so a year line and the year label beneath it cannot drift apart.
 * `start` must be the date the bars themselves are measured from, or every tick is offset by
 * however far the two origins differ.
 */
export const buildTicks = (start: YearMonth, end: YearMonth, totalDays: number): TimelineTick[] => {
  const origin = start.startOfMonth();

  return start.iterateToDate(end).map((month) => ({
    percent: percentAtDate(origin, month.startOfMonth(), totalDays),
    level: month.month === 1 ? "year" : month.month % 3 === 1 ? "quarter" : "month",
    monthLabel: month.monthString(),
    yearLabel: month.year.toString(),
    year: month.year,
  }));
};

/**
 * How much of the scale the axis can state at a given width of year without its marks running into
 * one another.
 *
 * The axis draws a tick a month, a label a quarter and a label a year, which reads at a desktop's
 * five years to a card and collides at a phone's ten, where a year is about 31px and three month
 * names and its own number are asked to share it. Each mark is drawn only where it gets its room:
 * a month tick or a quarter tick 8px from the next, a quarter's name 40px — "Jul" is about 22px at
 * the axis's 12px, beside the 5px it is set in from its tick — and a year's number 50px, which at
 * the 15px bold it is set in is about 38px wide. A year too narrow for its own number names only
 * the years a round step apart, two, five or ten.
 */
export interface AxisDensity {
  monthTicks: boolean;
  quarterTicks: boolean;
  quarterLabels: boolean;
  /** Label a year only where it is a multiple of this. */
  yearLabelEvery: number;
}

const TICK_ROOM_PX = 8;
const QUARTER_LABEL_ROOM_PX = 40;
const YEAR_LABEL_ROOM_PX = 50;
const YEAR_LABEL_STEPS = [1, 2, 5, 10] as const;

export const axisDensity = (pxPerYear: number): AxisDensity => ({
  monthTicks: pxPerYear / 12 >= TICK_ROOM_PX,
  quarterTicks: pxPerYear / 4 >= TICK_ROOM_PX,
  quarterLabels: pxPerYear / 4 >= QUARTER_LABEL_ROOM_PX,
  yearLabelEvery: YEAR_LABEL_STEPS.find((step) => step * pxPerYear >= YEAR_LABEL_ROOM_PX) ?? 10,
});

/** A year's left edge on the grid, as a percentage of its full width. */
export interface YearMarker {
  year: number;
  percent: number;
}

/**
 * Where each calendar year begins on the grid.
 *
 * The first entry is pinned to 0 because a chart rarely starts in January: the opening year owns
 * the grid from its left edge, not from the January that precedes the data. When the data does
 * start in January that tick is the same marker, so years are folded to one entry each — two
 * markers naming the same year would give the shading two bands and the nav two chips.
 */
export const yearMarkers = (ticks: readonly TimelineTick[]): YearMarker[] => {
  if (ticks.length === 0) return [];

  const starts = [
    { year: ticks[0].year, percent: 0 },
    ...ticks.filter((tick) => tick.level === "year").map((tick) => ({ year: tick.year, percent: tick.percent })),
  ];

  return starts.filter((marker, index) => index === 0 || marker.year !== starts[index - 1].year);
};

/**
 * The year occupying a given percentage of the grid — the last one to have started by then, which
 * is what makes a position anywhere inside a year read as that year rather than as the next.
 *
 * `undefined` only before the first marker, which the callers reach when there is no data at all.
 */
export const yearAtPercent = (markers: readonly YearMarker[], percent: number) =>
  markers.findLast((marker) => marker.percent <= percent)?.year;

/**
 * The span of grid the year nav is a scale over: from the first marker, pinned at 0, to the last.
 */
const markerSpan = (markers: readonly YearMarker[]) => markers.at(-1)?.percent ?? 0;

/**
 * A pixel of tolerance, so a browser landing a hair short of a marker still names it.
 *
 * `scrollLeft` is fractional and a smooth scroll settles on whatever subpixel the compositor
 * reached, so an exact `<=` against a marker's own target lights the chip before it half the time.
 */
const SCROLL_TOLERANCE_PX = 1;

/**
 * The two directions of the year nav's mapping between a scroll offset and a position on the grid.
 *
 * The chart is several screens wide, so `scrollLeft` only ever reaches `scrollWidth - clientWidth`
 * — at four screens, three quarters of the grid. Reading a marker's own percentage as a scroll
 * fraction therefore leaves the last screen of the years unreachable: every chip in it clamps to
 * the same edge, and the highlight saturates on whichever year that edge lands in.
 *
 * The whole marker span is mapped linearly onto the reachable range instead, which makes the rail
 * a position indicator over that range rather than a set of anchors. The first chip still lands
 * its year line exactly on the left edge and the last still reaches the end of the chart; the
 * years between land progressively further into the viewport, so a lit chip names a year on
 * screen rather than the one at the left edge. That is the price of every chip being reachable
 * and of the mapping being a bijection — clicking a chip lights that chip, and dragging the chart
 * moves the highlight through every year in turn.
 */
export const percentAtScroll = (markers: readonly YearMarker[], scrollLeft: number, maxScroll: number) => {
  const span = markerSpan(markers);
  // The whole chart fits, so there is no position to read: the reader can see the latest year,
  // which is the end the chart opens at.
  if (maxScroll <= 0) return span;
  return Math.min(span, ((scrollLeft + SCROLL_TOLERANCE_PX) / maxScroll) * span);
};

/** The inverse: where to scroll so that `percent` of the grid is the position being read. */
export const scrollAtPercent = (markers: readonly YearMarker[], percent: number, maxScroll: number) => {
  const span = markerSpan(markers);
  if (span <= 0 || maxScroll <= 0) return 0;
  return (percent / span) * maxScroll;
};

/**
 * Where a reader is on a sideways scroller, in terms that survive the grid being redrawn at another
 * width: the share of the grid at the middle of the card, and whether they are at the latest end.
 */
export interface ScrollPlace {
  middle: number;
  atEnd: boolean;
}

export const scrollPlace = (scrollLeft: number, clientWidth: number, scrollWidth: number): ScrollPlace => ({
  middle: scrollWidth > 0 ? (scrollLeft + clientWidth / 2) / scrollWidth : 1,
  atEnd: scrollLeft >= scrollWidth - clientWidth - SCROLL_TOLERANCE_PX,
});

/**
 * Where to scroll once the grid has been redrawn at another width, so the reader is still looking
 * at the dates they were.
 *
 * The date at the middle of the card stays at its middle, which is what a change of scale is read
 * around. A reader at the latest end stays at the latest end, since that is where the chart opens
 * and what a reader there is following: kept by its middle instead, a scale drawn tighter slides
 * the newest months off the right edge.
 */
export const keptScrollLeft = (place: ScrollPlace, clientWidth: number, scrollWidth: number) => {
  const max = Math.max(0, scrollWidth - clientWidth);
  if (place.atEnd) return max;
  return Math.min(max, Math.max(0, place.middle * scrollWidth - clientWidth / 2));
};

/**
 * The calendar years whose columns overlap the currently visible portion of a sideways-scrolling
 * grid, so the year rail can show the whole visible window rather than a single active chip.
 *
 * A small inset (`2%` of the viewport width) ignores a hairline sliver of an adjacent year peeking
 * in at either edge of the card. Falls back to an exact overlap check if the viewport is narrower
 * than twice that inset.
 */
export const visibleYears = (
  markers: readonly YearMarker[],
  scrollLeft: number,
  clientWidth: number,
  scrollWidth: number,
): number[] => {
  if (markers.length === 0) return [];
  if (scrollWidth <= 0 || clientWidth <= 0 || clientWidth >= scrollWidth) return markers.map((m) => m.year);

  const left = (scrollLeft / scrollWidth) * 100;
  const right = ((scrollLeft + clientWidth) / scrollWidth) * 100;
  const margin = (right - left) * 0.02;

  const overlap = (inset: number) =>
    markers
      .filter((marker, index) => {
        const end = markers[index + 1]?.percent ?? 100;
        return end > left + inset && marker.percent < right - inset;
      })
      .map((marker) => marker.year);

  const years = overlap(margin);
  return years.length > 0 ? years : overlap(0);
};

/**
 * The first row index occupied by `beneath` items when both normal and `beneath` rows are present,
 * so the chart can draw a divider between the two bands. `undefined` when all items belong to one
 * band.
 */
export const beneathRowOf = (rows: readonly PositionedTimelineData[]): number | undefined => {
  let hasAbove = false;
  let firstBeneath = Infinity;
  for (const row of rows) {
    if (row.beneath) {
      if (row.rowNumber < firstBeneath) firstBeneath = row.rowNumber;
    } else {
      hasAbove = true;
    }
  }
  return hasAbove && firstBeneath < Infinity ? firstBeneath : undefined;
};

/**
 * How far a jump has to travel before the animation stops being worth anything, as a multiple of
 * the viewport it crosses.
 */
const FAR_JUMP_VIEWPORTS = 1.5;

/**
 * How a jump of `distance` across a `viewport` should move: animated, or straight there.
 *
 * A smooth scroll runs longer the further it travels, and both surfaces this serves are several
 * viewports long — a chart several screens wide, a wall a thousand cards deep. Past a viewport and a half the
 * content in between passes too fast to follow, so the animation is only a wait, and the rail's own
 * highlight is what orients the reader either way. Short hops keep it, because over that distance
 * the movement is what says the view scrolled rather than changed.
 *
 * `distance` is signed, so a caller hands over the delta it already has.
 */
export const scrollBehaviourFor = (distance: number, viewport: number): ScrollBehavior =>
  Math.abs(distance) > viewport * FAR_JUMP_VIEWPORTS ? "auto" : "smooth";

/**
 * Greedy interval packing: each item goes in the first row whose last item has already ended, so
 * rows stay dense without any two items in one row overlapping.
 *
 * Taking the emptiest fitting row rather than the first would hand every label a wider gap to be
 * written in, and costs no height — but it spreads events evenly down the chart instead of
 * settling them towards the top, and the even scatter reads worse than the clipped labels it
 * buys. Density is the shape of this chart; leave it alone.
 *
 * A row is free from the day its last item ends rather than from the day after: an end date is
 * the day that item finished, and the next may start the same day. Splitting a handoff across
 * rows would say both were going at once.
 *
 * `items` must already be in start order, shortest first where two share a start — a row's last
 * item is then also its latest-ending, which is what lets one date per row stand for the whole of
 * it. Returns a row index per item, in the order given.
 */
const assignRanges = (ranges: readonly { start: number; end: number; span?: number }[]) => {
  /** The day each row's last item ends, from which the row is free again. */
  const rowEnds: number[] = [];

  return ranges.map(({ start, end, span }) => {
    const height = span ?? 1;
    let row = rowEnds.length;
    for (let i = 0; i <= rowEnds.length; i++) {
      let fits = true;
      for (let j = 0; j < height; j++) {
        if ((rowEnds[i + j] ?? -Infinity) > start) {
          fits = false;
          break;
        }
      }
      if (fits) {
        row = i;
        break;
      }
    }
    for (let j = 0; j < height; j++) {
      rowEnds[row + j] = end;
    }
    return row;
  });
};

export const assignRows = <T extends { start: YearMonthDay; end: YearMonthDay }>(items: readonly T[]) =>
  assignRanges(items.map((item) => ({ start: item.start.dayNumber, end: item.end.dayNumber })));

/**
 * Whether two spans run at once, by `assignRows`' own rule: a span is over on the day it ends, so
 * one begun that day follows it rather than running beside it. Anything deciding whether an item
 * would need a row of its own asks this, so it and the packing cannot disagree.
 */
export const overlaps = (
  a: { start: YearMonthDay; end: YearMonthDay },
  b: { start: YearMonthDay; end: YearMonthDay },
) => a.start.dayNumber < b.end.dayNumber && b.start.dayNumber < a.end.dayNumber;

/**
 * The items, less each one `apart` answers for that overlaps any other — another such item
 * included — so it is kept wherever it runs alone.
 *
 * For a layout with one lane to a row: an item running beside the rest opens a second lane for as
 * long as it runs, halving every band in the row, where alone it stands in the lane like any other.
 */
export const dropOverlapping = <T extends { start: YearMonthDay; end: YearMonthDay }>(
  items: readonly T[],
  apart: (item: T) => boolean,
): T[] => {
  const n = items.length;
  if (n <= 1) return [...items];

  const isApart = items.map(apart);
  if (!isApart.some(Boolean)) return [...items];

  // Sweep in O(N log N) when all intervals are ordered (`start <= end`); fall back only if an
  // inverted span was passed directly.
  for (let i = 0; i < n; i++) {
    if (items[i].start.dayNumber > items[i].end.dayNumber) {
      return items.filter(
        (item, index) => !isApart[index] || !items.some((other) => other !== item && overlaps(item, other)),
      );
    }
  }

  const order = Array.from({ length: n }, (_, i) => i).sort(
    (a, b) => items[a].start.dayNumber - items[b].start.dayNumber,
  );
  const dropped = new Uint8Array(n);
  let maxEndBefore = -Infinity;
  let i = 0;

  while (i < n) {
    const start = items[order[i]].start.dayNumber;
    let groupEnd = i + 1;
    while (groupEnd < n && items[order[groupEnd]].start.dayNumber === start) groupEnd++;

    const nextStart = groupEnd < n ? items[order[groupEnd]].start.dayNumber : Infinity;
    let nonZeroInGroup = 0;
    let groupMaxEnd = -Infinity;
    for (let k = i; k < groupEnd; k++) {
      const end = items[order[k]].end.dayNumber;
      if (end > start) nonZeroInGroup++;
      if (end > groupMaxEnd) groupMaxEnd = end;
    }

    for (let k = i; k < groupEnd; k++) {
      const idx = order[k];
      if (!isApart[idx]) continue;
      const end = items[idx].end.dayNumber;
      if (maxEndBefore > start || (end > start && nonZeroInGroup >= 2) || nextStart < end) {
        dropped[idx] = 1;
      }
    }

    if (groupMaxEnd > maxEndBefore) maxEndBefore = groupMaxEnd;
    i = groupEnd;
  }

  return items.filter((_, idx) => dropped[idx] === 0);
};

/**
 * Start order, and the shorter item first where two start on the same day.
 *
 * A row is free again from the day its last item ends, so an item begun and finished in one day
 * hands the row straight on to something else begun that day — but only if it is placed first.
 * Left to the order the source happens to be in, a longer item takes the row, holds it past that
 * day, and the single-day one is pushed to a row of its own: three books out of 450 open a second
 * row on the Books timeline that way, and six open a second lane in two years of the stacked one,
 * each read in a day alongside a longer read begun the same morning. Every packing through
 * `assignRows` orders by it — the packed chart's rows and every strip's lanes — so the two cannot
 * disagree about whether a day's reads overlap.
 *
 * Earliest-ending first is also what the greedy packing wants generally — it frees each row as
 * soon as it can — so this can only lower the row count, never raise it.
 */
export const byStartThenShortest = (
  a: { start: YearMonthDay; end: YearMonthDay },
  b: { start: YearMonthDay; end: YearMonthDay },
) => a.start.dayNumber - b.start.dayNumber || a.end.dayNumber - b.end.dayNumber;

/**
 * The packed rows, plus the highest row index used (-1 when there is no data). Links each item to
 * its row neighbours on the way through, which is what the label step measures its gaps against.
 *
 * An item marked `beneath` is packed against the others so marked alone, in rows numbered on from
 * the last the rest take. When `momentPadDays > 0`, single-day moments reserve that many days on
 * either side of their date so their circular pill markers never overlap adjacent bars or dots.
 */
export const packRows = (timelineData: TimelineData[], momentPadDays = 0) => {
  // A start after its own end has nothing to draw: an open item runs to today, so a start typed
  // ahead of today is that shape, and `daysTo` throws on it once the bar is measured. Left off
  // here rather than by each caller, so a new timeline cannot forget the rule.
  const entries = timelineData
    .filter((row) => row.start.lte(row.end))
    .map((row) => {
      const moment = isMomentMark(row);
      const pad = moment && momentPadDays > 0 ? momentPadDays : 0;
      const rowSpan = moment && row.members && row.members.length > 1 ? row.members.length : 1;
      return { row, moment, rowSpan, effStart: row.start.dayNumber - pad, effEnd: row.end.dayNumber + pad };
    })
    .toSorted(
      (a, b) =>
        a.effStart - b.effStart ||
        a.effEnd - b.effEnd ||
        b.rowSpan - a.rowSpan ||
        a.row.start.dayNumber - b.row.start.dayNumber ||
        a.row.end.dayNumber - b.row.end.dayNumber,
    );

  const aboveEntries = entries.filter((entry) => !entry.row.beneath);
  const beneathEntries = entries.filter((entry) => entry.row.beneath);
  const aboveRows = assignRanges(
    aboveEntries.map((entry) => ({ start: entry.effStart, end: entry.effEnd, span: entry.rowSpan })),
  );
  const beneathRows = assignRanges(
    beneathEntries.map((entry) => ({ start: entry.effStart, end: entry.effEnd, span: entry.rowSpan })),
  );
  const firstBeneath =
    aboveRows.reduce((last, row, idx) => Math.max(last, row + aboveEntries[idx].rowSpan - 1), -1) + 1;
  // Each half's rows are in the sorted order the whole list is in, so walking that list takes the
  // next of whichever half the item belongs to.
  let above = 0;
  let beneath = 0;
  const rows = entries.map((entry) => (entry.row.beneath ? firstBeneath + beneathRows[beneath++] : aboveRows[above++]));

  // The last event placed in each row.
  const lastInRow: { data: PositionedTimelineData; moment: boolean }[] = [];

  const positionedRows = entries.map(({ row, moment, rowSpan }, index) => {
    const targetRow = rows[index];
    const rowNeighbours: RowNeighbour[] | undefined =
      rowSpan > 1 ? Array.from({ length: rowSpan }, () => ({})) : undefined;
    const newRow: PositionedTimelineData =
      rowSpan > 1 ? { ...row, rowNumber: targetRow, rowSpan, rowNeighbours } : { ...row, rowNumber: targetRow };

    // Link neighbouring events on every row this mark occupies so the label step measures exact
    // clearance on both sides of single-row bars and multi-row stacked moment pills.
    for (let j = 0; j < rowSpan; j++) {
      const rowIdx = targetRow + j;
      const last = lastInRow[rowIdx];
      if (last) {
        if (last.data.rowNeighbours) {
          const prevSlot = last.data.rowNeighbours[rowIdx - last.data.rowNumber];
          prevSlot.nextDate = newRow.start;
          prevSlot.nextIsMoment = moment;
          if (!last.data.nextDate || newRow.start.dayNumber < last.data.nextDate.dayNumber) {
            last.data.nextDate = newRow.start;
            last.data.nextIsMoment = moment;
          }
        } else {
          last.data.nextDate = newRow.start;
          last.data.nextIsMoment = moment;
        }

        if (rowNeighbours) {
          rowNeighbours[j].previousDate = last.data.end;
          rowNeighbours[j].previousIsMoment = last.moment;
          if (!newRow.previousDate || last.data.end.dayNumber > newRow.previousDate.dayNumber) {
            newRow.previousDate = last.data.end;
            newRow.previousIsMoment = last.moment;
          }
        } else {
          newRow.previousDate = last.data.end;
          newRow.previousIsMoment = last.moment;
        }
      }
      lastInRow[rowIdx] = { data: newRow, moment };
    }
    return newRow;
  });

  return [positionedRows, lastInRow.length - 1] as const;
};

/**
 * The last day any item runs to, which is where the grid has to end.
 *
 * Not the end of the last item in start order, though `packRows` hands its rows back in exactly
 * that order: the two agree *within* a row, because a row only accepts an item starting after the
 * previous one ended, and nowhere else. An item still in progress is given today as its end, so
 * whenever anything shorter started after it the last row in start order ends first — and a grid
 * measured to there is short by the difference, clipping the longer bar at its right edge and
 * stopping the axis a month before the data.
 *
 * Reduced rather than `Math.max`ed: `PlainDate.valueOf` answers a string, so the numeric form
 * would take the maximum of a list of `NaN`.
 */
export const latestEnd = (items: readonly { end: YearMonthDay }[]): YearMonthDay | undefined =>
  items.length ? latestOf(items, (item) => item.end) : undefined;

export type Placement = "center" | "right" | "left" | "span";
export type MomentPlacement = "left" | "right" | "dot";

export interface SteppedPillSpan {
  left: number;
  right: number;
}

export interface SnappablePillRow extends SteppedPillSpan {
  minLeft: number;
  maxRight: number;
  isDot: boolean;
}

const roundCoord = (n: number) => Math.round(n * 100) / 100;

/**
 * Aligns tiny horizontal steps (`< threshold` px) between adjacent expanded rows of a multi-row
 * moment pill when the narrower row has room to stretch without crossing its neighbour guard.
 */
export const snapSteppedRows = <T extends SnappablePillRow>(rows: readonly T[], threshold = 12): T[] => {
  const result = rows.map((row) => ({ ...row }));
  for (let i = 0; i < result.length - 1; i++) {
    const a = result[i];
    const b = result[i + 1];
    if (a.isDot || b.isDot) continue;

    const rightDiff = b.right - a.right;
    if (rightDiff > 0 && rightDiff < threshold && b.right <= a.maxRight) {
      a.right = b.right;
    } else if (rightDiff < 0 && -rightDiff < threshold && a.right <= b.maxRight) {
      b.right = a.right;
    }

    const leftDiff = a.left - b.left;
    if (leftDiff > 0 && leftDiff < threshold && b.left >= a.minLeft) {
      a.left = b.left;
    } else if (leftDiff < 0 && -leftDiff < threshold && a.left >= b.minLeft) {
      b.left = a.left;
    }
  }
  return result;
};

/**
 * Builds one closed SVG `<path>` for a vertical stack of horizontal pill bands sharing a vertical
 * spine (a combined same-day moment whose rows each size to fit their own title and clearance).
 *
 * Traces the outer rectilinear contour clockwise and rounds every 90-degree corner with circular
 * arcs (`outerRadius` on convex caps, `innerRadius` on concave step fillets), scaling any corner
 * pair proportionally if an edge is shorter than `rA + rB` so arcs can never overlap or kink.
 */
export const buildSteppedPillPath = (
  rows: readonly SteppedPillSpan[],
  rowHeight: number,
  barHeight: number,
  innerRadius = 6,
): string => {
  const count = rows.length;
  if (count === 0) return "";

  const rowPadding = rowHeight - barHeight;
  const strokeInset = 0.5;
  const outerRadius = (barHeight - strokeInset * 2) / 2;

  const ys: number[] = [strokeInset];
  for (let i = 1; i < count; i++) {
    ys.push(i * rowHeight - rowPadding / 2);
  }
  ys.push(count * rowHeight - rowPadding - strokeInset);

  const spans = rows.map((row) => ({ left: row.left, right: row.right }));
  for (let i = 1; i < count; i++) {
    if (Math.abs(spans[i].right - spans[i - 1].right) < 0.5) spans[i].right = spans[i - 1].right;
    if (Math.abs(spans[i].left - spans[i - 1].left) < 0.5) spans[i].left = spans[i - 1].left;
  }

  const pts: { x: number; y: number }[] = [
    { x: spans[0].left, y: ys[0] },
    { x: spans[0].right, y: ys[0] },
  ];
  for (let i = 0; i < count - 1; i++) {
    if (spans[i + 1].right !== spans[i].right) {
      pts.push({ x: spans[i].right, y: ys[i + 1] });
      pts.push({ x: spans[i + 1].right, y: ys[i + 1] });
    }
  }
  pts.push({ x: spans[count - 1].right, y: ys[count] });
  pts.push({ x: spans[count - 1].left, y: ys[count] });
  for (let i = count - 1; i > 0; i--) {
    if (spans[i - 1].left !== spans[i].left) {
      pts.push({ x: spans[i].left, y: ys[i] });
      pts.push({ x: spans[i - 1].left, y: ys[i] });
    }
  }

  const n = pts.length;
  const edges = pts.map((p, i) => {
    const next = pts[(i + 1) % n];
    const dx = next.x - p.x;
    const dy = next.y - p.y;
    const len = Math.hypot(dx, dy);
    return { dx: len > 0 ? dx / len : 0, dy: len > 0 ? dy / len : 0, len };
  });

  const corners = pts.map((_, i) => {
    const eIn = edges[(i - 1 + n) % n];
    const eOut = edges[i];
    const cross = eIn.dx * eOut.dy - eIn.dy * eOut.dx;
    const convex = cross > 0;
    const ideal = convex ? outerRadius : innerRadius;
    return { convex, ideal, radius: ideal };
  });

  for (let i = 0; i < n; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % n];
    const total = a.ideal + b.ideal;
    if (total > edges[i].len && total > 0) {
      const ratio = edges[i].len / total;
      a.radius = Math.min(a.radius, a.ideal * ratio);
      b.radius = Math.min(b.radius, b.ideal * ratio);
    }
  }

  const parts: string[] = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const eIn = edges[(i - 1 + n) % n];
    const eOut = edges[i];
    const { convex, radius } = corners[i];
    const startX = roundCoord(p.x - eIn.dx * radius);
    const startY = roundCoord(p.y - eIn.dy * radius);
    const endX = roundCoord(p.x + eOut.dx * radius);
    const endY = roundCoord(p.y + eOut.dy * radius);
    const r = roundCoord(radius);

    parts.push(i === 0 ? `M ${startX} ${startY}` : `L ${startX} ${startY}`);
    if (r > 0) {
      parts.push(`A ${r} ${r} 0 0 ${convex ? 1 : 0} ${endX} ${endY}`);
    }
  }
  parts.push("Z");
  return parts.join(" ");
};

/**
 * Where a single-day moment's tinted capsule pill sits relative to its date anchor.
 *
 * 1. Fits the full pill without truncation if either gap holds it (preferring left, honouring `rightUsed`).
 * 2. Otherwise fits a truncated pill (`widthPx` clamped to the larger usable gap) whenever that gap is
 *    at least `minPillWidth` wide — enough for a readable title prefix + ellipsis.
 * 3. Only falls back to a bare circular dot-in-pill (`"dot"`) when neither gap holds `minPillWidth`.
 */
export const decideMomentPlacement = ({
  pillWidth,
  minPillWidth,
  capWidth,
  leftWidth,
  rightWidth,
  rightUsed,
}: {
  pillWidth: number;
  minPillWidth: number;
  capWidth: number;
  leftWidth: number;
  rightWidth: number;
  rightUsed: boolean;
}): { placement: MomentPlacement; widthPx: number; rightUsed: boolean } => {
  const leftRoom = Math.floor(leftWidth + Math.min(capWidth, rightWidth));
  const rightRoom = Math.floor(rightWidth + Math.min(capWidth, leftWidth));

  if (!rightUsed && pillWidth <= leftRoom) {
    return { placement: "left", widthPx: pillWidth, rightUsed: false };
  }
  if (pillWidth <= rightRoom) {
    return { placement: "right", widthPx: pillWidth, rightUsed: true };
  }

  const usableLeft = rightUsed ? 0 : leftRoom;
  if (usableLeft >= minPillWidth && usableLeft >= rightRoom) {
    return { placement: "left", widthPx: usableLeft, rightUsed: false };
  }
  if (rightRoom >= minPillWidth) {
    return { placement: "right", widthPx: rightRoom, rightUsed: true };
  }

  return { placement: "dot", widthPx: 0, rightUsed };
};

export interface MultiMomentRowInput {
  pillWidth: number;
  leftWidth: number;
  rightWidth: number;
  rightUsed: boolean;
}

export interface MultiMomentRowDecision {
  placement: MomentPlacement;
  widthPx: number;
  rightUsed: boolean;
}

/**
 * Places every row of a multi-row combined moment pill onto a single shared side (`"left"` or
 * `"right"`, with individual crowded rows still allowed to collapse to `"dot"`), so titles never
 * alternate sides within one pill.
 *
 * Scores both sides by full titles fitted, then total titles shown (including truncated pills
 * `>= minPillWidth`), then total visible width — preferring `"left"` on ties to match
 * `decideMomentPlacement`.
 */
export const decideMultiMomentPlacement = (
  rows: readonly MultiMomentRowInput[],
  minPillWidth: number,
  capWidth: number,
): MultiMomentRowDecision[] => {
  const evaluate = (side: "left" | "right") => {
    let fullFits = 0;
    let shown = 0;
    let totalWidth = 0;
    const decisions: MultiMomentRowDecision[] = rows.map((row) => {
      const room =
        side === "left"
          ? row.rightUsed
            ? 0
            : Math.floor(row.leftWidth + Math.min(capWidth, row.rightWidth))
          : Math.floor(row.rightWidth + Math.min(capWidth, row.leftWidth));

      if (row.pillWidth <= room) {
        fullFits++;
        shown++;
        totalWidth += row.pillWidth;
        return { placement: side, widthPx: row.pillWidth, rightUsed: side === "right" };
      }
      if (room >= minPillWidth) {
        shown++;
        totalWidth += room;
        return { placement: side, widthPx: room, rightUsed: side === "right" };
      }
      return { placement: "dot", widthPx: 0, rightUsed: row.rightUsed };
    });
    return { fullFits, shown, totalWidth, decisions };
  };

  const left = evaluate("left");
  const right = evaluate("right");
  const pickRight =
    right.fullFits > left.fullFits ||
    (right.fullFits === left.fullFits &&
      (right.shown > left.shown || (right.shown === left.shown && right.totalWidth > left.totalWidth)));
  return pickRight ? right.decisions : left.decisions;
};

/**
 * Where a label sits relative to its bar. A label that fits inside the bar is centred;
 * otherwise it spills into whichever gap can hold it, preferring the left so that a run of
 * labels does not chase the bars rightwards.
 *
 * A label too long for either gap on its own can still be whole if it starts on its bar and
 * runs off the end into the gap, using both. That is `span`, and it is the last resort before
 * clipping: it only applies when the two together hold the entire label, because it claims the
 * gap from the next event, and a claim that still ends in an ellipsis is one the neighbour
 * should have had. Spanning text crosses from the bar's colour onto the card, so it is the one
 * placement that cannot take its contrast from either.
 *
 * `rightUsed` says whether an earlier event in the same row has already claimed the gap to
 * its right, which is the gap to this event's left.
 */
export const decidePlacement = ({
  textWidth,
  rectWidth,
  leftWidth,
  rightWidth,
  rightUsed,
}: {
  textWidth: number;
  rectWidth: number;
  leftWidth: number;
  rightWidth: number;
  rightUsed: boolean;
}): { placement: Placement; rightUsed: boolean } => {
  if (textWidth <= rectWidth) return { placement: "center", rightUsed: false };
  if (!rightUsed && textWidth < leftWidth) return { placement: "left", rightUsed: false };
  if (textWidth < rightWidth) return { placement: "right", rightUsed: true };
  if (!rightUsed && textWidth < rectWidth + rightWidth) return { placement: "span", rightUsed: true };
  // Nothing fits, so the label stays centred and overflows its bar rather than disappearing.
  return { placement: "center", rightUsed };
};

/** Where a band's name stands, in pixels of the track it is drawn on. */
export interface BandLabel {
  text: string;
  placement: Placement;
  /** The band's own width, as drawn. */
  barPx: number;
  /** A spanning name's run: the band and the gap after it, which it has claimed. */
  roomPx: number;
}

/**
 * Where each named band of one lane puts its name, by the packed chart's own rule (`decidePlacement`)
 * over the gaps between the bands: on the band where the name fits, else in the gap to its left, to
 * its right, or starting on the band and running on into the gap — and centred on the band, cut short,
 * where nothing holds it, as the packed chart leaves it rather than dropping the name.
 *
 * The gaps are the lane's own: from where the band before ended, or the track's start, to where the
 * band after begins, or the track's end. `rightUsed` carries along the lane as it does along a
 * packed row, a name spilling right having taken the gap the next band would spill left into.
 * `measure` answers a name's box, its glyphs and padding, in the pixels `widthPx` is in.
 */
export const placeBandLabels = (
  bands: readonly { key: string; startPercent: number; widthPercent: number; label?: string }[],
  widthPx: number,
  measure: (text: string) => number,
): Map<string, BandLabel> => {
  const placed = new Map<string, BandLabel>();
  const ordered = bands.toSorted((a, b) => a.startPercent - b.startPercent);
  let rightUsed = false;
  ordered.forEach((band, index) => {
    const x0 = (band.startPercent / 100) * widthPx;
    const barPx = (band.widthPercent / 100) * widthPx;
    const before = ordered[index - 1];
    const after = ordered[index + 1];
    const leftWidth = x0 - (before ? ((before.startPercent + before.widthPercent) / 100) * widthPx : 0);
    const rightWidth = (after ? (after.startPercent / 100) * widthPx : widthPx) - x0 - barPx;
    if (!band.label) {
      rightUsed = false;
      return;
    }
    const decision = decidePlacement({
      textWidth: measure(band.label),
      rectWidth: barPx,
      leftWidth,
      rightWidth,
      rightUsed,
    });
    rightUsed = decision.rightUsed;
    placed.set(band.key, { text: band.label, placement: decision.placement, barPx, roomPx: barPx + rightWidth });
  });
  return placed;
};

/** A group of items drawn as one span: from the first start among them to the last end. */
interface GroupSpan<T> {
  key: string;
  members: T[];
  start: YearMonthDay;
  end: YearMonthDay;
}

/**
 * Items gathered into one span per group, for a timeline drawing a series or a franchise as one bar.
 *
 * An item with no group stands as a span of its own under its own key, which is what a standalone
 * work is on such a chart. The members keep the order they were handed, so a caller naming the
 * span's lead or latest entry reads it off the one list. Open items arrive with today as their end,
 * so a series still running reaches today.
 */
export const groupSpans = <T extends { start: YearMonthDay; end: YearMonthDay }>(
  items: readonly T[],
  groupOf: (item: T) => string | undefined,
  keyOf: (item: T) => string,
): GroupSpan<T>[] => {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = groupOf(item);
    groups.setIfAbsent(group === undefined ? `item:${keyOf(item)}` : `group:${group}`, []).push(item);
  }
  return [...groups].map(([key, members]) => ({
    key,
    members,
    start: members.reduce((first, item) => (item.start < first ? item.start : first), members[0].start),
    end: latestOf(members, (item) => item.end),
  }));
};

/**
 * One mark per group, built from the marks its members draw as on their own, for a timeline drawing
 * a franchise as one bar: from the first start among them to the last end, named for the group
 * where it holds more than one member, coloured by the member that opened it and opening the card
 * and picture of the one met last. A member naming no group — `groupOf` blank — stays its own mark.
 * Each mark comes back with the member whose colour it wears, which is what a colour key names.
 *
 * `frontOf` is the picture a member draws when it fronts a group of several, where that differs
 * from its own: a season with a poster of its own fronts its show's line with the show's.
 */
export const groupMarks = <T>(
  items: readonly T[],
  markOf: (item: T) => TimelineData,
  groupOf: (item: T) => string,
  frontOf?: (item: T) => TimelineData["picture"],
): { mark: TimelineData; lead: T }[] =>
  groupSpans(
    items
      .map((item) => {
        const mark = markOf(item);
        return { item, mark, start: mark.start, end: mark.end };
      })
      .sortByKey("start", true),
    ({ item }) => groupOf(item).trim() || undefined,
    ({ mark }) => mark.key,
  ).map(({ key, members, start, end }) => {
    const lead = members[0];
    const latest = members.at(-1)!;
    return {
      lead: lead.item,
      mark: {
        key,
        name: members.length > 1 ? groupOf(lead.item) : lead.mark.name,
        tooltip: latest.mark.tooltip,
        colour: lead.mark.colour,
        colourGroup: lead.mark.colourGroup,
        start,
        end,
        open: members.some(({ mark }) => mark.open),
        picture: members.length > 1 && frontOf ? frontOf(latest.item) : latest.mark.picture,
        shape: latest.mark.shape,
      },
    };
  });
