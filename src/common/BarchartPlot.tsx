import { useTheme } from "@mui/material";
import type {} from "@mui/material/themeCssVarsAugmentation";
import { Chart, Series, XAxis, YAxis, PlotOptions, Tooltip, Legend, chartTooltipOptions } from "../highcharts";
import type { Colour } from "../utils/types";
import type { Year, YearMonth } from "./date";

const PLOT_FILL_STYLE = { position: "absolute", inset: 0 } as const;

export interface BarchartPlotProps {
  stacked: boolean;
  height: string;
  dates: (YearMonth | Year)[];
  groups: { name: string; colour: Colour }[];
  results: (number | null)[][];
  tooltipResults: (number | null)[][];
  seriesType: "column" | "spline" | "area";
  isRank: boolean;
  share: boolean;
}

/**
 * The Highcharts plot body of `Barchart`, kept in its own lazy chunk so folded phone views never
 * download or parse Highcharts until a chart is unfolded.
 */
const BarchartPlot = ({
  stacked,
  height,
  dates,
  groups,
  results,
  tooltipResults,
  seriesType,
  isRank,
  share,
}: BarchartPlotProps) => {
  const theme = useTheme();
  const axisLabelStyle = {
    color: theme.vars.palette.text.secondary,
    fontSize: "11px",
    fontVariantNumeric: "tabular-nums",
  } as Record<string, string>;

  return (
    <Chart
      containerProps={{ style: stacked ? { height } : PLOT_FILL_STYLE }}
      options={{
        chart: {
          backgroundColor: "transparent",
          style: {
            color: theme.vars.palette.text.primary,
            fontFamily: theme.typography.fontFamily,
          },
        },
      }}
    >
      <XAxis
        type="category"
        categories={dates.map((date) => date.toString())}
        lineColor={theme.vars.palette.divider}
        tickLength={0}
        labels={{ style: axisLabelStyle }}
      />
      <YAxis
        title={{
          text: undefined,
        }}
        reversed={isRank}
        floor={isRank ? 1 : undefined}
        max={share ? 100 : undefined}
        minTickInterval={1}
        gridLineColor={theme.vars.palette.divider}
        labels={{ style: axisLabelStyle }}
        endOnTick={false}
      />
      <PlotOptions
        {...({
          column: {
            stacking: "normal",
            borderRadius: { radius: 3, where: "end" },
            borderWidth: 1,
            borderColor: theme.vars.palette.background.paper,
            dataLabels: {
              enabled: false,
            },
            pointPadding: 0.06,
            groupPadding: 0.06,
            events: {
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              click: (event: any) => {
                const {
                  series: clickedSeries,
                  series: { chart },
                } = event.point;
                const hasOtherVisibleSeries = chart.series.some(
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  (series: any) => series !== clickedSeries && series.visible,
                );
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                chart.series.forEach((series: any) =>
                  series.setVisible(hasOtherVisibleSeries ? series === clickedSeries : true),
                );
              },
            },
          },
          area: {
            stacking: "normal",
            fillOpacity: 0.72,
            lineWidth: 1.5,
            marker: {
              // Keep `enabled` unset so Highcharts still draws markers on single-point series
              // (e.g. a one-year Cumulative view on Omnibus or January on tracked tabs) while
              // hiding markers on dense multi-month runs via `enabledThreshold`.
              enabledThreshold: 6,
              radius: 3,
              states: { hover: { enabled: true, radius: 4 } },
            },
          },
          spline: {
            lineWidth: 3.5,
            marker: {
              enabled: true,
              radius: 3.5,
              lineWidth: 1.5,
              lineColor: theme.vars.palette.background.paper,
            },
            tooltip: {
              pointFormat:
                '<span style="color:{series.color}">\u25CF</span> {series.name}: <b>{point.tooltip}</b><br/>',
            },
          },
        } as Record<string, unknown>)}
      />
      {/* One series, not the whole column. A shared tooltip lists every band of the stack and
        activates all of them, which is a fuller answer and a busier one: it costs the hover
        its dim, and the dim is what isolates a series across the whole chart rather than
        inside the one column under the pointer. */}
      <Tooltip
        {...chartTooltipOptions(theme)}
        valueSuffix={share ? "%" : undefined}
        valueDecimals={share ? 1 : undefined}
      />
      {/* Largest first, which series order is not: `groupDate` sorts ascending so that
        Highcharts' `reversedStacks` — on by default — puts the biggest group at the foot of
        the stack, where a stack is read from. The legend follows series order unless told
        otherwise, and unreversed it opens on the smallest, against every other ranked list
        on a page: the vitals band, the genre rows and the gallery's shelves all lead with
        the biggest. Reversing the legend alone leaves the stack itself untouched. */}
      <Legend
        reversed
        enabled={groups.length > 1}
        verticalAlign="top"
        align="left"
        symbolRadius={6}
        symbolHeight={9}
        symbolWidth={9}
        itemDistance={14}
        padding={4}
        margin={12}
        itemStyle={{
          color: theme.vars.palette.text.primary,
          fontSize: "12px",
          fontWeight: "500",
        }}
        itemHoverStyle={{
          color: theme.vars.palette.primary.main,
        }}
        itemHiddenStyle={{
          color: theme.vars.palette.text.disabled,
          textDecoration: "none",
        }}
      />
      {results.map((values, groupindex) => (
        <Series
          key={groups[groupindex].name}
          type={seriesType}
          data={values.map((val, valIndex) => ({
            y: val,
            tooltip: tooltipResults[groupindex][valIndex] ?? 0,
          }))}
          options={{
            name: groups[groupindex].name,
            color: groups.length === 1 ? theme.palette.primary.main : groups[groupindex].colour,
          }}
        />
      ))}
    </Chart>
  );
};

export default BarchartPlot;
