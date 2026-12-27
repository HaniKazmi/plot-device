import { Box, Card, CardContent, Stack } from "@mui/material";
import Grid from "@mui/material/Grid";
import type { ReactNode } from "react";
import type { CardMediaImageProps, MediaBand, TypedCardMediaImage } from "./Card";
import { FooterComponent, ROW_FOOTER_HEIGHT, STRIP_CAPTION_HEIGHT } from "./CardFooter";
import {
  pictureAtHeight,
  shapeRatioValues,
  shapeToArrangement,
  tiledArtworkSx,
  type ArtworkShape,
} from "./cardArrangement";
import type { CardZoomScope } from "./cardHierarchy";
import { CARD_LIST } from "./cardStep";
import { EXPANDED_CARDS, ExpandableCard } from "./ExpandableCard";
import { Filmstrip, STRIP_GAP } from "./Filmstrip";
import { NothingMatches } from "./NothingMatches";
import { useNothingMatches } from "./nothingMatchesContext";
import { all } from "./population";
import { rowCardSize } from "./rowSizing";
import { CONTAIN_SIDEWAYS_SCROLL } from "./scrollbarSx";
import { SectionHeader } from "./SectionHeader";
import { useStackedCharts } from "./breakpoints";
import { useElementWidth } from "./useElementReading";

const COLLAPSED_CARDS = 6;

/**
 * A strip of media cards, capped so a long list does not render in full.
 *
 * `limit` is passed in because how much fits depends on how the strip is laid out, but it is
 * meant to come from `COLLAPSED_CARDS` / `EXPANDED_CARDS` rather than a literal. Slicing here
 * rather than before the call is what keeps those constants meaningful — a caller that trimmed
 * its own list first would silently ignore any change to them.
 */
