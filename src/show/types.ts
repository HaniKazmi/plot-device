import type { ReactNode } from "react";
import { daysSince, YearMonthDay } from "../common/date";
import type { FranchiseEntry } from "../common/franchiseUnion";
import { spanUntil } from "../common/medium";
import {
  KeysMatching,
  certificateToColour,
  fill,
  franchiseToColour,
  genreToColour,
  mediumFills,
  pick,
  statusToColour,
  styleToColour,
  type Certificate,
  type Colour,
  type Fill,
  type Scheme,
  type Style,
} from "../utils/types";

export interface Season {
  /** The show's title. */
  name: string;
  /** Unique per show-header row in the sheet, disambiguating remakes or reboots that share a title. */
  showId: string;
  s: number;
  e: number;
  subtitle?: string;
  startDate: YearMonthDay;
  // A season still being watched has no end, which is the one absence the sheet means rather than owes.
  endDate?: YearMonthDay;
  /** Absent where the sheet has no runtime for the season yet, in which case `minutes` is 0. */
  episodeLength?: number;
  minutes: number;
  /**
   * When an episode of this season was last watched: its own end date once it has finished, and
   * the sheet's `Seasons / Last Watched` cell while it is still running — the two the sheet never
   * holds together. Absent where the season is in progress and the cell is blank, which is every
   * season before the convention.
   */
  lastWatchedDate?: YearMonthDay;
  /**
   * The picture this season is drawn with: its own `Artwork` cell where the sheet gives it one,
   * else its show's poster. Blank on most seasons, which are drawn as their show: the cell is for
   * a season that stands apart from the rest of its row — Science Adventure's three separate
   * anime, Power Rangers' six series, an anthology's chapters. Empty where neither carries a
   * picture.
   */
  artwork: string;
  /**
   * The show's own poster, kept beside `artwork` so a surface fronting the whole show (Omnibus
   * gallery, search, series timeline) can step back to the show's picture when this season carries
   * one of its own.
   */
  showArtwork: string;
  status: Status;
  /** How the show looks, in the vocabulary Games and Movies share (`STYLES`). */
  style: Style;
  genre: string;
  /**
   * The sheet lists these in one cell and never repeats `genre` among them, so the two fields
   * together are the show's full set rather than an overlapping pair. Empty where the sheet says
   * nothing, which is 23 of 308 shows.
   */
  otherGenres: string[];
  network: string;
  certificate: Certificate;
  /** A show with no wider franchise carries its own name here, which 229 of 308 shows do. */
  franchise: string;
  /** Rolled-up totals across every watched season of this show. */
  showSeasons: number;
  showEpisodes: number;
  showMinutes: number;
}

export type Status = "Watching" | "Up To Date" | "Ended" | "Cancelled" | "Abandoned";

export type SeasonStringKeys = KeysMatching<Season, string>;

export type Measure = "Seasons" | "Episodes" | "Hours";

/**
 * A season as it fronts its whole show, where a surface draws one picture per show: a season
 * carrying a picture of its own steps it aside for the show's poster when the show has one.
 */
export const asWork = (season: Season): Season =>
  season.showArtwork && season.artwork !== season.showArtwork ? { ...season, artwork: season.showArtwork } : season;

/**
 * The broadcasters and streamers with a colour, as fills built the way `game/types.ts` builds its
 * franchise brands: hue and chroma are the brand's, and only lightness moves, as far as the fill
 * contract on `NEUTRAL_FILL` demands of each half.
 *
 * The table covers the broadcasters a reader would recognise as brands, verified against their
 * current identities: HBO is a graphite because that is what its 2025 rebrand made it. The long
 * tail — the sheet holds seventy-odd distinct values, most of them anime studios with a handful of
 * shows each — has none: a vocabulary nobody can learn teaches nothing, and the charts' palette
 * fallback separates them fine. That rule leaves Madhouse, at 15 shows the tab's joint second
 * largest network, in a palette colour beside eleven branded ones, and FX, Starz and The CW at 5
 * shows each uncoloured where CBS, Fox and AMC at the same size are not; an entry costs a brand
 * hex that clears the fill contract on both papers.
 */
