import { Collections, PhotoLibrary } from "@mui/icons-material";
import { Box, Card, CardContent, Link, Stack, Typography, type Theme } from "@mui/material";
import { useState } from "react";
import { byDate, cardsOf, type FinishedCard, type FinishedDensity, type FinishedLayout } from "../common/finishedData";
import { CURRENT_PLAINDATE } from "../common/date";
import { DrilldownDialog } from "../common/DrilldownDialog";
import { Filmstrip } from "../common/Filmstrip";
import { WALL_SX } from "../common/wallSx";
import { SectionHeader } from "../common/SectionHeader";
import { useSelectBox } from "../common/SelectBoxHook";
import { CutButton, SegmentedControl } from "../common/SelectionComponents";
import type { MediaBand } from "../common/Card";
import type { OmniItem } from "../common/medium";
import { all, stated } from "../common/population";
import { segments } from "../common/segments";
import { focusRingSx, MUTED_FIGURE_SX } from "../common/typography";
import { useScheme } from "../common/useScheme";
import { format } from "../utils/mathUtils";
import OmniCardMediaImage from "../app/CardMediaImage";
import { MIXED_CARD_SIZING } from "../app/cardData";
import { MEDIUM_LABEL_HEIGHT } from "../app/MediumLabel";
import { MediumDot } from "../app/MediaCounts";
import { mediumBand } from "../app/mediumBand";
import type { ShelfItem } from "../app/galleryData";
import { mediumUnit } from "../utils/types";
import {
  franchiseShelves,
  newestFirst,
  posterGroup,
  sharedWorkPosters,
  SHELVINGS,
  type FranchiseShelf,
} from "./franchiseData";
import { omniLabels } from "./cardData";
import "../utils/arrayUtils";
import { CARD_LIST } from "../common/cardStep";

/** How many pictures stand on a shelf before its cut, the gallery's own figure. */
const PICTURES_SHOWN = 20;

/** A shelf scrolled sideways, or every shelf's pictures wrapped down the page: the tabs' own two. */
const LAYOUTS = segments<FinishedLayout>(["Shelves", "Wall"]);

/** How tall a picture stands, which is the one dimension a row of mixed shapes fixes. */
const DENSITIES = segments<FinishedDensity>(["Compact", "Large", "Full"]);
const PICTURE_HEIGHTS: Record<FinishedDensity, number> = { Compact: 100, Large: 150, Full: 240 };

/** The order a shelf's entries stand in. */
const ORDERS = ["shelf", "oldest", "newest"] as const;
type Order = (typeof ORDERS)[number];
const ORDER_LABELS: Record<Order, string> = { shelf: "Series order", oldest: "Oldest first", newest: "Newest first" };

/**
 * A shelf's entries in the order asked for: as shelved — a series by its own numbers, any other
 * shelf by when its entries were begun — or by when each was last met, either way round.
 */
const ordered = (items: ShelfItem[], order: Order) =>
  order === "shelf"
    ? items
    : order === "newest"
      ? newestFirst(items)
      : items.toSorted((a, b) => byDate(a.metDate, b.metDate));

