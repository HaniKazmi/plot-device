import type { Theme } from "@mui/material";
import type {} from "@mui/material/themeCssVarsAugmentation";
import { Chart, Series, XAxis, YAxis, PlotOptions, Tooltip, Legend, Highcharts } from "@highcharts/react";
import { CHART_COLORS } from "./common/chartColours";

Highcharts.setOptions({
  colors: [...CHART_COLORS],
  credits: {
    enabled: false,
  },
  title: {
    text: undefined,
  },
  accessibility: {
    enabled: false,
  },
  tooltip: {
    // Left on, a finger dragged across a chart moves the tooltip from point to point and the
    // page does not scroll at all — an 80vh chart then holds the reader on it until they find a
    // gap to start the drag in. Off, a tap still shows the point, and column tap-to-isolate and
    // the sunburst's tap-to-drill are untouched.
    followTouchMove: false,
  },
});

/** Shared Highcharts tooltip styling matched to the app's paper card chrome and tabular figures. */
export const chartTooltipOptions = (theme: Theme) => ({
  backgroundColor: theme.vars.palette.background.paper,
  borderColor: theme.vars.palette.divider,
  borderWidth: 1,
  borderRadius: 8,
  padding: 10,
  style: {
    color: theme.vars.palette.text.primary,
    fontFamily: theme.typography.fontFamily,
    fontSize: "12px",
    fontVariantNumeric: "tabular-nums",
  } as Record<string, string>,
});

export { Chart, Series, XAxis, YAxis, PlotOptions, Tooltip, Legend };
