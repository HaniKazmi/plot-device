/**
 * Shared 8-colour chart ramp, kept outside `highcharts.ts` so CSS-only bars (`TopList`, folded
 * `Sunburst` previews) never pull the Highcharts runtime into their chunks.
 *
 * Every entry sits at one luminance, inside the band where a fill clears 3:1 against a `#ffffff`
 * card and a `#1d2126` card alike — about 0.15 to 0.30.
 */
export const CHART_COLORS: readonly string[] = [
  "#3985d1",
  "#d55b4e",
  "#2b944e",
  "#c06d24",
  "#9a6dcc",
  "#24908c",
  "#9f7d1a",
  "#658697",
];