export const StatsListGrid = <T,>(
  props: {
    content: T[];
    flexWrap?: { xs: "nowrap"; md: "wrap" | "nowrap" };
    /**
     * Whether this list may lay itself out as a filmstrip where the width calls for one — which is
     * every width below `md`, decided here rather than by the caller because it is the same answer
     * for all of them. A fullscreen list says no: a strip is a row read sideways, and what a reader
     * expanded a card to get is the whole list at once.
     */
    strip?: boolean;
    cardKey: (t: T) => string;
    labelComponent: (t: T) => string[][];
    /** A strip card's caption where the labels' first row is not it — a grouped list's figure. */
    captionOf?: (t: T) => string[];
    /**
     * Each card's own shape, for a strip mixing shapes. A portrait card then stands its caption
     * down the picture's right edge rather than under it — narrow where a banner is short, it takes
     * the card's whole height under the band and leaves its date to a spine beside it — and the
     * strip hands the card that shape itself, so the card is arranged beside its caption whatever
     * its `MediaComponent` declares.
     */
    stripShapeOf?: (t: T) => ArtworkShape;
    chipComponent?: (t: T) => CardMediaImageProps["chip"];
    /** What a card's artwork opens instead of the item's own card — see `CardMediaImageProps`. */
    onOpen?: (t: T) => void;
    /** The accessible name of a card that opens something else — see `CardMediaImageProps`. */
    openLabelOf?: (t: T) => string;
    /** Initial zoom scope passed to `MediaComponent` per card. */
    initialScopeOf?: (t: T) => CardZoomScope | undefined;
    /** Whether each card's footer carries a chevron indicating it fronts a group. */
    chevron?: boolean;
    shape?: ArtworkShape;
    /** A band along the top of each card, and its height — see `CardMediaImageProps.mediaBand`. */
    band?: MediaBand<T>;
    divider?: boolean;
    MediaComponent: TypedCardMediaImage<T>;
    /**
     * The header over the cards, handed how many are drawn. Built here rather than above the
     * grid because only the grid knows: a sized row's cap is stated in rows, and how many cards
     * those hold follows from the width it measures.
     */
    header?: (shown: number) => ReactNode;
    /** Rendered when the list itself is empty while the page still has data (e.g. a stepped date). */
    empty?: ReactNode;
  } & GridLimit,
) => {
  const { content, flexWrap, cardKey, labelComponent, captionOf, chipComponent, shape, band, divider, MediaComponent } =
    props;
  const { onOpen, openLabelOf, stripShapeOf } = props;
  // The row's own width, which only a sized row reads: a grid needs none, and the observer is
  // only attached to the element a sized row renders.
  const [rowRef, rowWidth] = useElementWidth<HTMLDivElement>();
  // The same width a chart stops sharing its row at, and read as a value for the same reason: it
  // decides which layout the cards mount under, and a first render taking the desktop answer would
  // mount every card in a grid and remount it in a strip a frame later, asking for each picture
  // twice and sampling each of them twice with it.
  const narrow = useStackedCharts();
  const { active: nothing } = useNothingMatches();
  const cell = cellOf(props, rowWidth, band?.height ?? 0, (props.strip ?? false) && narrow, shape);
  const limit = limitOf(props.limit, cell);

  // A sized row is not filled until it has been measured: the layout effect reads the width
  // before paint, so the empty row is never seen, where rendering the cards at a fallback size
  // first would build every one of them twice — a drill-down is up to five hundred. Read off the
  // cell and not the props, since a list laid out as a strip measures nothing and would otherwise
  // wait forever for a width nothing is reading.
  const drawn = "rowSize" in cell && rowWidth === undefined ? [] : content.slice(0, limit);
  const cards = drawn.map((entry, index) => (
    <StatsListCard
      key={cardKey(entry)}
      item={entry}
      labels={labelComponent(entry)}
      captionText={captionOf?.(entry)}
      stripShape={stripShapeOf?.(entry)}
      chip={chipComponent?.(entry)}
      onOpen={onOpen && (() => onOpen(entry))}
      openLabel={openLabelOf?.(entry)}
      initialScope={props.initialScopeOf?.(entry)}
      chevron={props.chevron}
      cell={cell}
      shape={shape}
      band={band}
      divider={divider}
      deferPaint={index >= 12}
      MediaComponent={MediaComponent}
    />
  ));

  return (
    <>
      {props.header?.(drawn.length)}
      <CardContent>
        {content.length === 0 && nothing ? (
          <NothingMatches />
        ) : content.length === 0 && props.empty ? (
          props.empty
        ) : "strip" in cell ? (
          // Measured for the same reason the sized row is: the strip's card count is solved from
          // the width it has, and a first frame at the stated height is not seen.
          <Box ref={rowRef}>
            <Filmstrip height={cell.strip.height}>{cards}</Filmstrip>
          </Box>
        ) : "rowSize" in cell ? (
          <Box
            ref={rowRef}
            {...CARD_LIST}
            sx={{
              display: "flex",
              flexWrap: flexWrap ?? "wrap",
              gap: `${ROW_GAP}px`,
              overflow: "auto",
              // Below `md` the row does not wrap, so its own flick is the page's to lose.
              ...CONTAIN_SIDEWAYS_SCROLL,
            }}
          >
            {cards}
          </Box>
        ) : (
          <Grid
            container
            spacing={1}
            {...CARD_LIST}
            sx={{
              overflow: "auto",
              // Below `md` the strip does not wrap, so its own flick is the page's to lose.
              ...CONTAIN_SIDEWAYS_SCROLL,
              flexWrap,
            }}
          >
            {cards}
          </Grid>
        )}
      </CardContent>
    </>
  );
};

/** Column spans per breakpoint for a list laid out as a grid: the strip's and the dialog's. */
export interface GridListLayout {
  pictureWidth: PictureSpans;
  dialogPictureWidth: [number, number, number];
}

/**
 * How a row of one-size cards is sized, in the terms its caller knows: the narrowest a card may
 * be, and how tall the picture stands at a width. The band, the footer and the border are the
 * list's own — it draws the first two and adds the third — so the list adds those to what the
 * caller states, and a caller says nothing about a footer it never sees. Both figures are the
 * card inside its border.
 */
export interface CardRowSizing {
  minWidth: number;
  pictureHeightFor: (width: number) => number;
}

/**
 * How a list lays its cards out, one way or the other.
 *
 * A grid seats every card in a cell at stated column spans. A sized row gives every card one
 * size, for a list whose cards declare a shape per item: the picture is sized by its shape and
 * the words take what it leaves, so a row mixing banners with posters is one height with no card
 * carrying ground under a shorter picture (`CardMediaImageProps.rowSize`). That size is solved
 * against the row's measured width (`rowCardSize`), so a whole number of cards fill it, and a
 * column span then means nothing to it. A union rather than two optional props, so a caller
 * cannot hand a sized row spans it will never read, and which mode a list is in can be read off
 * its props.
 */
/**
 * A grid card's column spans at `xs`, `sm` and `md`, and optionally `lg`: a poster list packs six
 * to a row on a wide desktop, where at 900px six are 133px each and a card's two-cell footer row
 * breaks inside its own words.
 */