/** What a shelf says of itself beside its name: how many entries, over which years, and how it scored. */
const shelfFacts = (shelf: FranchiseShelf) => {
  const years = shelf.items.map((item) => item.metDate.year);
  const first = Math.min(...years);
  const last = Math.max(...years);
  const scored = shelf.items.flatMap((item) => (item.score === undefined ? [] : [item.score]));
  return [
    // A shelf of one medium counts in that medium's own word, so a show's line reads in seasons.
    shelf.medium
      ? mediumUnit(shelf.medium, shelf.items.length)
      : stated(shelf.items.length, shelf.items.length === 1 ? "entry" : "entries"),
    first === last ? String(first) : `${first}–${String(last).slice(2)}`,
    scored.length ? `avg ${(scored.sum() / scored.length).toFixed(1)}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
};

/** Inline look for a clickable series shelf heading, matching `FranchiseLink` across the app. */
const seriesHeadingLinkSx = (theme: Theme) => ({
  display: "block",
  maxWidth: "100%",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  font: "inherit",
  textAlign: "inherit",
  verticalAlign: "baseline",
  textDecorationColor: "color-mix(in srgb, currentColor 35%, transparent)",
  ...focusRingSx(theme, -2),
  "@media (hover: hover)": { "&:hover": { textDecorationColor: "currentColor" } },
});

/** Fixed 1×1 host for opening a series card dialog directly without drawing a visible thumbnail. */
const HIDDEN_DIALOG_HOST_SX = {
  position: "fixed",
  width: "1px",
  height: "1px",
  overflow: "hidden",
  opacity: 0,
  pointerEvents: "none",
} as const;

const FranchiseLibrary = ({ items }: { items: OmniItem[] }) => {
  const scheme = useScheme();
  const band = mediumBand(scheme);
  const [shelving, shelvingPicker] = useSelectBox(SHELVINGS, "series", "Shelve by");
  const [order, orderPicker] = useSelectBox(ORDERS, "shelf", "Order", (option) => ORDER_LABELS[option]);
  const [layout, setLayout] = useState<FinishedLayout>("Shelves");
  const [density, setDensity] = useState<FinishedDensity>("Large");
  // The shelf by key rather than as it stood when pressed, so changes to order and shelving reach
  // the dialog while it is open.
  const [openedShelfKey, setOpenedShelfKey] = useState<string | null>(null);
  // Lead item + monotonic counter for a clicked series shelf heading, so re-clicking the same
  // series during the exit transition still remounts cleanly.
  const [openedSeries, setOpenedSeries] = useState<{ item: OmniItem; seq: number } | null>(null);
  const openSeries = (item: OmniItem) => setOpenedSeries((prev) => ({ item, seq: (prev?.seq ?? 0) + 1 }));
  // Shelved apart from ordered, so changing the order rearranges the shelves without building them again.
  const shelved = franchiseShelves(items, shelving, CURRENT_PLAINDATE);
  const foldPosters = shelving !== "series";
  const shelves = shelved.map((shelf) => {
    const orderedItems = ordered(shelf.items, order);
    return {
      ...shelf,
      items: orderedItems,
      cards: cardsOf(orderedItems, foldPosters ? posterGroup : undefined),
    };
  });
  const sharedPosters = sharedWorkPosters(shelves.flatMap((shelf) => shelf.items));
  const entries = shelves.reduce((sum, shelf) => sum + shelf.items.length, 0);
  const height = PICTURE_HEIGHTS[density];

  const openedShelf = openedShelfKey ? shelves.find((shelf) => shelf.key === openedShelfKey) : undefined;

  return (
    <Card>
      <SectionHeader
        icon={<PhotoLibrary />}
        title="Library"
        count={`${stated(entries, entries === 1 ? "entry" : "entries")} on ${stated(shelves.length, shelves.length === 1 ? "shelf" : "shelves")}`}
        action={
          <>
            {shelvingPicker}
            <SegmentedControl
              options={LAYOUTS}
              value={layout}
              onChange={setLayout}
              ariaLabel="Layout"
            />
            <SegmentedControl
              options={DENSITIES}
              value={density}
              onChange={setDensity}
              ariaLabel="Size"
            />
            {orderPicker}
          </>
        }
      />
      <CardContent>
        {layout === "Wall" ? (
          // One flow with nothing between its runs, as every tab's wall is: the shelves' own order
          // carries the grouping, and a heading between each would cut the wall back into shelves.
          <Box
            {...CARD_LIST}
            sx={WALL_SX}
          >
            {shelves.flatMap((shelf) =>
              shelf.cards.map((card) => (
                <Picture
                  key={`${shelf.key}-${card.item.key}`}
                  card={card}
                  band={band}
                  height={height}
                  sharedPosters={sharedPosters}
                />
              )),
            )}
          </Box>
        ) : (
          <Stack spacing={2}>
            {shelves.map((shelf) => (
              <Shelf
                key={shelf.key}
                shelf={shelf}
                cards={shelf.cards}
                band={band}
                height={height}
                sharedPosters={sharedPosters}
                onOpen={() => setOpenedShelfKey(shelf.key)}
                onOpenSeries={openSeries}
              />
            ))}
          </Stack>
        )}
      </CardContent>
      {openedShelf && (
        <DrilldownDialog
          title={openedShelf.name}
          onClose={() => setOpenedShelfKey(null)}
          content={openedShelf.items}
          cardKey={(item) => `shelf-${item.key}`}
          labelComponent={omniLabels}
          band={band}
          rowSizing={MIXED_CARD_SIZING}
          MediaComponent={OmniCardMediaImage}
        />
      )}
      {openedSeries && (
        <Box
          aria-hidden
          inert
          sx={HIDDEN_DIALOG_HOST_SX}
        >
          <OmniCardMediaImage
            key={`series:${openedSeries.seq}:${openedSeries.item.key}`}
            item={openedSeries.item}
            initialScope="series"
            extractColour
            openOnMount
            onDetailClosed={() => setOpenedSeries((current) => (current?.seq === openedSeries.seq ? null : current))}
          />
        </Box>
      )}
    </Card>
  );
};

/**
 * One shelf: its name and what it holds, then its first twenty pictures scrolled sideways and the
 * worded cut to the rest.
 */
const Shelf = ({
  shelf,
  cards,
  band,
  height,
  sharedPosters,
  onOpen,
  onOpenSeries,
}: {
  shelf: FranchiseShelf;
  cards: FinishedCard<ShelfItem>[];
  band: MediaBand<OmniItem>;
  height: number;
  sharedPosters: ReadonlySet<string>;
  onOpen: () => void;
  onOpenSeries: (item: OmniItem) => void;
}) => {
  const scheme = useScheme();
  const lead = shelf.items[0];
  const pictures = cards.slice(0, PICTURES_SHOWN).map((card) => (
    <Picture
      key={card.item.key}
      card={card}
      band={band}
      height={height}
      sharedPosters={sharedPosters}
    />
  ));

  return (
    <Stack spacing={0.5}>
      <Stack
        direction="row"
        spacing={1}
        sx={{ alignItems: "center" }}
      >
        {shelf.medium && (
          <MediumDot
            medium={shelf.medium}
            scheme={scheme}
          />
        )}
        {shelf.isSeries && lead ? (
          <Typography
            variant="subtitle2"
            sx={{ minWidth: 0 }}
          >
            <Link
              component="button"
              type="button"
              color="inherit"
              underline="always"
              onClick={() => onOpenSeries(lead)}
              sx={seriesHeadingLinkSx}
            >
              {shelf.name}
            </Link>
          </Typography>
        ) : (
          <Typography
            variant="subtitle2"
            noWrap
          >
            {shelf.name}
          </Typography>
        )}
        <Typography
          variant="body2"
          sx={{ ...MUTED_FIGURE_SX, flexGrow: 1 }}
        >
          {shelfFacts(shelf)}
        </Typography>
        {cards.length > PICTURES_SHOWN && (
          <CutButton
            label={all(shelf.items.length)}
            onClick={onOpen}
          />
        )}
      </Stack>
      <Filmstrip height={height + MEDIUM_LABEL_HEIGHT}>{pictures}</Filmstrip>
    </Stack>
  );
};

/**
 * One card at the row's height and its own width, its medium named as the gallery's are. A card
 * folding several entries with the same poster carries a count badge and opens their drilldown.
 */
const Picture = ({
  card,
  band,
  height,
  sharedPosters,
}: {
  card: FinishedCard<ShelfItem>;
  band: MediaBand<OmniItem>;
  height: number;
  sharedPosters: ReadonlySet<string>;
}) => {
  const grouped = card.members.length > 1;
  const posterKey = posterGroup(card.item);
  const seasonBadge =
    !grouped && card.item.seriesNumber !== undefined && posterKey !== undefined && sharedPosters.has(posterKey)
      ? { label: `S${card.item.seriesNumber}` }
      : undefined;

  return (
    <OmniCardMediaImage
      item={card.item}
      initialScope={grouped ? "series" : undefined}
      lazy
      mediaBand={{ node: band.render(card.item), height: band.height }}
      rowSize={{ height: height + band.height, footerHeight: 0 }}
      sx={{ width: "auto" }}
      chip={grouped ? { label: format(card.members.length), icon: <Collections /> } : seasonBadge}
      openLabel={grouped ? `Open ${card.item.name}, ${stated(card.members.length, "entries")}` : undefined}
    />
  );
};

export default FranchiseLibrary;
