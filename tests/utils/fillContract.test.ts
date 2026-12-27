import { describe, expect, it } from "vitest";
import {
  CERTIFICATE_BANDS,
  CERTIFICATES,
  COLOURABLE_STATUSES,
  DECADE_NAMES,
  FORMAT_NAMES,
  FRANCHISE_NAMES,
  GENRE_NAMES,
  STYLES,
  certificateBandToColour,
  certificateToColour,
  decadeToColour,
  formatToColour,
  franchiseToColour,
  genreToColour,
  neutralFill,
  releaseDecade,
  statusToColour,
  styleToColour,
  type Scheme,
} from "../../src/utils/types";
import {
  COMPANIES,
  GAMEPLAY,
  companyToColor,
  gameplayToColour,
  groupToColour as gameGroupToColour,
} from "../../src/game/types";
import { NETWORK_NAMES, groupToColour as showGroupToColour, networkToColour } from "../../src/show/types";
import {
  groupToColour as movieGroupToColour,
  scoreBands,
  scoreBandToColour,
  VENUES,
  venueToColour,
} from "../../src/movie/types";
import { MEDIA as media, mediumToColour } from "../../src/utils/types";
import { groupToColour as bookGroupToColour } from "../../src/book/types";
import Tabs from "../../src/tabs";
import { PAPERS, contrast, liveGenres } from "../fixtures/colour";
import { videoGame } from "../fixtures/gameRows";
import { season } from "../fixtures/shows";
import { movie } from "../fixtures/movies";
import { book } from "../fixtures/books";

/**
 * The fill contract, asserted over every table rather than argued for in each one's doc comment.
 *
 * A fill is a pair: the light half is drawn only on `#ffffff` and the dark half only on `#1d2126`,
 * and each clears 3:1 against the one paper it is on. Nothing here checks a half against the paper
 * it never meets — that is the whole point of splitting the value, and holding both halves to both
 * papers would re-impose the single narrow lightness band the pair exists to escape.
 *
 * Every list is the table's own, exported beside it rather than restated here: a franchise added to
 * `game/types.ts` or a network to `show/types.ts` is covered without anyone remembering this file,
 * which is the only way a contract test stays one.
 *
 * `contrast` is a second implementation of the WCAG formula rather than an import, so this cannot
 * pass by agreeing with a bug in `src/`.
 *
 * The relief the contract allows is pinned here rather than left to each table's prose: the
 * franchise brands below relax the floor on the white paper alone, because their identity is their
 * brightness and a yellow held to 3:1 there is a brown-gold. Listing them means adding another is a
 * decision someone has to write down, not something that slips through. The set is the table, not a
 * count stated here, so it cannot be the thing that goes stale.
 */
const FLOOR = 3;

/** Franchises whose light half takes the contract's relief, and the floor each is held to. */
const LIGHT_RELIEF: Record<string, number> = {
  // The three whose brand *is* a bright yellow or gold; 1.8 still reads as that on both papers.
  Pokémon: 1.8,
  Warcraft: 1.8,
  "Star Wars": 1.8,
  // These four carry their brand hex exactly once the floor is 2.2.
  Witcher: 2.2,
  Uncharted: 2.2,
  "Assassin's Creed": 2.2,
  Tales: 2.2,
};

const SCHEMES: Scheme[] = ["light", "dark"];