export type PictureSpans = [number, number, number, number?];

export type GridLayout = { pictureWidth: PictureSpans; rowSizing?: never };
export type RowLayout = { rowSizing: CardRowSizing; pictureWidth?: never };
export type CardLayout = GridLayout | RowLayout;

/**
 * The layout with how many cards it draws. A grid is capped in cards. A sized row may be capped in
 * rows instead, since how many cards a row holds follows from its measured width and any count of
 * cards would leave the last row part-filled at most widths.
 */
type GridLimit = (GridLayout & { limit: number }) | (RowLayout & { limit: number | { rows: number } });

/**
 * `CardLayout` for a list that also opens a dialog: a grid states a second set of spans, and a
 * sized row may state its collapsed cap in rows (`collapsedRows`), which then stands in for
 * `collapsed`.
 */
export type StatListLayout =
  | (GridListLayout & { rowSizing?: never; collapsedRows?: never })
  | { rowSizing: CardRowSizing; collapsedRows?: number; pictureWidth?: never; dialogPictureWidth?: never };

export interface StatListBaseProps<T> {
  icon: ReactNode;
  title: string;
  controls?: ReactNode;
  content: T[];
  /**
   * The cut the header states, worded by the caller — a shell cannot know it is counting seasons.
   * It is given how many cards are actually drawn as well as how many there are, because a sized
   * row's count follows from the width it measures.
   *
   * Asked only of the dialog. Collapsed, the cut is already the card's own control — "All 1,539 ›"
   * is the figure and the way to it in one object — and a header stating "10 of 1,539" beside it
   * says the same thing twice. The dialog has no such control, its own being the way out, so a cut
   * the expanded cap still makes is stated as a figure or not at all.
   */
  count?: (shown: number, total: number) => string;
  /**
   * How many cards the collapsed strip holds, where `COLLAPSED_CARDS` is the wrong number for how
   * this one is laid out. The cap still applies inside the shell — a caller that sliced its own
   * list would make the constant a no-op for it — so what is passed is the limit and never the
   * list. A sized row states its cap in rows instead (`StatListLayout`), since how many cards it
   * fits is not known until it is measured.
   */
  collapsed?: number;
  width: [number, number, number];
  nameComponent: (t: T) => string;
  labelComponent: (t: T) => string[][];
  /** See `StatsListGrid`. */
  captionOf?: (t: T) => string[];
  /** See `StatsListGrid`. */
  stripShapeOf?: (t: T) => ArtworkShape;
  MediaComponent: TypedCardMediaImage<T>;
  chipComponent?: (t: T) => CardMediaImageProps["chip"];
  /** See `StatsListGrid`: what a card's artwork opens instead of the item's own card. */
  onOpen?: (t: T) => void;
  /** See `StatsListGrid`: the accessible name of a card that opens something else. */
  openLabelOf?: (t: T) => string;
  /** See `StatsListGrid`. */
  initialScopeOf?: (t: T) => CardZoomScope | undefined;
  /** See `StatsListGrid`. */
  chevron?: boolean;
  shape?: ArtworkShape;
  /** See `StatsListGrid`: a band along the top of each card. */
  band?: MediaBand<T>;
  divider?: boolean;
  wrap?: boolean;
  /** Rendered when this list is empty while the page still has data. */
  empty?: ReactNode;
}

export type StatsListProps<T> = StatListBaseProps<T> & StatListLayout;

