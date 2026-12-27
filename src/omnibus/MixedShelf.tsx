import { Box, Stack, Typography } from "@mui/material";
import type { ReactNode } from "react";
import type { CardMediaImageProps, MediaBand } from "../common/Card";
import type { CardZoomScope } from "../common/cardHierarchy";
import { CARD_LIST } from "../common/cardStep";
import { Filmstrip } from "../common/Filmstrip";
import type { OmniItem } from "../common/medium";
import { all } from "../common/population";
import { CutButton } from "../common/SelectionComponents";
import { MUTED_FIGURE_SX } from "../common/typography";
import { WALL_SX } from "../common/wallSx";
import OmniCardMediaImage from "../app/CardMediaImage";

/** How many pictures stand on a mixed-media shelf before its worded cut opens the drill-down. */
export const PICTURES_SHOWN = 20;

const AUTO_WIDTH_SX = { width: "auto" } as const;

/**
 * One card on a mixed-media shelf or wall at a fixed row height and its own natural aspect width,
 * carrying the medium band above/below the artwork and an optional corner badge.
 */
export const MixedShelfPicture = ({
  item,
  band,
  rowHeight,
  initialScope,
  chip,
  openLabel,
}: {
  item: OmniItem;
  band: MediaBand<OmniItem>;
  /** Total height of the card (artwork + medium band). */
  rowHeight: number;
  initialScope?: CardZoomScope;
  chip?: CardMediaImageProps["chip"];
  openLabel?: string;
}) => (
  <OmniCardMediaImage
    item={item}
    initialScope={initialScope}
    lazy
    mediaBand={{ node: band.render(item), height: band.height }}
    rowSize={{ height: rowHeight, footerHeight: 0 }}
    sx={AUTO_WIDTH_SX}
    chip={chip}
    openLabel={openLabel}
  />
);

/**
 * One shelf header (optional lead mark, title, muted facts, worded cut button) over either a
 * horizontal `Filmstrip` or a wrapping wall of pictures.
 */
export const MixedShelfRow = ({
  lead,
  title,
  meta,
  rowHeight,
  wrap,
  totalCount,
  cardCount,
  onOpen,
  children,
}: {
  lead?: ReactNode;
  title: ReactNode;
  meta: string;
  rowHeight: number;
  wrap?: boolean;
  /** Full entry count stated on the cut button ("All N"). */
  totalCount: number;
  /** Rendered card count; the cut button appears when this exceeds `PICTURES_SHOWN`. */
  cardCount: number;
  onOpen: () => void;
  children: ReactNode;
}) => (
  <Stack spacing={0.5}>
    <Stack
      direction="row"
      spacing={1}
      sx={{ alignItems: "center" }}
    >
      {lead}
      <Typography
        variant="subtitle2"
        noWrap
        sx={{ minWidth: 0 }}
      >
        {title}
      </Typography>
      <Typography
        variant="body2"
        sx={{ ...MUTED_FIGURE_SX, flexGrow: 1 }}
      >
        {meta}
      </Typography>
      {!wrap && cardCount > PICTURES_SHOWN && (
        <CutButton
          label={all(totalCount)}
          onClick={onOpen}
        />
      )}
    </Stack>
    {wrap ? (
      <Box
        {...CARD_LIST}
        sx={WALL_SX}
      >
        {children}
      </Box>
    ) : (
      <Filmstrip height={rowHeight}>{children}</Filmstrip>
    )}
  </Stack>
);
