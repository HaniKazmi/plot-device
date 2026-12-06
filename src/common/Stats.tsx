import {
  Box,
  Card,
  CardContent,
  CardHeader,
  Dialog,
  Divider,
  IconButton,
  Stack,
  type SxProps,
  type Theme,
  Typography,
} from "@mui/material";
import Grid from "@mui/material/Grid";
import { useHoverDim } from "./hoverDim";
import { format } from "../utils/mathUtils";
import { all, stated } from "./population";
import { groupTotals } from "./statsData";
import {
  FooterComponent,
  ROW_FOOTER_HEIGHT,
  STRIP_CAPTION_HEIGHT,
  type CardMediaImageProps,
  type MediaBand,
  type TypedCardMediaImage,
} from "./Card";
import type { CardZoomScope } from "./cardHierarchy";
import { ProportionalBar } from "./ProportionalBar";
import { INLINE_SWATCH_SIZE, Swatch } from "./Swatch";
import { dimSx, LABEL_SX, MUTED_FIGURE_SX } from "./typography";
import { NothingMatches } from "./NothingMatches";
import { useNothingMatches } from "./nothingMatchesContext";
import { SectionHeader } from "./SectionHeader";
import {
  pictureAtHeight,
  shapeRatioValues,
  shapeToArrangement,
  tiledArtworkSx,
  type ArtworkShape,
} from "./cardArrangement";
import { rowCardSize } from "./rowSizing";
import { Filmstrip, STRIP_GAP } from "./Filmstrip";
import { useElementWidth } from "./useElementWidth";
import { CONTAIN_SIDEWAYS_SCROLL } from "./scrollbarSx";
import { useStackedCharts } from "./breakpoints";
import type { ReactNode } from "react";
import type { Colour } from "../utils/types";
import { scopeLabel } from "./scope";
import type { YearType } from "./filterReducer";
import { CURRENT_YEAR, type YearNumber } from "./date";
import { Fullscreen, Timer, Update } from "@mui/icons-material";
import { CutButton } from "./SelectionComponents";
import { useDialogMount } from "./useDialogMount";
import { SheetBar } from "./SheetBar";
import { CARD_LIST } from "./cardStep";

type StatCardSpan = { xs?: number; sm?: number; md?: number | "grow" };

/** The container a stat card's figures are laid out against: the card's own width, not the screen's. */
const STAT_CARD = "stat-card";

/**
 * From this width a card's figures stand abreast, each over its word; under it they read down as a
 * ledger, the figure and its word on one line and the lines under each other.
 *
 * The card's width rather than the screen's, because how wide a card is follows how many share its
 * row and where the row stands: a phone's half row is 175px, a band of four at 1,133 gives each 265,
 * and the column beside the Omnibus's Now band is 193. Abreast, every figure takes an equal share and
 * the widest decides: Books' 204,111 pages is 94px of a third, a card of 316 with its inset, and a
 * figure that does not fit its share runs into the next one.
 *
 * One width for every card whatever it counts, so cards of one width are one form: a band holding a
 * ledger of three beside two figures abreast reads as two kinds of card.
 */
const FIGURES_ABREAST = `@container ${STAT_CARD} (min-width: 320px)`;

const STAT_CARD_SX = { height: "100%", containerType: "inline-size", containerName: STAT_CARD } as const;
const SCOPED_STAT_CARD_SX = {
  ...STAT_CARD_SX,
  // Inset, so the rule stands inside the card's own border rather than adding a pixel to its box: a
  // lit card in a stretched row must not stand taller than the one beside it.
  boxShadow: (theme: Theme) => `inset 0 3px 0 0 ${theme.vars.palette.primary.main}`,
  borderColor: "primary.main",
} as const;
const FIGURES_SX = {
  flexDirection: "column",
  [FIGURES_ABREAST]: { flexDirection: "row", justifyContent: "space-evenly" },
} as const;
const FIGURE_SX = {
  display: "flex",
  // Its own height in a ledger, an equal share of the row abreast: a share of the height would
  // spread two lines apart down a card sized by the tallest one beside it.
  flex: "0 0 auto",
  // In a ledger the word sits on the figure's own baseline rather than under it, and wraps beneath
  // it where the two are wider than the card.
  alignItems: "baseline",
  flexWrap: "wrap",
  columnGap: 0.75,
  [FIGURES_ABREAST]: { flexDirection: "column", flex: "1 1 0", alignItems: "stretch", columnGap: 0 },
} as const;
const FIGURE_TEXT_SX = { textAlign: "left", [FIGURES_ABREAST]: { textAlign: "center" } } as const;
// The rule between two figures abreast. In a ledger they are under each other, where a vertical
// rule would stand across them.
const FIGURE_RULE_SX = { display: "none", [FIGURES_ABREAST]: { display: "block" } } as const;

