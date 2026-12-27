import { Box, Stack, Typography, type SxProps, type Theme } from "@mui/material";
import Grid from "@mui/material/Grid";
import { Fragment, type ReactNode } from "react";
import { format } from "../utils/mathUtils";
import type { Colour } from "../utils/types";
import { useArtworkPalette } from "./artworkPalette";
import { useCardArrangement } from "./cardArrangement";
import { LEDGER_SEPARATOR, type LedgerPart } from "./ledgerRow";
import { INLINE_SWATCH_SIZE, Swatch } from "./Swatch";
import { LABEL_SX } from "./typography";
import { ValueLink } from "./ValueLink";

/** A figure and what it counts, as a panel carries them: a headline number over its label. */
export interface PanelStat {
  value: number | string;
  label: string;
}

/** One segment of a panel's subtitle with an optional swatch colour. */
export interface PanelSubtitlePart {
  text: string;
  swatch?: Colour;
}

/** A figure and what it counts, plus an optional vocabulary colour fill. */
export interface CardStat extends PanelStat {
  colour?: Colour;
}

/** One fact about an item: label, value, optional swatch, and optional linked parts. */
export interface LedgerRow {
  label: string;
  value: ReactNode;
  swatch?: Colour;
  parts?: readonly LedgerPart[];
}

const figure = (value: PanelStat["value"]) => (typeof value === "number" ? format(value) : value);

const STAT_LINES_SX = { display: "flex", flexWrap: "wrap", columnGap: 2, rowGap: 0.25, width: "100%" } as const;

export const StatLines = ({ stats }: { stats: CardStat[] }) => {
  const palette = useArtworkPalette();

  return (
    <Box sx={STAT_LINES_SX}>
      {stats.map((stat) => (
        <Box
          key={stat.label}
          sx={{ display: "flex", alignItems: "baseline", gap: 0.5, minWidth: 0 }}
        >
          <Typography
            variant="subtitle2"
            sx={{ fontWeight: 700, fontVariantNumeric: "tabular-nums", flexShrink: 0, lineHeight: 1.3 }}
          >
            {figure(stat.value)}
          </Typography>
          <Typography
            variant="caption"
            noWrap
            sx={{ color: palette.muted }}
          >
            {stat.label}
          </Typography>
        </Box>
      ))}
    </Box>
  );
};

