import { Box, type SxProps, type Theme } from "@mui/material";
import Grid from "@mui/material/Grid";
import type { ReactNode } from "react";
import { PHONE_SCROLL_MARGIN_CSS, SCROLL_MARGIN } from "./chrome";

const SECTION_SX = { scrollMarginTop: { xs: PHONE_SCROLL_MARGIN_CSS, sm: `${SCROLL_MARGIN}px` } } as const;

/**
 * A band a rail chip can scroll to.
 *
 * The `scrollMarginTop` keeps the browser from landing a section's top edge underneath the sticky
 * rail (or under a notched phone's top safe area below `sm`).
 */
export const Section = (props: { id: string; children: ReactNode; sx?: SxProps<Theme> }) => (
  <Box
    id={props.id}
    sx={[SECTION_SX, ...(Array.isArray(props.sx) ? props.sx : [props.sx])]}
  >
    {props.children}
  </Box>
);

const FILLED_BAND_SX = { height: "100%", alignContent: "stretch" } as const;

/**
 * A band of stat cards across a section. `fill` holds it to its section's height where the section
 * stretches beside a taller neighbour.
 */
export const StatBand = (props: { children: ReactNode; fill?: boolean }) => (
  <Grid
    container
    spacing={1}
    sx={props.fill ? FILLED_BAND_SX : undefined}
  >
    {props.children}
  </Grid>
);

const pairCellSx = (chartHeight: string) => ({
  "--paired-chart-height": chartHeight,
  display: "flex",
  "& > *": { flexGrow: 1, minWidth: 0 },
  "& > [id] > .MuiCard-root": { height: "100%" },
});

/** A chart's height beside another chart, where a pair names none. */
const PAIRED_CHART_HEIGHT = "min(80vh, 700px)";

/**
 * Two sections side by side once there is width for them, stacked below it, each card stretched to
 * the taller of the two.
 */
export const ChartPair = (props: { left: ReactNode; right?: ReactNode; chartHeight?: string }) => {
  const cellSx = pairCellSx(props.chartHeight ?? PAIRED_CHART_HEIGHT);
  const width = props.right ? 6 : 12;
  return (
    <Grid
      container
      spacing={2}
    >
      <Grid
        size={{ xs: 12, md: width }}
        sx={cellSx}
      >
        {props.left}
      </Grid>
      {props.right && (
        <Grid
          size={{ xs: 12, md: 6 }}
          sx={cellSx}
        >
          {props.right}
        </Grid>
      )}
    </Grid>
  );
};
