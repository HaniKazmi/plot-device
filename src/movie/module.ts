import { credits, type MediumModule, type OmniItem } from "../common/medium";
import { MoviesTab } from "../tabs";
import { movieDataConfig } from "./converter";
import { guestFilter, movieFilters, pageState } from "./filters";
import { MOVIE_EPOCH, movieEntry, movieItemKey, movieSpan, watchedOn, type Measure, type Movie } from "./types";

/** A film as one row of the union. */
const movieItems = (movies: Movie[]): OmniItem[] =>
  movies.map((movie): OmniItem => ({
    medium: "movie",
    key: movieItemKey(movie),
    name: movie.name,
    // A film's watch date is both when it happened and when it closed, so it is one date wearing
    // both names rather than a start with no end.
    closeDate: watchedOn(movie),
    year: movie.startDate.year,
    hours: movie.minutes / 60,
    genre: movie.genre,
    otherGenres: movie.otherGenres,
    franchise: movie.franchise,
    certificate: movie.certificate,
    style: movie.style,
    series: movie.series,
    seriesNumber: movie.seriesNumber,
    credits: credits([["director", movie.director]]),
    venue: movie.venue,
    score: movie.score,
    source: movie,
  }));

export const movieModule: MediumModule<Movie, Measure> = {
  medium: "movie",
  tab: MoviesTab,
  shape: "banner",
  noun: "films",
  data: movieDataConfig,
  guestFilter,
  toOmniItems: movieItems,
  // A film's span is its watch date at both ends, so there is no today for it to run to.
  entry: (movie, _today, hoverCard) => movieEntry(movie, hoverCard),
  span: movieSpan,
  artwork: (movie) => movie.artwork,
  title: (movie) => movie.name,
  /** A film is already one row per work, so the row itself is the work. */
  work: (movie) => movie,
  // Every row carries its work's one picture, so a row fronts its work as itself.
  asWork: (item) => item,
  secondaryText: (movie) => [movie.director, movie.series],
  facts: (movie) =>
    [movie.venue, movie.score === undefined ? "" : `${movie.score}/10`, movie.director].filter(Boolean).join(" · "),
  measures: ["Films", "Hours"],
  /** The sheet's own epoch: this tab logs from 2001, whatever the rows it currently holds. */
  earliestYear: () => MOVIE_EPOCH.year,
  filters: movieFilters,
  pageState,
};
