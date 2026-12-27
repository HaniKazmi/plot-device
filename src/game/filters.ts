import { CURRENT_YEAR } from "../common/date";
import { createFilterReducer, type BaseFilterState } from "../common/filterReducer";
import {
  certificateCategory,
  franchiseCategory,
  FRANCHISE_KEY,
  genreCategory,
  seriesCategory,
  styleCategory,
  type FilterSchema,
} from "../common/filterSchema";
import { formatToColour, type Certificate, type Predicate } from "../utils/types";
import {
  companyToColor,
  gameplayToColour,
  platformCompany,
  platformShortName,
  platformToColor,
  type Company,
  type Format,
  type Gameplay,
  type Measure,
  type Platform,
  type VideoGame,
} from "./types";

export interface FilterState extends BaseFilterState<VideoGame, Measure> {
  endless: boolean;
  pokemon: boolean;
  franchise: string[];
  gameSeries: string[];
  platform: Platform[];
  format: Format[];
  gameplay: string[];
  genre: string[];
  style: string[];
  publisher: string[];
  certificate: Certificate[];
}

/** What guest mode hides on this tab: a game the sheet themes as adult. */
export const guestFilter: Predicate<VideoGame> = (game) => !game.themes.includes("Adult");

export const gameFilters: FilterSchema<VideoGame, FilterState> = {
  toggles: [
    { key: "endless", label: "Endless games", hides: (game) => game.status !== "Endless" },
    { key: "pokemon", label: "Pokémon", hides: (game) => game.franchise !== "Pokémon" },
  ],
  categories: [
    {
      key: "platform",
      label: "platform",
      valueOf: (game) => game.platform,
      colourFor: (value, scheme) => platformToColor(value as Platform, scheme),
      group: {
        label: "company",
        of: platformCompany,
        colourFor: (company, scheme) => companyToColor({ company: company as Company }, scheme),
        labelFor: platformShortName,
      },
    },
    {
      key: "format",
      label: "format",
      valueOf: (game) => game.format,
      colourFor: formatToColour,
    },
    genreCategory("genre"),
    styleCategory("style", (game) => game.style),
    certificateCategory("certificate", (game) => game.certificate),
    {
      key: "gameplay",
      label: "gameplay",
      valueOf: (game) => game.gameplay,
      colourFor: (value, scheme) => gameplayToColour({ gameplay: value as Gameplay }, scheme),
    },
    { key: "publisher", label: "publisher", valueOf: (game) => game.publisher, searchable: true },
    seriesCategory("gameSeries", "game series"),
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
} = createFilterReducer<VideoGame, Measure, FilterState>({
  schema: gameFilters,
  initial: { measure: "Games", yearType: "upto", yearTo: CURRENT_YEAR },
  yearOf: (game) => game.startDate.year,
});