export const StatCard = ({
  icon,
  title,
  action,
  content,
  span,
  scoped,
}: {
  icon: ReactNode;
  title: ReactNode;
  action?: ReactNode;
  content: [string, number][];
  /**
   * That this card is the reading the whole page is filtered to, drawn as a rule along its top
   * edge in the tab's own primary.
   *
   * The band states two readings of one library side by side and only one of them is what the
   * charts, the timeline and the wall below are counting. The card the page is scoped to is the
   * figure a reader carries down the page, so it is marked where it stands and not only on the
   * control that set it.
   */
  scoped?: boolean;
  /**
   * The cell this card takes, where the band's default pairing would leave it standing alone.
   *
   * A band of four pairs cleanly at every width; one of three leaves its last card beside a gap,
   * which reads as a card that lost its neighbour rather than as one the row has no more of.
   * Stated per card because only the caller knows how many it is placing.
   */
  span?: StatCardSpan;
}) => {
  const formattedContent = (
    <Stack
      divider={
        <Divider
          orientation="vertical"
          flexItem
          sx={FIGURE_RULE_SX}
        />
      }
      sx={FIGURES_SX}
    >
      {content.map(([key, val]) => (
        <Box
          key={key}
          sx={FIGURE_SX}
        >
          <Typography
            variant="h5"
            // A row of figures that refresh under the filters, so proportional digits would move
            // each one sideways as its own width changed while its neighbours stood still.
            sx={[FIGURE_TEXT_SX, { fontVariantNumeric: "tabular-nums" }]}
          >
            {format(val)}
          </Typography>
          <Typography
            variant="subtitle2"
            sx={[FIGURE_TEXT_SX, { color: "text.secondary" }]}
          >
            {key}
          </Typography>
        </Box>
      ))}
    </Stack>
  );
  return (
    <Grid
      size={{
        // Two to a row on a phone. A vitals band is four cards and a full-width band or two, so at
        // one card a row the figures a tab opens with run two screens deep before the first chart.
        xs: 6,
        sm: 6,
        // A quarter is only right for a row of four. A domain's vitals band varies its card
        // count with what the sheet holds — the Omnibus opens with as few as two — so a fixed
        // quarter leaves whatever the row is short of four as a gap. `"grow"` divides the row instead
        // of naming a fraction of it, which is what keeps three cards at a third and two at a
        // half without a card count to branch on.
        md: "grow",
        ...span,
      }}
    >
      <Card sx={scoped ? SCOPED_STAT_CARD_SX : STAT_CARD_SX}>
        <CardHeader
          title={title}
          avatar={icon}
          sx={{ paddingBottom: "5px" }}
          action={action}
          slotProps={{
            title: { variant: "h6" },
          }}
        />
        <CardContent sx={{ paddingTop: "5px" }}>{formattedContent}</CardContent>
      </Card>
    </Grid>
  );
};

/**
 * Each `statsData` total is already keyed by the label it renders under, in display order, so the
 * key is the word and only its case is this layer's.
 */
const statRows = (stats: Record<string, number>): [string, number][] =>
  Object.entries(stats).map(([key, value]) => [key[0].toUpperCase() + key.slice(1), value]);

export const StatSummary = ({
  icon,
  title,
  stats,
}: {
  icon: ReactNode;
  title: string;
  stats: Record<string, number>;
}) => (
  <StatCard
    icon={icon}
    title={title}
    content={statRows(stats)}
  />
);

/**
 * The pair of year cards every tab opens its vitals band with: the library up to a year, and the
 * library inside it.
 *
 * Neither card is a control. The scope is one page-wide reading and it is set in the rail, which
 * stays on screen past the band; here the pair states the two readings side by side and the one
 * the page is filtered to wears the lit rule, so a reader who has scrolled to the wall and back
 * can see which of the two figures the rest of the page is counting.
 *
 * They are one component rather than two placed side by side at each of the five call sites,
 * because everything that makes them a pair is fixed — the two icons, the wording of each title
 * and which of them the scope lights. What a tab varies is the two sets of figures it counts, and
 * a tab that stated the rest again could state it differently.
 *
 * A fragment rather than a container: they are two cards of the band they sit in, beside whatever
 * else that tab puts there, not a group within it.
 */
