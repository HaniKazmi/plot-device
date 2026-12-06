import { credits, spanUntil, type MediumModule, type OmniItem } from "../common/medium";
import { showDataConfig } from "./converter";
import { guestFilter, showFilters } from "./filters";
import { pageState } from "./filterUtils";
import { earliestYear as earliestYearOf } from "../common/statsData";
import { asWork, seasonEntry, seasonKey, type Measure, type Season } from "./types";

/**
 * A season as one row of the union — the unit actually watched in a year, comparable to a game
 * beaten, a film seen or a book read.
 */
const seasonItems = (seasons: Season[]): OmniItem[] =>
  seasons.map((season): OmniItem => ({
    medium: "show",
    // The show's name and the season number, which is what the tab keys a season by: every
    // season of a show carries its show's name and only the number separates them.
    key: seasonKey(season),
    name: season.name,
    closeDate: season.endDate,
    year: (season.endDate ?? season.startDate).year,
    hours: season.minutes / 60,
    genre: season.genre,
    otherGenres: season.otherGenres,
    franchise: season.franchise,
    certificate: season.certificate,
    style: season.style,
    // The show is the line a season stands in, the Shows sheet writing no series of its own.
    series: season.name,
    seriesNumber: season.s,
    credits: credits([["network", season.network]]),
    venue: season.network,
    source: season,
  }));

export const showModule: MediumModule<Season, Measure> = {
  medium: "show",
  tabId: "shows",
  noun: "seasons",
  data: showDataConfig,
  guestFilter,
  toOmniItems: seasonItems,
  entry: seasonEntry,
  span: spanUntil,
  artwork: (season) => season.artwork || undefined,
  // A strip of six cards all reading the same show name says nothing about what was watched.
  title: (season) => `${season.name} S${season.s}`,
  // The show's name: every season of one show collapses to one card on walls that show one picture
  // per work (Omnibus gallery, search, top franchises).
  work: (season) => season.name,
  // Steps a season's custom artwork aside for the show's own poster where one card fronts the show.
  asWork,
  workScope: "series",
  secondaryText: (season) => [season.network, season.subtitle ?? ""],
  // Seasons rather than hours: how long a show ran is what a reader recognises it by.
  facts: (season) =>
    [season.showSeasons === 1 ? "1 season" : `${season.showSeasons} seasons`, season.status, season.network]
      .filter(Boolean)
      .join(" · "),
  measures: ["Seasons", "Episodes", "Hours"],
  // The accessor and not `statsData`'s own copy of it — see `game/module.ts` for what the shared
  // one costs the chunk every visit preloads.
  earliestYear: (seasons) => earliestYearOf(seasons, (season) => season.startDate.year),
  filters: showFilters,
  pageState,
};
