import { useTheme } from "@mui/material";
import { SunburstSeries } from "@highcharts/react/series/Sunburst";
import type {} from "@mui/material/themeCssVarsAugmentation";
import { Chart, chartTooltipOptions } from "../highcharts";
import { format } from "../utils/mathUtils";
import { CONTROL_RADIUS, primaryWash, RAIL_CHIP_HEIGHT } from "./typography";
import type { SunburstEntry } from "./sunburstData";

/** Vertical padding added by Highcharts' `SVGLabel` on top of `height` (`height + 2 * padding`). */
const BREADCRUMB_PADDING = 3;

/**
 * The tooltip's line, Highcharts' own `<b>{point.name}</b>: {point.value}` with the value printed
 * through the caller's `displayValue`. At module scope because Highcharts binds the point to
 * `this`, which opts a component out of the React Compiler.
 */
const wedgeFormatter = (displayValue: (value: number) => number) =>
  function (this: { name: string; value?: number }) {
    return `<b>${this.name}</b>: ${format(displayValue(this.value ?? 0))}<br/>`;
  };

/**
 * Fades the outermost ring so leaf items read as detail rather than structure.
 * Lives outside the component because the React Compiler cannot compile a function
 * containing `this`, and Highcharts binds the chart to `this` on its render event.
 */
const dimLeafRing = (leafLevel: number) =>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function (this: any) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this.series[0].points.forEach((point: any) => {
      if (point.node.level === leafLevel && point.graphic) {
        point.graphic.css({ opacity: 0.5 });
      }
    });
  };

/**
 * Highcharts only populates its breadcrumb trail inside `setRootNode`, not when mounting directly
 * at a non-empty `rootId` (which happens when crossing between the pruned top-level tree and the
 * drilled leaf tree). Mirrors Highcharts' own `createList` call on chart load so breadcrumbs stay
 * intact after a remount.
 */
const syncBreadcrumbs = (rootId: string) =>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function (this: any) {
    const series = this.series?.[0];
    if (rootId && series?.nodeMap?.[rootId] && this.breadcrumbs && !this.breadcrumbs.level) {
      this.breadcrumbs.updateProperties(series.createList({ target: series, newRootId: rootId }));
    }
  };

/**
 * When the leaf ring is omitted (`hide === true`), outermost visible wedges have no children in
 * Highcharts' tree so `allowTraversingTree` does not fire `setRootNode` on click. This handler
 * forwards clicks on that ring to `onDrill` so clicking a ring-3 wedge still drills into its leaves.
 */
const drillCollapsedLeaf = (leafLevel: number, onDrill: (id: string) => void) =>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function (this: any) {
    if (this.node?.level === leafLevel - 1 && this.id) {
      onDrill(this.id);
    }
  };

export interface SunburstPlotProps {
  chartKey: string;
  height: string;
  generatedData: SunburstEntry[];
  rootId: string;
  leafLevel: number;
  hide: boolean;
  leaves?: "drilled" | "always";
  displayValue: (value: number) => number;
  onDrill: (newRootId: string) => void;
}

/**
 * The Highcharts Sunburst plot, split into its own lazy chunk so Omnibus (which never renders a
 * Sunburst) and folded phone cards never download `SunburstSeries` or Highcharts.
 */
const SunburstPlot = ({
  chartKey,
  height,
  generatedData,
  rootId,
  leafLevel,
  hide,
  leaves,
  displayValue,
  onDrill,
}: SunburstPlotProps) => {
  const theme = useTheme();

  return (
    <Chart
      key={chartKey}
      containerProps={{ style: { height } }}
      options={{
        chart: {
          backgroundColor: "transparent",
          style: {
            color: theme.vars.palette.text.primary,
            fontFamily: theme.typography.fontFamily,
          },
          events: {
            load: rootId ? syncBreadcrumbs(rootId) : undefined,
            // Asked for from the top, the ring is the reading rather than detail under it.
            // Skip walking points while the leaf ring is collapsed (`hide`) to zero radius.
            render: leaves === "always" || hide ? undefined : dimLeafRing(leafLevel),
          },
        },
        tooltip: chartTooltipOptions(theme),
      }}
    >
      <SunburstSeries
        data={generatedData}
        options={{
          allowTraversingTree: true,
          rootId,
          name: "All",
          borderColor: theme.vars.palette.background.paper,
          borderWidth: 1.5,
          breadcrumbs: {
            position: { align: "left" },
            separator: {
              text: "\u203A",
              style: { color: theme.vars.palette.text.secondary, fontSize: "13px" },
            },
            buttonTheme: {
              fill: "none",
              stroke: theme.vars.palette.divider,
              "stroke-width": 1,
              height: RAIL_CHIP_HEIGHT - 2 * BREADCRUMB_PADDING,
              r: CONTROL_RADIUS,
              padding: BREADCRUMB_PADDING,
              paddingLeft: 7,
              paddingRight: 7,
              style: {
                color: theme.vars.palette.text.primary,
                fontSize: "12px",
                fontWeight: "500",
                fontFamily: theme.typography.fontFamily,
              },
              states: {
                hover: {
                  fill: primaryWash(theme, 0.12),
                  stroke: theme.vars.palette.primary.main,
                  style: { color: theme.vars.palette.primary.main },
                },
                select: {
                  fill: "none",
                  "stroke-width": 0,
                  style: { color: theme.vars.palette.text.secondary, fontWeight: "600" },
                },
              },
            },
          },
          // Highcharts sets `width = 1px` on any slice whose outer arc is narrower than one 16px
          // line of text, yet still creates and measures its SVG `<text>` via `getBBox()` before
          // hiding it. Filtering before creation skips hundreds of unreadable ring-3 labels on
          // dense libraries (e.g. Shows) without dropping any label that could actually fit.
          dataLabels: {
            style: { fontWeight: "500" },
            filter: {
              property: "outerArcLength",
              operator: ">=",
              value: 16,
            },
          },
          tooltip: { pointFormatter: wedgeFormatter(displayValue) },
          point: hide ? { events: { click: drillCollapsedLeaf(leafLevel, onDrill) } } : undefined,
          events: {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            setRootNode: (event: any) => {
              onDrill(event.newRootId);
            },
          },
          levels: [
            {
              level: 1,
              colorByPoint: true,
            },
            {
              level: leafLevel,
              dataLabels: {
                enabled: !hide,
              },
              levelSize: {
                value: hide ? 0 : 1,
              },
            },
          ],
        }}
      />
    </Chart>
  );
};

export default SunburstPlot;
