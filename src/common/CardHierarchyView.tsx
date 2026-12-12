import { ChevronLeft, ChevronRight, Close, OpenInNew } from "@mui/icons-material";
import {
  Box,
  ButtonBase,
  Card,
  CardContent,
  CardMedia,
  Grid,
  IconButton,
  Link,
  Stack,
  Typography,
  useTheme,
  type Theme,
} from "@mui/material";
import { Fragment, useContext, useEffect, useEffectEvent, useRef, useState, type SyntheticEvent } from "react";
import { cachedColour, extractColourFrom } from "../utils/colourUtils";
import { franchiseToColour, mediumToColour, mediumToLabel, type Colour, type Medium } from "../utils/types";
import { ArtworkAccent, artworkPalette } from "./artworkPalette";
import { ArtworkStandIn, HeroStatRow, MetadataLedger } from "./Card";
import { type ArtworkShape } from "./cardArrangement";
import {
  buildFranchiseStageSets,
  buildSeriesStageTiles,
  cardBreadcrumbs,
  CardFallbackContext,
  CardFranchiseSelectContext,
  CardHierarchyContext,
  CardSeriesSelectContext,
  findFranchiseSeries,
  franchiseRoster,
  orderedCardEntries,
  resolveInitialZoom,
  sortSeriesEntries,
  STACK_TILE_EXTRA_HEIGHT,
  STACK_TILE_EXTRA_WIDTH,
  stageEffectiveTileAspect,
  stageShapeHeightScale,
  stepCardZoom,
  StripSelectContext,
  tileArtworkRows,
  zoomCardVertically,
  type CardBreadcrumb,
  type CardEntryDescriptor,
  type CardEntrySort,
  type CardFranchiseDescriptor,
  type CardFranchiseSelect,
  type CardSeriesDescriptor,
  type CardSeriesSelect,
  type CardZoomScope,
  type CardZoomState,
  type FranchiseRosterItem,
  type FranchiseStageMode,
  type StageArtworkTile,
  type TiledArtworkLayout,
} from "./cardHierarchy";
import { CARD_ZOOMABLE } from "./cardStep";
import { CURRENT_PLAINDATE } from "./date";
import { FranchiseStrip } from "./FranchiseStrip";
import { FranchisePageContext, useFranchiseUnion, type FranchiseEntry } from "./franchiseUnion";
import { pinnedSheetBar, SHEET_BAR_HEIGHT } from "./fullscreenSheet";
import { inEditableField } from "./keyboard";
import { SegmentedControl, type SegmentOption } from "./SelectionComponents";
import { INLINE_SWATCH_SIZE, Swatch } from "./Swatch";
import { focusRingSx, LABEL_SX } from "./typography";
import { useScheme } from "./useScheme";

type Palette = ReturnType<typeof artworkPalette>;

export interface CardHierarchyDialogProps {
  image?: string;
  alt: string;
  colour?: Colour;
  ratio?: number;
  failedImage?: string;
  onImageError: (src: string | undefined) => void;
  entryKey?: string;
  franchiseName?: string;
  initialScope?: CardZoomScope;
  onClose: () => void;
}

const ZOOM_BAR_HEIGHT = SHEET_BAR_HEIGHT;

const spotlightMatBg = (palette: Palette) => ({
  backgroundColor: palette.tile,
  backgroundImage: [
    `repeating-linear-gradient(90deg, color-mix(in srgb, ${palette.onGround} 3%, transparent) 0px, color-mix(in srgb, ${palette.onGround} 3%, transparent) 1px, transparent 1px, transparent 48px)`,
    `radial-gradient(ellipse 62% 88% at 50% 48%, color-mix(in srgb, ${palette.onGround} 14%, ${palette.ground}) 0%, color-mix(in srgb, ${palette.ground} 86%, black) 78%)`,
  ].join(", "),
});

const zoomCardSx = (palette: Palette) => (theme: Theme) => ({
  "--stage-room-width": `calc(100vw - ${theme.spacing(4)})`,
  "--stage-room-height": `calc(100svh - ${theme.spacing(4)} - ${ZOOM_BAR_HEIGHT}px)`,
  "--stage-width": "min(var(--stage-room-width), calc(var(--stage-room-height) * 16 / 9))",
  "--stage-height": "max(220px, min(var(--stage-room-height), calc(var(--stage-room-width) * 9 / 16)))",
  display: "flex",
  flexDirection: "column",
  backgroundColor: palette.ground,
  color: palette.onGround,
  width: "max(min(560px, var(--stage-room-width)), var(--stage-width))",
  overflow: "visible",
  [theme.breakpoints.down("sm")]: {
    width: "100%",
    minHeight: "100svh",
    borderRadius: 0,
  },
});

const STAGE_MODE_OPTIONS: readonly SegmentOption<FranchiseStageMode>[] = [
  { value: "series", label: "Series" },
  { value: "all", label: "All art" },
];

const ENTRY_SORT_OPTIONS: readonly SegmentOption<CardEntrySort>[] = [
  { value: "series", label: "By series" },
  { value: "chronological", label: "Chronological" },
];

const zoomBarSx = (palette: Palette, wrapControlsOnPhone: boolean) => (theme: Theme) => ({
  display: "flex",
  alignItems: "center",
  gap: 1,
  paddingInline: 2,
  height: ZOOM_BAR_HEIGHT,
  flexShrink: 0,
  position: "sticky",
  top: 0,
  zIndex: theme.zIndex.appBar,
  backgroundColor: palette.ground,
  color: palette.onGround,
  borderTop: palette.seam,
  borderBottom: `1px solid ${palette.line}`,
  [theme.breakpoints.down("sm")]: {
    ...pinnedSheetBar(theme),
    gap: 0.625,
    paddingInline: 1.25,
    ...(wrapControlsOnPhone ? { flexWrap: "wrap", paddingY: 0.625, rowGap: 0.5 } : {}),
    order: -1,
    height: "auto",
    backgroundColor: palette.ground,
    color: palette.onGround,
    borderTop: "none",
    borderBottom: palette.seam,
  },
});

const zoomBarSecondaryRowSx = (wrapControlsOnPhone: boolean) => (theme: Theme) =>
  wrapControlsOnPhone
    ? {
        display: "contents",
        [theme.breakpoints.down("sm")]: {
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexBasis: "100%",
          gap: 0.75,
          order: 2,
        },
      }
    : { display: "contents" };

const zoomBodyWrapSx = (palette: Palette) => (theme: Theme) => ({
  display: "flex",
  [theme.breakpoints.down("sm")]: {
    borderTop: palette.seam,
  },
});

const heroStageSx = (palette: Palette, framedPortrait: boolean) => (theme: Theme) => ({
  position: "relative",
  width: "100%",
  flexShrink: 0,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  overflow: "hidden",
  borderTopLeftRadius: "inherit",
  borderTopRightRadius: "inherit",
  ...spotlightMatBg(palette),
  height: "var(--stage-height)",
  paddingY: framedPortrait ? 2 : 0,
  [theme.breakpoints.down("sm")]: {
    display: "block",
    height: "auto",
    paddingY: 0,
    overflow: "visible",
    borderRadius: 0,
    backgroundColor: "transparent",
    backgroundImage: "none",
  },
});

const stageHeroImageSx = (palette: Palette, ratio: number | undefined, framedPortrait: boolean) => (theme: Theme) => ({
  display: "block",
  width: framedPortrait ? "auto" : "100%",
  height: "100%",
  maxWidth: "100%",
  objectFit: "contain",
  ...(framedPortrait && {
    borderRadius: 1.5,
    boxShadow: "0 18px 42px rgba(0, 0, 0, 0.45)",
    border: `1px solid ${palette.line}`,
  }),
  [theme.breakpoints.down("sm")]: {
    "--sheet-room-width": "100vw",
    "--sheet-room-height": `calc(100svh - ${SHEET_BAR_HEIGHT}px - env(safe-area-inset-top))`,
    width: ratio ? `min(var(--sheet-room-width), calc(var(--sheet-room-height) * ${ratio}))` : "auto",
    height: "auto",
    maxWidth: "var(--sheet-room-width)",
    maxHeight: "var(--sheet-room-height)",
    marginInline: "auto",
    borderRadius: 0,
    boxShadow: "none",
    border: "none",
  },
});

const STAGE_STANDIN_SX = {
  height: { sm: "100%" },
  minHeight: { sm: 0 },
} as const;