export const YearVitalsPair = ({
  yearTo,
  yearType,
  allTime,
  inYear,
  span,
}: {
  yearTo: YearNumber;
  yearType: YearType;
  allTime: Record<string, number>;
  inYear: Record<string, number>;
  /** The cell each of the two takes, as `StatCard`'s own. */
  span?: StatCardSpan;
}) => (
  <>
    <StatCard
      icon={<Timer />}
      // Each card titles itself with the reading it stands for rather than with the page's, so
      // the two read as a pair whichever one is lit: the same words the rail's picker states,
      // through the same rule, so the control and the card it lights cannot word one scope twice.
      title={scopeLabel(yearTo, "upto", CURRENT_YEAR)}
      scoped={yearType === "upto"}
      content={statRows(allTime)}
      span={span}
    />
    <StatCard
      icon={<Update />}
      title={scopeLabel(yearTo, "matching", CURRENT_YEAR)}
      scoped={yearType === "matching"}
      content={statRows(inYear)}
      span={span}
    />
  </>
);

/**
 * How many cards a strip shows collapsed, and how many its fullscreen dialog shows.
 *
 * The collapsed figure is what a half-width card holds without growing past the charts beside it;
 * a strip laid out differently passes its own through `StatList`'s `collapsed`.
 */
const COLLAPSED_CARDS = 6;
export const EXPANDED_CARDS = 500;

/**
 * A card that can also present itself fullscreen.
 *
 * `renderContent` is called twice — once inline, once for the dialog — and is handed the
 * expand/collapse control to place wherever its header wants it. Only the body is gated on
 * `useDialogMount`'s `mounted`, so a strip of media cards is not built a second time behind a
 * closed dialog while the one `Dialog` this card holds stays where it is.
 *
 * `cutLabel` is what the card's own control reads where the card is showing fewer than it holds:
 * "All 1,539 ›" in place of the ⤢, so the figure and the way to the rest of it are one object and
 * the header stops stating "10 of 1,539" beside an icon that says nothing about how much is behind
 * it. Left off — a wall drawing everything, a gallery whose shelves all fit — the icon stands,
 * there being no figure to word.
 *
 * The dialog carries no control of its own: it opens with the `SheetBar` every layer wears, whose
 * ✕ is the way out at every width. The bar names the card as well, which the content's own
 * `SectionHeader` then states again directly below — the header cannot be dropped, since it is
 * where the card's controls live, and a layer that does not name itself is the thing the bar
 * exists to fix.
 */
