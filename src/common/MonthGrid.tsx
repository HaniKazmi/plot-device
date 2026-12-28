import { Box, ButtonBase, CardContent, Typography, useTheme, type Theme } from "@mui/material";
import { CURRENT_PLAINDATE, CURRENT_YEAR, monthStringsArray, shortYear, type YearNumber } from "./date";
import { MUTED_FIGURE_SX, NUMERIC_LABEL_SX, focusRingSx, primaryWash } from "./typography";
import { useElementWidth } from "./useElementReading";
import { useCoarsePointer } from "./useCoarsePointer";
import { useScrollEdges } from "./useScrollEdges";
import { useYearCut, YEARS_SHOWN } from "./useYearCut";
import { PictureHover } from "./PictureHover";
import { ScrollFade } from "./ScrollFade";
import { CHART_MAX_HEIGHT, CONTAIN_SIDEWAYS_SCROLL, scrollbarSx } from "./scrollbarSx";
import type { TimelineData } from "./timelineLayout";
import { monthRows } from "./timelineStripData";
import { format } from "../utils/mathUtils";

/**
 * The narrowest the grid is drawn, below which it scrolls sideways inside its card: a month column
 * of about 56px, which holds a banner 27px tall — past that twelve columns are a row of thumbnails
 * nobody can tell apart, and a phone reads a year through the log instead.
 */
const MIN_WIDTH = 760;
const YEAR_COLUMN = 48;
/** The space between cells, which is also the space between the pictures inside one. */
const GAP = 4;
const CELL_PADDING = 4;

const TABLE_SX = {
  width: "100%",
  minWidth: MIN_WIDTH,
  tableLayout: "fixed",
  borderCollapse: "separate",
  borderSpacing: `${GAP}px`,
} as const;

const cornerThSx = (theme: Theme, scrolled: boolean) => ({
  width: YEAR_COLUMN,
  position: "sticky",
  left: 0,
  top: 0,
  zIndex: 3,
  backgroundColor: theme.vars.palette.background.paper,
  boxShadow: scrolled
    ? `0 0 0 ${GAP}px ${theme.vars.palette.background.paper}, 6px 0 10px -4px color-mix(in srgb, ${theme.vars.palette.text.primary} 16%, transparent)`
    : `0 0 0 ${GAP}px ${theme.vars.palette.background.paper}`,
});

const monthThSx = (theme: Theme) => ({
  ...MUTED_FIGURE_SX,
  fontSize: 11,
  fontWeight: 500,
  textAlign: "left",
  padding: "2px 4px 4px",
  position: "sticky",
  top: 0,
  zIndex: 1,
  backgroundColor: theme.vars.palette.background.paper,
  // Seal the `border-spacing` gutters around sticky month headers so vertically scrolled artwork
  // never peeks through the 4px channels between them.
  boxShadow: `-${GAP}px 0 0 0 ${theme.vars.palette.background.paper}, ${GAP}px 0 0 0 ${theme.vars.palette.background.paper}, 0 -${GAP}px 0 0 ${theme.vars.palette.background.paper}`,
});

const yearTdSx = (theme: Theme, scrolled: boolean) => ({
  verticalAlign: "top",
  position: "sticky",
  left: 0,
  zIndex: 2,
  backgroundColor: theme.vars.palette.background.paper,
  paddingRight: "2px",
  // Seal the left and vertical `border-spacing` gutters behind the pinned year column, and show a
  // soft right-edge shadow once month columns scroll underneath it.
  boxShadow: scrolled
    ? `-${GAP}px 0 0 0 ${theme.vars.palette.background.paper}, 0 -${GAP}px 0 0 ${theme.vars.palette.background.paper}, 0 ${GAP}px 0 0 ${theme.vars.palette.background.paper}, 6px 0 10px -4px color-mix(in srgb, ${theme.vars.palette.text.primary} 16%, transparent)`
    : `-${GAP}px 0 0 0 ${theme.vars.palette.background.paper}, 0 -${GAP}px 0 0 ${theme.vars.palette.background.paper}, 0 ${GAP}px 0 0 ${theme.vars.palette.background.paper}`,
});