const networkColours: Record<string, Fill> = {
  Netflix: fill("#e50914", "#e50914"),
  "Prime Video": fill("#009fd5", "#00a8e1"),
  // Deep, so it clears the Shows app bar, which is a teal of its own at the top of this page.
  "Disney+": fill("#005353", "#42a3a3"),
  Hulu: fill("#00ab5e", "#1ce783"),
  // Keyed on what the sheet writes. The brand is HBO Max and its 2025 rebrand made it
  // monochrome, which is why this is a graphite rather than the purple the name suggests.
  HBO: fill("#5a5a66", "#6f6f7b"),
  "Apple TV": fill("#6a7183", "#777f91"),
  BBC: fill("#f34291", "#ff4e9b"),
  NBC: fill("#0089d0", "#0089d0"),
  Fox: fill("#0c7bc1", "#0c7bc1"),
  CBS: fill("#0057b8", "#216dd0"),
  AMC: fill("#d5202f", "#d5202f"),
};

/** Every network the table colours; the long tail deliberately has none. */
export const NETWORK_NAMES = Object.keys(networkColours);

/**
 * `""` rather than a throw off the table — the deliberate opposite of `platformToColor`. A
 * platform is a closed set where an unknown value is a typo worth crashing on; the network column
 * gains a new streamer or studio whenever one launches, and a crash is the wrong response to that.
 */
export const networkToColour = ({ network }: { network: string }, scheme: Scheme): Colour => {
  const colour = networkColours[network];
  return colour ? pick(colour, scheme) : ("" as Colour);
};

export const groupToColour = (group: keyof Season | "none", season: Season, scheme: Scheme) => {
  switch (group) {
    case "status":
      return statusToColour(season, scheme);
    case "certificate":
      // The same map the games tab paints its PEGI with, so a swatch means one thing across the app.
      return certificateToColour(season.certificate, scheme);
    case "genre":
      // The vocabulary Movies shares, so one hue means one genre on both tabs.
      return genreToColour(season.genre, scheme);
    case "network":
      return networkToColour(season, scheme);
    case "style":
      // The vocabulary Games and Movies share, so the rose means anime on every tab.
      return styleToColour(season.style, scheme);
    case "franchise":
      // The table `utils/types.ts` shares with Games and Movies, so Star Trek is one colour whether
      // it is drawn here or on the Omnibus. 229 of 308 shows carry their own name in this column
      // and take the empty answer, which hands the choice to Highcharts.
      return franchiseToColour(season, scheme);
    default:
      return "" as Colour;
  }
};

/** Minutes as whole hours — the one floor every hours figure on this tab shares. */
export const seasonHours = (minutes: number) => Math.floor(minutes / 60);

/**
 * How long a season has been, or was, in hand — measured to its own end once it has one.
 */
export const daysWatching = (season: Season, today: YearMonthDay) =>
  daysSince(season.startDate, season.endDate ?? today);

/**
 * The strip key carries the show's id, season number, and start date so two shows with the same
 * title, their first seasons, and a rewatched season of the same show never collide.
 */
export const spanKey = (season: Season) => `${season.showId}-S${season.s}-${season.startDate}`;

/**
 * The same tuple under the medium's name, identifying a season among the union of the four libraries.
 */
export const seasonKey = (season: Season) => `show-${spanKey(season)}`;

/**
 * What a season's card looks for on a franchise strip: every season of the same show shares a
 * subject so the strip rings the whole show and highlights this season harder as its focus.
 */
export const showSubject = (season: Season) => `show-${season.showId}`;

/**
 * A season in a franchise strip's vocabulary.
 */
export const seasonEntry = (season: Season, today: YearMonthDay, hoverCard: () => ReactNode): FranchiseEntry => ({
  key: seasonKey(season),
  subject: showSubject(season),
  franchise: season.franchise,
  medium: "show",
  fill: mediumFills.show,
  label: `${season.name} S${season.s}`,
  ...spanUntil(season, today),
  hoverCard,
});