export const ExpandableCard = ({
  renderContent,
  title,
  expandable: expandableProp,
  cutLabel,
  sx,
}: {
  renderContent: (isDialog: boolean, toggle: ReactNode) => ReactNode;
  /** What the layer is, for its bar. */
  title: string;
  expandable?: boolean;
  /** The worded cut, from `common/population.ts`'s `all` — see above. */
  cutLabel?: string;
  sx?: SxProps<Theme>;
}) => {
  // Applied after the pattern: a default inside it bails the component out of the React Compiler.
  const expandable = expandableProp ?? true;
  const dialog = useDialogMount();

  // The card's own control, and the dialog's nothing: the layer's bar carries the ✕ instead, which
  // also answers for a caller whose content shrinks while it is open — a select switching to a
  // category with fewer groups — where a control in the header would go with the content.
  const toggle = expandable ? (
    cutLabel ? (
      <CutButton
        label={cutLabel}
        onClick={dialog.show}
      />
    ) : (
      <IconButton
        aria-label="Expand"
        onClick={dialog.show}
      >
        <Fullscreen />
      </IconButton>
    )
  ) : null;

  return (
    <Card sx={sx}>
      {renderContent(false, toggle)}
      <Dialog
        open={dialog.open}
        fullScreen
        // Escape and a press outside leave the sheet, as every other dialog in the app answers to.
        onClose={dialog.hide}
        slotProps={{ transition: { onExited: dialog.onExited } }}
      >
        {dialog.mounted && (
          <>
            <SheetBar
              title={title}
              onClose={dialog.hide}
            />
            {renderContent(true, null)}
          </>
        )}
      </Dialog>
    </Card>
  );
};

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
  const cards = drawn.map((entry) => (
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

  // At one card size, a card is a flex item of that size; otherwise a grid cell.
  if (rowSize) return <Box sx={{ flex: "0 0 auto", width: rowSize.width, height: rowSize.height }}>{card}</Box>;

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

/**
 * The card the vitals bands sit in — one card however many bands a domain stacks in it.
 *
 * A band has no card of its own because two of them side by side spent most of a screen saying
 * what the library is made of. Sharing the card is what makes them read as one figure at one
 * altitude rather than as two competing summaries.
 */
export const VitalsCard = ({ children }: { children: ReactNode }) => (
  <Grid size={12}>
    <Card sx={{ height: "100%" }}>
      <CardContent sx={{ ":last-child": { paddingBottom: 2 } }}>
        <Stack spacing={2}>{children}</Stack>
      </CardContent>
    </Card>
  </Grid>
);

/** The container a totals band's legend is laid out against: the band's own width. */
const TOTALS = "totals";
/**
 * From this width the legend wraps along a line; under it the entries are a list, one a line with
 * the count at the right edge. Two entries abreast in under 400px break "141 Games" across two lines
 * under a name as long as "PlayStation", and a wrapping row lands each count wherever its name ends.
 * The band's width rather than the screen's: a phone gives it 326px and so does the column beside
 * the Omnibus's Now band at 1,280.
 */
const LEGEND_WRAPS = `@container ${TOTALS} (min-width: 400px)`;
// A size container takes no width from its content, so the band is drawn in a box that gives it
// one — a grid cell or a card's own width — and never in a shrink-to-fit one, where it would
// stand at nothing.
const TOTALS_SX = { containerType: "inline-size", containerName: TOTALS } as const;
const LEGEND_SX = {
  display: "flex",
  flexDirection: "column",
  flexWrap: "wrap",
  columnGap: 2,
  rowGap: 0.5,
  [LEGEND_WRAPS]: { flexDirection: "row" },
} as const;
const LEGEND_NAME_SX = { flexGrow: 1, [LEGEND_WRAPS]: { flexGrow: 0 } } as const;

/**
 * What a library is made of, as one proportional bar and a legend: statuses, platforms.
 *
 * Read at a glance rather than studied, so the legend wraps along one line beside the figures
 * instead of standing each group in a column of its own — five groups as five headings, five
 * figures and a swatch each is a card the height of the charts it is meant to introduce.
 */
export const TotalsBand = <T extends string, U>(props: {
  title: string;
  data: U[];
  /** How much each group counts for. Its own size, where a domain has nothing else to measure. */
  measureFunc?: (data: U[]) => number;
  group: readonly T[];
  /** The group an item belongs to — a field read, or a derivation like a score band. */
  groupOf: (item: U) => T;
  groupToColour: (ele: T) => Colour;
  /** How a group value reads in the legend, where the sheet's own casing should not. */
  groupToLabel?: (ele: T) => string;
  icon: ReactNode;
  measureLabel: string;
}) => {
  const { title, data, measureFunc, group, groupOf, groupToColour, icon, measureLabel } = props;
  // Read off `props` rather than defaulted in the destructuring pattern — a default there bails
  // the component out of the React Compiler.
  const groupToLabel = props.groupToLabel ?? String;
  const totals = groupTotals(data, group, groupOf, measureFunc ?? countOf, groupToColour);
  // Held per band rather than per card: a card stacks several bands, and hovering one group of a
  // library should not fade the band answering a different question.
  const [hovered, setHovered] = useHoverDim();

  return (
    <Stack
      spacing={1}
      sx={TOTALS_SX}
    >
      <Stack
        direction="row"
        spacing={1}
        sx={{ alignItems: "center", color: "text.secondary" }}
      >
        {icon}
        <Typography
          variant="subtitle2"
          sx={LABEL_SX}
        >
          {title}
        </Typography>
      </Stack>
      <ProportionalBar
        items={totals}
        hovered={hovered}
        onHover={setHovered}
      />
      {/* Wrapping rather than a column each: the legend is as wide as the words in it, so however
        many groups there are they fill the lines they need and stop. Narrow, a list (`LEGEND_WRAPS`). */}
      <Box sx={LEGEND_SX}>
        {totals.map((struct) => (
          <Stack
            key={struct.name}
            direction="row"
            spacing={0.75}
            onMouseEnter={() => setHovered(struct.name)}
            onMouseLeave={() => setHovered(null)}
            sx={{
              alignItems: "center",
              // A grid track is a width the entry did not choose, so a long name needs a floor of
              // its own or it pushes its column past the half it was given.
              minWidth: 0,
              ...dimSx(hovered, struct.name),
            }}
          >
            <Swatch
              colour={struct.colour}
              size={INLINE_SWATCH_SIZE}
            />
            <Typography
              variant="body2"
              sx={LEGEND_NAME_SX}
            >
              {groupToLabel(struct.name)}
            </Typography>
            <Typography
              variant="body2"
              sx={{ ...MUTED_FIGURE_SX, whiteSpace: "nowrap" }}
            >
              {stated(struct.count, measureLabel)}
            </Typography>
          </Stack>
        ))}
      </Box>
    </Stack>
  );
};

/** A group's own size, which is what a domain with nothing else to measure counts by. */
const countOf = (data: unknown[]) => data.length;