export const StatList = <T,>(props: StatsListProps<T>) => {
  const { icon, title, content, width, nameComponent, chipComponent, labelComponent, count, controls } = props;
  // Read off the props rather than defaulted in the pattern, which bails the component out of the
  // React Compiler.
  const wrap = props.wrap ?? true;
  const collapsed = props.collapsed ?? COLLAPSED_CARDS;
  // The layout and the cap the grid applies. The dialog lifts the cap to its own, and so does a
  // non-wrapping strip, which scrolls sideways instead of clipping and so holds the expanded count
  // without the card growing; a grid then takes the dialog's spans where it states a second set.
  const grid = (isDialog: boolean): GridLimit => {
    const everything = isDialog || !wrap;
    if (props.rowSizing) {
      const rows = props.collapsedRows;
      return {
        rowSizing: props.rowSizing,
        limit: everything ? EXPANDED_CARDS : rows !== undefined ? { rows } : collapsed,
      };
    }
    return {
      pictureWidth: isDialog ? props.dialogPictureWidth : props.pictureWidth,
      limit: everything ? EXPANDED_CARDS : collapsed,
    };
  };
  return (
    <Grid
      size={{
        xs: width[0],
        sm: width[1],
        md: width[2],
      }}
    >
      <ExpandableCard
        title={title}
        sx={{ height: "100%" }}
        // A floor, since a cap in rows holds at least a card a row; the header below drops the
        // toggle once it knows everything is already drawn.
        expandable={content.length > (props.collapsedRows ?? collapsed)}
        // The worded cut, except where the strip already draws everything: a non-wrapping strip
        // scrolls sideways and holds the whole list, so its control opens a bigger view of what is
        // already there rather than the part that was left out.
        cutLabel={wrap ? all(content.length) : undefined}
        renderContent={(isDialog, toggle) => (
          <StatsListGrid
            content={content}
            header={(shown) => (
              <SectionHeader
                title={title}
                icon={icon}
                count={isDialog ? count?.(shown, content.length) : undefined}
                // With nothing but the toggle in it, the slot is one icon button and stays beside
                // the title: a row of its own for it is a blank line with an icon at the end.
                compactActions={!controls}
                action={
                  <Stack
                    direction="row-reverse"
                    spacing={1}
                    sx={{ alignItems: "center" }}
                  >
                    {(isDialog || !wrap || shown < content.length) && toggle}
                    {controls}
                  </Stack>
                }
              />
            )}
            // Below `md` the cards stand in a filmstrip instead, which the fullscreen list does not
            // take: what a reader expanded a card to get is the whole list at once.
            strip={!isDialog}
            flexWrap={isDialog ? undefined : { xs: "nowrap", md: wrap ? "wrap" : "nowrap" }}
            cardKey={(entry) => `${title}-statslistcard-${nameComponent(entry)}`}
            labelComponent={labelComponent}
            captionOf={props.captionOf}
            stripShapeOf={props.stripShapeOf}
            chipComponent={chipComponent}
            onOpen={props.onOpen}
            openLabelOf={props.openLabelOf}
            initialScopeOf={props.initialScopeOf}
            chevron={props.chevron}
            shape={props.shape}
            band={props.band}
            divider={props.divider}
            empty={props.empty}
            MediaComponent={props.MediaComponent}
            {...grid(isDialog)}
          />
        )}
      />
    </Grid>
  );
};

/** The outlined card's border, which a sized card's inner size is short by on each side. */
const CARD_BORDER = 1;

/** The gap between sized cards, in pixels: one spacing unit, stated so the sizing can count it. */
const ROW_GAP = 8;

/**
 * How tall a strip card's picture stands where the strip cannot solve it: before the row is
 * measured, and on a row mixing shapes, where no one width fills it a whole number of times. At
 * 120px a banner is 213px across and a poster 82.
 */
const STRIP_PICTURE_HEIGHT = 120;

/**
 * The card width a strip aims for, by the shape its cards share, and the fewest it shows.
 *
 * A strip fills its row with a whole number of cards, so the row's edge never cuts a picture, and
 * the count follows the width: a phone's 358px row holds three posters of 113 (a screen of 82px
 * posters at a stated height shows four and a half, the fifth cut, and the same five at a tablet's
 * 718 leave the right third of the row bare). The target is the width the card reads well at —
 * a poster at 120 stands 176 tall — and the floor is what a phone must show of a shelf to read it
 * as one: three posters, two banners.
 */
const STRIP_TARGET = { beside: { width: 120, fewest: 3 }, stacked: { width: 220, fewest: 2 } } as const;

/**
 * The picture height that seats a whole number of one shape's cards across a measured row.
 *
 * As many as the target width allows, never fewer than the floor; the width left to each card
 * less its two borders is the picture's, and the height follows from the shape's ratio, which every
 * picture on a strip is cropped to.
 */
const stripPictureHeight = (rowWidth: number, shape: ArtworkShape): number => {
  const target = STRIP_TARGET[shapeToArrangement(shape)];
  const perView = Math.max(target.fewest, Math.floor((rowWidth + STRIP_GAP) / (target.width + STRIP_GAP)));
  const pictureWidth = Math.floor((rowWidth - (perView - 1) * STRIP_GAP) / perView) - 2 * CARD_BORDER;
  return Math.round(pictureWidth / shapeRatioValues[shape]);
};