const CRUMB_SCROLL_SX = {
  display: "flex",
  alignItems: "center",
  gap: 0.5,
  flexGrow: 1,
  minWidth: 0,
  overflowX: "auto",
  scrollbarWidth: "none",
  "&::-webkit-scrollbar": { display: "none" },
} as const;

const crumbPillSx = (palette: Palette) => (theme: Theme) => ({
  display: "inline-flex",
  alignItems: "center",
  gap: 0.5,
  paddingX: 1,
  paddingY: 0.375,
  borderRadius: 1,
  border: `1px solid ${palette.line}`,
  backgroundColor: palette.tile,
  color: palette.onGround,
  flexShrink: 0,
  ...focusRingSx(theme, -1),
  "@media (hover: hover)": {
    "&:hover": { borderColor: palette.onGround },
  },
});

const fullPageLinkSx = (theme: Theme) => ({
  display: "inline-flex",
  alignItems: "center",
  gap: 0.375,
  flexShrink: 0,
  paddingY: 0.5,
  borderRadius: 0.75,
  fontSize: 12,
  fontWeight: 600,
  whiteSpace: "nowrap",
  textDecorationColor: "color-mix(in srgb, currentColor 35%, transparent)",
  ...focusRingSx(theme),
  "@media (hover: hover)": { "&:hover": { textDecorationColor: "currentColor" } },
});

const tiledStageOuterSx = (palette: Palette, padSpacing: number) => (theme: Theme) => ({
  containerType: "size",
  position: "relative",
  flexShrink: 0,
  width: "100%",
  height: "var(--stage-height)",
  padding: theme.spacing(padSpacing),
  overflow: "hidden",
  borderTopLeftRadius: "inherit",
  borderTopRightRadius: "inherit",
  ...spotlightMatBg(palette),
  [theme.breakpoints.down("sm")]: {
    height: "max(220px, calc(100dvw * 9 / 16))",
    padding: theme.spacing(Math.min(padSpacing, 1.25)),
    borderRadius: 0,
  },
});

const tiledStageInnerSx =
  <T extends { shape: ArtworkShape; stacked?: boolean }>(layout: TiledArtworkLayout<T>) =>
  (theme: Theme) => {
    const rowCount = layout.rows.length;
    let totalHeightScale = 0;
    let stackRows = 0;
    for (const row of layout.rows) {
      const rowScale = row.reduce((max, tile) => Math.max(max, stageShapeHeightScale(tile.shape)), 0);
      totalHeightScale += rowScale;
      if (row.some((tile) => tile.stacked && stageShapeHeightScale(tile.shape) === rowScale)) {
        stackRows += 1;
      }
    }
    const roundedScale = Number(totalHeightScale.toFixed(4));
    const stackVert = stackRows > 0 ? ` - ${stackRows * STACK_TILE_EXTRA_HEIGHT}px` : "";
    const gapVert = rowCount > 1 ? ` - ${rowCount - 1} * var(--tile-gap)` : "";
    const vertExpr =
      roundedScale === 1
        ? `(100cqh - 1px${stackVert}${gapVert})`
        : `((100cqh - 1px${stackVert}${gapVert}) / ${roundedScale})`;
    const horizExprs = layout.rowConstraints.map((c) => {
      const stackHoriz = c.stacks ? ` - ${c.stacks * STACK_TILE_EXTRA_WIDTH}px` : "";
      return c.gaps === 0
        ? `((100cqw - 1px${stackHoriz}) / ${c.aspect})`
        : `((100cqw - 1px${stackHoriz} - ${c.gaps} * var(--tile-gap)) / ${c.aspect})`;
    });
    return {
      "--tile-gap": theme.spacing(layout.gapSpacing),
      "--tile-height": `min(${[vertExpr, ...horizExprs].join(", ")})`,
      width: "100%",
      height: "100%",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      gap: "var(--tile-gap)",
      [theme.breakpoints.down("sm")]: {
        "--tile-gap": theme.spacing(Math.min(layout.gapSpacing, 1)),
      },
    };
  };

const TILED_STAGE_ROW_SX = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "var(--tile-gap)",
} as const;

const tileRadius = (rowCount: number) => (rowCount <= 2 ? 1.5 : rowCount === 3 ? 1 : 0.75);

const tileHeightExpr = (shape: ArtworkShape): string => {
  const scale = stageShapeHeightScale(shape);
  return scale === 1 ? "var(--tile-height)" : `calc(var(--tile-height) * ${scale})`;
};

const tileWidthFactor = (shape: ArtworkShape): number => Number(stageEffectiveTileAspect(shape).toFixed(6));

const tiledItemSx =
  (palette: Palette, shape: ArtworkShape, rowCount: number, hoverBorderColour: Colour) => (theme: Theme) => {
    const restShadow = rowCount <= 3 ? "0 12px 28px rgba(0, 0, 0, 0.34)" : "0 6px 14px rgba(0, 0, 0, 0.28)";
    const hoverHalo = `0 0 0 1px color-mix(in srgb, ${palette.onGround} 45%, ${hoverBorderColour}), ${restShadow}`;
    return {
      position: "relative",
      flex: "0 0 auto",
      height: tileHeightExpr(shape),
      width: `calc(var(--tile-height) * ${tileWidthFactor(shape)})`,
      borderRadius: tileRadius(rowCount),
      overflow: "hidden",
      border: `1px solid ${palette.line}`,
      boxShadow: restShadow,
      textAlign: "left",
      ...focusRingSx(theme, -2),
      "&:focus-visible .pd-tile-hover-caption": {
        opacity: 1,
      },
      "@media (hover: hover)": {
        transition: "transform 140ms ease, border-color 140ms ease, box-shadow 140ms ease",
        "&:hover": { borderColor: hoverBorderColour, boxShadow: hoverHalo, transform: "scale(1.025)", zIndex: 1 },
        "&:hover .pd-tile-hover-caption": { opacity: 1 },
      },
    };
  };

const stackedTileButtonSx =
  (palette: Palette, shape: ArtworkShape, rowCount: number, hoverBorderColour: Colour) => (theme: Theme) => {
    const scale = stageShapeHeightScale(shape);
    const restShadow = rowCount <= 3 ? "0 12px 28px rgba(0, 0, 0, 0.44)" : "0 6px 14px rgba(0, 0, 0, 0.34)";
    const hoverHalo = `0 0 0 1px color-mix(in srgb, ${palette.onGround} 45%, ${hoverBorderColour}), ${restShadow}`;
    return {
      position: "relative",
      flex: "0 0 auto",
      height:
        scale === 1
          ? `calc(var(--tile-height) + ${STACK_TILE_EXTRA_HEIGHT}px)`
          : `calc(var(--tile-height) * ${scale} + ${STACK_TILE_EXTRA_HEIGHT}px)`,
      width: `calc(var(--tile-height) * ${tileWidthFactor(shape)} + ${STACK_TILE_EXTRA_WIDTH}px)`,
      paddingTop: `${STACK_TILE_EXTRA_HEIGHT}px`,
      paddingRight: `${STACK_TILE_EXTRA_WIDTH}px`,
      overflow: "visible",
      textAlign: "left",
      "&:focus-visible": {
        outline: "none",
        zIndex: 2,
      },
      "&:focus-visible .pd-stack-front": {
        borderColor: hoverBorderColour,
        boxShadow: hoverHalo,
        outline: `2px solid ${theme.vars.palette.primary.main}`,
        outlineOffset: -2,
      },
      "&:focus-visible .pd-stack-back-1": {
        transform: "translate(6px, -5px) rotate(1.5deg)",
      },
      "&:focus-visible .pd-stack-back-2": {
        transform: "translate(10px, -8px) rotate(3deg)",
      },
      "@media (hover: hover)": {
        "&:hover": { zIndex: 2 },
        "&:hover .pd-stack-front": {
          borderColor: hoverBorderColour,
          boxShadow: hoverHalo,
        },
        "&:hover .pd-stack-back-1": {
          transform: "translate(6px, -5px) rotate(1.5deg)",
        },
        "&:hover .pd-stack-back-2": {
          transform: "translate(10px, -8px) rotate(3deg)",
        },
      },
    };
  };