export const SubtitleParts = ({ parts, sx }: { parts: PanelSubtitlePart[]; sx?: SxProps<Theme> }) => {
  const palette = useArtworkPalette();

  return (
    <Box
      sx={[
        { display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: 0.75, color: palette.muted },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {parts.map((part, index) => (
        <Box
          key={index}
          sx={{ display: "inline-flex", alignItems: "center", columnGap: 0.75, minWidth: 0 }}
        >
          {part.swatch && (
            <Swatch
              colour={part.swatch}
              size={INLINE_SWATCH_SIZE}
            />
          )}
          <Typography
            variant="body2"
            sx={{ overflowWrap: "anywhere" }}
          >
            {part.text}
          </Typography>
          {index < parts.length - 1 && <Typography variant="body2">·</Typography>}
        </Box>
      ))}
    </Box>
  );
};

const BESIDE_TILE_FLOOR = 72;
const COMPACT_TILE_HEIGHT = 48;
const TILE_PADDING: Record<TileSize, number> = { hero: 1, default: 1, compact: 0.25 };
const TILE_FIGURE: Record<TileSize, string> = { hero: "1.5rem", default: "1.25rem", compact: "1.125rem" };

export type TileSize = "hero" | "default" | "compact";

const StatTile = ({ value, label, colour, size }: CardStat & { size?: TileSize }) => {
  const palette = useArtworkPalette();
  const tile = size ?? "default";

  return (
    <Box
      sx={{
        padding: TILE_PADDING[tile],
        borderRadius: 1,
        textAlign: "center",
        ...(tile === "compact" && {
          height: COMPACT_TILE_HEIGHT,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
        }),
        backgroundColor: colour ?? palette.tile,
        color: (theme) => (colour ? theme.palette.getContrastText(colour) : undefined),
      }}
    >
      <Typography
        component="div"
        sx={{
          fontWeight: 700,
          fontSize: TILE_FIGURE[tile],
          lineHeight: 1.2,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {figure(value)}
      </Typography>
      <Typography
        variant="caption"
        sx={{ color: colour ? undefined : palette.muted, opacity: colour ? 0.8 : 1, ...LABEL_SX }}
      >
        {label}
      </Typography>
    </Box>
  );
};

export const StatTileGrid = ({ stats, size, sx }: { stats: CardStat[]; size?: TileSize; sx?: SxProps<Theme> }) => {
  const beside = useCardArrangement() === "beside";

  return (
    <Box
      sx={[
        {
          display: "grid",
          gridTemplateColumns: beside
            ? `repeat(auto-fit, minmax(${BESIDE_TILE_FLOOR}px, 1fr))`
            : {
                xs: `repeat(${Math.min(stats.length, 2)}, 1fr)`,
                sm: `repeat(${stats.length}, 1fr)`,
              },
          gap: 1,
          width: "100%",
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {stats.map((stat) => (
        <StatTile
          key={stat.label}
          {...stat}
          size={size}
        />
      ))}
    </Box>
  );
};

export const HeroStatRow = ({ stats }: { stats: CardStat[] }) => {
  if (stats.length === 0) return null;

  return (
    <Grid size={12}>
      <StatTileGrid
        stats={stats}
        size="hero"
      />
    </Grid>
  );
};

const LedgerRowContent = ({ row }: { row: LedgerRow }) =>
  row.parts ? (
    <>
      {row.parts.map((part, index) => (
        <Fragment key={index}>
          {index > 0 && LEDGER_SEPARATOR}
          {part.category ? (
            <ValueLink
              category={part.category}
              value={part.text}
            />
          ) : (
            part.text
          )}
        </Fragment>
      ))}
    </>
  ) : (
    <>{row.value}</>
  );

export const MetadataLedger = ({ rows }: { rows: LedgerRow[] }) => {
  const palette = useArtworkPalette();
  if (rows.length === 0) return null;

  return (
    <Grid size={12}>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", md: "repeat(3, minmax(0, 1fr))" },
          gap: 1,
        }}
      >
        {rows.map((row) => (
          <Box
            key={row.label}
            sx={{
              minWidth: 0,
              paddingX: 1.5,
              paddingY: 1,
              borderRadius: 1,
              backgroundColor: palette.tile,
              border: `1px solid ${palette.line}`,
            }}
          >
            <Typography
              variant="caption"
              sx={{ display: "block", color: palette.muted, ...LABEL_SX }}
            >
              {row.label}
            </Typography>
            <Stack
              direction="row"
              spacing={0.75}
              sx={{ alignItems: "center", minWidth: 0, marginTop: 0.25 }}
            >
              {row.swatch && (
                <Swatch
                  colour={row.swatch}
                  size={INLINE_SWATCH_SIZE}
                />
              )}
              <Typography
                variant="body2"
                sx={{ fontWeight: 500, minWidth: 0, overflowWrap: "anywhere" }}
              >
                <LedgerRowContent row={row} />
              </Typography>
            </Stack>
          </Box>
        ))}
      </Box>
    </Grid>
  );
};

export const LedgerList = ({ rows, columns }: { rows: LedgerRow[]; columns: { xs: number; md: number } }) => {
  const palette = useArtworkPalette();

  return (
    <Box sx={{ columnCount: columns, columnGap: 3 }}>
      {rows.map((row) => (
        <Box
          key={row.label}
          sx={{
            breakInside: "avoid",
            display: "flex",
            alignItems: "baseline",
            justifyContent: "space-between",
            gap: 2,
            paddingY: 0.75,
            borderBottom: `1px solid ${palette.line}`,
          }}
        >
          <Typography
            variant="caption"
            sx={{ color: palette.muted, flexShrink: 0, ...LABEL_SX }}
          >
            {row.label}
          </Typography>
          <Stack
            direction="row"
            spacing={0.75}
            sx={{ alignItems: "center", minWidth: 0 }}
          >
            {row.swatch && (
              <Swatch
                colour={row.swatch}
                size={INLINE_SWATCH_SIZE}
              />
            )}
            <Typography
              variant="body2"
              sx={{ textAlign: "right" }}
            >
              <LedgerRowContent row={row} />
            </Typography>
          </Stack>
        </Box>
      ))}
    </Box>
  );
};
