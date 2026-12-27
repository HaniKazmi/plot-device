import { createFranchiseContext } from "../common/franchiseContext";
import type { VideoGame } from "./types";

const {
  FranchiseContext,
  buildSiblingIndex: buildGameSiblingIndex,
  useFranchiseItems: useFranchiseGames,
  useSeriesItems: useSeriesGames,
  useStripSource: useGameStripSource,
} = createFranchiseContext<VideoGame>((game) => game.series);

/** Franchise siblings for the card strip, provided by the tab that already holds the data. */
export { FranchiseContext, buildGameSiblingIndex, useFranchiseGames, useSeriesGames, useGameStripSource };
