import { Box, CardContent, Stack } from "@mui/material";
import { NothingToPlot } from "./NothingMatches";
import { lazy, Suspense, type ReactNode, useEffect, useState } from "react";
import { BarChart } from "@mui/icons-material";
import { SegmentedControl } from "./SelectionComponents";
import { segments } from "./segments";
import { FoldedChart, Sparkline } from "./FoldedChart";
import { usePhone, useStackedCharts } from "./breakpoints";
import type { Year, YearMonth } from "./date";
import type { Colour } from "../utils/types";
import { format } from "../utils/mathUtils";
import {
  barchartSummary,
  columnTotals,
  convertToCumulative,
  convertToRanking,
  convertToShare,
  groupDate,
  type BarchartSummary,
} from "./barchartData";

const loadBarchartPlot = () => import("./BarchartPlot");
const LazyBarchartPlot = lazy(loadBarchartPlot);

/**
 * The four questions the same pivot answers: how much, of what it was made, how it accumulated,
 * and who led. One control rather than a chart-type toggle beside a cumulative switch, because
 * the combinations that pair allows are not four independent choices — a cumulative bar and a
 * ranked total are the same picture twice.
 */
type View = "Totals" | "Share" | "Cumulative" | "Rank";

/** The default leads, so the segment lit on arrival is the one the reader's eye starts at. */
const viewOptions = segments<View>(["Totals", "Share", "Cumulative", "Rank"]);

/**
 * What a chart is given when its height is its resolution, and what a rank lane needs.
 *
 * Four fifths of a desktop viewport is a chart to read a magnitude off. On a phone that same
 * fraction is a chart the reader has to scroll through to see the top of, on a page where the
 * chart was opened deliberately and something else is meant to follow it, so it takes three
 * fifths instead — still the tallest thing in the card, and one thumb-flick tall rather than two.
 */
const CHART_HEIGHT = { stacked: "60vh", beside: "var(--paired-chart-height, 80vh)" } as const;
const RANK_LANE = 44;

/**
 * Beside another card, the card and its content are a column the chart can grow down: the pair
 * stretches both cards to the taller, and a chart held at its own height leaves the difference as
 * paper under its axis where the plot could have it. The stated height is then a floor.
 */
const CARD_FILL_SX = { height: "100%", display: "flex", flexDirection: "column" } as const;
const CONTENT_FILL_SX = { flex: 1, display: "flex", flexDirection: "column" } as const;
/**
 * The chart stands absolutely in the box that grows, so the box's height is the card's to give and
 * never the chart's to keep. Drawn in flow, the chart states the height it was last drawn at as its
 * own, and a card that grew beside a taller neighbour then holds that height after the neighbour
 * shrinks back — the pair stretching the neighbour to the chart rather than the chart to it.
 */
const PLOT_BOX_FILL_SX = { flex: 1, position: "relative" } as const;
const PLOT_BOX_SX = { position: "relative" } as const;
const PLOT_FILL_STYLE = { position: "absolute", inset: 0 } as const;
const RANK_MIN_HEIGHT = 320;

const seriesTypes: Record<View, "column" | "spline" | "area"> = {
  Totals: "column",
  Share: "column",
  Cumulative: "area",
  Rank: "spline",
};

