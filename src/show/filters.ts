import {
  certificateCategory,
  franchiseCategory,
  FRANCHISE_KEY,
  styleCategory,
  type FilterSchema,
} from "../common/filterSchema";
import { CERTIFICATES, certificateToColour, genreToColour, type Certificate, type Predicate } from "../utils/types";
import type { FilterState } from "./filterUtils";
import { networkToColour, type Season } from "./types";

/**
 * What guest mode hides on this tab: anime, read off the same model field the style select is built
 * over, so the mode and the control cannot come to hide by two definitions.
 *
 * Exported because the mode is applied to the library itself, above every tab: narrowing this
 * page's charts alone would leave a hidden season on screen through the franchise index and the
 * union, which are built from the library.
 */
export const guestFilter: Predicate<Season> = (season) => season.style !== "Anime";

export const showFilters: FilterSchema<Season, FilterState> = {
  toggles: [{ key: "abandoned", label: "Abandoned shows", hides: (season) => season.status !== "Abandoned" }],
  categories: [
    {
      key: "genre",
      label: "genre",
      // The primary genre only, not `otherGenres`: the charts group on `genre`, and a filter also
      // matching the secondary list would keep seasons the Top Genre bar attributes elsewhere —
      // the two halves of the page would disagree about what "Drama" holds.
      valueOf: (season) => season.genre,
      colourFor: genreToColour,
    },
    {
      key: "network",
      label: "network",
      valueOf: (season) => season.network,
      colourFor: (value, scheme) => networkToColour({ network: value }, scheme) || undefined,
      // 77 of them, the column gaining a streamer whenever one launches — the size at which a
      // reader picks by typing rather than by scanning, as the publishers and directors do.
      searchable: true,
    },
    styleCategory("style", (season) => season.style),
    certificateCategory(
      "certificate",
      (season) => season.certificate,
      CERTIFICATES,
      (value, scheme) => certificateToColour(value as Certificate, scheme),
    ),
    franchiseCategory(FRANCHISE_KEY),
  ],
};
