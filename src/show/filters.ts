import { CURRENT_YEAR } from "../common/date";
import { createFilterReducer, type BaseFilterState } from "../common/filterReducer";
import {
  certificateCategory,
  franchiseCategory,
  FRANCHISE_KEY,
  genreCategory,
  styleCategory,
  type FilterSchema,
} from "../common/filterSchema";
import type { Certificate, Predicate } from "../utils/types";
import { networkToColour, type Measure, type Season } from "./types";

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

/** What guest mode hides on this tab: anime, read off the same model field the style select uses. */
export const guestFilter: Predicate<Season> = (season) => season.style !== "Anime";

export const showFilters: FilterSchema<Season, FilterState> = {
  toggles: [{ key: "abandoned", label: "Abandoned shows", hides: (season) => season.status !== "Abandoned" }],
  categories: [
    genreCategory("genre"),
    {
      key: "network",
      label: "network",
      valueOf: (season) => season.network,
      colourFor: (value, scheme) => networkToColour({ network: value }, scheme) || undefined,
      searchable: true,
    },
    styleCategory("style", (season) => season.style),
    certificateCategory("certificate", (season) => season.certificate),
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
} = createFilterReducer<Season, Measure, FilterState>({
  schema: showFilters,
  initial: { measure: "Episodes", yearType: "upto", yearTo: CURRENT_YEAR },
  yearOf: (season) => season.startDate.year,
});