const Barchart = ({
  title,
  data,
  postAggregate,
  unit,
  controls,
}: {
  title: string;
  data: (cumulative: boolean) => { name: string; date: YearMonth | Year; colour: Colour; value: number }[];
  /** Converts each aggregated value, e.g. minutes to hours. Empty cells stay empty. */
  postAggregate?: (value: number) => number;
  /** What one unit of the measure is called, for the line a folded chart states instead of itself. */
  unit: string;
  controls: ReactNode;
}) => {
  const [view, setView] = useState<View>("Totals");
  const phone = usePhone();
  const stacked = useStackedCharts();
  const full = stacked ? CHART_HEIGHT.stacked : CHART_HEIGHT.beside;
  // Start fetching the Highcharts plot chunk on desktop mount so it arrives before the deferred
  // data render; phones stay folded and skip downloading Highcharts until expanded.
  useEffect(() => {
    if (!phone) void loadBarchartPlot().catch(() => {});
  }, [phone]);

  const cumulative = view === "Cumulative";
  const { results: raw, dates, groups } = groupDate(data(cumulative));

  const seriesType = seriesTypes[view];
  // A bump chart needs a lane per series and nothing else: three media over eight tenths of the
  // viewport puts two hundred pixels between adjacent ranks and reports, at that size, that games
  // led most years. The other three views plot a magnitude, whose resolution is the height they
  // are given, so they keep it.
  const height = view === "Rank" ? `min(${full}, max(${RANK_MIN_HEIGHT}px, ${groups.length * RANK_LANE}px))` : full;
  // Rank keeps its lanes' height, a bump chart stretched past it being ranks further apart and
  // nothing else; the magnitudes grow into whatever the card beside them leaves.
  const fill = !stacked && view !== "Rank";
  // Beside another card the chart stands absolutely in a box the layout sizes, and only the box's
  // own sizing changes with the view, the chart following its container as Highcharts does.
  const plotBoxSx = stacked ? undefined : fill ? [PLOT_BOX_FILL_SX, { minHeight: height }] : [PLOT_BOX_SX, { height }];

  return (
    <FoldedChart
      icon={<BarChart />}
      title={title}
      cardSx={stacked ? undefined : CARD_FILL_SX}
      // The split and the View appear with the chart: both are choices about a pivot that is not
      // mounted while the card is folded, and the line the fold states is the Totals reading
      // whatever they say.
      controls={
        <Stack
          direction="row"
          spacing={1}
          sx={{ alignItems: "center" }}
        >
          {controls}
          <SegmentedControl
            options={viewOptions}
            value={view}
            onChange={setView}
            ariaLabel="View"
          />
        </Stack>
      }
      // An empty pivot is not drawn as nothing: Highcharts invents an index axis and a series of
      // its own from it, so a chart with no data reads as a chart of unnamed data. A caller's own
      // section gate cannot answer this, because a grouping the caller offers can empty the pivot
      // after the gate has decided there is something to say — which is why the guard is here,
      // where the pivot is built.
      blank={groups.length === 0 ? <NothingToPlot /> : undefined}
      fold={() => {
        // The Totals reading, which is what a folded card's line and sparkline describe whatever
        // the View: the only view whose cells are the measure itself rather than a percentage of a
        // column or a place in one. `raw` is that reading in three views out of four, and under
        // Cumulative it is not — the domains bucket a climbing total by month, so the pivot above
        // is a couple of hundred month columns, which the line would name a peak in ("41 of 251
        // months") and the sparkline draw at a fraction of a pixel each. The rows are asked for
        // again at the grain `data(false)` gives, and the summary states that grain: on a tracked
        // tab under "In {year}" it is months, which is what the Totals view itself draws there.
        const totals = cumulative ? groupDate(data(false)) : { results: raw, dates, groups };
        const plotted = postAggregate
          ? totals.results.map((row) => row.map((value) => (value == null ? value : postAggregate(value))))
          : totals.results;
        const colTotals = columnTotals(plotted);

        return {
          summary: summaryLine(barchartSummary(plotted, totals.dates, totals.groups, colTotals), unit),
          preview: <Sparkline values={colTotals} />,
        };
      }}
    >
      {() => {
        const accumulated = cumulative ? convertToCumulative(raw) : raw;
        // Share is taken over the raw measure and never through `postAggregate`, which callers are
        // free to make non-linear — a flooring minutes-to-hours conversion is what two of them
        // pass, and the share of floored values is not the share of the values behind them.
        const share = view === "Share";
        // Rank plots positions, but its tooltip still reports the underlying measure.
        const tooltipResults = share
          ? convertToShare(raw)
          : postAggregate
            ? accumulated.map((row) => row.map((value) => (value == null ? value : postAggregate(value))))
            : accumulated;
        const results = view === "Rank" ? convertToRanking(tooltipResults) : tooltipResults;

        return (
          <CardContent sx={fill ? CONTENT_FILL_SX : undefined}>
            {/* One element whichever way the chart is held, so a change of view never remounts it.
                Stacked, the chart states its height on its container itself. */}
            <Box sx={plotBoxSx}>
              <Suspense fallback={<Box style={stacked ? { height } : PLOT_FILL_STYLE} />}>
                <LazyBarchartPlot
                  stacked={stacked}
                  height={height}
                  dates={dates}
                  groups={groups}
                  results={results}
                  tooltipResults={tooltipResults}
                  seriesType={seriesType}
                  isRank={view === "Rank"}
                  share={share}
                />
              </Suspense>
            </Box>
          </CardContent>
        );
      }}
    </FoldedChart>
  );
};

/**
 * The pivot as one line of words.
 *
 * Worded here rather than in `barchartData` because `format` is an `Intl.NumberFormat` on the
 * reader's own locale, and a locale is the one thing a pure test cannot pin.
 */
const summaryLine = (summary: BarchartSummary | undefined, unit: string) => {
  if (!summary) return "";

  const peak = `Peak ${summary.peak.label} · ${format(summary.peak.value)} ${unit.toLowerCase()}`;
  if (!summary.leader) return peak;

  const { name, columns } = summary.leader;
  return `${peak} · ${name} leads ${format(columns)} of ${format(summary.columns)} ${summary.grain}`;
};

export default Barchart;