/** What one card is seated by: its outer size in a sized row, its column spans in a grid, or the
 * height of the strip it stands in, where its width is its own artwork's. */
type CardCell =
  | { rowSize: { width: number; height: number; count: number } }
  | { pictureWidth: PictureSpans }
  | { strip: { pictureHeight: number; height: number } };

/**
 * A grid's cell is its spans as stated. A sized row's is solved from what the caller stated —
 * the card inside its border, the picture's height at a width — with what this shell adds on top:
 * the band it draws over the picture, the one-line footer it draws under a banner, and the
 * outlined border on each side. The row is solved on that outer size, which is what the card's
 * box takes; the card hands its media the inner one back.
 *
 * A strip answers before either of them and for both of them alike, since neither a column span nor
 * a solved row width means anything to a row that fixes a height and lets each shape take its own
 * width. What it states is the whole card: the band, the picture, the caption and the border, which
 * is what `Filmstrip` puts on every child so a banner and a poster stand at one height.
 */
const cellOf = (
  layout: CardLayout,
  rowWidth: number | undefined,
  bandHeight: number,
  strip: boolean,
  shape: ArtworkShape | undefined,
): CardCell => {
  if (strip) {
    const pictureHeight =
      shape !== undefined && rowWidth !== undefined ? stripPictureHeight(rowWidth, shape) : STRIP_PICTURE_HEIGHT;
    return {
      strip: {
        pictureHeight,
        height: bandHeight + pictureHeight + STRIP_CAPTION_HEIGHT + 2 * CARD_BORDER,
      },
    };
  }
  if (!layout.rowSizing) return { pictureWidth: layout.pictureWidth };
  const { minWidth, pictureHeightFor } = layout.rowSizing;
  return {
    rowSize: rowCardSize(
      {
        minWidth: minWidth + 2 * CARD_BORDER,
        heightFor: (width) =>
          bandHeight + pictureHeightFor(width - 2 * CARD_BORDER) + ROW_FOOTER_HEIGHT + 2 * CARD_BORDER,
      },
      rowWidth,
      ROW_GAP,
    ),
  };
};

/**
 * How many cards a list draws, from the cap its caller stated and the layout that cap lands in.
 *
 * A cap in rows is the solved row's count times over, since only the measured row knows how many
 * cards fill it. A strip has no rows to multiply — it is one row however long — so a cap stated in
 * them falls back to the count every other strip in the app shows, which is what keeps a phone's
 * Recently Finished the same six cards as its neighbours rather than the two its measured row held.
 */
const limitOf = (limit: number | { rows: number }, cell: CardCell): number => {
  if (typeof limit === "number") return limit;
  if ("rowSize" in cell) return limit.rows * cell.rowSize.count;
  return COLLAPSED_CARDS;
};

/** A spined strip card's picture at its own width, where the beside arrangement gives it half. */
const STRIP_SPINE_CARD_SX = { "& > .MuiCardActionArea-root": { width: "auto" } } as const;

