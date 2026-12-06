import { useFranchiseUnion } from "../common/franchiseUnion";
import { createFranchiseContext } from "../common/franchiseContext";
import type { Season } from "./types";

/**
 * The raw column, deliberately — not erased where it repeats the show's own name, because a
 * series' first entry often shares it: the show "The Boys" sits in the franchise "The Boys".
 * Whether a franchise is real is a property of the group, not the season — one with a single
 * member is a single-season standalone naming itself, and every consumer tests the group's size.
 */
export const showFranchise = (season: Season) => season.franchise;

const {
  FranchiseContext,
  buildSiblingIndex: buildShowSiblingIndex,
  useFranchiseItems: useFranchiseSeasons,
  useSeriesItems: useSeriesSeasons,
} = createFranchiseContext<Season>(showFranchise, (season) => season.showId);

/** Franchise siblings for the card strip, provided by the tab that already holds the data. */
export { FranchiseContext, buildShowSiblingIndex, useFranchiseSeasons, useSeriesSeasons };

/**
 * What this season's franchise strip draws from — the union across the four media once they are
 * all here, and this tab's own index until then — or nothing, for a single season with no other
 * mark beside it.
 *
 * One answer for the strip and for a caller that lays the strip out, so the hero asks the question
 * the strip itself answers rather than finding out from the page whether anything was drawn.
 */
export const useShowStripSource = (season: Season) => {
  const union = useFranchiseUnion(season.franchise);
  const own = useFranchiseSeasons(season);
  const marks = union?.length ?? own.length;
  return marks > 1 ? { union, own } : undefined;
};
