import { CURRENT_YEAR } from "../common/date";
import type { Certificate } from "../utils/types";
import type { Measure, Season } from "./types";
import { createFilterReducer, type BaseFilterState, type FilterDispatchFor } from "../common/filterReducer";
import { showFilters } from "./filters";

export interface FilterState extends BaseFilterState<Season, Measure> {
  /** Whether Abandoned shows count — the pile that drags every average when it is in the picture. */
  abandoned: boolean;
  /** Which styles the page holds, empty being all three. */
  style: string[];
  genre: string[];
  network: string[];
  franchise: string[];
  certificate: Certificate[];
}

export type FilterDispatch = FilterDispatchFor<FilterState>;

export const {
  store: pageState,
  useFilterReducer,
  filters,
  reducer,
  initialState,
  activeCount,
} = createFilterReducer<Season, Measure, FilterState>({
  schema: showFilters,
  initial: { measure: "Episodes", yearType: "upto", yearTo: CURRENT_YEAR },
  // A season counts to the year it was started, which is the year the vitals cards and charts
  // place it in.
  yearOf: (season) => season.startDate.year,
});