const StatsListCard = <T,>({
  item,
  labels,
  captionText,
  stripShape,
  chip,
  onOpen,
  openLabel,
  initialScope,
  chevron,
  cell,
  shape,
  band,
  divider,
  deferPaint,
  MediaComponent,
}: {
  item: T;
  labels: string[][];
  captionText?: string[];
  stripShape?: ArtworkShape;
  chip?: CardMediaImageProps["chip"];
  onOpen?: () => void;
  openLabel?: string;
  initialScope?: CardZoomScope;
  chevron?: boolean;
  cell: CardCell;
  shape?: ArtworkShape;
  band?: MediaBand<T>;
  divider?: boolean;
  deferPaint?: boolean;
  MediaComponent: TypedCardMediaImage<T>;
}) => {
  const rowSize = "rowSize" in cell ? cell.rowSize : undefined;
  const hasChevron = chevron ?? onOpen !== undefined;

  // A strip fixes the height and each shape keeps its own width, so the card is built from the
  // picture out rather than seated in a cell: `Filmstrip` states the height on it, the picture
  // takes what the band and the caption leave, and the width follows from the artwork's ratio.
  if ("strip" in cell) {
    const spine = stripShape !== undefined && shapeToArrangement(stripShape) === "beside";
    // A caption down the side takes none of the height, so the picture takes that too.
    const pictureHeight = cell.strip.pictureHeight + (spine ? STRIP_CAPTION_HEIGHT : 0);

    return (
      <Card variant="outlined">
        <MediaComponent
          item={item}
          initialScope={initialScope}
          onOpen={onOpen}
          openLabel={openLabel}
          mediaBand={band && { node: band.render(item), height: band.height }}
          // The words go under the picture unless the list asks for a spine. The arrangement rule
          // seats a poster's beside it, which on a card 82px wide is a column of two characters —
          // and a strip has imposed no width for that rule to reason about in the first place. A
          // spine is the one column narrow enough to stand beside one, its date set down it; the
          // picture is then its own width at the card's height rather than half the card.
          mediaLayout={spine ? undefined : "stacked"}
          shape={spine ? stripShape : undefined}
          cardSx={spine ? STRIP_SPINE_CARD_SX : undefined}
          // Held as the grid's cards are, so a picture that has not loaded still holds the width
          // its shape gives it at this height and the strip does not close up and reopen as the
          // files land.
          sx={shape ? pictureAtHeight(shape, pictureHeight) : { height: pictureHeight, width: "auto" }}
          // The corner badge is a fixed few dozen pixels of type, which reads as a badge over a
          // banner 213px wide at this height and as a covered picture over a poster 82px wide —
          // wider than the card can hold, so the badge is clipped as well as covering what it is
          // a badge for. Landscape artwork keeps it; the rest state the same fact in the card the
          // picture opens.
          chip={shape === undefined || shapeToArrangement(shape) === "stacked" ? chip : undefined}
          lazy
          extractColour
          footerComponent={
            <FooterComponent
              labels={labels}
              caption
              captionText={captionText}
              // As on the grid's own cards: a card whose press opens a group rather than the item
              // in it says so, and a strip is where a phone reads a grouped list.
              chevron={hasChevron}
            />
          }
        />
      </Card>
    );
  }

  const card = (
    <Card
      variant="outlined"
      // A container, so the footer's rows can size their type to the card they are in rather
      // than to a breakpoint that says nothing about how many cards share the row.
      sx={{ height: "100%", containerType: "inline-size" }}
    >
      <MediaComponent
        item={item}
        initialScope={initialScope}
        // The card inside the border, which is what the row's size is spent on, and the footer
        // this list draws under a banner, which is what the picture's height is short by.
        rowSize={
          rowSize && {
            height: rowSize.height - 2 * CARD_BORDER,
            footerHeight: ROW_FOOTER_HEIGHT,
          }
        }
        mediaBand={band && { node: band.render(item), height: band.height }}
        // Applied here rather than handed on as `shape`, which `CardMediaImage` also takes and
        // means something else by: there it selects the arrangement, and this card supplies a
        // footer, so forwarding it would seat every poster's words in a column beside it —
        // the layout the Omnibus's mixed rows are alone in wanting.
        //
        // Held firmly and cropped to the shape, a cover included: these cards stand side by side,
        // and one a few percent off its shape would stand at a different size from its
        // neighbours for a reason no reader can see.
        sx={{ ...(shape && tiledArtworkSx(shape)), flexShrink: 0 }}
        chip={chip}
        onOpen={onOpen}
        openLabel={openLabel}
        // A dialog list can run to hundreds of cards; off-screen artwork loads as it scrolls
        // into view rather than all at once on open.
        lazy
        extractColour
        footerComponent={
          <FooterComponent
            labels={labels}
            divider={divider}
            // The glyph follows the handle rather than being asked for separately, so a card that
            // opens something other than its own item cannot fail to say so.
            chevron={hasChevron}
          />
        }
      />
    </Card>
  );

  // At one card size, a card is a flex item of that size; otherwise a grid cell. Dynamic width and
  // height ride in `style` so resizing a 500-card drill-down never mints new Emotion classes, and
  // off-screen cards below the fold skip layout/paint until scrolled near.
  if (rowSize)
    return (
      <Box
        style={{
          flex: "0 0 auto",
          width: rowSize.width,
          height: rowSize.height,
          ...(deferPaint
            ? { contentVisibility: "auto", containIntrinsicSize: `${rowSize.width}px ${rowSize.height}px` }
            : undefined),
        }}
      >
        {card}
      </Box>
    );

  const { pictureWidth } = cell as Extract<CardCell, { pictureWidth: unknown }>;
  return (
    <Grid
      size={{
        xs: pictureWidth[0],
        sm: pictureWidth[1],
        md: pictureWidth[2],
        lg: pictureWidth[3],
      }}
      sx={{
        flexShrink: 0,
      }}
    >
      {card}
    </Grid>
  );
};
