import { useTheme } from "@mui/material";
import type {} from "@mui/material/themeCssVarsAugmentation";
import { Chart, Series, XAxis, YAxis, PlotOptions, Tooltip, Legend } from "../highcharts";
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

  return (
    <Chart
      containerProps={{ style: stacked ? { height } : PLOT_FILL_STYLE }}
      options={{
        chart: {
          backgroundColor: "transparent",
          style: {
            color: theme.vars.palette.text.primary,
          },
        },
      }}
    >
      <XAxis
        type="category"
        categories={dates.map((date) => date.toString())}
        labels={{
          style: {
            color: theme.vars.palette.text.primary,
          } as Record<string, string>,
        }}
      />
      <YAxis
        title={{
          text: undefined,
        }}
        reversed={isRank}
        floor={isRank ? 1 : undefined}
        max={share ? 100 : undefined}
        minTickInterval={1}
        labels={{
          style: {
            color: theme.vars.palette.text.primary,
          } as Record<string, string>,
        }}
        endOnTick={false}
      />
      <PlotOptions
        {...({
          column: {
            stacking: "normal",
            dataLabels: {
              enabled: false,
            },
            groupPadding: 0,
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
          },
          spline: {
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
        itemStyle={{
          color: theme.vars.palette.text.primary,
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
            lineWidth: 4,
          }}
        />
      ))}
    </Chart>
  );
};

export default BarchartPlot;