const activeCellSx = (theme: Theme) => ({
  verticalAlign: "top",
  backgroundColor: `color-mix(in srgb, ${theme.vars.palette.divider} 22%, transparent)`,
  border: `1px solid color-mix(in srgb, ${theme.vars.palette.divider} 45%, transparent)`,
  borderRadius: 1,
  padding: `${CELL_PADDING}px`,
});

const emptyCellSx = (theme: Theme) => ({
  verticalAlign: "top",
  backgroundColor: "transparent",
  border: `1px solid color-mix(in srgb, ${theme.vars.palette.divider} 32%, transparent)`,
  borderRadius: 1,
  padding: `${CELL_PADDING}px`,
});

const futureCellSx = (theme: Theme) => ({
  verticalAlign: "top",
  backgroundColor: "transparent",
  border: `1px dashed color-mix(in srgb, ${theme.vars.palette.divider} 28%, transparent)`,
  borderRadius: 1,
  padding: `${CELL_PADDING}px`,
});

const FLOW_SX = { display: "flex", flexWrap: "wrap", gap: `${GAP}px`, alignItems: "flex-start" } as const;

const markTileSx = (theme: Theme) => ({
  display: "flex",
  flexDirection: "column",
  borderRadius: "4px",
  overflow: "hidden",
  boxShadow: `0 0 0 1px color-mix(in srgb, ${theme.vars.palette.divider} 65%, transparent)`,
  transition: "opacity 0.15s, transform 0.15s",
  "@media (hover: hover)": {
    "&:hover": { transform: "translateY(-1px)" },
  },
});

const STRIPE_SX = { height: 3, width: "100%" } as const;

const yearPressSx = (theme: Theme) => ({
  display: "flex",
  flexDirection: "column",
  alignItems: "flex-start",
  borderRadius: 1,
  padding: "2px 6px",
  color: theme.vars.palette.text.secondary,
  transition: "background-color 0.15s, color 0.15s",
  "@media (hover: hover)": {
    "&:hover": {
      backgroundColor: primaryWash(theme, 0.12),
      color: theme.vars.palette.primary.main,
    },
  },
  ...focusRingSx(theme, 1),
});

const COLLAPSED_SCROLL_SX = {
  overflowX: "auto",
  ...CONTAIN_SIDEWAYS_SCROLL,
} as const;

const expandedScrollSx = (theme: Theme) => ({
  overflow: "auto",
  maxHeight: CHART_MAX_HEIGHT,
  ...CONTAIN_SIDEWAYS_SCROLL,
  ...scrollbarSx(theme),
});

/**
 * The timeline as pictures: a row per year and a column per month, each item's own artwork standing
 * in the month it began, framed with a flush colour accent along its base.
 *
 * Stacked with pictures in place of bands: it keeps when as well as what — seasonality reads down
 * the columns as it does there — and every item is on screen, named by its own artwork. A film,
 * with no span to draw, is its banner rather than a tick. The pictures are sized from the measured
 * width so a banner fills its month and two posters or covers stand side by side in one, a lone
 * portrait taking the month's next one up beside it (`pairPortraits`); below `MIN_WIDTH` the grid
 * keeps its columns, pins the year labels, and scrolls sideways inside the card with edge fades.
 *
 * Empty months recede to a quiet hairline so active months read as a heatmap, and unelapsed months
 * of the current year sit behind a faint dashed outline.
 */