const stackedBackLayerSx = (palette: Palette, shape: ArtworkShape, rowCount: number, layer: 1 | 2) => ({
  pointerEvents: "none",
  position: "absolute",
  left: 0,
  top: `${STACK_TILE_EXTRA_HEIGHT}px`,
  height: tileHeightExpr(shape),
  width: `calc(var(--tile-height) * ${tileWidthFactor(shape)})`,
  borderRadius: tileRadius(rowCount),
  overflow: "hidden",
  border: `1px solid ${palette.line}`,
  backgroundColor: `color-mix(in srgb, ${palette.onGround} 10%, ${palette.ground})`,
  transformOrigin: "0% 100%",
  transform: layer === 1 ? "translate(4px, -4px)" : "translate(8px, -7px)",
  transition: "transform 150ms ease",
});

const stackedBackMediaSx = (layer: 1 | 2) => ({
  ...TILED_MEDIA_SX,
  opacity: layer === 1 ? 0.86 : 0.7,
});

const stackedFrontCardSx = (palette: Palette, rowCount: number) => ({
  position: "relative",
  width: "100%",
  height: "100%",
  borderRadius: tileRadius(rowCount),
  overflow: "hidden",
  border: `1px solid ${palette.line}`,
  backgroundColor: palette.ground,
  boxShadow: rowCount <= 3 ? "0 12px 28px rgba(0, 0, 0, 0.44)" : "0 6px 14px rgba(0, 0, 0, 0.34)",
  transition: "border-color 140ms ease, box-shadow 140ms ease",
});

const tileBadgeSx = (dense: boolean) => ({
  position: "absolute",
  top: dense ? 4 : 6,
  left: dense ? 4 : 6,
  paddingX: dense ? 0.5 : 0.75,
  paddingY: 0.125,
  borderRadius: 0.75,
  backgroundColor: "rgba(0, 0, 0, 0.76)",
  color: "#fff",
  fontSize: dense ? 10 : 11,
  fontWeight: 700,
  fontVariantNumeric: "tabular-nums",
});

const tileCaptionBarSx = (compact: boolean) => (theme: Theme) => ({
  pointerEvents: "none",
  position: "absolute",
  insetInline: 0,
  bottom: 0,
  paddingTop: compact ? 1.25 : 2,
  paddingBottom: compact ? 0.5 : 0.75,
  paddingInline: compact ? 0.75 : 1,
  backgroundImage: "linear-gradient(to top, rgba(0, 0, 0, 0.92) 0%, rgba(0, 0, 0, 0.72) 70%, rgba(0, 0, 0, 0) 100%)",
  color: "#fff",
  [theme.breakpoints.down("sm")]: {
    paddingTop: 1,
    paddingBottom: 0.375,
    paddingInline: 0.625,
  },
});

const tileCaptionTextSx = (compact: boolean) => (theme: Theme) => ({
  display: "-webkit-box",
  WebkitLineClamp: compact ? 1 : 2,
  WebkitBoxOrient: "vertical",
  overflow: "hidden",
  overflowWrap: "break-word",
  fontSize: compact ? 11 : 12,
  fontWeight: 700,
  lineHeight: 1.2,
  letterSpacing: "0.01em",
  textShadow: "0 1px 3px rgba(0, 0, 0, 0.85)",
  [theme.breakpoints.down("sm")]: {
    WebkitLineClamp: 1,
    fontSize: 10.5,
  },
});

const tileCaptionSubSx = (compact: boolean) => (theme: Theme) => ({
  display: "block",
  marginTop: 0.125,
  fontSize: compact ? 10 : 10.5,
  fontWeight: 500,
  lineHeight: 1.15,
  color: "rgba(255, 255, 255, 0.74)",
  fontVariantNumeric: "tabular-nums",
  textShadow: "0 1px 2px rgba(0, 0, 0, 0.85)",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  [theme.breakpoints.down("sm")]: {
    fontSize: 9.5,
  },
});

const tileHoverCaptionBarSx = (dense: boolean) => ({
  pointerEvents: "none",
  position: "absolute",
  insetInline: 0,
  bottom: 0,
  paddingTop: dense ? 1.5 : 2,
  paddingBottom: dense ? 0.5 : 0.625,
  paddingInline: dense ? 0.75 : 1,
  backgroundImage: "linear-gradient(to top, rgba(0, 0, 0, 0.92) 0%, rgba(0, 0, 0, 0.7) 70%, rgba(0, 0, 0, 0) 100%)",
  color: "#fff",
  opacity: 0,
  transition: "opacity 140ms ease",
});

const TILE_HOVER_TITLE_SX = {
  display: "block",
  fontSize: 11.5,
  fontWeight: 600,
  lineHeight: 1.2,
  textShadow: "0 1px 3px rgba(0, 0, 0, 0.85)",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
} as const;

const TILED_MEDIA_SX = {
  display: "block",
  width: "100%",
  height: "100%",
  objectFit: "cover",
} as const;

const ROSTER_GRID_SX = {
  display: "grid",
  gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" },
  gap: 1,
} as const;

const rosterRowSx = (palette: Palette, active: boolean) => (theme: Theme) => ({
  width: "100%",
  minWidth: 0,
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 1.5,
  paddingY: 0.875,
  paddingX: 1.25,
  borderRadius: 1,
  textAlign: "left",
  border: `1px solid ${active ? palette.onGround : palette.line}`,
  backgroundColor: active ? `color-mix(in srgb, ${palette.onGround} 18%, ${palette.ground})` : palette.tile,
  ...focusRingSx(theme, -2),
  "@media (hover: hover)": {
    "&:hover": {
      backgroundColor: `color-mix(in srgb, ${palette.onGround} 16%, ${palette.ground})`,
      borderColor: active ? palette.onGround : palette.muted,
    },
  },
});

const seriesHeaderRowSx = (palette: Palette) => (theme: Theme) => ({
  width: "100%",
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 1,
  paddingY: 0.75,
  paddingX: 1.25,
  borderRadius: 1,
  border: `1px solid ${palette.line}`,
  backgroundColor: palette.tile,
  textAlign: "left",
  ...focusRingSx(theme, -2),
  "@media (hover: hover)": {
    "&:hover": { borderColor: palette.onGround },
  },
});

const overviewActionSx = (palette: Palette) => (theme: Theme) => ({
  display: "inline-flex",
  alignItems: "center",
  gap: 0.25,
  paddingX: 0.875,
  paddingY: 0.25,
  borderRadius: 1,
  border: `1px solid ${palette.line}`,
  color: palette.onGround,
  fontSize: 12,
  fontWeight: 600,
  ...focusRingSx(theme),
  "@media (hover: hover)": {
    "&:hover": { backgroundColor: palette.tile, borderColor: palette.onGround },
  },
});

const rosterThumbSx = (shape: ArtworkShape, palette: Palette) => ({
  width: shape === "banner" ? 46 : 24,
  height: shape === "banner" ? 26 : 36,
  borderRadius: 0.75,
  objectFit: "cover",
  flexShrink: 0,
  border: `1px solid ${palette.line}`,
  display: "block",
});

/** Groups consecutive standalone items so each standalone run flows in the 2-column roster grid. */
type FranchiseRosterBlock =
  | { kind: "series"; series: CardSeriesDescriptor; members: CardEntryDescriptor[] }
  | { kind: "standalones"; key: string; entries: CardEntryDescriptor[] };

const groupRosterBlocks = (items: readonly FranchiseRosterItem[]): FranchiseRosterBlock[] => {
  const blocks: FranchiseRosterBlock[] = [];
  for (const item of items) {
    if (item.kind === "series") {
      blocks.push(item);
      continue;
    }
    const last = blocks[blocks.length - 1];
    if (last && last.kind === "standalones") {
      last.entries.push(item.entry);
    } else {
      blocks.push({ kind: "standalones", key: `standalones:${item.entry.key}`, entries: [item.entry] });
    }
  }
  return blocks;
};

const bareEntryDescriptor = (props: CardHierarchyDialogProps): CardEntryDescriptor => {
  const key = props.entryKey ?? props.alt;
  const art = props.image ?? "";
  return {
    key,
    subject: key,
    workKey: key,
    medium: "movie",
    shape: props.ratio !== undefined && props.ratio > 1 ? "banner" : "poster",
    franchise: props.franchiseName ?? props.alt,
    title: props.alt,
    rowTitle: props.alt,
    rowSubtitle: "",
    primaryFigure: "",
    artwork: art,
    workArtwork: art,
    start: CURRENT_PLAINDATE,
    end: CURRENT_PLAINDATE,
    epoch: CURRENT_PLAINDATE,
    stats: () => [],
    rows: () => [],
  };
};

