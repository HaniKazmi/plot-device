import { Box, ButtonBase, Stack, Typography, useTheme, type Theme } from "@mui/material";
import { useEffect, useId, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { CURRENT_PLAINDATE, shortYear, type YearMonthDay, type YearNumber } from "./date";
import type {} from "@mui/material/themeCssVarsAugmentation";
import { ChipRail } from "./ChipRail";
import { HOVER_CARD_ENTER_DELAY, HoverCardOverlay, type OverlayAnchor } from "./HoverCardTooltip";
import { useCoarsePointer } from "./useCoarsePointer";
import { useDialogMount } from "./useDialogMount";
import { LazyTooltip } from "./LazyTooltip";
import { ScrollFade } from "./ScrollFade";
import { CHART_MAX_HEIGHT, CONTAIN_SIDEWAYS_SCROLL, scrollbarSx } from "./scrollbarSx";
import { useOpenAtLatest } from "./useOpenAtLatest";
import { useKeepPlace } from "./useKeepPlace";
import { useScrollEdges } from "./useScrollEdges";
import { useElementWidth } from "./useElementReading";
import { measureLabel } from "./labelWidth";
import { focusRingSx, NUMERIC_LABEL_SX, primaryWash } from "./typography";
import {
  axisDensity,
  beneathRowOf,
  buildSteppedPillPath,
  buildTicks,
  combineSameDayMoments,
  decideMultiMomentPlacement,
  decidePlacement,
  isMomentMark,
  latestEnd,
  packRows,
  percentAtDate,
  percentAtScroll,
  percentOfSpan,
  scrollAtPercent,
  scrollBehaviourFor,
  snapSteppedRows,
  visibleYears,
  yearAtPercent,
  yearMarkers,
  type AxisDensity,
  type MomentPlacement,
  type Placement,
  type PositionedTimelineData,
  type TimelineData,
  type TimelineTick,
  type YearMarker,
} from "./timelineLayout";

export type { TimelineData };

// ============================================================================
// Constants
// ============================================================================
const AXIS_HEIGHT = 36;
/**
 * Row pitch and padding keep the chart dense enough to read in one glance while giving each bar's
 * 12px label 4px of breathing room above and below inside its 20px height.
 */
const ROW_HEIGHT = 23;
const ROW_PADDING = 3;
const BAR_HEIGHT = ROW_HEIGHT - ROW_PADDING;
const BAR_RADIUS = 4;
/** Extra vertical breathing room separating main rows from `beneath` rows (e.g. parallel serials). */
const BENEATH_GAP = 14;
/**
 * A sliver is a real event, not a rounding error: at ten years to a screen a single day is barely
 * a pixel, so without a floor the shortest entries disappear entirely.
 */
const MIN_BAR_WIDTH = 4;
/**
 * The weight a label is set in, shared with the canvas that measures one.
 *
 * A width measured at another weight is a placement decided against a label nobody draws, and it
 * is cached under the font string, so the wrong answer is kept for the session.
 */
const LABEL_WEIGHT = 500;
const SVG_PADDING = 10;
const LABEL_FONT_SIZE = 12;
/** The room a label keeps either side of its own text, and so what its box measures over its glyphs. */
const LABEL_PADDING = 6;
/** The days a year is read as when a span of years is turned into a width. */
const DAYS_PER_YEAR = 365.25;
/** Width in pixels over which an open (in-progress) bar gently tapers out towards today. */
const OPEN_FADE_PX = 28;
/** Single-day moment marker geometry: dot size, pill chrome, and truncation floor. */
const MOMENT_DOT_SIZE = 7;
const MOMENT_DOT_GAP = 5;
/** Keeps the dot center at `MOMENT_OUTER_PAD + MOMENT_DOT_SIZE / 2 = 10 === MOMENT_CAP_PX`, aligning dots vertically across left, right, and dot rows. */
const MOMENT_OUTER_PAD = 6.5;
const MOMENT_TEXT_PAD = 8;
/** Total horizontal chrome inside an expanded moment pill outside the title text glyphs. */
const MOMENT_PILL_CHROME = MOMENT_OUTER_PAD + MOMENT_DOT_SIZE + MOMENT_DOT_GAP + MOMENT_TEXT_PAD;
const MOMENT_CAP_PX = BAR_HEIGHT / 2;
/** Minimum gap width worth rendering a truncated moment pill (dot + ~5 chars + ellipsis). */
const MIN_MOMENT_PILL_PX = 58;
/** Small breathing gap between a moment pill and an adjacent bar or dot on the same row. */
const MOMENT_NEIGHBOUR_GAP_PX = 3;
/** Floor for collapsed dot-pill diameter when zoomed far out so dots never overlap without exploding row count. */
const MIN_COMPACT_DOT_PX = 8;
/** Target half-pad in days before collapsed dots shrink below `BAR_HEIGHT` (20px stays full through Desktop 5y & Phone 1y). */
const TARGET_DOT_PAD_DAYS = 18;

/** Collapsed dot-pill diameter at the current pixels-per-day scale, bounded to `[8, BAR_HEIGHT]`. */
const dotSizeFor = (totalDays: number, gridPx: number) => {
  if (totalDays <= 0 || gridPx <= 0) return BAR_HEIGHT;
  return Math.max(
    MIN_COMPACT_DOT_PX,
    Math.min(BAR_HEIGHT, Math.floor((gridPx / totalDays) * TARGET_DOT_PAD_DAYS * 2) - 2),
  );
};

/** Height of a single- or multi-row moment pill spanning `rowSpan` consecutive rows. */
const pillHeightFor = (rowSpan: number) => rowSpan * ROW_HEIGHT - ROW_PADDING;
const MONTH_FONT_SIZE = 10.5;
const YEAR_FONT_SIZE = 12;

const pct = (percent: number) => `${percent}%`;

/** Vertical offset of a row, accounting for the divider gap when `beneath` rows are present. */
const rowY = (rowNumber: number, beneathRow: number | undefined) =>
  rowNumber * ROW_HEIGHT + SVG_PADDING + (beneathRow !== undefined && rowNumber >= beneathRow ? BENEATH_GAP : 0);

/**
 * The chart runs to several screens, and a bar runs to the container's edge at every scroll
 * position, so nothing in the picture says it continues. The scrollbar is the one thing that can
 * say so at no cost per frame: styling it at all opts macOS out of overlay scrollbars, which hide
 * themselves the moment scrolling stops, and a thumb a quarter of the track long states both that
 * there is more and how much.
 *
 * `scrollbarWidth`/`scrollbarColor` are what Firefox reads and `::-webkit-scrollbar` the rest, so
 * both are given, from the same two tokens. The thumb takes the secondary text tone rather than
 * the divider: it is a control to be aimed at, and at 10px a divider-weight bar disappears into
 * the card it sits on.
 */
const scrollSx = (theme: Theme) => ({
  width: "100%",
  maxHeight: CHART_MAX_HEIGHT,
  overflow: "auto",
  ...CONTAIN_SIDEWAYS_SCROLL,
  ...scrollbarSx(theme),
});

const BAR_SX = {
  transformBox: "fill-box",
  transformOrigin: "center",
  // A press on a mark opens the item, whatever is pointing at it: a finger has the sheet, and a
  // mouse has this, since the card it hovers ignores the pointer so the rows behind stay reachable.
  cursor: "pointer",
} as const;

/**
 * Everything about a label that is the same for every label.
 *
 * What varies with the item — its padding, its offset, its width, its colour and the gradient a
 * span is painted with — is set as inline `style` instead: each distinct set of values reaching
 * `sx` mints an emotion class of its own, and a chart draws hundreds of labels, no two of them
 * at the same offset or width.
 */
const LABEL_SX = {
  pointerEvents: "auto",
  // The label is the only thing hittable on a row whose bar is a sliver, so it opens the item too.
  cursor: "pointer",
  textOverflow: "ellipsis",
  overflow: "hidden",
  whiteSpace: "nowrap",
  fontSize: LABEL_FONT_SIZE,
  fontWeight: LABEL_WEIGHT,
  // A press on a label is how a card is opened on a phone, and the press that opens it would
  // otherwise put the label's own text into a selection with the handles that come with it.
  userSelect: "none",
  // The label is in flow and offset by a margin rather than positioned, so it lands at the top of
  // its `foreignObject` and is centred only by its own line box. Matching that box to the bar is
  // what keeps the text on the bar's centre line at any bar height.
  //
  // Positioned, the offset would be `left` against whatever the label's containing block turns out
  // to be, and the engines do not agree: an SVG `foreignObject` establishes a viewport, which
  // Chrome resolves a `position: fixed` descendant against — landing it correctly — where WebKit
  // resolves it against the browser viewport instead. Every label then sits at its offset from the
  // window's own left edge and stays there as the chart is scrolled. A margin is read the same way
  // everywhere.
  lineHeight: `${BAR_HEIGHT}px`,
} as const;

/**
 * Static styles for every timeline bar, row hover and label, applied once at the `<svg>` container
 * so rendering hundreds or thousands of bars mounts plain native `<g>`/`<rect>`/`<div>` nodes
 * rather than three MUI/Emotion `<Box>` instances per bar.
 *
 * The bar answers to its label as well as to itself, so the two never disagree about whether the
 * pointer is on this item — a centred label covers its own bar, and an outside one does not.
 * Safe to hang off the group only because the label's `foreignObject` is `pointer-events: none`.
 */
const TIMELINE_SVG_SX = {
  "& .pd-tl-bar": BAR_SX,
  "& .pd-tl-pill-multi": BAR_SX,
  "& .pd-tl-label": LABEL_SX,
  "& .pd-tl-row": { transition: "opacity 0.15s" },
  // Behind `hover: hover` because a tap on a touch screen leaves the last bar touched stuck at
  // its hovered style until the next tap lands somewhere else. Applied only to plain SVG `<rect>`
  // bars (never to `<foreignObject>` HTML children or `<g>` groups, which trigger WebKit/Safari
  // compositing/transform-origin bugs and 60fps hover blinking).
  "@media (hover: hover)": {
    "& .pd-tl-row:hover .pd-tl-bar": {
      transform: "scaleY(1.15)",
      filter: "brightness(1.14)",
    },
    // Multi-row pills skip `scaleY(1.15)` so taller pills never swell into adjacent rows.
    "& .pd-tl-row:hover .pd-tl-pill-multi": {
      filter: "brightness(1.14)",
    },
  },
} as const;

const axisYearButtonSx = (theme: Theme) => ({
  pointerEvents: "auto",
  position: "absolute",
  bottom: 2,
  marginLeft: "3px",
  padding: "1px 5px",
  borderRadius: 1,
  color: theme.vars.palette.text.primary,
  transition: "background-color 0.15s, color 0.15s",
  "@media (hover: hover)": {
    "&:hover": {
      backgroundColor: primaryWash(theme, 0.12),
      color: theme.vars.palette.primary.main,
    },
  },
  ...focusRingSx(theme, 1),
});

const AXIS_YEAR_STATIC_SX = {
  position: "absolute",
  bottom: 3,
  marginLeft: "6px",
  userSelect: "none",
} as const;

const AXIS_QUARTER_SX = {
  position: "absolute",
  top: 2,
  paddingLeft: "6px",
  fontSize: MONTH_FONT_SIZE,
  fontWeight: 500,
  lineHeight: 1.2,
  color: "text.secondary",
  fontVariantNumeric: "tabular-nums",
  userSelect: "none",
} as const;

// ============================================================================
// Types
// ============================================================================
type MomentRowLayout = {
  placement: MomentPlacement;
  /** Pill horizontal bounds in pixels relative to the moment's own `<g>` origin (`0` = date center). */
  leftPx: number;
  rightPx: number;
  /** Dot center X in pixels relative to the moment's `<g>` origin, shared across all rows of a pill. */
  dotX: number;
  /** Hit/anchor horizontal bounds in SVG pixels for this specific row. */
  hitLeftPx: number;
  hitRightPx: number;
};

type LayoutInfo =
  | {
      kind: "span";
      placement: Placement;
      textPx: number;
      barPx: number;
      availableLeftPx: number;
      availableRightPx: number;
    }
  | {
      kind: "moment";
      /** Per-row placement and bounds (`length === rowSpan`), shaped individually to each title. */
      rows: MomentRowLayout[];
      /** Collapsed dot-pill diameter for all-dot marks (scales down cleanly when zoomed far out). */
      dotSizePx: number;
      /** Precomputed stepped SVG path `d` for multi-row pills with at least one expanded row. */
      pathD?: string;
    };

/**
 * A bar, where it sits, and how its label is placed on it.
 *
 * The percentages are the grid's own coordinate space, which is what the renderer draws in; the
 * pixel figures beside them are what the placement was decided from and what the label's style is
 * written in. Both are solved in one pass so the two cannot describe different geometry — a label
 * padded for a bar of one width, sitting on a bar of another, is a label off its own mark.
 */
type PlacedTimelineData = PositionedTimelineData & {
  xPercent: number;
  widthPercent: number;
  /** The label's box, spanning to whatever the row holds either side of this bar. */
  labelXPercent: number;
  labelWidthPercent: number;
  /** Horizontal hit/anchor bounds in SVG pixels, used for cross-browser hover & click hit-testing. */
  hitLeftPx: number;
  hitRightPx: number;
  layout: LayoutInfo;
};

type HoveredRange = {
  xPercent: number;
  widthPercent: number;
  colour: string;
  moment: boolean;
};

type ScrollReading = {
  activeYear: number | undefined;
  visible: number[];
  screens: number;
};

// ============================================================================
// Helpers
// ============================================================================
/**
 * Where every bar sits and where its label goes, in one pass over the rows.
 *
 * Pure arithmetic over the dates, so it runs in the render body and the chart is drawn once,
 * already placed. `rightUsed` carries along a row: a label that has taken the gap to its right
 * has taken it from whatever comes next, which is why this walks the rows in order rather than
 * deciding each bar on its own.
 */
const placeLabels = (
  data: PositionedTimelineData[],
  startDate: YearMonthDay,
  endDate: YearMonthDay,
  totalDays: number,
  gridPx: number,
  font: string,
  dotSizePx: number,
): PlacedTimelineData[] => {
  const rightUsed: boolean[] = [];
  const momentClearancePx = dotSizePx / 2 + 2;

  return data.map((event) => {
    const isMoment = isMomentMark(event);
    const spaceLeftStart = event.previousDate ?? startDate;
    const textPx = measureLabel(event.name, font, LABEL_FONT_SIZE, LABEL_PADDING);
    const leftMomentInset = event.previousIsMoment ? momentClearancePx : 0;
    const rightMomentInset = event.nextIsMoment ? momentClearancePx : 0;

    if (isMoment) {
      const members = event.members ?? [event];
      const rowSpan = event.rowSpan ?? 1;
      const xPercent = percentAtDate(startDate, event.start, totalDays, 0.5);
      const xPx = (xPercent / 100) * gridPx;
      const leftStartPercent = percentAtDate(startDate, spaceLeftStart, totalDays);
      const rightEndPercent = percentAtDate(startDate, event.nextDate ?? endDate, totalDays);
      const availableLeftPercent = Math.max(0, xPercent - leftStartPercent);
      const labelWidthPercent = Math.max(0, rightEndPercent - leftStartPercent);

      // Measure each row's own neighbour clearance and title width, then choose one shared side
      // (`"left"` or `"right"`) across the whole pill so titles never zigzag across the dot spine.
      const rowMetrics = Array.from({ length: rowSpan }, (_, j) => {
        const neighbour = event.rowNeighbours?.[j] ?? event;
        const rowLeftStart = percentAtDate(startDate, neighbour.previousDate ?? startDate, totalDays);
        const rowRightEnd = percentAtDate(startDate, neighbour.nextDate ?? endDate, totalDays);
        const rowRawLeftPx = (Math.max(0, xPercent - rowLeftStart) / 100) * gridPx;
        const rowRawRightPx = (Math.max(0, rowRightEnd - xPercent) / 100) * gridPx;
        const rowLeftGuard = neighbour.previousDate
          ? (neighbour.previousIsMoment ? momentClearancePx : 0) + MOMENT_NEIGHBOUR_GAP_PX
          : 0;
        const rowRightGuard = neighbour.nextDate
          ? (neighbour.nextIsMoment ? momentClearancePx : 0) + MOMENT_NEIGHBOUR_GAP_PX
          : 0;
        const leftWidth = Math.max(0, rowRawLeftPx - rowLeftGuard);
        const rightWidth = Math.max(0, rowRawRightPx - rowRightGuard);
        const memberTextPx =
          members.length > 1 ? measureLabel(members[j].name, font, LABEL_FONT_SIZE, LABEL_PADDING) : textPx;
        // `memberTextPx` includes `2 * LABEL_PADDING` around the glyphs; swap that for pill chrome.
        const pillWidth = Math.ceil(memberTextPx - 2 * LABEL_PADDING + MOMENT_PILL_CHROME + 2);
        return { pillWidth, leftWidth, rightWidth, rightUsed: rightUsed[event.rowNumber + j] ?? false };
      });

      const decisions = decideMultiMomentPlacement(rowMetrics, MIN_MOMENT_PILL_PX, MOMENT_CAP_PX);
      const sharedSide = decisions.find((decision) => decision.placement !== "dot")?.placement ?? "dot";

      // Share one consistent dot-spine edge across all rows of the pill (clamped inside the SVG)
      // so the dot column stays dead-straight and never jogs or clips past the chart edges.
      const spineCap =
        sharedSide === "right"
          ? Math.min(MOMENT_CAP_PX, Math.max(0, xPx), ...rowMetrics.map((metric) => metric.leftWidth))
          : sharedSide === "left"
            ? Math.min(MOMENT_CAP_PX, Math.max(0, gridPx - xPx), ...rowMetrics.map((metric) => metric.rightWidth))
            : dotSizePx / 2;
      const dotOnlyLeft = Math.max(-xPx, Math.min(gridPx - xPx - dotSizePx, -dotSizePx / 2));

      const rawRows = decisions.map((decision, j) => {
        const { leftWidth, rightWidth } = rowMetrics[j];
        let placement = decision.placement;
        let left = dotOnlyLeft;
        let right = dotOnlyLeft + dotSizePx;
        let dotX = dotOnlyLeft + dotSizePx / 2;
        let nextRightUsed = decision.rightUsed;

        if (sharedSide === "right") {
          const spineLeft = -spineCap;
          dotX = spineLeft + BAR_HEIGHT / 2;
          if (placement === "right") {
            const width = Math.min(decision.widthPx, Math.floor(rightWidth + spineCap));
            if (width >= MIN_MOMENT_PILL_PX) {
              left = spineLeft;
              right = spineLeft + width;
            } else {
              placement = "dot";
              left = spineLeft;
              right = spineLeft + BAR_HEIGHT;
              nextRightUsed = rowMetrics[j].rightUsed;
            }
          } else {
            left = spineLeft;
            right = spineLeft + BAR_HEIGHT;
          }
        } else if (sharedSide === "left") {
          const spineRight = spineCap;
          dotX = spineRight - BAR_HEIGHT / 2;
          if (placement === "left") {
            const width = Math.min(decision.widthPx, Math.floor(leftWidth + spineCap));
            if (width >= MIN_MOMENT_PILL_PX) {
              right = spineRight;
              left = spineRight - width;
            } else {
              placement = "dot";
              right = spineRight;
              left = spineRight - BAR_HEIGHT;
              nextRightUsed = rowMetrics[j].rightUsed;
            }
          } else {
            right = spineRight;
            left = spineRight - BAR_HEIGHT;
          }
        }

        rightUsed[event.rowNumber + j] = nextRightUsed;

        return {
          placement,
          left,
          right,
          dotX,
          minLeft: -leftWidth,
          maxRight: rightWidth,
          isDot: placement === "dot",
        };
      });

      const snapped = rowSpan > 1 ? snapSteppedRows(rawRows) : rawRows;
      const rows: MomentRowLayout[] = snapped.map((row) => ({
        placement: row.placement,
        leftPx: row.left,
        rightPx: row.right,
        dotX: row.dotX,
        hitLeftPx: xPx + row.left,
        hitRightPx: xPx + row.right,
      }));
      const allDots = rows.every((row) => row.placement === "dot");
      const pathD =
        rowSpan > 1 && !allDots
          ? buildSteppedPillPath(
              rows.map((row) => ({ left: row.leftPx, right: row.rightPx })),
              ROW_HEIGHT,
              BAR_HEIGHT,
            )
          : undefined;
      const hitLeftPx = Math.min(...rows.map((row) => row.hitLeftPx));
      const hitRightPx = Math.max(...rows.map((row) => row.hitRightPx));

      return {
        ...event,
        xPercent,
        widthPercent: 0,
        labelXPercent: -availableLeftPercent,
        labelWidthPercent,
        hitLeftPx,
        hitRightPx,
        layout: {
          kind: "moment",
          rows,
          dotSizePx: allDots ? dotSizePx : BAR_HEIGHT,
          pathD,
        },
      };
    }

    // The offset is `percentAtDate` and the width `percentOfSpan`, so a bar opens on the same
    // gridline the axis draws for its start date; the three quarters of a day is what leaves a
    // visible gap between a bar and the one handed over to it, which the width gives back.
    const xPercent = percentAtDate(startDate, event.start, totalDays, 0.75);
    const widthPercent = percentOfSpan(event.start, event.end, totalDays, -0.75);

    // The label's box spans the entire empty space between the previous event and the next one on
    // this row, and is shifted back to start exactly where the previous event ended.
    const availableLeftPercent = percentOfSpan(spaceLeftStart, event.start, totalDays);
    const labelWidthPercent = percentOfSpan(spaceLeftStart, event.nextDate ?? endDate, totalDays);

    // The bar as drawn, floor included: a sliver bar is painted at `MIN_BAR_WIDTH`, and a label
    // centred on the width it was asked for would sit off the width it got.
    const barPx = Math.max((widthPercent / 100) * gridPx, MIN_BAR_WIDTH);
    const rawLeftPx = (availableLeftPercent / 100) * gridPx;
    const rawRightPx = (labelWidthPercent / 100) * gridPx - rawLeftPx - barPx;
    const availableLeftPx = Math.max(0, rawLeftPx - leftMomentInset);
    const availableRightPx = Math.max(0, rawRightPx - rightMomentInset);

    const decision = decidePlacement({
      textWidth: textPx,
      rectWidth: barPx,
      leftWidth: availableLeftPx,
      rightWidth: availableRightPx,
      rightUsed: rightUsed[event.rowNumber] ?? false,
    });
    rightUsed[event.rowNumber] = decision.rightUsed;

    const barLeftPx = (xPercent / 100) * gridPx;
    const barRightPx = barLeftPx + barPx;
    const hitLeftPx = decision.placement === "left" ? Math.max(barLeftPx - rawLeftPx, barLeftPx - textPx) : barLeftPx;
    const hitRightPx =
      decision.placement === "right"
        ? Math.min(barRightPx + rawRightPx, barRightPx + textPx)
        : decision.placement === "span"
          ? Math.min(barRightPx + rawRightPx, barLeftPx + textPx)
          : barRightPx;

    return {
      ...event,
      xPercent,
      widthPercent,
      labelXPercent: -availableLeftPercent,
      labelWidthPercent,
      hitLeftPx,
      hitRightPx,
      layout: {
        kind: "span",
        placement: decision.placement,
        textPx,
        barPx,
        availableLeftPx: rawLeftPx,
        availableRightPx: rawRightPx,
      },
    };
  });
};

type HitTarget = {
  event: PlacedTimelineData;
  memberIndex: number;
};

const memberIndexAtY = (event: PlacedTimelineData, beneathRow: number | undefined, my: number): number => {
  const rowSpan = event.rowSpan ?? 1;
  if (rowSpan <= 1) return 0;
  const topY = rowY(event.rowNumber, beneathRow);
  // Match `buildSteppedPillPath`, which splits adjacent rows at `i * ROW_HEIGHT - ROW_PADDING / 2`.
  return Math.min(rowSpan - 1, Math.max(0, Math.floor((my - topY + ROW_PADDING / 2) / ROW_HEIGHT)));
};

const hitAtPoint = (
  placed: readonly PlacedTimelineData[],
  beneathRow: number | undefined,
  mx: number,
  my: number,
): HitTarget | undefined => {
  if (my < SVG_PADDING) return undefined;
  for (const event of placed) {
    if (mx < event.hitLeftPx || mx > event.hitRightPx) continue;
    const topY = rowY(event.rowNumber, beneathRow);
    const height = pillHeightFor(event.rowSpan ?? 1);
    if (my >= topY && my <= topY + height) {
      const memberIndex = memberIndexAtY(event, beneathRow, my);
      if (event.layout.kind === "moment") {
        const rowBounds = event.layout.rows[memberIndex];
        if (mx < rowBounds.hitLeftPx || mx > rowBounds.hitRightPx) continue;
      }
      return { event, memberIndex };
    }
  }
  return undefined;
};

const memberOfHit = (hit: HitTarget): TimelineData => hit.event.members?.[hit.memberIndex] ?? hit.event;

const sameYears = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((year, index) => year === b[index]);

/**
 * Computes valid rows, date bounds, ticks, year markers, and Today marker in one pass outside
 * component hooks so the React Compiler memoizes all derived arrays on `[timelineData]` across
 * scroll/edge renders. Row packing runs inside `TimelineGrid` once `gridPx` is known so circular
 * moment pills reserve their visual radius on the row and never overlap adjacent bars.
 */
const layoutTimeline = (timelineData: TimelineData[]) => {
  const validData = timelineData.filter((row) => row.start.lte(row.end));
  const earliestStart = validData.length
    ? validData.reduce((first, row) => (row.start < first ? row.start : first), validData[0].start).startOfMonth()
    : undefined;
  const gridEnd = latestEnd(validData);
  const totalDays = earliestStart && gridEnd ? earliestStart.daysTo(gridEnd) : 0;
  const ticks =
    earliestStart && gridEnd ? buildTicks(earliestStart.toYearMonth(), gridEnd.toYearMonth(), totalDays) : [];
  const markers = yearMarkers(ticks);
  const todayPercent =
    earliestStart && gridEnd && earliestStart.lte(CURRENT_PLAINDATE) && CURRENT_PLAINDATE.lte(gridEnd)
      ? percentAtDate(earliestStart, CURRENT_PLAINDATE, totalDays, 1)
      : undefined;
  return { validData, earliestStart, gridEnd, totalDays, ticks, markers, todayPercent };
};

// ============================================================================
// Components
// ============================================================================
/**
 * The chart without its card, for a section that already stands in one and switches between this
 * and another reading of the same rows.
 */
export const TimeLineChart = ({
  timelineData,
  yearsOnScreen,
  onOpen,
  onYear,
  highlightedGroup,
}: {
  timelineData: TimelineData[];
  /**
   * How many years the card's width holds, the chart running to as many screens as its own years
   * need at that scale. Absent, the chart is drawn at the card's width whatever it spans — a year
   * scope, or the reader asking to see everything at once — with no year chips, there being
   * nothing to scroll across.
   */
  yearsOnScreen: number | undefined;
  /** Opens a pressed bar's item: the card cannot take the press itself, ignoring the pointer. */
  onOpen: (mark: TimelineData) => void;
  /** Scopes the page to a year when a year label on the axis is pressed. */
  onYear?: (year: YearNumber) => void;
  /** Highlights marks belonging to this legend bucket and fades all others. */
  highlightedGroup?: string | null;
}) => {
  const { validData, earliestStart, gridEnd, totalDays, ticks, markers, todayPercent } = layoutTimeline(timelineData);
  // The scroller's own ref does both jobs: the chart drives it from the year chips, and the fades
  // read the same node to know which ends have chart past them.
  const [scrollRef, edges] = useScrollEdges<HTMLDivElement>();
  // The card's own width, which the grid is a whole number of screens of.
  const [frameRef, frameWidth] = useElementWidth<HTMLDivElement>();
  const theme = useTheme();
  const [scrollReading, setScrollReading] = useState<ScrollReading>({
    activeYear: undefined,
    visible: [],
    screens: 1,
  });

  // How many card widths the grid runs to. Never under one: a span shorter than the years asked
  // for is drawn at the card's width rather than shrunk inside it.
  const screens = yearsOnScreen === undefined ? 1 : Math.max(1, totalDays / DAYS_PER_YEAR / yearsOnScreen);
  const fit = screens === 1;
  useOpenAtLatest(scrollRef, !fit && timelineData.length > 0);
  const rememberPlace = useKeepPlace(scrollRef, screens);

  const scrollFrame = useRef(0);
  const markersRef = useRef<YearMarker[]>([]);
  const screensRef = useRef(screens);

  // The grid's width before it is measured, from the card's own until that has been measured too.
  const gridGuess = (frameWidth || window.innerWidth) * screens;

  // Keeps the active markers current for the rAF scroll flush, cancels any queued frame, and
  // immediately syncs `scrollReading` from the scroller after `useOpenAtLatest` / `useKeepPlace`
  // settle — so zooming while already at `scrollLeft === 0` (which fires no scroll event) still
  // lights the right visible years.
  useLayoutEffect(() => {
    markersRef.current = markers;
    screensRef.current = screens;
    if (scrollFrame.current) {
      cancelAnimationFrame(scrollFrame.current);
      scrollFrame.current = 0;
    }
    const target = scrollRef.current;
    if (!target) return;
    const maxScroll = target.scrollWidth - target.clientWidth;
    const nextActive = yearAtPercent(markers, percentAtScroll(markers, target.scrollLeft, maxScroll));
    const nextVisible = visibleYears(markers, target.scrollLeft, target.clientWidth, target.scrollWidth);
    setScrollReading((prev) =>
      prev.activeYear === nextActive && prev.screens === screens && sameYears(prev.visible, nextVisible)
        ? prev
        : { activeYear: nextActive, visible: nextVisible, screens },
    );
  }, [markers, screens, scrollRef]);

  useEffect(
    () => () => {
      if (scrollFrame.current) cancelAnimationFrame(scrollFrame.current);
    },
    [],
  );

  if (!earliestStart || !gridEnd) {
    return null;
  }

  // How much of the scale the axis and the gridlines can state, from the width a year is drawn at.
  const density = axisDensity(gridGuess / (totalDays / DAYS_PER_YEAR));

  /**
   * The chip the rail lights up.
   *
   * Never a year the rebuilt chart does not have: a filter interaction leaves the reader's scroll
   * position where it was and can drop the year they were looking at, and a chip naming an absent
   * year points at nothing. The nearest surviving year is what stands in until the next scroll
   * corrects it. With nothing scrolled yet this is the latest year, which is the end the chart
   * opens at.
   */
  const activeYear =
    markers.findLast((marker) => marker.year <= (scrollReading.activeYear ?? Infinity))?.year ?? markers[0]?.year;

  // Until a scroll event arrives for the current scale, derive the visible tail window from where
  // `useOpenAtLatest` places the chart (its rightmost screen).
  const currentVisible =
    scrollReading.screens === screens && scrollReading.visible.length > 0
      ? scrollReading.visible
      : visibleYears(markers, Math.max(0, screens - 1), 1, screens);

  const maxScrollOf = (element: HTMLDivElement) => element.scrollWidth - element.clientWidth;

  const scrollToPercent = (percent: number) => {
    const element = scrollRef.current;
    if (!element) return;

    const left = scrollAtPercent(markers, percent, maxScrollOf(element));
    element.scrollTo({ left, behavior: scrollBehaviourFor(left - element.scrollLeft, element.clientWidth) });
  };

  return (
    <Box ref={frameRef}>
      {/* The styled scrollbar is what says the chart runs on, and iOS draws no scrollbar at all;
          the fades say it in a way every platform paints. */}
      <ScrollFade
        edges={edges}
        ground={theme.vars.palette.background.paper}
      >
        <Box
          ref={scrollRef}
          sx={scrollSx}
          /**
           * The scroll position reaches React as the active year and visible year window, so a drag
           * triggers state updates only when a year boundary enters or leaves the viewport. Coalesced
           * to one layout read per animation frame so high-frequency wheel/touch drags never read
           * `scrollWidth` multiple times per frame.
           */
          onScroll={(event) => {
            const target = event.currentTarget;
            rememberPlace(target);
            if (scrollFrame.current) return;
            scrollFrame.current = requestAnimationFrame(() => {
              scrollFrame.current = 0;
              const current = markersRef.current;
              const nextActive = yearAtPercent(
                current,
                percentAtScroll(current, target.scrollLeft, maxScrollOf(target)),
              );
              const nextVisible = visibleYears(current, target.scrollLeft, target.clientWidth, target.scrollWidth);
              const currentScreens = screensRef.current;
              setScrollReading((prev) =>
                prev.activeYear === nextActive &&
                prev.screens === currentScreens &&
                sameYears(prev.visible, nextVisible)
                  ? prev
                  : { activeYear: nextActive, visible: nextVisible, screens: currentScreens },
              );
            });
          }}
        >
          <Box
            sx={{
              // A share of the scroller's own width, so the grid is the screens it was asked for
              // however wide the card is, with nothing to measure first.
              width: pct(screens * 100),
              maxHeight: CHART_MAX_HEIGHT,
              display: "flex",
              flexDirection: "column",
            }}
          >
            <TimelineGrid
              data={validData}
              startDate={earliestStart}
              endDate={gridEnd}
              totalDays={totalDays}
              ticks={ticks}
              markers={markers}
              todayPercent={todayPercent}
              density={density}
              gridGuess={gridGuess}
              fit={fit}
              scrollRef={scrollRef}
              highlightedGroup={highlightedGroup}
              onOpen={onOpen}
              onYear={onYear}
            />
          </Box>
        </Box>
      </ScrollFade>
      {!fit && (
        <YearNav
          markers={markers}
          activeYear={activeYear}
          visible={currentVisible}
          onSelect={scrollToPercent}
        />
      )}
    </Box>
  );
};

/**
 * A chip per year, which is the only way to cross the chart short of dragging through four
 * viewport widths.
 *
 * The chips are evenly spaced rather than placed at their own percentages: a year is one click,
 * and evenly spaced targets are easier to hit than ones bunched wherever the data is dense. Two
 * digits because the axis above already spells the year out, and a row of full years is wide
 * enough to need scrolling itself on a phone.
 *
 * The active chip is solid primary and the remaining years currently visible inside the viewport
 * wear a soft primary wash (`inView`), so the rail states both position and zoom span.
 */
const YearNav = ({
  markers,
  activeYear,
  visible,
  onSelect,
}: {
  markers: YearMarker[];
  activeYear: number | undefined;
  visible: readonly number[];
  onSelect: (percent: number) => void;
}) => {
  const theme = useTheme();
  const visibleSet = new Set(visible);

  return (
    <ChipRail
      items={markers.map((marker) => ({
        id: marker.year.toString(),
        label: shortYear(marker.year),
        inView: visibleSet.has(marker.year),
      }))}
      activeId={activeYear?.toString()}
      onSelect={(id) => onSelect(markers.find((marker) => marker.year.toString() === id)!.percent)}
      // The chart stands in a card, so the ends fade into its paper. The page's own ground is a
      // different colour in both schemes, and fading into it here paints a band of the wrong one.
      ground={theme.vars.palette.background.paper}
      sx={{ paddingTop: 1 }}
      rowSx={{
        // Spread across the same width the chart occupies, so the row reads as a scale under it
        // rather than as a cluster of buttons beside it. Once the chips no longer fit, the free
        // space is negative and `space-between` falls back to packing them from the left, which is
        // what makes scrolling the sane degradation.
        justifyContent: "space-between",
        gap: 0.5,
      }}
    />
  );
};

/**
 * Year shading, gridlines, the optional `beneath` band divider, and the Today reference line.
 *
 * Shaded by calendar-year parity rather than by position in the list, so the same years are
 * shaded whatever date a given chart's data happens to begin on. Bands are drawn before lines so
 * a year line sits on top of its own edge, and the whole layer is the first child of the `svg`
 * because SVG paints in document order and has no `z-index`.
 */
const TimelineBackground = ({
  ticks,
  markers,
  density,
  height,
  todayPercent,
  beneathDividerY,
  fit,
}: {
  ticks: TimelineTick[];
  markers: YearMarker[];
  density: AxisDensity;
  height: number;
  todayPercent: number | undefined;
  beneathDividerY: number | undefined;
  fit: boolean;
}) => {
  const theme = useTheme();

  const bands = markers
    .map((band, index) => ({ ...band, end: markers[index + 1]?.percent ?? 100 }))
    .filter((band) => band.year % 2 === 0);

  return (
    // Full-height rects would otherwise be the topmost hit target across most of the chart.
    <g pointerEvents="none">
      {bands.map((band) => (
        <rect
          key={band.year}
          x={pct(band.percent)}
          y={0}
          width={pct(band.end - band.percent)}
          height={height}
          style={{ fill: theme.vars.palette.divider }}
          fillOpacity={0.18}
        />
      ))}
      {/* A quarter's line only where the axis draws its tick, or a decade to a phone's card is a
          gridline every 8px behind the bars. */}
      {ticks
        .filter((tick) => tick.level === "year" || (tick.level === "quarter" && density.quarterTicks))
        .map((tick) => (
          <line
            key={tick.percent}
            x1={pct(tick.percent)}
            x2={pct(tick.percent)}
            y1={0}
            y2={height}
            style={{ stroke: theme.vars.palette.divider }}
            strokeOpacity={tick.level === "year" ? 0.75 : 0.35}
            strokeWidth={1}
          />
        ))}
      {todayPercent !== undefined && (
        <line
          x1={pct(todayPercent)}
          x2={pct(todayPercent)}
          y1={0}
          y2={height}
          style={{ stroke: theme.vars.palette.primary.main }}
          strokeOpacity={0.55}
          strokeWidth={1}
          strokeDasharray="3 3"
        />
      )}
      {beneathDividerY !== undefined && (
        <g>
          <line
            x1={0}
            x2="100%"
            y1={beneathDividerY}
            y2={beneathDividerY}
            style={{ stroke: theme.vars.palette.divider }}
            strokeWidth={1}
            strokeDasharray="4 4"
          />
          <text
            x={8}
            y={beneathDividerY - 4}
            style={{
              fill: theme.vars.palette.text.secondary,
              fontSize: 9.5,
              fontWeight: 600,
              letterSpacing: "0.08em",
              opacity: 0.75,
            }}
          >
            ALONGSIDE
          </text>
          {!fit && (
            <text
              x="100%"
              dx={-8}
              y={beneathDividerY - 4}
              textAnchor="end"
              style={{
                fill: theme.vars.palette.text.secondary,
                fontSize: 9.5,
                fontWeight: 600,
                letterSpacing: "0.08em",
                opacity: 0.75,
              }}
            >
              ALONGSIDE
            </text>
          )}
        </g>
      )}
    </g>
  );
};

/**
 * Packs rows and places labels in one pure pass so `TimelineGrid` keeps all bar geometry memoized
 * independently of hover state.
 */
const buildPlacedRows = (
  data: TimelineData[],
  startDate: YearMonthDay,
  endDate: YearMonthDay,
  totalDays: number,
  gridPx: number,
  labelFont: string,
) => {
  const combined = combineSameDayMoments(data);
  const dotSizePx = dotSizeFor(totalDays, gridPx);
  const dotClearancePx = dotSizePx / 2 + 2;
  const momentPadDays = totalDays > 0 && gridPx > 0 ? Math.ceil((dotClearancePx / gridPx) * totalDays) : 0;
  const [positionedData, maxRow] = packRows(combined, momentPadDays);
  const beneathRow = beneathRowOf(positionedData);
  const totalHeight =
    (maxRow + 1) * ROW_HEIGHT + SVG_PADDING * 2 - ROW_PADDING + (beneathRow !== undefined ? BENEATH_GAP : 0);
  const placed = placeLabels(positionedData, startDate, endDate, totalDays, gridPx, labelFont, dotSizePx);
  return { placed, beneathRow, totalHeight };
};

/**
 * Pure static layer of open-bar gradients and placed rows, split out from `TimelineGrid` so
 * hovering a mark never re-renders the hundreds of `<TimelineText>`/`<foreignObject>` nodes.
 */
const TimelineSvgRows = ({
  placed,
  beneathRow,
  highlightedGroup,
  gradientPrefix,
  onCard,
  paper,
  theme,
}: {
  placed: PlacedTimelineData[];
  beneathRow: number | undefined;
  highlightedGroup?: string | null;
  gradientPrefix: string;
  onCard: string;
  paper: string;
  theme: Theme;
}) => (
  <>
    <defs>
      {placed.map((event, index) => {
        if (!event.open || event.layout.kind !== "span") return null;
        const solidStop = `${Math.round(Math.max(40, (1 - OPEN_FADE_PX / Math.max(event.layout.barPx, 1)) * 100))}%`;
        return (
          <linearGradient
            key={event.key}
            id={`${gradientPrefix}-open-${index}`}
            x1="0%"
            y1="0%"
            x2="100%"
            y2="0%"
          >
            <stop
              offset="0%"
              stopColor={event.colour}
              stopOpacity={1}
            />
            <stop
              offset={solidStop}
              stopColor={event.colour}
              stopOpacity={1}
            />
            <stop
              offset="100%"
              stopColor={event.colour}
              stopOpacity={0.22}
            />
          </linearGradient>
        );
      })}
    </defs>
    {placed.map((event, index) => (
      <TimelineText
        key={event.key}
        index={index}
        event={event}
        beneathRow={beneathRow}
        openFill={event.open ? `url(#${gradientPrefix}-open-${index})` : undefined}
        dimmed={highlightedGroup != null && event.colourGroup !== highlightedGroup}
        onCard={onCard}
        paper={paper}
        theme={theme}
      />
    ))}
  </>
);

const TimelineGrid = ({
  data,
  startDate,
  endDate,
  totalDays,
  ticks,
  markers,
  todayPercent,
  density,
  gridGuess,
  fit,
  scrollRef,
  highlightedGroup,
  onOpen,
  onYear,
}: {
  data: TimelineData[];
  startDate: YearMonthDay;
  endDate: YearMonthDay;
  totalDays: number;
  ticks: TimelineTick[];
  markers: YearMarker[];
  todayPercent: number | undefined;
  density: AxisDensity;
  /** The grid's width until it has been measured. */
  gridGuess: number;
  fit: boolean;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  highlightedGroup?: string | null;
  onOpen: (mark: TimelineData) => void;
  onYear?: (year: YearNumber) => void;
}) => {
  const theme = useTheme();
  const gradientPrefix = useId();
  /**
   * The width the grid is actually drawn at, which is what its own percentages resolve against.
   *
   * The guess — the card's width times the screens the grid runs to — is the right guess and the
   * wrong answer: the two agree until the grid's scroller takes a classic scrollbar, or a fractional
   * device pixel ratio lands the box off a whole number.
   * Falling back to it rather than to nothing is what lets the chart draw placed on its first pass
   * — `useElementWidth` reads before paint, so the guess is never a frame the reader sees — and `||`
   * rather than `??` because a zero box is a grid that is not laid out yet, not a grid nought
   * pixels wide.
   */
  const [gridRef, measuredGrid] = useElementWidth<SVGSVGElement>();
  const gridPx = measuredGrid || gridGuess;
  // The font the labels are actually set in, which is what makes the canvas answer the width the
  // DOM would: the family off the theme, the size and weight `LABEL_SX` states.
  const labelFont = `${LABEL_WEIGHT} ${LABEL_FONT_SIZE}px ${theme.typography.fontFamily}`;

  // Computed in a component with no hover state so `packRows`, `placeLabels`, and the static
  // `<TimelineSvgRows>` tree never re-run or re-render when the user hovers across bars.
  const { placed, beneathRow, totalHeight } = buildPlacedRows(data, startDate, endDate, totalDays, gridPx, labelFont);
  const onCard = theme.vars.palette.text.primary;
  const paper = theme.vars.palette.background.paper;
  const beneathDividerY =
    beneathRow !== undefined ? beneathRow * ROW_HEIGHT + SVG_PADDING + (BENEATH_GAP - ROW_PADDING) / 2 : undefined;

  return (
    <TimelineCanvas
      gridRef={gridRef}
      scrollRef={scrollRef}
      placed={placed}
      beneathRow={beneathRow}
      totalHeight={totalHeight}
      gridPx={gridPx}
      ticks={ticks}
      markers={markers}
      todayPercent={todayPercent}
      density={density}
      beneathDividerY={beneathDividerY}
      fit={fit}
      onOpen={onOpen}
      onYear={onYear}
    >
      <TimelineSvgRows
        placed={placed}
        beneathRow={beneathRow}
        highlightedGroup={highlightedGroup}
        gradientPrefix={gradientPrefix}
        onCard={onCard}
        paper={paper}
        theme={theme}
      />
    </TimelineCanvas>
  );
};

const TimelineCanvas = ({
  gridRef,
  scrollRef,
  placed,
  beneathRow,
  totalHeight,
  gridPx,
  ticks,
  markers,
  todayPercent,
  density,
  beneathDividerY,
  fit,
  onOpen,
  onYear,
  children,
}: {
  gridRef: React.RefObject<SVGSVGElement | null>;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  placed: PlacedTimelineData[];
  beneathRow: number | undefined;
  totalHeight: number;
  gridPx: number;
  ticks: TimelineTick[];
  markers: YearMarker[];
  todayPercent: number | undefined;
  density: AxisDensity;
  beneathDividerY: number | undefined;
  fit: boolean;
  onOpen: (mark: TimelineData) => void;
  onYear?: (year: YearNumber) => void;
  children: React.ReactNode;
}) => {
  // Asked once for the whole chart. Every bar mounts two hover cards, so a chart of a few hundred
  // items would otherwise hold a thousand media-query subscriptions to answer one question that
  // cannot differ between them.
  const coarse = useCoarsePointer();

  // Single chart-level hover/tap host: replaces two MUI `Tooltip` instances per bar with event
  // delegation on the HTML wrapper. Anchors Popper via a virtual element computed off the `<svg>`
  // rect rather than a raw `<foreignObject>` or transformed `<g>` child, avoiding Safari/WebKit's
  // `getBoundingClientRect` and `<foreignObject pointer-events="none">` bugs.
  const [hovered, setHovered] = useState<{
    key: string;
    eventKey: string;
    member: TimelineData;
    anchor: OverlayAnchor;
  } | null>(null);
  const [sheetEvent, setSheetEvent] = useState<TimelineData | null>(null);
  const sheet = useDialogMount();
  const pendingKey = useRef<string | null>(null);
  /** Suppresses hover re-arming on a mark that was just clicked open until the pointer leaves it. */
  const pressedKey = useRef<string | null>(null);
  const enterTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const clearPending = () => {
    if (enterTimer.current !== undefined) {
      clearTimeout(enterTimer.current);
      enterTimer.current = undefined;
    }
    pendingKey.current = null;
  };

  useEffect(() => clearPending, []);

  // Drop hover state whenever the placed rows turn over so an open card never anchors on a
  // bar that was filtered out or repositioned.
  useEffect(() => {
    clearPending();
    pressedKey.current = null;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHovered(null);
  }, [placed]);

  // Clear hover and any pending enter timer whenever the outer horizontal scroller moves under a
  // stationary pointer (browsers do not fire `mousemove` when scrolled content shifts underneath).
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller || coarse) return;
    const onHorizontalScroll = () => {
      clearPending();
      setHovered((prev) => (prev === null ? null : null));
    };
    scroller.addEventListener("scroll", onHorizontalScroll, { passive: true });
    return () => scroller.removeEventListener("scroll", onHorizontalScroll);
  }, [scrollRef, coarse]);

  // Escape closes an open timeline hover card; the popper's `.MuiTooltip-popper` class keeps
  // `useEscapeLeavesSubPage` from navigating back on the same keypress.
  const hoverOpen = hovered !== null;
  useEffect(() => {
    if (!hoverOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      clearPending();
      setHovered(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [hoverOpen]);

  const markFromEvent = (e: MouseEvent<HTMLDivElement>): HitTarget | undefined => {
    const svg = gridRef.current;
    const rect = svg?.getBoundingClientRect();
    const target = e.target instanceof Element ? e.target.closest("[data-mark-index]") : null;
    if (target) {
      const event = placed[Number(target.getAttribute("data-mark-index"))];
      if (event) {
        const explicitMember = target.getAttribute("data-member-index");
        const memberIndex =
          explicitMember !== null
            ? Number(explicitMember)
            : rect
              ? memberIndexAtY(event, beneathRow, e.clientY - rect.top)
              : 0;
        return { event, memberIndex };
      }
    }
    if (!rect) return undefined;
    const scale = rect.width > 0 && gridPx > 0 ? rect.width / gridPx : 1;
    return hitAtPoint(placed, beneathRow, (e.clientX - rect.left) / scale, e.clientY - rect.top);
  };

  const anchorFor = (event: PlacedTimelineData, memberIndex: number): OverlayAnchor => {
    const bounds = event.layout.kind === "moment" ? event.layout.rows[memberIndex] : event;
    const left = bounds.hitLeftPx;
    const width = Math.max(bounds.hitRightPx - bounds.hitLeftPx, MIN_BAR_WIDTH);
    const top = rowY(event.rowNumber + memberIndex, beneathRow);
    const layoutWidth = gridPx;
    return {
      contextElement: gridRef.current ?? undefined,
      getBoundingClientRect: () => {
        const rect = gridRef.current?.getBoundingClientRect();
        if (!rect) return new DOMRect(0, 0, 0, 0);
        const scale = rect.width > 0 && layoutWidth > 0 ? rect.width / layoutWidth : 1;
        return new DOMRect(rect.left + left * scale, rect.top + top, width * scale, BAR_HEIGHT);
      },
    };
  };

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (coarse) return;
    const hit = markFromEvent(e);
    if (!hit) {
      pressedKey.current = null;
      if (hovered !== null || pendingKey.current !== null) {
        clearPending();
        setHovered(null);
      }
      return;
    }
    const member = memberOfHit(hit);
    // Keep a clicked mark quiet until the pointer moves off it, so tiny drift before the dialog
    // backdrop mounts cannot reopen the hover card above the dialog.
    if (member.key === pressedKey.current) return;
    pressedKey.current = null;
    // Returning to the already-open mark cancels any timer armed while crossing a neighbour and
    // keeps the card open without restarting the enter delay between a bar and its label.
    if (member.key === hovered?.key) {
      clearPending();
      return;
    }
    // Gliding between stacked rows inside the same combined pill switches cards immediately.
    if (hovered !== null && hit.event.key === hovered.eventKey) {
      clearPending();
      setHovered({
        key: member.key,
        eventKey: hit.event.key,
        member,
        anchor: anchorFor(hit.event, hit.memberIndex),
      });
      return;
    }
    if (member.key === pendingKey.current) return;
    clearPending();
    pendingKey.current = member.key;
    enterTimer.current = setTimeout(() => {
      enterTimer.current = undefined;
      pendingKey.current = null;
      if (gridRef.current?.isConnected) {
        setHovered({
          key: member.key,
          eventKey: hit.event.key,
          member,
          anchor: anchorFor(hit.event, hit.memberIndex),
        });
      }
    }, HOVER_CARD_ENTER_DELAY);
  };

  const handleMouseLeave = () => {
    pressedKey.current = null;
    clearPending();
    setHovered(null);
  };

  const handleVerticalScroll = () => {
    clearPending();
    setHovered((prev) => (prev === null ? null : null));
  };

  const handleClick = (e: MouseEvent<HTMLDivElement>) => {
    const hit = markFromEvent(e);
    if (!hit) return;
    clearPending();
    setHovered(null);
    const member = memberOfHit(hit);
    if (coarse) {
      // A collapsed multi-row dot pill hides every title on touch, so tapping it opens all members
      // stacked in the sheet; tapping any row of a pill with visible titles opens that member.
      const collapsedGroup =
        hit.event.members &&
        hit.event.layout.kind === "moment" &&
        hit.event.layout.rows.every((row) => row.placement === "dot");
      setSheetEvent(collapsedGroup ? hit.event : member);
      sheet.show();
    } else {
      pressedKey.current = member.key;
      onOpen(member);
    }
  };

  const hoveredEvent = hovered ? placed.find((candidate) => candidate.key === hovered.eventKey) : undefined;
  const hoveredRange: HoveredRange | undefined =
    !coarse && hoveredEvent
      ? {
          xPercent: hoveredEvent.xPercent,
          widthPercent: hoveredEvent.widthPercent,
          colour: hoveredEvent.colour,
          moment: hoveredEvent.layout.kind === "moment",
        }
      : undefined;
  const activeOverlay = coarse ? sheetEvent : hoveredEvent ? hovered?.member : undefined;

  return (
    <>
      {/* `minHeight: 0` because a column flex item defaults to `min-height: auto` and would
          refuse to shrink below the grid's height — the scroll would fall through to the
          container above and take the axis off-screen with it. Pointer handlers live on this HTML
          wrapper rather than `<svg>` so WebKit/Safari never fires spurious `mouseleave` events
          when crossing between SVG primitives and `<foreignObject>` HTML labels. */}
      <div
        style={{ overflowY: "auto", minHeight: 0 }}
        onMouseMove={coarse ? undefined : handleMouseMove}
        onMouseLeave={coarse ? undefined : handleMouseLeave}
        onScroll={coarse ? undefined : handleVerticalScroll}
        onClick={handleClick}
      >
        <Box
          component="svg"
          ref={gridRef}
          height={totalHeight}
          width="100%"
          sx={TIMELINE_SVG_SX}
        >
          <TimelineBackground
            ticks={ticks}
            markers={markers}
            density={density}
            height={totalHeight}
            todayPercent={todayPercent}
            beneathDividerY={beneathDividerY}
            fit={fit}
          />
          <g pointerEvents="none">
            {hoveredRange &&
              (hoveredRange.moment ? (
                <line
                  x1={pct(hoveredRange.xPercent)}
                  x2={pct(hoveredRange.xPercent)}
                  y1={0}
                  y2={totalHeight}
                  stroke={hoveredRange.colour}
                  strokeOpacity={0.55}
                  strokeWidth={1.5}
                  strokeDasharray="3 2"
                />
              ) : (
                <>
                  <rect
                    x={pct(hoveredRange.xPercent)}
                    y={0}
                    width={pct(hoveredRange.widthPercent)}
                    height={totalHeight}
                    fill={hoveredRange.colour}
                    fillOpacity={0.08}
                    style={{ width: `max(${pct(hoveredRange.widthPercent)}, ${MIN_BAR_WIDTH}px)` }}
                  />
                  <line
                    x1={pct(hoveredRange.xPercent)}
                    x2={pct(hoveredRange.xPercent)}
                    y1={0}
                    y2={totalHeight}
                    stroke={hoveredRange.colour}
                    strokeOpacity={0.4}
                    strokeWidth={1}
                  />
                  {hoveredRange.widthPercent > 0 && (
                    <line
                      x1={pct(hoveredRange.xPercent + hoveredRange.widthPercent)}
                      x2={pct(hoveredRange.xPercent + hoveredRange.widthPercent)}
                      y1={0}
                      y2={totalHeight}
                      stroke={hoveredRange.colour}
                      strokeOpacity={0.4}
                      strokeWidth={1}
                    />
                  )}
                </>
              ))}
          </g>
          {children}
        </Box>
      </div>
      <TimeAxis
        ticks={ticks}
        density={density}
        todayPercent={todayPercent}
        hoveredRange={hoveredRange}
        onYear={onYear}
      />
      <HoverCardOverlay
        coarse={coarse}
        anchorEl={coarse || !hoveredEvent ? null : (hovered?.anchor ?? null)}
        sheetOpen={sheet.open}
        sheetMounted={sheet.mounted}
        colour={activeOverlay?.colour}
        name={activeOverlay?.name}
        title={
          activeOverlay ? (
            activeOverlay.members ? (
              <Stack
                spacing={0.75}
                sx={{ maxHeight: "75vh", overflowY: "auto" }}
              >
                {activeOverlay.members.map((member) => (
                  <LazyTooltip
                    key={member.key}
                    render={member.tooltip}
                  />
                ))}
              </Stack>
            ) : (
              <LazyTooltip render={activeOverlay.tooltip} />
            )
          ) : null
        }
        onCloseSheet={sheet.hide}
        onSheetExited={() => {
          sheet.onExited();
          setSheetEvent(null);
        }}
      />
    </>
  );
};

const TimelineText = ({
  index,
  event,
  beneathRow,
  openFill,
  dimmed,
  onCard,
  paper,
  theme,
}: {
  index: number;
  event: PlacedTimelineData;
  beneathRow: number | undefined;
  openFill: string | undefined;
  dimmed: boolean;
  onCard: string;
  paper: string;
  theme: Theme;
}) => {
  const layoutInfo = event.layout;

  // The coordinate space is solved once for the chart, in `placeLabels`, and read here: the bar's
  // own offset and width, and the label's box spanning to the row's neighbours either side.
  const x = pct(event.xPercent);
  const y = `${rowY(event.rowNumber, beneathRow)}px`;
  const foreignObjectX = pct(event.labelXPercent);
  const totalTextContainerWidth = pct(event.labelWidthPercent);

  if (layoutInfo.kind === "moment") {
    const pillFill = `color-mix(in srgb, ${event.colour} 14%, ${paper})`;
    const pillStroke = `color-mix(in srgb, ${event.colour} 42%, transparent)`;
    const members = event.members ?? [event];
    const rowSpan = event.rowSpan ?? 1;
    const singleRow = layoutInfo.rows[0];
    const dotSize = layoutInfo.dotSizePx;
    const dotInsetY = (BAR_HEIGHT - dotSize) / 2;
    const dotRadius =
      dotSize < BAR_HEIGHT ? Math.max(1.75, (dotSize / BAR_HEIGHT) * (MOMENT_DOT_SIZE / 2)) : MOMENT_DOT_SIZE / 2;

    return (
      <g
        className="pd-tl-row"
        style={{ transform: `translate(${x}, ${y})`, opacity: dimmed ? 0.16 : 1 }}
      >
        {layoutInfo.pathD ? (
          <path
            className="pd-tl-pill-multi"
            data-mark-index={index}
            d={layoutInfo.pathD}
            fill={pillFill}
            stroke={pillStroke}
            strokeWidth={1}
          />
        ) : (
          <rect
            className={rowSpan > 1 ? "pd-tl-pill-multi" : "pd-tl-bar"}
            data-mark-index={index}
            x={singleRow.leftPx}
            y={dotInsetY + 0.5}
            width={singleRow.rightPx - singleRow.leftPx}
            height={(rowSpan - 1) * ROW_HEIGHT + dotSize - 1}
            rx={dotSize / 2}
            fill={pillFill}
            stroke={pillStroke}
            strokeWidth={1}
          />
        )}
        {members.map((member, memberIndex) => {
          const row = layoutInfo.rows[memberIndex];
          return (
            <circle
              key={`dot-${member.key}`}
              cx={row.dotX}
              cy={memberIndex * ROW_HEIGHT + BAR_HEIGHT / 2}
              r={dotRadius}
              fill={member.colour}
              pointerEvents="none"
            />
          );
        })}
        {members.map((member, memberIndex) => {
          const row = layoutInfo.rows[memberIndex];
          if (row.placement === "dot") return null;
          const isLeft = row.placement === "left";
          const textX = isLeft
            ? row.leftPx + MOMENT_TEXT_PAD
            : row.leftPx + MOMENT_OUTER_PAD + MOMENT_DOT_SIZE + MOMENT_DOT_GAP;
          const textWidth = Math.max(0, row.rightPx - row.leftPx - MOMENT_PILL_CHROME);
          return (
            <foreignObject
              key={`label-${member.key}`}
              x={textX}
              y={memberIndex * ROW_HEIGHT}
              width={textWidth}
              height={BAR_HEIGHT}
              overflow="hidden"
              pointerEvents="none"
            >
              <div
                className="pd-tl-label"
                data-mark-index={index}
                data-member-index={memberIndex}
                style={{ color: onCard, width: "100%", textAlign: isLeft ? "right" : "left" }}
              >
                {member.name}
              </div>
            </foreignObject>
          );
        })}
      </g>
    );
  }

  const width = pct(event.widthPercent);

  const leftPadding = layoutInfo.placement === "right" ? `${layoutInfo.barPx + LABEL_PADDING}px` : `${LABEL_PADDING}px`;
  const rightPadding = layoutInfo.placement === "left" ? `${layoutInfo.barPx + LABEL_PADDING}px` : `${LABEL_PADDING}px`;
  // How far into its `foreignObject` the label starts. The box spans the whole gap between the
  // row's neighbours and opens where the previous item ended, so a label on its bar is exactly the
  // gap's own width in, and one placed to the left ends where the bar begins.
  const leftOffset = `${layoutInfo.placement === "left" ? layoutInfo.availableLeftPx - layoutInfo.textPx : layoutInfo.availableLeftPx}px`;
  // A span starts on the bar like a centred label but is free to run off its end, so its width is
  // the two added together rather than either alone.
  const labelWidth =
    layoutInfo.placement === "center"
      ? `${layoutInfo.barPx}px`
      : layoutInfo.placement === "span"
        ? `${layoutInfo.barPx + layoutInfo.availableRightPx}px`
        : "fit-content";

  const spanning = layoutInfo.placement === "span";
  const centred = layoutInfo.placement === "center";
  // Asked only by the two placements that put glyphs on the bar. Every other label is read against
  // the card and never needs it, and the chart draws hundreds of them.
  const onBar = spanning || centred ? theme.palette.getContrastText(event.colour) : undefined;
  // An open bar tapers to 22% opacity over its trailing `OPEN_FADE_PX`: switch any glyphs reaching
  // into that faded tail to card ink so white text never fades out on light paper.
  const openSolidRatio = event.open ? Math.max(0.4, 1 - OPEN_FADE_PX / Math.max(layoutInfo.barPx, 1)) : 1;
  const openSwitchPx = Math.round(layoutInfo.barPx * (openSolidRatio + (1 - openSolidRatio) * 0.45));
  const splitOnFade = Boolean(event.open && (spanning || centred) && layoutInfo.textPx > openSwitchPx);
  const splitPx = splitOnFade ? openSwitchPx : layoutInfo.barPx;
  const gradientClip = spanning || splitOnFade;

  const labelStyle = {
    paddingLeft: leftPadding,
    paddingRight: rightPadding,
    marginLeft: leftOffset,
    width: labelWidth,
    /**
     * A span (or an open bar whose title runs into the faded tail) crosses from solid bar fill
     * onto card ground, so no single colour has contrast for the whole run — and a halo only
     * softens the mismatch rather than removing it, which shows up worst in the light scheme where
     * the text is dark and the bar beneath it is not.
     *
     * Painting the glyphs with a gradient clipped to the text switches colour at `splitPx` to the
     * pixel, so each half gets the contrast it would have had on its own.
     */
    color: gradientClip ? "transparent" : centred ? onBar : onCard,
    backgroundImage: gradientClip
      ? `linear-gradient(to right, ${onBar} 0 ${splitPx}px, ${onCard} ${splitPx}px)`
      : undefined,
    WebkitBackgroundClip: gradientClip ? "text" : undefined,
    backgroundClip: gradientClip ? "text" : undefined,
  };

  return (
    <g
      className="pd-tl-row"
      style={{ transform: `translate(${x}, ${y})`, opacity: dimmed ? 0.16 : 1 }}
    >
      {/* The bar carries the card as well as the label does. The label is the only thing hittable
          on a row where it sits in the gap beside its bar, which is most of them — and a finger
          aimed at an item aims at the bar, not at the words next to it. Both carry
          `data-mark-index` so the single delegated overlay on the chart SVG anchors directly on
          whichever half the pointer or finger hit. */}
      <rect
        className="pd-tl-bar"
        data-mark-index={index}
        width={width}
        height={BAR_HEIGHT}
        fill={openFill ?? event.colour}
        rx={BAR_RADIUS}
        stroke={openFill ? undefined : paper}
        strokeWidth={openFill ? undefined : 1}
        style={{ width: `max(${width}, ${MIN_BAR_WIDTH}px)`, paintOrder: openFill ? undefined : "stroke" }}
      />
      {/* The label spans the whole gap around its bar, so left to itself it would swallow the
          pointer across most of the chart — including over the bar it sits on. The label re-enables
          events for itself, which is what the delegated hover anchors on. */}
      <foreignObject
        x={foreignObjectX}
        y="0"
        width={totalTextContainerWidth}
        height={BAR_HEIGHT}
        overflow="hidden"
        pointerEvents="none"
      >
        <div
          className="pd-tl-label"
          data-mark-index={index}
          style={labelStyle}
        >
          {event.name}
        </div>
      </foreignObject>
    </g>
  );
};

/**
 * The month/quarter/year scale beneath the grid.
 *
 * Ticks hang from the top rule so they read as direct continuations of the gridlines above them;
 * year labels are rendered as interactive buttons when `onYear` is provided so clicking any year
 * scopes the page to it, matching `Stacked`, `Grid` and `PictureClock`.
 */
const TimeAxis = ({
  ticks,
  density,
  todayPercent,
  hoveredRange,
  onYear,
}: {
  ticks: TimelineTick[];
  density: AxisDensity;
  todayPercent: number | undefined;
  hoveredRange: HoveredRange | undefined;
  onYear?: (year: YearNumber) => void;
}) => {
  const theme = useTheme();
  const visibleTicks = ticks.filter(
    (tick) =>
      tick.level === "year" ||
      (tick.level === "quarter" && density.quarterTicks) ||
      (tick.level === "month" && density.monthTicks),
  );

  return (
    <Box sx={{ position: "relative", height: AXIS_HEIGHT, flexShrink: 0 }}>
      <svg
        height={AXIS_HEIGHT}
        width="100%"
        style={{ display: "block" }}
      >
        {/* Closes the scale off from the grid above it. Without a rule the ticks hang in space, and
            the only thing marking where the chart ends is where the bars happen to stop. */}
        <line
          x1={0}
          x2="100%"
          y1={0.5}
          y2={0.5}
          style={{ stroke: theme.vars.palette.divider }}
        />
        {hoveredRange &&
          (hoveredRange.moment ? (
            <circle
              cx={pct(hoveredRange.xPercent)}
              cy={3}
              r={3.5}
              fill={hoveredRange.colour}
            />
          ) : (
            <rect
              x={pct(hoveredRange.xPercent)}
              y={0}
              width={pct(hoveredRange.widthPercent)}
              height={3}
              rx={1.5}
              fill={hoveredRange.colour}
              style={{ width: `max(${pct(hoveredRange.widthPercent)}, ${MIN_BAR_WIDTH}px)` }}
            />
          ))}
        {visibleTicks.map((tick) => (
          <line
            key={tick.percent}
            x1={pct(tick.percent)}
            x2={pct(tick.percent)}
            y1={0}
            y2={tick.level === "year" ? AXIS_HEIGHT - 2 : tick.level === "quarter" ? 11 : 6}
            style={{ stroke: theme.vars.palette.text.secondary }}
            strokeOpacity={tick.level === "year" ? 0.85 : tick.level === "quarter" ? 0.5 : 0.28}
            strokeWidth={tick.level === "year" ? 1.25 : 1}
          />
        ))}
        {todayPercent !== undefined && (
          <circle
            cx={pct(todayPercent)}
            cy={3}
            r={3}
            style={{ fill: theme.vars.palette.primary.main }}
          />
        )}
      </svg>
      <Box sx={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none" }}>
        {visibleTicks.map((tick) => {
          if (tick.level === "quarter" && density.quarterLabels) {
            return (
              <Typography
                key={`q-${tick.percent}`}
                component="span"
                sx={AXIS_QUARTER_SX}
                style={{ left: pct(tick.percent) }}
              >
                {tick.monthLabel}
              </Typography>
            );
          }
          if (tick.level === "year" && tick.year % density.yearLabelEvery === 0) {
            const label = (
              <Typography
                component="span"
                sx={{ ...NUMERIC_LABEL_SX, fontSize: YEAR_FONT_SIZE, fontWeight: 600, lineHeight: 1.2 }}
              >
                {tick.yearLabel}
              </Typography>
            );
            return onYear ? (
              <ButtonBase
                key={`y-${tick.percent}`}
                onClick={() => onYear(tick.year as YearNumber)}
                aria-label={`In ${tick.year}`}
                sx={axisYearButtonSx}
                style={{ left: pct(tick.percent) }}
              >
                {label}
              </ButtonBase>
            ) : (
              <Box
                key={`y-${tick.percent}`}
                sx={AXIS_YEAR_STATIC_SX}
                style={{ left: pct(tick.percent) }}
              >
                {label}
              </Box>
            );
          }
          return null;
        })}
      </Box>
    </Box>
  );
};