export const MonthGrid = ({
  data,
  yearsShown,
  highlightedGroup,
  onYear,
  onOpen,
}: {
  data: TimelineData[];
  /** How many of the latest years stand before the cut; Stacked's eight where nothing says. */
  yearsShown: number | undefined;
  highlightedGroup?: string | null;
  onYear: (year: YearNumber) => void;
  onOpen: (mark: TimelineData) => void;
}) => {
  const theme = useTheme();
  const [frameRef, measured] = useElementWidth<HTMLDivElement>();
  const [scrollRef, edges] = useScrollEdges<HTMLDivElement>();
  // Asked once for the grid, which is hundreds of pictures answering one question.
  const coarse = useCoarsePointer();
  const initialYears = yearsShown ?? YEARS_SHOWN;
  const [limit, cut] = useYearCut(initialYears);
  const rows = monthRows(data);
  const cutButton = cut(rows.length);
  const expanded = limit > initialYears && rows.length > initialYears;

  // A month's width, and the height at which a 16:9 banner fills it inside the cell's border and padding.
  const width = Math.max(measured || 900, MIN_WIDTH);
  const month = (width - YEAR_COLUMN - GAP * 14) / 12;
  const height = Math.max(20, Math.floor(((month - 2 * CELL_PADDING - 2) * 9) / 16));

  return (
    <CardContent>
      <Box ref={frameRef}>
        {/* Keep `ScrollFade` on the right edge only: the sticky year column owns the left edge and
            casts its own subtle shadow once months scroll underneath it, avoiding fading out year labels. */}
        <ScrollFade
          edges={{ start: false, end: edges.end }}
          ground={theme.vars.palette.background.paper}
        >
          <Box
            ref={scrollRef}
            sx={expanded ? expandedScrollSx : COLLAPSED_SCROLL_SX}
          >
            <Box
              component="table"
              sx={TABLE_SX}
            >
              <thead>
                <tr>
                  <Box
                    component="th"
                    sx={(t) => cornerThSx(t, edges.start)}
                  />
                  {monthStringsArray.map((name) => (
                    <Box
                      component="th"
                      scope="col"
                      key={name}
                      sx={monthThSx}
                    >
                      {name}
                    </Box>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, limit).map((row) => {
                  const rowTotal = row.months.reduce((sum, marks) => sum + marks.length, 0);
                  return (
                    <tr key={row.year}>
                      <Box
                        component="td"
                        sx={(t) => yearTdSx(t, edges.start)}
                      >
                        <ButtonBase
                          onClick={() => onYear(row.year)}
                          aria-label={`In ${row.year}`}
                          sx={yearPressSx}
                        >
                          <Typography
                            variant="caption"
                            sx={{ ...NUMERIC_LABEL_SX, fontWeight: 600, color: "inherit", lineHeight: 1.25 }}
                          >
                            {shortYear(row.year)}
                          </Typography>
                          <Typography
                            variant="caption"
                            sx={{ ...MUTED_FIGURE_SX, fontSize: 10, lineHeight: 1.2 }}
                          >
                            {format(rowTotal)}
                          </Typography>
                        </ButtonBase>
                      </Box>
                      {row.months.map((marks, index) => {
                        const isFuture = row.year === CURRENT_YEAR && index + 1 > CURRENT_PLAINDATE.month;
                        const cellSx = marks.length > 0 ? activeCellSx : isFuture ? futureCellSx : emptyCellSx;
                        return (
                          <Box
                            component="td"
                            key={monthStringsArray[index]}
                            sx={cellSx}
                          >
                            {marks.length > 0 && (
                              <Box sx={FLOW_SX}>
                                {marks.map((mark) => (
                                  <PictureHover
                                    key={mark.key}
                                    mark={mark}
                                    coarse={coarse}
                                  >
                                    <Box
                                      sx={markTileSx}
                                      style={{
                                        opacity:
                                          highlightedGroup != null && mark.colourGroup !== highlightedGroup ? 0.18 : 1,
                                      }}
                                    >
                                      {mark.picture ? (
                                        mark.picture(height, { onOpen: () => onOpen(mark), openLabel: mark.name })
                                      ) : (
                                        // A mark with no picture of its own keeps its place in the month as a
                                        // block of its colour, the width of a banner, and the press a picture
                                        // would have: its card ignores the pointer, so this is the way in.
                                        <ButtonBase
                                          onClick={() => onOpen(mark)}
                                          aria-label={mark.name}
                                          sx={(t) => focusRingSx(t)}
                                          style={{ height, width: (height * 16) / 9, backgroundColor: mark.colour }}
                                        />
                                      )}
                                      <Box
                                        sx={STRIPE_SX}
                                        style={{ backgroundColor: mark.colour }}
                                      />
                                    </Box>
                                  </PictureHover>
                                ))}
                              </Box>
                            )}
                          </Box>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </Box>
          </Box>
        </ScrollFade>
      </Box>
      {cutButton && <Box sx={{ display: "flex", justifyContent: "flex-end", paddingTop: 1 }}>{cutButton}</Box>}
    </CardContent>
  );
};