export const CardHierarchyDialogContent = (props: CardHierarchyDialogProps) => {
  const lookup = useContext(CardHierarchyContext);
  const fallback = useContext(CardFallbackContext);
  const fromUnion = props.entryKey ? lookup?.forEntry(props.entryKey) : undefined;
  const resolved = fromUnion ?? fallback ?? { entry: bareEntryDescriptor(props) };

  const requested = props.initialScope ?? "entry";
  const initialZoom = resolveInitialZoom(resolved.franchise, resolved.series, resolved.entry.key, requested);

  return (
    <ZoomableCardBody
      key={`${resolved.entry.key}:${requested}`}
      initialResolved={resolved}
      initialZoom={initialZoom}
      fallbackStripEntries={fallback?.stripEntries}
      dialogProps={props}
    />
  );
};

const ZoomableCardBody = ({
  initialResolved,
  initialZoom,
  fallbackStripEntries,
  dialogProps,
}: {
  initialResolved: {
    entry: CardEntryDescriptor;
    series?: CardSeriesDescriptor;
    franchise?: CardFranchiseDescriptor;
  };
  initialZoom: CardZoomState;
  fallbackStripEntries?: FranchiseEntry[];
  dialogProps: CardHierarchyDialogProps;
}) => {
  const lookup = useContext(CardHierarchyContext);
  const pages = useContext(FranchisePageContext);
  const scheme = useScheme();
  const theme = useTheme();
  const cardRef = useRef<HTMLDivElement>(null);

  const [zoom, setZoom] = useState<CardZoomState | undefined>(undefined);
  const [mediumFilter, setMediumFilter] = useState<Medium | "all">("all");
  const [entrySort, setEntrySort] = useState<CardEntrySort>("series");
  const [stageOverride, setStageOverride] = useState<{ franchise: string; mode: FranchiseStageMode } | undefined>(
    undefined,
  );
  const [sampledColours, setSampledColours] = useState<ReadonlyMap<string, Colour>>(() => new Map());
  const [ratios, setRatios] = useState<ReadonlyMap<string, number>>(() => new Map());
  const [failed, setFailed] = useState<ReadonlySet<string>>(() => new Set());

  const activeZoom = zoom ?? initialZoom;

  const findInFallback = (entryKey: string) => {
    const pool = initialResolved.franchise?.entries ?? initialResolved.series?.entries ?? [initialResolved.entry];
    const found = pool.find((candidate) => candidate.key === entryKey);
    if (!found) return undefined;
    const series = found.seriesId
      ? (initialResolved.franchise?.series.find((s) => s.id === found.seriesId) ??
        (initialResolved.series?.id === found.seriesId ? initialResolved.series : undefined))
      : undefined;
    return { entry: found, series, franchise: initialResolved.franchise };
  };

  const resolveLiveFallback = () => {
    if (!lookup) return findInFallback(activeZoom.entryKey);
    if (activeZoom.scope === "series") {
      const liveSeries = lookup.forSeries(activeZoom.seriesId);
      const lead = liveSeries?.series.entries[0];
      if (lead) return lookup.forEntry(lead.key);
    }
    const liveFranchise = lookup.forFranchise(initialResolved.entry.franchise);
    const lead = liveFranchise?.entries[0];
    return lead ? lookup.forEntry(lead.key) : undefined;
  };

  const current = lookup?.forEntry(activeZoom.entryKey) ?? resolveLiveFallback() ?? initialResolved;
  const activeEntry = current.entry;
  const parentFranchise = lookup ? current.franchise : (current.franchise ?? initialResolved.franchise);
  const activeSeries =
    activeZoom.scope === "series"
      ? (lookup?.forSeries(activeZoom.seriesId)?.series ??
        findFranchiseSeries(parentFranchise, activeZoom.seriesId) ??
        current.series)
      : activeZoom.scope === "entry" && activeZoom.viaSeriesId
        ? (lookup?.forSeries(activeZoom.viaSeriesId)?.series ??
          findFranchiseSeries(parentFranchise, activeZoom.viaSeriesId))
        : current.series && current.series.entries.length > 1
          ? current.series
          : undefined;

  const rawFranchise =
    (activeZoom.scope === "franchise" ? lookup?.forFranchise(activeEntry.franchise) : undefined) ??
    (lookup ? current.franchise : (current.franchise ?? initialResolved.franchise));
  // When viewing a Series whose sheet rows left `Franchise` blank (`series.franchise === ""`), do
  // not attach an individual member's 1-entry self-franchise as the Series's parent franchise.
  const activeFranchise =
    activeZoom.scope === "series" && activeSeries && !activeSeries.franchise ? undefined : rawFranchise;

  const effectiveZoom: CardZoomState =
    activeZoom.scope === "series" && !activeSeries
      ? { scope: "entry", entryKey: activeEntry.key }
      : activeZoom.scope === "franchise" && (!activeFranchise || activeFranchise.entries.length <= 1)
        ? activeSeries
          ? { scope: "series", seriesId: activeSeries.id, entryKey: activeEntry.key }
          : { scope: "entry", entryKey: activeEntry.key }
        : activeZoom;

  const franchiseStage =
    effectiveZoom.scope === "franchise" && activeFranchise
      ? buildFranchiseStageSets(activeFranchise, entrySort)
      : undefined;
  const effectiveStageMode: FranchiseStageMode = franchiseStage
    ? stageOverride !== undefined && stageOverride.franchise === activeFranchise?.franchise
      ? stageOverride.mode
      : franchiseStage.defaultMode
    : "all";
  const franchiseStageTiles = franchiseStage
    ? effectiveStageMode === "series"
      ? franchiseStage.collapsed
      : franchiseStage.uncollapsed
    : [];
  const franchiseStageLayout = franchiseStage
    ? effectiveStageMode === "series"
      ? franchiseStage.collapsedLayout
      : franchiseStage.uncollapsedLayout
    : undefined;

  const colourOf = (src: string | undefined): Colour | undefined => {
    if (!src) return undefined;
    return sampledColours.get(src) ?? cachedColour(src) ?? (src === dialogProps.image ? dialogProps.colour : undefined);
  };

  const namedFranchiseColour =
    effectiveZoom.scope === "franchise" && activeFranchise
      ? franchiseToColour({ franchise: activeFranchise.franchise }, scheme) || undefined
      : undefined;
  const franchiseLeadSrc = franchiseStageTiles[0]?.src;
  const franchiseSampleSrc =
    !namedFranchiseColour && franchiseLeadSrc && !colourOf(franchiseLeadSrc) ? franchiseLeadSrc : undefined;

  const activeColour: Colour | undefined =
    effectiveZoom.scope === "franchise" && activeFranchise
      ? (namedFranchiseColour ?? colourOf(franchiseLeadSrc) ?? dialogProps.colour)
      : effectiveZoom.scope === "series" && activeSeries
        ? (colourOf(activeSeries.artwork) ?? colourOf(activeSeries.entries[0]?.artwork) ?? dialogProps.colour)
        : (colourOf(activeEntry.artwork) ?? colourOf(activeEntry.workArtwork) ?? dialogProps.colour);

  const dialogPalette = artworkPalette(activeColour, theme, scheme);

  const sampleTileColour = (event: SyntheticEvent<HTMLImageElement>, src: string) => {
    const img = event.currentTarget;
    if (!img.naturalWidth || cachedColour(src) || sampledColours.has(src)) return;
    extractColourFrom(img, (read) => {
      setSampledColours((prev) => {
        if (prev.has(src)) return prev;
        const next = new Map(prev);
        next.set(src, read);
        return next;
      });
    });
  };

  const onHeroImageLoad = (event: SyntheticEvent<HTMLImageElement>, src: string) => {
    const img = event.currentTarget;
    if (!img.naturalWidth) return;
    const measured = img.naturalWidth / img.naturalHeight;
    if (!ratios.has(src)) {
      setRatios((prev) => {
        const next = new Map(prev);
        next.set(src, measured);
        return next;
      });
    }
    sampleTileColour(event, src);
  };

  const markFailed = (src: string) => {
    setFailed((prev) => {
      if (prev.has(src)) return prev;
      const next = new Set(prev);
      next.add(src);
      return next;
    });
  };

  const changeZoom = (next: CardZoomState) => {
    const prevScope = effectiveZoom.scope;
    setZoom(next);
    if (prevScope !== "entry" || next.scope !== "entry") {
      cardRef.current?.closest(".MuiDialog-container")?.scrollTo({ top: 0 });
    }
  };

  const selectEntryByKey = (nextKey: string) => {
    if (lookup ? !lookup.forEntry(nextKey) : !findInFallback(nextKey)) return;
    const keepVia =
      activeSeries?.standaloneGroup && activeSeries.subjectKeys.has(nextKey) ? activeSeries.id : undefined;
    changeZoom(
      keepVia ? { scope: "entry", entryKey: nextKey, viaSeriesId: keepVia } : { scope: "entry", entryKey: nextKey },
    );
  };

  const atTopFranchiseScope =
    effectiveZoom.scope === "franchise" ||
    (Boolean(activeFranchise?.singleSeriesOnly) && effectiveZoom.scope === "series") ||
    !activeFranchise ||
    activeFranchise.entries.length <= 1;

  const franchiseSelect: CardFranchiseSelect = {
    status: (franchise) => (franchise !== activeEntry.franchise ? "outside" : atTopFranchiseScope ? "current" : "zoom"),
    select: (franchise) => {
      if (franchise !== activeEntry.franchise || !activeFranchise || activeFranchise.entries.length <= 1) return;
      changeZoom(
        activeFranchise.singleSeriesOnly
          ? { scope: "series", seriesId: activeFranchise.series[0].id, entryKey: activeEntry.key }
          : { scope: "franchise", entryKey: activeEntry.key },
      );
    },
  };

  const seriesSelect: CardSeriesSelect = {
    status: (seriesTitle) =>
      effectiveZoom.scope === "entry" &&
      activeSeries !== undefined &&
      !activeSeries.standaloneGroup &&
      activeSeries.entries.length > 1 &&
      activeSeries.title === seriesTitle
        ? "zoom"
        : "current",
    select: (seriesTitle) => {
      if (
        effectiveZoom.scope !== "entry" ||
        !activeSeries ||
        activeSeries.standaloneGroup ||
        activeSeries.entries.length <= 1 ||
        activeSeries.title !== seriesTitle
      )
        return;
      changeZoom({ scope: "series", seriesId: activeSeries.id, entryKey: activeEntry.key });
    },
  };

  const breadcrumbs = cardBreadcrumbs(effectiveZoom, activeFranchise, activeSeries, activeEntry, scheme);
  const fullPageFranchise =
    effectiveZoom.scope === "series"
      ? activeSeries?.franchise || undefined
      : (activeFranchise?.franchise ?? activeEntry.franchise);
  const franchiseHref = fullPageFranchise ? pages.href(fullPageFranchise) : undefined;

  const unionEntries = useFranchiseUnion(activeEntry.franchise);
  const stripEntries = (lookup ? unionEntries : undefined) ?? fallbackStripEntries;

  const activeStats =
    effectiveZoom.scope === "franchise" && activeFranchise
      ? activeFranchise.stats(scheme)
      : effectiveZoom.scope === "series" && activeSeries
        ? activeSeries.stats(scheme)
        : activeEntry.stats(scheme);

  const activeRows =
    effectiveZoom.scope === "franchise" && activeFranchise
      ? activeFranchise.rows(scheme)
      : effectiveZoom.scope === "series" && activeSeries
        ? activeSeries.rows(scheme)
        : activeEntry.rows(scheme);

  const heroSrc =
    effectiveZoom.scope === "series" && activeSeries
      ? activeSeries.artwork
      : activeEntry.artwork || activeEntry.workArtwork;
  const heroAlt = effectiveZoom.scope === "series" && activeSeries ? activeSeries.title : activeEntry.title;
  const heroShape = effectiveZoom.scope === "series" && activeSeries ? activeSeries.shape : activeEntry.shape;
  const framedPortrait = heroShape !== "banner";
  const heroMissing =
    !heroSrc || failed.has(heroSrc) || (heroSrc === dialogProps.image && dialogProps.failedImage === heroSrc);
  const heroRatio =
    (heroSrc ? ratios.get(heroSrc) : undefined) ?? (heroSrc === dialogProps.image ? dialogProps.ratio : undefined);

  const effectiveMedium: Medium | "all" =
    mediumFilter === "all" || (activeFranchise !== undefined && activeFranchise.media.includes(mediumFilter))
      ? mediumFilter
      : "all";
  const allEntries = orderedCardEntries(activeFranchise, activeSeries, activeEntry, entrySort);
  const isMultiEntry = allEntries.length > 1;
  const prevTarget = stepCardZoom(
    effectiveZoom,
    activeFranchise,
    activeSeries,
    activeEntry,
    effectiveMedium,
    -1,
    entrySort,
  );
  const nextTarget = stepCardZoom(
    effectiveZoom,
    activeFranchise,
    activeSeries,
    activeEntry,
    effectiveMedium,
    1,
    entrySort,
  );
  const zoomOutTarget = zoomCardVertically(
    effectiveZoom,
    activeFranchise,
    activeSeries,
    activeEntry,
    effectiveMedium,
    "out",
    entrySort,
  );
  const zoomInTarget = zoomCardVertically(
    effectiveZoom,
    activeFranchise,
    activeSeries,
    activeEntry,
    effectiveMedium,
    "in",
    entrySort,
  );

  const onArrowKey = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (!isMultiEntry) return;
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const target =
      event.key === "ArrowRight"
        ? nextTarget
        : event.key === "ArrowLeft"
          ? prevTarget
          : event.key === "ArrowUp" || event.key === "Backspace"
            ? zoomOutTarget
            : event.key === "ArrowDown"
              ? zoomInTarget
              : undefined;
    if (!target || inEditableField(event.target)) return;
    if (event.target instanceof Element && event.target.closest('[role="radiogroup"], [role="listbox"], [role="menu"]'))
      return;
    const modal = cardRef.current?.closest(".MuiModal-root");
    const openModals = document.querySelectorAll(".MuiModal-root:not(.MuiModal-hidden)");
    if (!modal || openModals[openModals.length - 1] !== modal) return;
    event.preventDefault();
    changeZoom(target);
  });

  useEffect(() => {
    document.addEventListener("keydown", onArrowKey);
    return () => document.removeEventListener("keydown", onArrowKey);
  }, []);

  return (
    <ArtworkAccent.Provider value={activeColour}>
      <Card
        ref={cardRef}
        {...(isMultiEntry ? CARD_ZOOMABLE : undefined)}
        variant="elevation"
        sx={zoomCardSx(dialogPalette)}
      >
        {effectiveZoom.scope === "franchise" && activeFranchise ? (
          franchiseStageTiles.length === 0 ? (
            <ButtonBase
              aria-label="Close"
              onClick={dialogProps.onClose}
              sx={heroStageSx(dialogPalette, false)}
            >
              <ArtworkStandIn
                alt={activeFranchise.franchise}
                palette={dialogPalette}
                size="dialog"
                component="span"
                sx={STAGE_STANDIN_SX}
              />
            </ButtonBase>
          ) : (
            <TiledArtworkStage
              tiles={franchiseStageTiles}
              layout={franchiseStageLayout}
              palette={dialogPalette}
              failed={failed}
              sampleSrc={franchiseSampleSrc}
              onSampleImageLoad={sampleTileColour}
              onImageError={markFailed}
              onSelect={changeZoom}
              onDismiss={dialogProps.onClose}
            />
          )
        ) : effectiveZoom.scope === "series" && activeSeries && activeSeries.distinctArt ? (
          <SeriesArtworkStage
            series={activeSeries}
            sort={entrySort}
            palette={dialogPalette}
            failed={failed}
            sampleSrc={
              activeSeries.artwork && !colourOf(activeSeries.artwork)
                ? activeSeries.artwork
                : activeSeries.entries[0]?.artwork && !colourOf(activeSeries.entries[0].artwork)
                  ? activeSeries.entries[0].artwork
                  : undefined
            }
            onSampleImageLoad={sampleTileColour}
            onImageError={markFailed}
            onSelect={changeZoom}
            onDismiss={dialogProps.onClose}
          />
        ) : (
          <ButtonBase
            aria-label="Close"
            onClick={dialogProps.onClose}
            sx={heroStageSx(dialogPalette, framedPortrait)}
          >
            {heroMissing ? (
              <ArtworkStandIn
                alt={heroAlt}
                palette={dialogPalette}
                size="dialog"
                component="span"
                sx={STAGE_STANDIN_SX}
              />
            ) : (
              <CardMedia
                component="img"
                crossOrigin="anonymous"
                sx={stageHeroImageSx(dialogPalette, heroRatio, framedPortrait)}
                src={heroSrc}
                alt={heroAlt}
                loading="lazy"
                onLoad={(event) => onHeroImageLoad(event, heroSrc)}
                onError={() => markFailed(heroSrc)}
              />
            )}
          </ButtonBase>
        )}

        <Box sx={zoomBarSx(dialogPalette, Boolean(franchiseStage?.canCollapse && activeFranchise))}>
          <BreadcrumbTrail
            breadcrumbs={breadcrumbs}
            palette={dialogPalette}
            onSelect={changeZoom}
          />
          {isMultiEntry && (
            <Stack
              direction="row"
              spacing={0.25}
              sx={{ alignItems: "center", flexShrink: 0 }}
            >
              <IconButton
                size="small"
                aria-label="Previous entry"
                disabled={!prevTarget}
                onClick={() => prevTarget && changeZoom(prevTarget)}
                sx={{ color: "inherit", padding: 0.375 }}
              >
                <ChevronLeft fontSize="small" />
              </IconButton>
              <IconButton
                size="small"
                aria-label="Next entry"
                disabled={!nextTarget}
                onClick={() => nextTarget && changeZoom(nextTarget)}
                sx={{ color: "inherit", padding: 0.375 }}
              >
                <ChevronRight fontSize="small" />
              </IconButton>
            </Stack>
          )}
          {((franchiseStage?.canCollapse && activeFranchise) || (franchiseHref && fullPageFranchise)) && (
            <Box sx={zoomBarSecondaryRowSx(Boolean(franchiseStage?.canCollapse && activeFranchise))}>
              {franchiseStage?.canCollapse && activeFranchise && (
                <Box sx={{ flexShrink: 0 }}>
                  <SegmentedControl
                    options={STAGE_MODE_OPTIONS}
                    value={effectiveStageMode}
                    onChange={(mode) => setStageOverride({ franchise: activeFranchise.franchise, mode })}
                    tone={dialogPalette}
                    ariaLabel="Franchise stage artwork grouping"
                  />
                </Box>
              )}
              {franchiseHref && fullPageFranchise && (
                <Link
                  href={franchiseHref}
                  color="inherit"
                  underline="always"
                  sx={fullPageLinkSx}
                  onClick={(event) => {
                    event.stopPropagation();
                    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                    event.preventDefault();
                    dialogProps.onClose();
                    pages.open(fullPageFranchise);
                  }}
                >
                  Full page
                  <OpenInNew sx={{ fontSize: 13 }} />
                </Link>
              )}
            </Box>
          )}
          <IconButton
            size="small"
            aria-label="Close"
            onClick={dialogProps.onClose}
            sx={{ color: "inherit", flexShrink: 0 }}
          >
            <Close fontSize="small" />
          </IconButton>
        </Box>

        <Box sx={zoomBodyWrapSx(dialogPalette)}>
          <Box sx={{ flexGrow: 1, width: 0, minWidth: 0 }}>
            <CardFranchiseSelectContext.Provider value={franchiseSelect}>
              <CardSeriesSelectContext.Provider value={seriesSelect}>
                <StripSelectContext.Provider value={selectEntryByKey}>
                  <CardContent>
                    {stripEntries && stripEntries.length >= 2 && (
                      <FranchiseStrip
                        entries={stripEntries}
                        subject={effectiveZoom.scope === "entry" && !activeSeries ? activeEntry.subject : undefined}
                        subjectKeys={
                          effectiveZoom.scope !== "franchise" && activeSeries ? activeSeries.subjectKeys : undefined
                        }
                        focus={effectiveZoom.scope === "entry" ? activeEntry.key : undefined}
                        franchise={activeEntry.franchise}
                        epoch={
                          effectiveZoom.scope === "franchise" && activeFranchise
                            ? activeFranchise.epoch
                            : effectiveZoom.scope === "series" && activeSeries
                              ? activeSeries.epoch
                              : activeEntry.epoch
                        }
                        today={CURRENT_PLAINDATE}
                      />
                    )}
                    <Grid
                      container
                      spacing={1.5}
                    >
                      <HeroStatRow stats={activeStats} />
                      <MetadataLedger rows={activeRows} />
                      {effectiveZoom.scope === "franchise" && activeFranchise && activeFranchise.entries.length > 1 ? (
                        <FranchiseRosterSection
                          franchise={activeFranchise}
                          mediumFilter={effectiveMedium}
                          onMediumFilter={setMediumFilter}
                          entrySort={entrySort}
                          onEntrySort={setEntrySort}
                          failed={failed}
                          onImageError={markFailed}
                          palette={dialogPalette}
                          onSelect={changeZoom}
                        />
                      ) : (
                        activeSeries &&
                        activeSeries.entries.length > 1 && (
                          <SeriesRosterSection
                            series={activeSeries}
                            activeEntryKey={effectiveZoom.scope === "entry" ? activeEntry.key : undefined}
                            entrySort={entrySort}
                            onEntrySort={setEntrySort}
                            failed={failed}
                            onImageError={markFailed}
                            palette={dialogPalette}
                            onSelect={changeZoom}
                          />
                        )
                      )}
                    </Grid>
                  </CardContent>
                </StripSelectContext.Provider>
              </CardSeriesSelectContext.Provider>
            </CardFranchiseSelectContext.Provider>
          </Box>
        </Box>
      </Card>
    </ArtworkAccent.Provider>
  );
};

