import { CURRENT_YEAR, type YearNumber } from "../common/date";
import { createFilterReducer, type BaseFilterState } from "../common/filterReducer";
import {
  certificateCategory,
  franchiseCategory,
  FRANCHISE_KEY,
  genreCategory,
  styleCategory,
  type FilterSchema,
} from "../common/filterSchema";
import type { OmniItem } from "../common/medium";
import { earliestYear as earliestYearOf } from "../common/statsData";
import type { Measure } from "../app/library";
import {
  CERTIFICATE_BANDS,
  MEDIA,
  certificateBand,
  certificateBandToColour,
  mediumToLabel,
  type Medium,
} from "../utils/types";

export interface FilterState extends BaseFilterState<OmniItem, Measure>, Record<Medium, boolean> {
  genre: string[];
  franchise: string[];
  /** Certificate *bands*, this page holding two boards' notations for one tier. */
  certificate: string[];
  style: string[];
}

export const MEASURES: readonly Measure[] = ["Hours", "Items"];
export const NOUN = "items";

/** The first year the union holds anything in, which is the floor the year picker offers. */
export const earliestYear = (items: readonly OmniItem[]): YearNumber => earliestYearOf(items, (item) => item.year);

export const omniFilters: FilterSchema<OmniItem, FilterState> = {
  toggles: MEDIA.map((medium) => ({
    key: medium,
    label: mediumToLabel(medium),
    hides: (item: OmniItem) => item.medium !== medium,
  })),
  categories: [
    genreCategory("genre"),
    certificateCategory(
      "certificate",
      (item) => certificateBand(item.certificate),
      CERTIFICATE_BANDS,
      certificateBandToColour,
    ),
    styleCategory("style", (item) => item.style ?? ""),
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
} = createFilterReducer<OmniItem, Measure, FilterState>({
  schema: omniFilters,
  initial: {
    measure: "Hours",
    yearType: "upto",
    yearTo: CURRENT_YEAR,
  },
  yearOf: (item) => item.year,
});
