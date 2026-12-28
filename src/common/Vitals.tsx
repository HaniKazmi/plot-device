import { Timer, Update } from "@mui/icons-material";
import { Box, ButtonBase, Card, CardContent, CardHeader, Divider, Stack, Typography, type Theme } from "@mui/material";
import Grid from "@mui/material/Grid";
import type { ReactNode } from "react";
import { format } from "../utils/mathUtils";
import type { Colour } from "../utils/types";
import { CURRENT_YEAR, type YearNumber } from "./date";
import type { YearType } from "./filterReducer";
import { useHoverDim } from "./hoverDim";
import { stated } from "./population";
import { ProportionalBar } from "./ProportionalBar";
import { scopeLabel } from "./scope";
import { groupTotals } from "./statsData";
import { INLINE_SWATCH_SIZE, Swatch } from "./Swatch";
import { dimSx, focusRingSx, LABEL_SX, MUTED_FIGURE_SX, primaryWash } from "./typography";

type StatCardSpan = { xs?: number; sm?: number; md?: number | "grow" };

const STAT_CARD = "stat-card";
const FIGURES_ABREAST = `@container ${STAT_CARD} (min-width: 320px)`;

const STAT_CARD_SX = { height: "100%", containerType: "inline-size", containerName: STAT_CARD } as const;
const clickableCardSx = (theme: Theme) => ({
  ...STAT_CARD_SX,
  transition: "border-color 0.15s, box-shadow 0.15s",
  "@media (hover: hover)": {
    "&:hover": {
      borderColor: primaryWash(theme, 0.45),
      boxShadow: `inset 0 3px 0 0 ${primaryWash(theme, 0.35)}`,
    },
  },
});
const SCOPED_STAT_CARD_SX = {
  ...STAT_CARD_SX,
  transition: "border-color 0.15s, box-shadow 0.15s",
  boxShadow: (theme: Theme) => `inset 0 3px 0 0 ${theme.vars.palette.primary.main}`,
  borderColor: "primary.main",
} as const;
const cardButtonSx = (theme: Theme) => ({
  display: "flex",
  flexDirection: "column",
  alignItems: "stretch",
  justifyContent: "flex-start",
  width: "100%",
  height: "100%",
  textAlign: "left",
  borderRadius: "inherit",
  ...focusRingSx(theme, -2),
});
const FIGURES_SX = {
  flexDirection: "column",
  [FIGURES_ABREAST]: { flexDirection: "row", justifyContent: "space-evenly" },
} as const;
const FIGURE_SX = {
  display: "flex",
  flex: "0 0 auto",
  alignItems: "baseline",
  flexWrap: "wrap",
  columnGap: 0.75,
  [FIGURES_ABREAST]: { flexDirection: "column", flex: "1 1 0", alignItems: "stretch", columnGap: 0 },
} as const;
const FIGURE_TEXT_SX = { textAlign: "left", [FIGURES_ABREAST]: { textAlign: "center" } } as const;
const FIGURE_RULE_SX = { display: "none", [FIGURES_ABREAST]: { display: "block" } } as const;

export const StatCard = ({
  icon,
  title,
  action,
  content,
  span,
  scoped,
  onClick,
}: {
  icon: ReactNode;
  title: ReactNode;
  action?: ReactNode;
  content: [string, number][];
  scoped?: boolean;
  span?: StatCardSpan;
  /** Makes the whole card a scope toggle when no `action` control sits inside its header. */
  onClick?: () => void;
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
  const body = (
    <>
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
    </>
  );

  return (
    <Grid
      size={{
        xs: 6,
        sm: 6,
        md: "grow",
        ...span,
      }}
    >
      <Card sx={scoped ? SCOPED_STAT_CARD_SX : onClick ? clickableCardSx : STAT_CARD_SX}>
        {onClick ? (
          <ButtonBase
            onClick={onClick}
            aria-pressed={scoped}
            sx={cardButtonSx}
          >
            {body}
          </ButtonBase>
        ) : (
          body
        )}
      </Card>
    </Grid>
  );
};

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

export const YearVitalsPair = ({
  yearTo,
  yearType,
  allTime,
  inYear,
  span,
  onScope,
}: {
  yearTo: YearNumber;
  yearType: YearType;
  allTime: Record<string, number>;
  inYear: Record<string, number>;
  span?: StatCardSpan;
  /** Switches the page's year scope directly when either card is pressed. */
  onScope?: (yearType: YearType) => void;
}) => (
  <>
    <StatCard
      icon={<Timer />}
      title={scopeLabel(yearTo, "upto", CURRENT_YEAR)}
      scoped={yearType === "upto"}
      content={statRows(allTime)}
      span={span}
      onClick={onScope ? () => onScope("upto") : undefined}
    />
    <StatCard
      icon={<Update />}
      title={scopeLabel(yearTo, "matching", CURRENT_YEAR)}
      scoped={yearType === "matching"}
      content={statRows(inYear)}
      span={span}
      onClick={onScope ? () => onScope("matching") : undefined}
    />
  </>
);

export const VitalsCard = ({ children }: { children: ReactNode }) => (
  <Grid size={12}>
    <Card sx={{ height: "100%" }}>
      <CardContent sx={{ ":last-child": { paddingBottom: 2 } }}>
        <Stack spacing={2}>{children}</Stack>
      </CardContent>
    </Card>
  </Grid>
);

const TOTALS = "totals";
const LEGEND_WRAPS = `@container ${TOTALS} (min-width: 400px)`;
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

export const TotalsBand = <T extends string, U>(props: {
  title: string;
  data: U[];
  measureFunc?: (data: U[]) => number;
  group: readonly T[];
  groupOf: (item: U) => T;
  groupToColour: (ele: T) => Colour;
  groupToLabel?: (ele: T) => string;
  icon: ReactNode;
  measureLabel: string;
}) => {
  const { title, data, measureFunc, group, groupOf, groupToColour, icon, measureLabel } = props;
  const groupToLabel = props.groupToLabel ?? String;
  const totals = groupTotals(data, group, groupOf, measureFunc ?? countOf, groupToColour);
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

const countOf = (data: unknown[]) => data.length;