describe.each(SCHEMES)("every fill clears 3:1 on the %s paper", (scheme) => {
  const check = (name: string, colour: string) => {
    expect(colour, `${name} is ${colour}`).toMatch(/^#[0-9a-f]{6}$/);
    expect(contrast(colour, PAPERS[scheme]), `${name} (${colour})`).toBeGreaterThanOrEqual(FLOOR);
  };

  it("the neutral, which every table falls back to", () => check("neutral", neutralFill(scheme)));

  it("certificates, by value and by band", () => {
    for (const certificate of CERTIFICATES)
      check(`certificate ${certificate}`, certificateToColour(certificate, scheme));
    for (const band of CERTIFICATE_BANDS) check(`band ${band}`, certificateBandToColour(band, scheme));
  });

  it("statuses", () => {
    for (const status of COLOURABLE_STATUSES) check(`status ${status}`, statusToColour({ status }, scheme));
  });

  it("genres, over the ramp's own values and everything the three sheets record", () => {
    for (const genre of GENRE_NAMES) check(`genre ${genre}`, genreToColour(genre, scheme));
    // A sheet genre the ramp has no entry for lands on the neutral, which has to clear too.
    for (const genre of liveGenres) check(`sheet genre ${genre}`, genreToColour(genre, scheme));
  });

  it("release decades, including the one no sheet has reached", () => {
    for (const decade of DECADE_NAMES) check(`decade ${decade}`, decadeToColour(decade, scheme));
    // The ramp is keyed on what `releaseDecade` answers, so the two cannot drift apart.
    check("decade 2031", decadeToColour(releaseDecade(2031), scheme));
  });

  it("console makers", () => {
    for (const company of COMPANIES) check(`company ${company}`, companyToColor({ company }, scheme));
  });

  it("gameplay styles", () => {
    for (const gameplay of GAMEPLAY) check(`gameplay ${gameplay}`, gameplayToColour({ gameplay }, scheme));
  });

  it("franchises, and the ones whose light half takes the relief", () => {
    for (const franchise of FRANCHISE_NAMES) {
      const relief = scheme === "light" ? LIGHT_RELIEF[franchise] : undefined;
      const colour = franchiseToColour({ franchise }, scheme);
      if (relief === undefined) check(`franchise ${franchise}`, colour);
      else
        expect(contrast(colour, PAPERS[scheme]), `franchise ${franchise} (${colour})`).toBeGreaterThanOrEqual(relief);
    }
    // Every relief is on the white paper only: the dark half is the brand hex and clears in full.
    for (const franchise of Object.keys(LIGHT_RELIEF)) {
      expect(contrast(franchiseToColour({ franchise }, "dark"), PAPERS.dark), franchise).toBeGreaterThanOrEqual(FLOOR);
    }
  });

  it("networks", () => {
    for (const network of NETWORK_NAMES) check(`network ${network}`, networkToColour({ network }, scheme));
  });

  it("styles, the one vocabulary Games, Shows and Movies all record", () => {
    for (const style of STYLES) check(`style ${style}`, styleToColour(style, scheme));
  });

  it("score bands and where a film was seen", () => {
    for (const band of scoreBands) check(`score ${band}`, scoreBandToColour(band, scheme));
    for (const venue of VENUES) check(`seen in ${venue}`, venueToColour(venue, scheme));
  });

  it("how a work was obtained, over both the sheets recording it", () => {
    for (const format of FORMAT_NAMES) check(`format ${format}`, formatToColour(format, scheme));
  });

  it("media, the one vocabulary the Omnibus teaches", () => {
    for (const medium of media) check(`medium ${medium}`, mediumToColour(medium, scheme));
  });
});

/**
 * The property the shared franchise table exists for, pinned so it cannot quietly fork back into
 * per-domain copies: a franchise met in more than one medium is one colour wherever it is drawn.
 */
describe("one franchise, one colour, every tab", () => {
  const CROSS_MEDIA = [
    "Marvel",
    "Star Wars",
    "Harry Potter",
    "Mario",
    "DC",
    "Fate",
    "Witcher",
    "Star Trek",
    "Song of Ice and Fire",
  ];

  it.each(CROSS_MEDIA)("draws %s the same on Games, Shows, Movies and Books", (franchise) => {
    for (const scheme of SCHEMES) {
      const fromGames = gameGroupToColour("franchise", videoGame({ franchise }), scheme);
      const fromShows = showGroupToColour("franchise", season({ franchise }), scheme);
      const fromMovies = movieGroupToColour("franchise", movie({ franchise }), scheme);
      const fromBooks = bookGroupToColour("franchise", book({ franchise }), scheme);

      expect(fromGames, `${franchise} on ${scheme}`).not.toBe("");
      expect(fromShows, `${franchise} on ${scheme}`).toBe(fromGames);
      expect(fromMovies, `${franchise} on ${scheme}`).toBe(fromGames);
      expect(fromBooks, `${franchise} on ${scheme}`).toBe(fromGames);
    }
  });
});

/**
 * The property the shared style table exists for: a style is one colour on each of the three tabs
 * recording it, so the rose means anime whichever chart it is drawn on.
 */
describe("one style, one colour, every tab recording it", () => {
  it.each(STYLES)("draws %s the same on Games, Shows and Movies", (style) => {
    for (const scheme of SCHEMES) {
      const fromGames = gameGroupToColour("style", videoGame({ style }), scheme);

      expect(showGroupToColour("style", season({ style }), scheme), `${style} on ${scheme}`).toBe(fromGames);
      expect(movieGroupToColour("style", movie({ style }), scheme), `${style} on ${scheme}`).toBe(fromGames);
    }
  });
});

/**
 * What the shared format table is for, and the half of it a per-domain copy would silently break:
 * the two words the Games and Books sheets both mean the same thing by.
 *
 * Physical is one word on both columns and one colour. `Digital` and `eBook` are two words for one
 * thing — a file on a screen — so the pin is that they resolve to the same fill rather than to
 * near neighbours, which is what two tables solved apart would give.
 */
describe("one format, one colour, both the tabs recording it", () => {
  it.each(SCHEMES)("draws Physical the same on Games and Books, on the %s paper", (scheme) => {
    const fromGames = gameGroupToColour("format", videoGame({ format: "Physical" }), scheme);

    expect(fromGames).not.toBe("");
    expect(fromGames).toBe(bookGroupToColour("format", book({ format: "Physical" }), scheme));
  });

  it.each(SCHEMES)("draws a Games Digital as a Books eBook, on the %s paper", (scheme) => {
    const fromGames = gameGroupToColour("format", videoGame({ format: "Digital" }), scheme);

    expect(fromGames).not.toBe("");
    expect(fromGames).toBe(bookGroupToColour("format", book({ format: "eBook" }), scheme));
  });

  it.each(SCHEMES)("keeps every other format apart from those two, on the %s paper", (scheme) => {
    const drawn = FORMAT_NAMES.map((format) => formatToColour(format, scheme));

    // Seven words, six colours: the Digital/eBook pair is the only one that may repeat.
    expect(new Set(drawn).size).toBe(FORMAT_NAMES.length - 1);
    // And none of them is the neutral, which is what an off-table word answers with.
    expect(drawn).not.toContain(neutralFill(scheme));
  });
});

/**
 * A tab's primary is chart geometry, not only chrome: `Barchart` paints a single-group series in
 * `theme.palette.primary.main`, which under `cssVariables: true` is the light scheme's literal on
 * either paper — so one hex is drawn on both and has to clear both, where a `Fill` half meets one.
 * The dark scheme's CSS *variable* is that tab's `darkBar.rule` instead, held to the same floor by
 * `tabs.test.ts`.
 *
 * Nothing else covers this. Every table above exports its own key list and is walked here, while
 * the tab colours live in `tabs.ts` as fields on an object the router builds from — reachable by
 * no key list, so only a case naming them holds them to the floor every other colour meets.
 */
describe("tab colours", () => {
  const named = Tabs.filter((tab) => tab.primaryColour !== undefined);

  it("covers every tab, so adding one to the array cannot skip the check", () => {
    expect(named.length).toBe(Tabs.length);
  });

  describe.each(named)("$name", (tab) => {
    it.each(SCHEMES)("clears 3:1 on the %s paper", (scheme) => {
      // The primary only. A secondary is a surface rather than a mark almost everywhere it is
      // drawn — the filter FAB puts contrasting text on it — so the floor it owes is to its own
      // label, which MUI derives. The one place it is geometry is the alternating season bands on
      // a Shows card, and those sit on the artwork's sampled ground, not on either paper.
      expect(tab.primaryColour, tab.name).toMatch(/^#[0-9a-f]{6}$/);
      expect(contrast(tab.primaryColour!, PAPERS[scheme]), `${tab.name} (${tab.primaryColour})`).toBeGreaterThanOrEqual(
        FLOOR,
      );
    });
  });
});
