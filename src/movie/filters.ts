import { CURRENT_YEAR } from "../common/date";
import { createFilterReducer, type BaseFilterState } from "../common/filterReducer";
import {
  certificateCategory,
  franchiseCategory,
  FRANCHISE_KEY,
  genreCategory,
  present,
  seriesCategory,
  styleCategory,
  type FilterSchema,
} from "../common/filterSchema";
import type { Certificate, Predicate } from "../utils/types";
import { VENUES, venueToColour, type Measure, type Movie } from "./types";

export interface FilterState extends BaseFilterState<Movie, Measure> {
  /** Which venues the page holds, empty being all of them. */
  venue: string[];
  /** Off leaves only scored films, so the score views stop counting films nobody rated. */
  unscored: boolean;
  /** Which styles the page holds, empty being all three. */
  style: string[];
  genre: string[];
  director: string[];
  franchise: string[];
  filmSeries: string[];
  certificate: Certificate[];
}

/** What guest mode hides on this tab: a film the sheet styles as anime. */
export const guestFilter: Predicate<Movie> = (movie) => movie.style !== "Anime";

export const movieFilters: FilterSchema<Movie, FilterState> = {
  toggles: [{ key: "unscored", label: "Unscored films", hides: (movie) => movie.score !== undefined }],
  categories: [
    genreCategory("genre"),
    styleCategory("style", (movie) => movie.style),
    {
      key: "venue",
      label: "watched",
      valueOf: (movie) => movie.venue,
      options: (data) => present(VENUES, data, (movie) => movie.venue),
      colourFor: venueToColour,
    },
    certificateCategory("certificate", (movie) => movie.certificate),
    { key: "director", label: "director", valueOf: (movie) => movie.director, searchable: true },
    seriesCategory("filmSeries", "film series"),
    franchiseCategory(FRANCHISE_KEY),
  ],
};

export const {
  store: pageState,
  useFilterReducer,
  filters,
  reducer,
  initialState,
  activeCount,
} = createFilterReducer<Movie, Measure, FilterState>({
  schema: movieFilters,
  initial: { measure: "Films", yearType: "upto", yearTo: CURRENT_YEAR },
  yearOf: (movie) => movie.startDate.year,
});
