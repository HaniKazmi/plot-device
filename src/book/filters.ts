import { CURRENT_YEAR } from "../common/date";
import { createFilterReducer, type BaseFilterState } from "../common/filterReducer";
import {
  certificateCategory,
  franchiseCategory,
  FRANCHISE_KEY,
  genreCategory,
  seriesCategory,
  type FilterSchema,
} from "../common/filterSchema";
import type { Certificate } from "../utils/types";
import { formatToColour, type Book, type Measure } from "./types";

export interface FilterState extends BaseFilterState<Book, Measure> {
  /** Off leaves only scored books, so the score views stop counting books nobody rated. */
  unscored: boolean;
  genre: string[];
  author: string[];
  franchise: string[];
  bookSeries: string[];
  format: string[];
  certificate: Certificate[];
}

export const bookFilters: FilterSchema<Book, FilterState> = {
  toggles: [{ key: "unscored", label: "Unscored books", hides: (book) => book.score !== undefined }],
  categories: [
    genreCategory("genre"),
    { key: "format", label: "format", valueOf: (book) => book.format, colourFor: formatToColour },
    certificateCategory("certificate", (book) => book.certificate),
    { key: "author", label: "author", valueOf: (book) => book.author, searchable: true },
    seriesCategory("bookSeries", "book series"),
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
} = createFilterReducer<Book, Measure, FilterState>({
  schema: bookFilters,
  initial: { measure: "Books", yearType: "upto", yearTo: CURRENT_YEAR },
  yearOf: (book) => book.startDate.year,
});
