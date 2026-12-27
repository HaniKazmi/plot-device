import { createFranchiseContext } from "../common/franchiseContext";
import type { Movie } from "./types";

const {
  FranchiseContext,
  buildSiblingIndex: buildMovieSiblingIndex,
  useFranchiseItems: useFranchiseMovies,
  useSeriesItems: useSeriesMovies,
  useStripSource: useMovieStripSource,
} = createFranchiseContext<Movie>((movie) => movie.series);

/** Franchise siblings for the card strip, provided by the tab that already holds the data. */
export { FranchiseContext, buildMovieSiblingIndex, useFranchiseMovies, useSeriesMovies, useMovieStripSource };