const BreadcrumbTrail = ({
  breadcrumbs,
  palette,
  onSelect,
}: {
  breadcrumbs: CardBreadcrumb[];
  palette: Palette;
  onSelect: (next: CardZoomState) => void;
}) => {
  const scheme = useScheme();
  const activeRef = useRef<HTMLDivElement>(null);
  const activeId = breadcrumbs.find((crumb) => crumb.active)?.id;

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeId]);

  return (
    <Box sx={CRUMB_SCROLL_SX}>
      {breadcrumbs.map((crumb, index) => {
        const swatch = crumb.swatch ?? (crumb.medium ? mediumToColour(crumb.medium, scheme) : undefined);
        return (
          <Fragment key={crumb.id}>
            {index > 0 && <ChevronRight sx={{ fontSize: 16, color: palette.muted, flexShrink: 0 }} />}
            {crumb.active ? (
              <Stack
                ref={activeRef}
                aria-current="true"
                direction="row"
                spacing={0.625}
                sx={{ alignItems: "center", flexShrink: 0, paddingX: 0.5 }}
              >
                {swatch && (
                  <Swatch
                    colour={swatch}
                    size={INLINE_SWATCH_SIZE}
                  />
                )}
                <Typography
                  variant="subtitle2"
                  sx={{ fontWeight: 700, whiteSpace: "nowrap" }}
                >
                  {crumb.label}
                </Typography>
                {crumb.count && (
                  <Typography
                    variant="caption"
                    sx={{ color: palette.muted, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}
                  >
                    {crumb.count}
                  </Typography>
                )}
              </Stack>
            ) : (
              <ButtonBase
                onClick={() => onSelect(crumb.target)}
                sx={crumbPillSx(palette)}
              >
                {swatch && (
                  <Swatch
                    colour={swatch}
                    size={INLINE_SWATCH_SIZE}
                  />
                )}
                <Typography
                  variant="caption"
                  sx={{ fontWeight: 600, whiteSpace: "nowrap" }}
                >
                  {crumb.label}
                </Typography>
                {crumb.count && (
                  <Typography
                    variant="caption"
                    sx={{ color: palette.muted, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}
                  >
                    {crumb.count}
                  </Typography>
                )}
              </ButtonBase>
            )}
          </Fragment>
        );
      })}
    </Box>
  );
};

const TiledArtworkStage = ({
  tiles,
  layout: precomputedLayout,
  palette,
  failed,
  sampleSrc,
  onSampleImageLoad,
  onImageError,
  onSelect,
  onDismiss,
}: {
  tiles: readonly StageArtworkTile[];
  layout?: TiledArtworkLayout<StageArtworkTile>;
  palette: Palette;
  failed: ReadonlySet<string>;
  sampleSrc?: string;
  onSampleImageLoad: (event: SyntheticEvent<HTMLImageElement>, src: string) => void;
  onImageError: (src: string) => void;
  onSelect: (next: CardZoomState) => void;
  onDismiss: () => void;
}) => {
  const layout = precomputedLayout ?? tileArtworkRows(tiles);
  const rowCount = layout.rows.length;
  const dense = rowCount >= 4;
  const frontCardSx = stackedFrontCardSx(palette, rowCount);
  const badgeSx = tileBadgeSx(dense);
  const hoverBarSx = tileHoverCaptionBarSx(dense);
  const backMedia1Sx = stackedBackMediaSx(1);
  const backMedia2Sx = stackedBackMediaSx(2);

  return (
    <Box
      onClick={(event) => {
        if (!(event.target instanceof Element) || !event.target.closest("button")) onDismiss();
      }}
      sx={tiledStageOuterSx(palette, layout.padSpacing)}
    >
      <Box sx={tiledStageInnerSx(layout)}>
        {layout.rows.map((row, rowIndex) => (
          <Box
            key={row[0].key ?? rowIndex}
            sx={TILED_STAGE_ROW_SX}
          >
            {row.map((tile) => {
              const missing = !tile.src || failed.has(tile.src);
              const compactCaption = dense || (tile.shape === "banner" && rowCount >= 3);
              const hoverBorder = tile.medium
                ? mediumToColour(tile.medium, palette.scheme)
                : (palette.onGround as Colour);
              const shouldSample = sampleSrc !== undefined && tile.src === sampleSrc;

              const frontContent = (
                <>
                  {missing ? (
                    <ArtworkStandIn
                      alt={tile.caption ? "" : tile.label}
                      palette={palette}
                      sx={TILED_MEDIA_SX}
                    />
                  ) : (
                    <Box
                      component="img"
                      crossOrigin="anonymous"
                      src={tile.src}
                      alt=""
                      loading="lazy"
                      onLoad={shouldSample ? (event) => onSampleImageLoad(event, tile.src) : undefined}
                      onError={() => onImageError(tile.src)}
                      sx={TILED_MEDIA_SX}
                    />
                  )}
                  {tile.badge && (
                    <Box
                      aria-hidden="true"
                      sx={badgeSx}
                    >
                      {tile.badge}
                    </Box>
                  )}
                  {tile.caption && (
                    <Box
                      aria-hidden="true"
                      sx={tileCaptionBarSx(compactCaption)}
                    >
                      <Box
                        component="span"
                        sx={tileCaptionTextSx(compactCaption)}
                      >
                        {tile.caption}
                      </Box>
                      {tile.captionSub && (
                        <Box
                          component="span"
                          sx={tileCaptionSubSx(compactCaption)}
                        >
                          {tile.captionSub}
                        </Box>
                      )}
                    </Box>
                  )}
                  {!tile.caption && tile.hoverCaption && (
                    <Box
                      aria-hidden="true"
                      className="pd-tile-hover-caption"
                      sx={hoverBarSx}
                    >
                      <Box
                        component="span"
                        sx={TILE_HOVER_TITLE_SX}
                      >
                        {tile.hoverCaption.title}
                      </Box>
                      <Box
                        component="span"
                        sx={tileCaptionSubSx(dense)}
                      >
                        {tile.hoverCaption.sub}
                      </Box>
                    </Box>
                  )}
                </>
              );

              if (tile.stacked) {
                const back1 = tile.backSrcs?.[0];
                const back2 = tile.backSrcs?.[1];
                return (
                  <ButtonBase
                    key={tile.key}
                    aria-label={tile.label}
                    onClick={() => onSelect(tile.target)}
                    sx={stackedTileButtonSx(palette, tile.shape, rowCount, hoverBorder)}
                  >
                    {back2 !== undefined && (
                      <Box
                        aria-hidden="true"
                        className="pd-stack-back-2"
                        sx={stackedBackLayerSx(palette, tile.shape, rowCount, 2)}
                      >
                        {back2 && !failed.has(back2) && (
                          <Box
                            component="img"
                            crossOrigin="anonymous"
                            src={back2}
                            alt=""
                            loading="lazy"
                            onError={() => onImageError(back2)}
                            sx={backMedia2Sx}
                          />
                        )}
                      </Box>
                    )}
                    {back1 !== undefined && (
                      <Box
                        aria-hidden="true"
                        className="pd-stack-back-1"
                        sx={stackedBackLayerSx(palette, tile.shape, rowCount, 1)}
                      >
                        {back1 && !failed.has(back1) && (
                          <Box
                            component="img"
                            crossOrigin="anonymous"
                            src={back1}
                            alt=""
                            loading="lazy"
                            onError={() => onImageError(back1)}
                            sx={backMedia1Sx}
                          />
                        )}
                      </Box>
                    )}
                    <Box
                      className="pd-stack-front"
                      sx={frontCardSx}
                    >
                      {frontContent}
                    </Box>
                  </ButtonBase>
                );
              }

              return (
                <ButtonBase
                  key={tile.key}
                  aria-label={tile.label}
                  onClick={() => onSelect(tile.target)}
                  sx={tiledItemSx(palette, tile.shape, rowCount, hoverBorder)}
                >
                  {frontContent}
                </ButtonBase>
              );
            })}
          </Box>
        ))}
      </Box>
    </Box>
  );
};

const SeriesArtworkStage = ({
  series,
  sort,
  palette,
  failed,
  sampleSrc,
  onSampleImageLoad,
  onImageError,
  onSelect,
  onDismiss,
}: {
  series: CardSeriesDescriptor;
  sort: CardEntrySort;
  palette: Palette;
  failed: ReadonlySet<string>;
  sampleSrc?: string;
  onSampleImageLoad: (event: SyntheticEvent<HTMLImageElement>, src: string) => void;
  onImageError: (src: string) => void;
  onSelect: (next: CardZoomState) => void;
  onDismiss: () => void;
}) => (
  <TiledArtworkStage
    tiles={buildSeriesStageTiles(series, sort)}
    palette={palette}
    failed={failed}
    sampleSrc={sampleSrc}
    onSampleImageLoad={onSampleImageLoad}
    onImageError={onImageError}
    onSelect={onSelect}
    onDismiss={onDismiss}
  />
);

const SeriesRosterSection = ({
  series,
  activeEntryKey,
  entrySort,
  onEntrySort,
  failed,
  onImageError,
  palette,
  onSelect,
}: {
  series: CardSeriesDescriptor;
  activeEntryKey?: string;
  entrySort: CardEntrySort;
  onEntrySort: (next: CardEntrySort) => void;
  failed: ReadonlySet<string>;
  onImageError: (src: string) => void;
  palette: Palette;
  onSelect: (next: CardZoomState) => void;
}) => {
  const entries = sortSeriesEntries(series, entrySort);

  return (
    <Grid size={12}>
      <Stack spacing={1}>
        <Stack
          direction="row"
          sx={{ alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1 }}
        >
          {activeEntryKey !== undefined ? (
            <Link
              component="button"
              type="button"
              color="inherit"
              underline="always"
              onClick={() => onSelect({ scope: "series", seriesId: series.id, entryKey: activeEntryKey })}
              sx={{
                color: palette.muted,
                ...LABEL_SX,
                fontSize: "0.75rem",
                textAlign: "left",
                verticalAlign: "baseline",
                textDecorationColor: "color-mix(in srgb, currentColor 35%, transparent)",
                "@media (hover: hover)": {
                  "&:hover": { color: palette.onGround, textDecorationColor: "currentColor" },
                },
              }}
            >
              {series.entriesHeading} · {series.title} ({series.unitLabel})
            </Link>
          ) : (
            <Typography
              variant="caption"
              sx={{ color: palette.muted, ...LABEL_SX }}
            >
              {series.entriesHeading} · {series.title} ({series.unitLabel})
            </Typography>
          )}
          {(!series.standaloneGroup || activeEntryKey !== undefined) && (
            <Stack
              direction="row"
              sx={{ alignItems: "center", flexWrap: "wrap", gap: 1 }}
            >
              {!series.standaloneGroup && (
                <SegmentedControl
                  options={ENTRY_SORT_OPTIONS}
                  value={entrySort}
                  onChange={onEntrySort}
                  tone={palette}
                  ariaLabel="Sort series entries"
                />
              )}
              {activeEntryKey !== undefined && (
                <ButtonBase
                  onClick={() => onSelect({ scope: "series", seriesId: series.id, entryKey: activeEntryKey })}
                  sx={overviewActionSx(palette)}
                >
                  {series.kindLabel} overview
                  <ChevronRight sx={{ fontSize: 15 }} />
                </ButtonBase>
              )}
            </Stack>
          )}
        </Stack>
        <Box sx={ROSTER_GRID_SX}>
          {entries.map((entry) => {
            const active = entry.key === activeEntryKey;
            return (
              <RosterEntryRow
                key={entry.key}
                entry={entry}
                useRowTitle={!series.standaloneGroup}
                active={active}
                failed={failed}
                onImageError={onImageError}
                palette={palette}
                onClick={() =>
                  onSelect(
                    active
                      ? { scope: "series", seriesId: series.id, entryKey: entry.key }
                      : series.standaloneGroup
                        ? { scope: "entry", entryKey: entry.key, viaSeriesId: series.id }
                        : { scope: "entry", entryKey: entry.key },
                  )
                }
              />
            );
          })}
        </Box>
      </Stack>
    </Grid>
  );
};

const FranchiseRosterSection = ({
  franchise,
  mediumFilter,
  onMediumFilter,
  entrySort,
  onEntrySort,
  failed,
  onImageError,
  palette,
  onSelect,
}: {
  franchise: CardFranchiseDescriptor;
  mediumFilter: Medium | "all";
  onMediumFilter: (next: Medium | "all") => void;
  entrySort: CardEntrySort;
  onEntrySort: (next: CardEntrySort) => void;
  failed: ReadonlySet<string>;
  onImageError: (src: string) => void;
  palette: Palette;
  onSelect: (next: CardZoomState) => void;
}) => {
  const scheme = useScheme();
  const blocks = groupRosterBlocks(franchiseRoster(franchise, mediumFilter, entrySort));
  const crossMedia = franchise.media.length > 1;
  const hasSeries = franchise.series.length > 0;
  const mediumOptions: SegmentOption<Medium | "all">[] = [
    { value: "all", label: "All" },
    ...franchise.media.map((medium) => ({ value: medium, label: mediumToLabel(medium) })),
  ];
  const visibleEntryCount =
    mediumFilter === "all"
      ? franchise.entries.length
      : franchise.entries.filter((entry) => entry.medium === mediumFilter).length;

  return (
    <Grid size={12}>
      <Stack spacing={1.25}>
        <Stack
          direction="row"
          sx={{ alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1 }}
        >
          <Typography
            variant="caption"
            sx={{ color: palette.muted, ...LABEL_SX }}
          >
            Entries · {visibleEntryCount}
          </Typography>
          {(hasSeries || crossMedia) && (
            <Stack
              direction="row"
              sx={{ alignItems: "center", flexWrap: "wrap", gap: 1 }}
            >
              {hasSeries && (
                <SegmentedControl
                  options={ENTRY_SORT_OPTIONS}
                  value={entrySort}
                  onChange={onEntrySort}
                  tone={palette}
                  ariaLabel="Sort franchise entries"
                />
              )}
              {crossMedia && (
                <SegmentedControl
                  options={mediumOptions}
                  value={mediumFilter}
                  onChange={onMediumFilter}
                  tone={palette}
                  ariaLabel="Filter franchise entries by medium"
                />
              )}
            </Stack>
          )}
        </Stack>
        <Stack spacing={1.5}>
          {blocks.map((block) => {
            if (block.kind === "standalones") {
              return (
                <Box
                  key={block.key}
                  sx={ROSTER_GRID_SX}
                >
                  {block.entries.map((entry) => (
                    <RosterEntryRow
                      key={entry.key}
                      entry={entry}
                      useRowTitle={false}
                      mediumSwatch={crossMedia ? mediumToColour(entry.medium, scheme) : undefined}
                      active={false}
                      failed={failed}
                      onImageError={onImageError}
                      palette={palette}
                      onClick={() => onSelect({ scope: "entry", entryKey: entry.key })}
                    />
                  ))}
                </Box>
              );
            }

            const leadEntry = block.members[0] ?? block.series.entries[0];

            return (
              <Stack
                key={block.series.id}
                spacing={0.75}
              >
                <ButtonBase
                  onClick={() =>
                    onSelect({
                      scope: "series",
                      seriesId: block.series.id,
                      entryKey: leadEntry.key,
                    })
                  }
                  sx={seriesHeaderRowSx(palette)}
                >
                  <Stack
                    direction="row"
                    spacing={0.75}
                    sx={{ alignItems: "center", minWidth: 0 }}
                  >
                    {crossMedia && (
                      <Swatch
                        colour={mediumToColour(block.series.medium, scheme)}
                        size={INLINE_SWATCH_SIZE}
                      />
                    )}
                    <Typography
                      variant="body2"
                      noWrap
                      sx={{ fontWeight: 700 }}
                    >
                      {block.series.title}
                    </Typography>
                    <Typography
                      variant="caption"
                      sx={{ color: palette.muted, flexShrink: 0, fontVariantNumeric: "tabular-nums" }}
                    >
                      {block.series.unitLabel}
                    </Typography>
                  </Stack>
                  <Stack
                    direction="row"
                    spacing={0.25}
                    sx={{ alignItems: "center", color: palette.muted, flexShrink: 0 }}
                  >
                    <Typography
                      variant="caption"
                      sx={{ fontWeight: 600 }}
                    >
                      {block.series.kindLabel}
                    </Typography>
                    <ChevronRight sx={{ fontSize: 16 }} />
                  </Stack>
                </ButtonBase>
                <Box sx={{ ...ROSTER_GRID_SX, paddingLeft: { xs: 1.5, md: 2 } }}>
                  {block.members.map((member) => (
                    <RosterEntryRow
                      key={member.key}
                      entry={member}
                      useRowTitle
                      active={false}
                      failed={failed}
                      onImageError={onImageError}
                      palette={palette}
                      onClick={() => onSelect({ scope: "entry", entryKey: member.key })}
                    />
                  ))}
                </Box>
              </Stack>
            );
          })}
        </Stack>
      </Stack>
    </Grid>
  );
};

const RosterEntryRow = ({
  entry,
  useRowTitle,
  mediumSwatch,
  active,
  failed,
  onImageError,
  palette,
  onClick,
}: {
  entry: CardEntryDescriptor;
  useRowTitle: boolean;
  mediumSwatch?: Colour;
  active: boolean;
  failed: ReadonlySet<string>;
  onImageError: (src: string) => void;
  palette: Palette;
  onClick: () => void;
}) => {
  const thumbSrc = entry.artwork || entry.workArtwork;
  const showThumb = Boolean(thumbSrc) && !failed.has(thumbSrc);

  return (
    <ButtonBase
      aria-current={active ? "true" : undefined}
      onClick={onClick}
      sx={rosterRowSx(palette, active)}
    >
      <Stack
        direction="row"
        spacing={1.25}
        sx={{ alignItems: "center", minWidth: 0 }}
      >
        {showThumb && (
          <Box
            component="img"
            crossOrigin="anonymous"
            src={thumbSrc}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => onImageError(thumbSrc)}
            sx={rosterThumbSx(entry.shape, palette)}
          />
        )}
        {mediumSwatch && (
          <Swatch
            colour={mediumSwatch}
            size={INLINE_SWATCH_SIZE}
          />
        )}
        {useRowTitle && entry.badge && (
          <Box
            sx={{
              paddingX: 0.625,
              paddingY: 0.125,
              borderRadius: 0.75,
              backgroundColor: palette.tile,
              border: `1px solid ${palette.line}`,
              fontSize: 11,
              fontWeight: 700,
              fontVariantNumeric: "tabular-nums",
              flexShrink: 0,
            }}
          >
            {entry.badge}
          </Box>
        )}
        <Box sx={{ minWidth: 0 }}>
          <Typography
            variant="body2"
            noWrap
            sx={{ fontWeight: active ? 700 : 600 }}
          >
            {useRowTitle ? entry.rowTitle : entry.title}
          </Typography>
          {entry.rowSubtitle && (
            <Typography
              variant="caption"
              noWrap
              sx={{ display: "block", color: palette.muted }}
            >
              {entry.rowSubtitle}
            </Typography>
          )}
        </Box>
      </Stack>
      <Stack sx={{ alignItems: "flex-end", flexShrink: 0 }}>
        <Typography
          variant="body2"
          sx={{ fontWeight: 700, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}
        >
          {entry.primaryFigure}
        </Typography>
        {entry.secondaryFigure && (
          <Typography
            variant="caption"
            sx={{ color: palette.muted, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}
          >
            {entry.secondaryFigure}
          </Typography>
        )}
      </Stack>
    </ButtonBase>
  );
};
