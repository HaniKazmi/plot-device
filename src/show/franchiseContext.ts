import { createFranchiseContext } from "../common/franchiseContext";
import type { Season } from "./types";

const {
  FranchiseContext,
  buildSiblingIndex: buildShowSiblingIndex,
  useFranchiseItems: useFranchiseSeasons,
  useSeriesItems: useSeriesSeasons,
  useStripSource: useShowStripSource,
} = createFranchiseContext<Season>((season) => season.showId);

/** Franchise siblings for the card strip, provided by the tab that already holds the data. */
export { FranchiseContext, buildShowSiblingIndex, useFranchiseSeasons, useSeriesSeasons, useShowStripSource };
