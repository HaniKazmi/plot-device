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
import { shapeRatioValues, type ArtworkShape } from "./cardArrangement";
import {
  cardBreadcrumbs,
  CardFallbackContext,
  CardFranchiseSelectContext,
  CardHierarchyContext,
  franchiseRoster,
  franchiseStripWorks,
  orderedCardEntries,
  resolveInitialZoom,
  stepCardZoom,
  StripSelectContext,
  tileArtworkRows,
  type CardBreadcrumb,
  type CardEntryDescriptor,
  type CardFranchiseDescriptor,
  type CardFranchiseSelect,
  type CardSeriesDescriptor,
  type CardZoomScope,
  type CardZoomState,
  type FranchiseRosterItem,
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

const zoomBarSx = (palette: Palette) => (theme: Theme) => ({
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
    order: -1,
    height: "auto",
    backgroundColor: palette.ground,
    color: palette.onGround,
    borderTop: "none",
    borderBottom: palette.seam,
  },
});

const zoomBodyWrapSx = (palette: Palette) => (theme: Theme) => ({
  display: "flex",
  [theme.breakpoints.down("sm")]: {
    borderTop: palette.seam,
  },
});

const heroStageSx = (palette: Palette, framedPortrait: boolean) => (theme: Theme) => ({
  position: "relative",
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
  <T,>(layout: TiledArtworkLayout<T>) =>
  (theme: Theme) => {
    const rowCount = layout.rows.length;
    const vertExpr =
      rowCount <= 1 ? "(100cqh - 1px)" : `((100cqh - 1px - ${rowCount - 1} * var(--tile-gap)) / ${rowCount})`;
    const horizExprs = layout.rowConstraints.map((c) =>
      c.gaps === 0 ? `((100cqw - 1px) / ${c.aspect})` : `((100cqw - 1px - ${c.gaps} * var(--tile-gap)) / ${c.aspect})`,
    );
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

const tiledItemSx = (palette: Palette, shape: ArtworkShape, rowCount: number) => (theme: Theme) => ({
  position: "relative",
  flex: "0 0 auto",
  height: "var(--tile-height)",
  width: `calc(var(--tile-height) * ${shapeRatioValues[shape]})`,
  borderRadius: rowCount <= 2 ? 1.5 : rowCount === 3 ? 1 : 0.75,
  overflow: "hidden",
  border: `1px solid ${palette.line}`,
  boxShadow: rowCount <= 3 ? "0 12px 28px rgba(0, 0, 0, 0.34)" : "0 6px 14px rgba(0, 0, 0, 0.28)",
  textAlign: "left",
  ...focusRingSx(theme, -2),
  "@media (hover: hover)": {
    transition: "transform 140ms ease, border-color 140ms ease",
    "&:hover": { borderColor: palette.onGround, transform: "scale(1.025)", zIndex: 1 },
  },
});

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

  const current = lookup?.forEntry(activeZoom.entryKey) ?? findInFallback(activeZoom.entryKey) ?? initialResolved;
  const activeEntry = current.entry;
  const activeSeries =
    activeZoom.scope === "series"
      ? (lookup?.forSeries(activeZoom.seriesId)?.series ??
        current.franchise?.series.find((s) => s.id === activeZoom.seriesId) ??
        current.series)
      : current.series && current.series.entries.length > 1
        ? current.series
        : undefined;

  const rawFranchise =
    (activeZoom.scope === "franchise" ? lookup?.forFranchise(activeEntry.franchise) : undefined) ??
    current.franchise ??
    initialResolved.franchise;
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

  const franchiseWorks =
    effectiveZoom.scope === "franchise" && activeFranchise ? franchiseStripWorks(activeFranchise.entries) : [];

  const colourOf = (src: string | undefined): Colour | undefined => {
    if (!src) return undefined;
    return sampledColours.get(src) ?? cachedColour(src) ?? (src === dialogProps.image ? dialogProps.colour : undefined);
  };

  const activeColour: Colour | undefined =
    effectiveZoom.scope === "franchise" && activeFranchise
      ? ((franchiseToColour({ franchise: activeFranchise.franchise }, scheme) || undefined) ??
        colourOf(franchiseWorks[0]?.artwork) ??
        dialogProps.colour)
      : effectiveZoom.scope === "series" && activeSeries
        ? (colourOf(activeSeries.artwork) ?? colourOf(activeSeries.entries[0]?.artwork) ?? dialogProps.colour)
        : (colourOf(activeEntry.artwork) ?? colourOf(activeEntry.workArtwork) ?? dialogProps.colour);

  const dialogPalette = artworkPalette(activeColour, theme);

  const onImageLoad = (event: SyntheticEvent<HTMLImageElement>, src: string) => {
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
    if (!cachedColour(src) && !sampledColours.has(src)) {
      extractColourFrom(img, (read) => {
        setSampledColours((prev) => {
          const next = new Map(prev);
          next.set(src, read);
          return next;
        });
      });
    }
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
    if (!lookup && !findInFallback(nextKey)) return;
    changeZoom({ scope: "entry", entryKey: nextKey });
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
  const allEntries = orderedCardEntries(activeFranchise, activeSeries, activeEntry);
  const isMultiEntry = allEntries.length > 1;
  const prevTarget = stepCardZoom(effectiveZoom, activeFranchise, activeSeries, activeEntry, effectiveMedium, -1);
  const nextTarget = stepCardZoom(effectiveZoom, activeFranchise, activeSeries, activeEntry, effectiveMedium, 1);

  const onArrowKey = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (!isMultiEntry) return;
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const delta = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : undefined;
    if (!delta || inEditableField(event.target)) return;
    if (event.target instanceof Element && event.target.closest('[role="radiogroup"]')) return;
    const modal = cardRef.current?.closest(".MuiModal-root");
    const openModals = document.querySelectorAll(".MuiModal-root:not(.MuiModal-hidden)");
    if (!modal || openModals[openModals.length - 1] !== modal) return;
    const target = delta === 1 ? nextTarget : prevTarget;
    if (!target) return;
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
          franchiseWorks.length === 0 ? (
            <Box sx={heroStageSx(dialogPalette, false)}>
              <ArtworkStandIn
                alt={activeFranchise.franchise}
                palette={dialogPalette}
                size="dialog"
                sx={STAGE_STANDIN_SX}
              />
            </Box>
          ) : (
            <FranchiseArtworkStage
              franchise={activeFranchise}
              works={franchiseWorks}
              palette={dialogPalette}
              failed={failed}
              onImageLoad={onImageLoad}
              onImageError={markFailed}
              onSelect={changeZoom}
            />
          )
        ) : effectiveZoom.scope === "series" && activeSeries && activeSeries.distinctArt ? (
          <SeriesArtworkStage
            series={activeSeries}
            palette={dialogPalette}
            failed={failed}
            onImageLoad={onImageLoad}
            onImageError={markFailed}
            onSelect={changeZoom}
          />
        ) : (
          <Box sx={heroStageSx(dialogPalette, framedPortrait)}>
            {heroMissing ? (
              <ArtworkStandIn
                alt={heroAlt}
                palette={dialogPalette}
                size="dialog"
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
                onLoad={(event) => onImageLoad(event, heroSrc)}
                onError={() => markFailed(heroSrc)}
              />
            )}
          </Box>
        )}

        <Box sx={zoomBarSx(dialogPalette)}>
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

interface StageArtworkTile {
  key: string;
  label: string;
  src: string;
  shape: ArtworkShape;
  badge?: string;
  target: CardZoomState;
}

const TiledArtworkStage = ({
  tiles,
  palette,
  failed,
  onImageLoad,
  onImageError,
  onSelect,
}: {
  tiles: readonly StageArtworkTile[];
  palette: Palette;
  failed: ReadonlySet<string>;
  onImageLoad: (event: SyntheticEvent<HTMLImageElement>, src: string) => void;
  onImageError: (src: string) => void;
  onSelect: (next: CardZoomState) => void;
}) => {
  const layout = tileArtworkRows(tiles);
  const rowCount = layout.rows.length;
  const dense = rowCount >= 4;

  return (
    <Box sx={tiledStageOuterSx(palette, layout.padSpacing)}>
      <Box sx={tiledStageInnerSx(layout)}>
        {layout.rows.map((row, rowIndex) => (
          <Box
            key={row[0].key ?? rowIndex}
            sx={TILED_STAGE_ROW_SX}
          >
            {row.map((tile) => {
              const missing = !tile.src || failed.has(tile.src);
              return (
                <ButtonBase
                  key={tile.key}
                  aria-label={tile.label}
                  onClick={() => onSelect(tile.target)}
                  sx={tiledItemSx(palette, tile.shape, rowCount)}
                >
                  {missing ? (
                    <ArtworkStandIn
                      alt={tile.label}
                      palette={palette}
                      sx={TILED_MEDIA_SX}
                    />
                  ) : (
                    <Box
                      component="img"
                      crossOrigin="anonymous"
                      src={tile.src}
                      alt={tile.label}
                      loading="lazy"
                      onLoad={(event) => onImageLoad(event, tile.src)}
                      onError={() => onImageError(tile.src)}
                      sx={TILED_MEDIA_SX}
                    />
                  )}
                  {tile.badge && (
                    <Box
                      sx={{
                        position: "absolute",
                        top: dense ? 4 : 6,
                        left: dense ? 4 : 6,
                        paddingX: dense ? 0.5 : 0.75,
                        paddingY: 0.125,
                        borderRadius: 0.75,
                        backgroundColor: "rgba(0, 0, 0, 0.72)",
                        color: "#fff",
                        fontSize: dense ? 10 : 11,
                        fontWeight: 700,
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {tile.badge}
                    </Box>
                  )}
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
  palette,
  failed,
  onImageLoad,
  onImageError,
  onSelect,
}: {
  series: CardSeriesDescriptor;
  palette: Palette;
  failed: ReadonlySet<string>;
  onImageLoad: (event: SyntheticEvent<HTMLImageElement>, src: string) => void;
  onImageError: (src: string) => void;
  onSelect: (next: CardZoomState) => void;
}) => {
  const tiles: StageArtworkTile[] = series.entries.map((entry) => ({
    key: entry.key,
    label: entry.title,
    src: entry.artwork || entry.workArtwork,
    shape: series.shape,
    badge: entry.badge,
    target: { scope: "entry", entryKey: entry.key },
  }));

  return (
    <TiledArtworkStage
      tiles={tiles}
      palette={palette}
      failed={failed}
      onImageLoad={onImageLoad}
      onImageError={onImageError}
      onSelect={onSelect}
    />
  );
};

const FranchiseArtworkStage = ({
  franchise,
  works,
  palette,
  failed,
  onImageLoad,
  onImageError,
  onSelect,
}: {
  franchise: CardFranchiseDescriptor;
  works: readonly CardEntryDescriptor[];
  palette: Palette;
  failed: ReadonlySet<string>;
  onImageLoad: (event: SyntheticEvent<HTMLImageElement>, src: string) => void;
  onImageError: (src: string) => void;
  onSelect: (next: CardZoomState) => void;
}) => {
  const seriesById = new Map(franchise.series.map((s) => [s.id, s]));
  const tiles: StageArtworkTile[] = works.map((item) => {
    const parentSeries = item.seriesId ? seriesById.get(item.seriesId) : undefined;
    const collapses = Boolean(parentSeries?.collapsesToWork);
    return {
      key: item.key,
      label: collapses && item.seriesTitle ? item.seriesTitle : item.title,
      src: item.artwork || item.workArtwork,
      shape: item.shape,
      target:
        collapses && item.seriesId
          ? { scope: "series", seriesId: item.seriesId, entryKey: item.key }
          : { scope: "entry", entryKey: item.key },
    };
  });

  return (
    <TiledArtworkStage
      tiles={tiles}
      palette={palette}
      failed={failed}
      onImageLoad={onImageLoad}
      onImageError={onImageError}
      onSelect={onSelect}
    />
  );
};

const SeriesRosterSection = ({
  series,
  activeEntryKey,
  failed,
  onImageError,
  palette,
  onSelect,
}: {
  series: CardSeriesDescriptor;
  activeEntryKey?: string;
  failed: ReadonlySet<string>;
  onImageError: (src: string) => void;
  palette: Palette;
  onSelect: (next: CardZoomState) => void;
}) => (
  <Grid size={12}>
    <Stack spacing={1}>
      <Stack
        direction="row"
        sx={{ alignItems: "center", justifyContent: "space-between", gap: 1 }}
      >
        <Typography
          variant="caption"
          sx={{ color: palette.muted, ...LABEL_SX }}
        >
          {series.entriesHeading} · {series.title} ({series.unitLabel})
        </Typography>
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
      <Box sx={ROSTER_GRID_SX}>
        {series.entries.map((entry) => {
          const active = entry.key === activeEntryKey;
          return (
            <RosterEntryRow
              key={entry.key}
              entry={entry}
              useRowTitle
              active={active}
              failed={failed}
              onImageError={onImageError}
              palette={palette}
              onClick={() =>
                onSelect(
                  active
                    ? { scope: "series", seriesId: series.id, entryKey: entry.key }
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

const FranchiseRosterSection = ({
  franchise,
  mediumFilter,
  onMediumFilter,
  failed,
  onImageError,
  palette,
  onSelect,
}: {
  franchise: CardFranchiseDescriptor;
  mediumFilter: Medium | "all";
  onMediumFilter: (next: Medium | "all") => void;
  failed: ReadonlySet<string>;
  onImageError: (src: string) => void;
  palette: Palette;
  onSelect: (next: CardZoomState) => void;
}) => {
  const scheme = useScheme();
  const blocks = groupRosterBlocks(franchiseRoster(franchise, mediumFilter));
  const crossMedia = franchise.media.length > 1;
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
