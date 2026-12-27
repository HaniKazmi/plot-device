import { describe, expect, it } from "vitest";
import { YearMonthDay } from "../../src/common/date";
import { toOmniItems } from "../../src/app/library";
import { rankHits } from "../../src/common/searchData";
import {
  attributeAction,
  attributePlacements,
  attributeWorks,
  buildAttributeIndex,
  buildSearchIndex,
  findAttribute,
  findFranchise,
  recentFranchises,
  searchUnion,
  type SearchGroup,
  searchScope,
  SCOPE_ROWS,
  type SearchEntry,
  type ValueSearchEntry,
} from "../../src/app/searchData";
import { workLabels } from "../../src/app/cardData";
import { omniArtwork } from "../../src/app/media";
import { galleryStripOrder, galleryWorks } from "../../src/app/galleryData";
import type { OmniItem } from "../../src/common/medium";
import { book } from "../fixtures/books";
import { library } from "../fixtures/library";
import { movie } from "../fixtures/movies";
import { showSeasons } from "../fixtures/shows";
import { videoGame } from "../fixtures/gameRows";

const TODAY = YearMonthDay.get(2026, 9, 1);

const showWithSeasons = (count: number, overrides = {}) =>
  showSeasons(
    overrides,
    ...Array.from({ length: count }, (_, i) => ({
      startDate: YearMonthDay.get(2020 + i, 1, 1),
      endDate: YearMonthDay.get(2020 + i, 6, 1),
      subtitle: i === 1 ? "The Cage" : undefined,
    })),
  );

const trekLibrary = () =>
  library({
    game: [videoGame({ name: "Star Trek: Resurgence", franchise: "Star Trek", hours: 11 })],
    show: showWithSeasons(3, { name: "Star Trek: Strange New Worlds", franchise: "Star Trek" }),
    movie: [movie({ name: "Star Trek Beyond", franchise: "Star Trek" })],
    book: [book()],
  });

const trek = () => toOmniItems(trekLibrary());

/** A library as the pages read it: each tab's own rows are its visible slice, or the union over them. */
const pages = (held: ReturnType<typeof library>) => ({ visible: held, items: toOmniItems(held) });

/** The whole index, over one library and the union built from it. */
const trekIndex = () => buildSearchIndex(trek(), trekLibrary());

/** The values a query matched, which is where every reading of a value stands. */
const valuesOf = (groups: SearchGroup[]) =>
  (groups.find((group) => group.key === "values")?.hits ?? []).map((hit) => hit.entry as ValueSearchEntry);

/** What a hit's row is titled by, which for a value is the attribute it stands for. */
const nameOf = (entry: SearchEntry) => (entry.kind === "value" ? entry.attribute.value : entry.name);

describe("buildSearchIndex", () => {
  it("lists a show once however many seasons it ran, standing for it by its latest season", () => {
    const { items } = trekIndex();
    const shows = items.filter((entry) => entry.medium === "show");

    expect(shows).toHaveLength(1);
    expect(shows[0].name).toBe("Star Trek: Strange New Worlds");
    expect(shows[0].item.key).toContain("3");
  });

  it("shows a show's hit with the show's picture, though its latest season carries its own", () => {
    const fargo = library({
      show: showSeasons({ name: "Fargo", franchise: "Fargo", artwork: "fargo.jpg" }, {}, { artwork: "fargo-s2.jpg" }),
    });
    const [entry] = buildSearchIndex(toOmniItems(fargo), fargo).items;

    expect(omniArtwork(entry.item)).toBe("fargo.jpg");
  });

  it("offers every franchise the library holds, counted per medium", () => {
    const { franchises } = trekIndex();

    expect(franchises.map((entry) => entry.franchise).toSorted()).toEqual(["Revelation Space", "Star Trek"]);
    const startrek = franchises.find((entry) => entry.franchise === "Star Trek")!;
    // Its works per medium, which is the breakdown of `works` and not of `size`: one show, not the
    // three seasons its strip counts, so the dots beside a series add to the cut at its row's end.
    expect(startrek.counts).toEqual({ game: 1, show: 1, movie: 1 });
    expect(startrek.size).toBe(5);
  });

  it("counts a franchise by the works its view lists, where its size counts the union's entries", () => {
    // The two answer different questions and the box states each where it is used: the reading is
    // worded by what pressing it shows, which collapses three seasons to one show, and `size` is
    // the strip's own count and the ranker's tie-break.
    const [entry] = trekIndex().franchises;

    expect(entry.works).toBe(3);
    expect(entry.size).toBe(5);
  });

  it("offers a standalone work's own franchise, a franchise of one being a franchise", () => {
    const arrival = library({ movie: [movie({ name: "Arrival", franchise: "Arrival" })] });
    const [entry] = buildSearchIndex(toOmniItems(arrival), arrival).franchises;

    expect(entry).toMatchObject({ franchise: "Arrival", works: 1 });
  });

  it("keeps a franchise of one name across two works, a novel and its film being a series", () => {
    const weir = library({
      book: [book({ name: "Project Hail Mary", franchise: "Project Hail Mary" })],
      movie: [movie({ name: "Project Hail Mary", franchise: "Project Hail Mary" })],
    });
    const [entry] = buildSearchIndex(toOmniItems(weir), weir).franchises;

    expect(entry.franchise).toBe("Project Hail Mary");
    expect(entry.works).toBe(2);
  });

  it("indexes the people and places a work is remembered by, per medium", () => {
    const { items } = trekIndex();
    const secondary = Object.fromEntries(items.map((entry) => [entry.medium, entry.secondary]));

    expect(secondary.game).toEqual(["Nintendo EPD", "Nintendo Switch"]);
    expect(secondary.show).toEqual(["Apple TV+", "The Cage"]);
    expect(secondary.movie).toEqual(["Denis Villeneuve"]);
    expect(secondary.book).toEqual(["Alastair Reynolds", "Revelation Space"]);
  });
});

describe("searchUnion", () => {
  it("answers with the values first, then each medium in the tabs' order, leaving out a group with nothing", () => {
    const groups = searchUnion(trekIndex(), "star");

    expect(groups.map((group) => group.key)).toEqual(["values", "game", "show", "movie"]);
    expect(nameOf(groups[0].hits[0].entry)).toBe("Star Trek");
  });

  it("finds a show by a season's own name", () => {
    const groups = searchUnion(trekIndex(), "cage");

    expect(groups.map((group) => group.key)).toEqual(["show"]);
  });

  it("finds a book by its author", () => {
    // The author is a value the box can shelve as well as a way to the book, so the work's own
    // group is the second.
    const groups = searchUnion(trekIndex(), "reynolds");

    expect(groups.map((group) => group.key)).toEqual(["values", "book"]);
    expect(nameOf(groups[1].hits[0].entry)).toBe("Chasm City");
  });
});

/** A franchise's works as the gallery's drill-down lists them: one card each, newest first. */
const franchiseWorks = (items: OmniItem[], franchise: string) =>
  galleryStripOrder(
    galleryWorks(
      items.filter((item) => item.franchise === franchise),
      "franchise",
      TODAY,
    ),
    "recent",
  );

describe("a work's caption in a drill-down", () => {
  it("captions a collapsed show by its name and the work's last close, never a season number", () => {
    const [show] = franchiseWorks(trek(), "Star Trek");

    expect(workLabels(show)).toEqual([["1 Jun 2022"], ["Star Trek: Strange New Worlds"]]);
  });

  it("captions a work with any entry still open as in progress", () => {
    const items = toOmniItems(
      library({
        game: [videoGame({ franchise: "Zelda", endDate: undefined }), videoGame({ franchise: "Zelda", name: "Tears" })],
      }),
    );
    const [open] = franchiseWorks(items, "Zelda").filter((work) => work.name === "Breath of the Wild");

    expect(workLabels(open)[0]).toEqual(["In progress"]);
  });
});

describe("the palette before anything is typed", () => {
  it("offers the franchises met lately, a franchise of one work among them", () => {
    expect(recentFranchises(trek(), TODAY, 5)).toEqual(["Revelation Space", "Star Trek"]);
  });

  it("skips blank franchises and breaks recency ties by work count", () => {
    const items = toOmniItems(
      library({
        game: [
          videoGame({ name: "Blank", franchise: "", endDate: undefined }),
          videoGame({ name: "Solo", franchise: "Solo", endDate: undefined }),
        ],
        movie: [
          movie({ name: "Pair 1", franchise: "Pair", startDate: TODAY }),
          movie({ name: "Pair 2", franchise: "Pair", startDate: YearMonthDay.get(2020, 1, 1) }),
        ],
      }),
    );

    expect(recentFranchises(items, TODAY, 5)).toEqual(["Pair", "Solo"]);
  });
});

describe("findAttribute", () => {
  it("finds the entry a value named on a card stands for, across every tab recording it", () => {
    const entry = findAttribute(trekIndex(), "genre", "Sci-Fi")!;

    expect(entry.value).toBe("Sci-Fi");
    expect(Object.keys(entry.counts)).toContain("movies");
  });

  it("finds nothing for a value the category does not hold, so the press opens no empty layer", () => {
    expect(findAttribute(trekIndex(), "genre", "Western")).toBeUndefined();
    expect(findAttribute(trekIndex(), "director", "Sci-Fi")).toBeUndefined();
  });
});

describe("findFranchise", () => {
  it("resolves a named franchise with a representative item for opening its Unified Card", () => {
    const entry = findFranchise(trekIndex(), "Star Trek")!;

    expect(entry.franchise).toBe("Star Trek");
    expect(entry.item.franchise).toBe("Star Trek");
    expect(findFranchise(trekIndex(), "Unknown Franchise")).toBeUndefined();
  });
});

describe("buildAttributeIndex", () => {
  it("counts a category's values in each tab's own rows, naming every tab that holds one", () => {
    const entries = buildAttributeIndex(pages(trekLibrary()));
    const sciFi = entries.find((entry) => entry.category === "genre" && entry.value === "Sci-Fi")!;

    // Three seasons on Shows, one film on Movies, one book on Books — adding up to the five on Omnibus.
    expect(sciFi.counts).toEqual({ shows: 3, movies: 1, books: 1, omnibus: 5 });
    expect(Object.keys(sciFi.counts)).toEqual(["shows", "movies", "books", "omnibus"]);
  });

  it("leaves the composing tab's pass out of the figure a shelf is worded by", () => {
    const sciFi = buildAttributeIndex(pages(trekLibrary())).find((entry) => entry.value === "Sci-Fi")!;

    expect(sciFi.size).toBe(5);
  });

  it("offers a category only the tabs that hold it, counted on the medium that answers", () => {
    const platform = buildAttributeIndex(pages(trekLibrary())).find((entry) => entry.category === "platform")!;

    expect(platform.value).toBe("Nintendo Switch");
    expect(Object.keys(platform.counts)).toEqual(["games"]);
  });

  it("leaves the franchise column out: a franchise is a thing the box already answers with", () => {
    expect(buildAttributeIndex(pages(trekLibrary())).some((entry) => entry.category === "franchise")).toBe(false);
  });

  it("indexes the level above a category's values, so a company is a hit setting its platforms", () => {
    const consoles = library({
      game: [
        videoGame({ name: "Tears of the Kingdom", platform: "Nintendo Switch" }),
        videoGame({ name: "Pokémon Platinum", platform: "Nintendo DS" }),
      ],
    });
    const company = buildAttributeIndex(pages(consoles)).find((entry) => entry.label === "company")!;

    expect(company.value).toBe("Nintendo");
    // Filed under the category it narrows, not under its own level: a hit is placed and applied by
    // the field a page's schema holds, and the level is only how the values were reached.
    expect(company.category).toBe("platform");
    expect(company.counts.games).toBe(2);
    // What ↵ sets: the platforms under it, which is what its own parent chip selects.
    expect(company.values.games).toEqual(["Nintendo Switch", "Nintendo DS"]);
  });

  it("indexes no group holding one value, that entry being the same rows under a second name", () => {
    const one = library({ game: [videoGame({ name: "Tears of the Kingdom", platform: "Nintendo Switch" })] });

    expect(buildAttributeIndex(pages(one)).some((entry) => entry.label === "company")).toBe(false);
  });

  it("keys a group apart from a value of the same name, a company being free to share one", () => {
    const pc = library({
      game: [
        videoGame({ name: "Half-Life", platform: "PC" }),
        videoGame({ name: "Tears of the Kingdom", platform: "Nintendo Switch" }),
        videoGame({ name: "Pokémon Platinum", platform: "Nintendo DS" }),
      ],
    });
    // PC is its own company and its own platform, and the group is pruned as one of a single
    // value — so what is left counts the one PC game and not that game twice.
    const [platform] = buildAttributeIndex(pages(pc)).filter((entry) => entry.value === "PC");

    expect(platform.label).toBe("platform");
    expect(platform.counts.games).toBe(1);
  });

  it("groups a certificate on its band, so the two boards' names for one tier are one hit", () => {
    const rated = library({
      movie: [movie({ name: "Blade Runner", certificate: "15" }), movie({ name: "Akira", certificate: "16" })],
    });
    const tiers = buildAttributeIndex(pages(rated)).filter((entry) => entry.category === "certificate");

    expect(tiers.map((entry) => entry.value)).toEqual(["15/16"]);
    expect(tiers[0].counts.movies).toBe(2);
    // What the hit sets on the Movies tab: both notations, since the sheet holds each of them.
    expect(tiers[0].values.movies).toEqual(["15", "16"]);
    // The composing tab groups on the band itself, so what it sets there is the band string.
    expect(tiers[0].values.omnibus).toEqual(["15/16"]);
  });
});

describe("buildAttributeIndex over the shared style", () => {
  const animeLibrary = () =>
    library({
      game: [videoGame({ name: "Persona 5", franchise: "Persona", style: "Anime" })],
      show: showWithSeasons(3, { name: "Cowboy Bebop", franchise: "Cowboy Bebop", style: "Anime" }),
      movie: [movie({ name: "Akira", franchise: "Akira", style: "Anime" })],
      book: [book()],
    });

  it("folds the three tabs' style selects into one entry, since all are keyed and worded alike", () => {
    const anime = buildAttributeIndex(pages(animeLibrary())).filter((entry) => entry.category === "style");

    expect(anime).toHaveLength(1);
    expect(anime[0].value).toBe("Anime");
    // Each tab's own rows — a show counted once, the union counting its three seasons — and the
    // composing tab beside them, which carries the style through.
    expect(anime[0].counts).toEqual({ games: 1, shows: 3, movies: 1, omnibus: 5 });
    // The layer is worded by the four libraries' rows alone, never the union's second pass.
    expect(anime[0].size).toBe(5);
  });

  it("indexes every style the rows carry, each being something a reader looks for", () => {
    const values = buildAttributeIndex(pages(trekLibrary()))
      .filter((entry) => entry.category === "style")
      .map((entry) => entry.value)
      .toSorted();

    expect(values).toEqual(["Realistic", "Stylised"]);
  });

  it("leaves a toggle that names a page's own noise out of the index entirely", () => {
    const keys = buildAttributeIndex(pages(animeLibrary())).map((entry) => entry.category);

    expect(keys).not.toContain("endless");
    expect(keys).not.toContain("unscored");
    // The Omnibus keys its medium switches by medium; none is shelved, or a whole tab would be one.
    expect(keys).not.toContain("game");
  });

  it("holds every row the style names, across the three media that record it", () => {
    const [anime] = buildAttributeIndex(pages(animeLibrary())).filter((entry) => entry.category === "style");
    const works = attributeWorks(animeLibrary(), anime, TODAY);

    expect(works.map((work) => work.medium).toSorted()).toEqual(["game", "movie", "show"]);
  });
});

describe("attributePlacements and attributeAction", () => {
  const genre = () =>
    buildAttributeIndex(pages(trekLibrary())).find((entry) => entry.category === "genre" && entry.value === "Sci-Fi")!;

  it("names every tab holding the value, in one order whichever tab the reader is standing on", () => {
    // The composing tab among them: it is a page with a genre filter like any other, and a strip
    // whose chips change with the tab is one a reader has to read again on every page.
    expect(attributePlacements(genre()).map((hit) => hit.tab)).toEqual(["shows", "movies", "books", "omnibus"]);
  });

  it("counts a placement in that tab's own rows, which is the population the press leaves behind", () => {
    const placed = attributePlacements(genre());
    const on = (tab: string) => placed.find((hit) => hit.tab === tab)!.counts[tab];

    // One show on the Shows tab, against the three seasons the composing tab's union flattens it
    // to — plus that tab's film and book, which count once either way.
    expect(on("shows")).toBe(3);
    expect(on("omnibus")).toBe(5);
  });

  it("offers no chip on a page holding the category but none of the value, which would empty it", () => {
    // Games can be narrowed by genre, and no game in this library is Sci-Fi.
    expect(attributePlacements(genre()).some((hit) => hit.tab === "games")).toBe(false);
  });

  it("offers no chip on a page that cannot be narrowed by the category at all", () => {
    const platform = buildAttributeIndex(pages(trekLibrary())).find((entry) => entry.category === "platform")!;

    // Only Games records a platform, the composing tab included.
    expect(attributePlacements(platform).map((hit) => hit.tab)).toEqual(["games"]);
  });

  it("sets the value as the composing tab writes it, that page having a notation of its own", () => {
    const placed = attributePlacements(genre()).find((hit) => hit.tab === "omnibus")!;

    expect(attributeAction(placed, [])).toEqual({
      type: "updateFilter",
      filter: "genre",
      value: [placed.value],
    });
  });

  it("adds to whatever that tab already holds, and adds nothing it holds already", () => {
    const [placed] = attributePlacements(genre());

    expect(attributeAction(placed, ["Horror"])).toEqual({
      type: "updateFilter",
      filter: "genre",
      value: ["Horror", placed.value],
    });
    expect(attributeAction(placed, [placed.value])).toEqual({
      type: "updateFilter",
      filter: "genre",
      value: [placed.value],
    });
  });

  it("sets both of a band's notations on a tab whose rows carry each of them", () => {
    const rated = library({
      movie: [movie({ name: "Blade Runner", certificate: "15" }), movie({ name: "Akira", certificate: "16" })],
    });
    const tier = buildAttributeIndex(pages(rated)).find((entry) => entry.category === "certificate")!;
    const [placed] = attributePlacements(tier);

    expect(attributeAction(placed, [])).toEqual({
      type: "updateFilter",
      filter: "certificate",
      value: ["15", "16"],
    });
  });

  it("sets each board's own number, one tier being written as a 15 here and a 16 there", () => {
    // The two boards part in the middle: BBFC issues a 15 where PEGI issues a 16, and the sheets
    // write whichever their own board does. One hit on the tier has to land as the number the tab
    // it is pressed on actually holds, or it narrows that page to nothing.
    const rated = library({
      game: [videoGame({ name: "The Witcher 3", certificate: "16" })],
      movie: [movie({ name: "Blade Runner", certificate: "15" })],
    });
    const tier = buildAttributeIndex(pages(rated)).find((entry) => entry.category === "certificate")!;

    expect(tier.value).toBe("15/16");
    const placed = attributePlacements(tier);
    const onGames = placed.find((hit) => hit.tab === "games")!;
    const onMovies = placed.find((hit) => hit.tab === "movies")!;

    expect(attributeAction(onGames, [])).toMatchObject({ filter: "certificate", value: ["16"] });
    expect(attributeAction(onMovies, [])).toMatchObject({ filter: "certificate", value: ["15"] });
  });

  it("sets the band itself on the tab that is no medium, which has no board of its own", () => {
    const rated = library({
      game: [videoGame({ name: "The Witcher 3", certificate: "16" })],
      movie: [movie({ name: "Blade Runner", certificate: "15" })],
    });
    const tier = buildAttributeIndex(pages(rated)).find((entry) => entry.category === "certificate")!;
    const placed = attributePlacements(tier).find((hit) => hit.tab === "omnibus")!;

    // Its own category groups on the band for the same reason the gallery's shelves do, so the
    // band string is the value that page can actually be narrowed by.
    expect(attributeAction(placed, [])).toMatchObject({ filter: "certificate", value: ["15/16"] });
  });
});

describe("searchUnion over values", () => {
  it("hangs a chip per tab holding the value under it, in one order on every tab", () => {
    const [value] = valuesOf(searchUnion(trekIndex(), "sci-fi"));

    expect(value.attribute.value).toBe("Sci-Fi");
    expect(value.placements.map((placed) => placed.tab)).toEqual(["shows", "movies", "books", "omnibus"]);
  });

  it("answers a query no work matches with the value alone, which is an answer of its own", () => {
    // Nothing in the four libraries is *named* "Sci-Fi", so the value and its readings are the
    // whole answer: the layer over every library recording it, and a chip per page it narrows.
    const groups = searchUnion(trekIndex(), "sci-fi");
    const [value] = valuesOf(groups);

    expect(groups.map((group) => group.key)).toEqual(["values"]);
    expect(value.attribute.value).toBe("Sci-Fi");
  });

  it("leads with the values, then the works", () => {
    const groups = searchUnion(trekIndex(), "star");

    expect(groups.map((group) => group.key)).toEqual(["values", "game", "show", "movie"]);
  });

  it("carries the series behind a value, which is what its layer reading opens", () => {
    // A series opens its own view — its facts and its strip before the works — where an attribute
    // opens a shelf of works alone, so the two are told apart by whether an entry stands behind
    // the value rather than by which list it came from.
    const values = valuesOf(searchUnion(trekIndex(), "star trek"));

    expect(values[0].franchise?.franchise).toBe("Star Trek");
    expect(values[0].attribute.category).toBe("franchise");
  });

  it("puts the attribute above the series where the value is named exactly and the series is not", () => {
    // Both answer, so which leads is how well each did: the genre is the query exactly, where
    // Fantasy Quest holds it at a word start.
    const fantasy = library({
      game: [videoGame({ name: "Fantasy Quest II", franchise: "Fantasy Quest", genre: "Fantasy" })],
      movie: [movie({ name: "Fantasy Quest: The Film", franchise: "Fantasy Quest", genre: "Fantasy" })],
    });
    const values = valuesOf(searchUnion(buildSearchIndex(toOmniItems(fantasy), fantasy), "fantasy"));

    expect(values.map((value) => value.attribute.value)).toEqual(["Fantasy", "Fantasy Quest"]);
    expect(values[0].franchise).toBeUndefined();
  });

  it("puts the franchise above the attributes where it answers at least as well", () => {
    // A rank tie is the common case rather than the odd one, and the franchise takes it: its view
    // states the franchise's own facts and strip before listing it. "re" is a word start of the
    // franchise, the book series of the same name and the author's surname.
    const reynolds = library({ book: [book(), book({ name: "Redemption Ark", seriesNumber: 3 })] });
    const values = valuesOf(searchUnion(buildSearchIndex(toOmniItems(reynolds), reynolds), "re"));

    expect(values.map((value) => [value.attribute.category, value.attribute.value])).toEqual([
      ["franchise", "Revelation Space"],
      ["author", "Alastair Reynolds"],
      ["bookSeries", "Revelation Space"],
    ]);
  });

  it("keeps an author's row where only the name is shared with a franchise", () => {
    // The fold is the series column's alone: an author named like a franchise elsewhere is a
    // different narrowing over different rows, and the franchise's placements may not reach Books.
    const king = library({
      book: [book({ name: "It", author: "Stephen King", series: "", franchise: "It" })],
      movie: [movie({ name: "It", franchise: "Stephen King" }), movie({ name: "Carrie", franchise: "Stephen King" })],
    });
    const values = valuesOf(searchUnion(buildSearchIndex(toOmniItems(king), king), "stephen king"));

    expect(values.map((value) => value.attribute.category)).toEqual(["franchise", "author"]);
  });

  it("keeps a series beside the franchise of the same name, each its own narrowing", () => {
    // The film series "Harry Potter" is the eight films, where the franchise reaches the books as
    // well, so the series row names its medium and narrows the Movies tab alone.
    const potter = library({
      book: [book({ name: "Philosopher's Stone", franchise: "Harry Potter", series: "Harry Potter" })],
      movie: [movie({ name: "Philosopher's Stone", franchise: "Harry Potter", series: "Harry Potter" })],
    });
    const values = valuesOf(searchUnion(buildSearchIndex(toOmniItems(potter), potter), "harry potter"));

    expect(values.map((value) => value.attribute.category)).toEqual(["franchise", "filmSeries", "bookSeries"]);
    const film = values.find((value) => value.attribute.category === "filmSeries");
    expect(film?.attribute.label).toBe("film series");
    expect(film?.placements.map((placed) => placed.tab)).toEqual(["movies"]);
  });

  it("counts a chip in the tab's own rows, where the dots beside the name count the works", () => {
    // The two figures answer different questions and the box states each where it is used: a chip
    // says what pressing it leaves on that page, and the dots break down the cut at the row's end,
    // which lists works — so the composing tab's 5 seasons are a chip and never a dot.
    const [value] = valuesOf(searchUnion(trekIndex(), "star trek"));

    expect(value.placements[0].counts).toEqual({ games: 1, shows: 3, movies: 1, omnibus: 5 });
    expect(value.franchise?.counts).toEqual({ game: 1, show: 1, movie: 1 });
    expect(value.franchise?.works).toBe(3);
  });

  it("narrows a tab holding one self-naming row of a series the library knows", () => {
    // The lone Halo game names itself, so that tab's own rows read it as a standalone work — and
    // the film is what makes it a series. Every picker reads the index's `context`, built from the union, so
    // the chip here and the chip the Games filter surface draws come off one list.
    const halo = library({
      game: [videoGame({ name: "Halo", franchise: "Halo" })],
      movie: [movie({ name: "Halo: The Movie", franchise: "Halo" })],
    });
    const [value] = valuesOf(searchUnion(buildSearchIndex(toOmniItems(halo), halo), "halo"));

    expect(value.placements.map((placed) => placed.tab)).toEqual(["games", "movies", "omnibus"]);
  });

  it("narrows both tabs of an adaptation, whose every entry names itself", () => {
    // A novel and the film of it are two works under one name — the crossing the cross-media
    // reading exists for, and the one shape a per-tab picker hides on every tab at once.
    const weir = library({
      book: [book({ name: "Project Hail Mary", franchise: "Project Hail Mary" })],
      movie: [movie({ name: "Project Hail Mary", franchise: "Project Hail Mary" })],
    });
    const [value] = valuesOf(searchUnion(buildSearchIndex(toOmniItems(weir), weir), "project hail mary"));

    expect(value.placements.map((placed) => placed.tab)).toEqual(["movies", "books", "omnibus"]);
  });

  it("states how many values the query matched, not how many it showed", () => {
    // The figure the header turns into "2 of 8" and the only thing saying there is more behind the
    // rows. Ranked half a list at a time and cut before the merge, the total could never exceed
    // the cut, and a query the series answered better would drop attributes the group had room
    // for.
    const noirs = library({
      movie: ["Noir One", "Noir Two", "Noir Three", "Noir Four"].map((genre, index) =>
        movie({ name: `Film ${index}`, franchise: `Noir ${index}`, genre }),
      ),
    });
    const groups = searchUnion(buildSearchIndex(toOmniItems(noirs), noirs), "noir", 2);
    const values = groups.find((group) => group.key === "values")!;

    // Four genres and four series, of which two are shown.
    expect(values.hits).toHaveLength(2);
    expect(values.total).toBe(8);
  });

  it("ranks a series against the attributes it stands beside rather than after them", () => {
    // One place to be narrowed by, and the series answers the query exactly where the genres hold
    // it inside a word: concatenated, the genres would fill the cut and the series a reader typed
    // the name of would fall out of the group.
    const noir = library({
      movie: [
        movie({ name: "Noir", franchise: "Noir", genre: "Anoir" }),
        movie({ name: "Noir II", franchise: "Noir", genre: "Bnoir" }),
        movie({ name: "Noir III", franchise: "Noir", genre: "Cnoir" }),
      ],
    });
    const values = valuesOf(searchUnion(buildSearchIndex(toOmniItems(noir), noir), "noir"));

    expect(values[0].attribute.category).toBe("franchise");
  });

  it("gives a series the narrowings a genre gets, on every tab whose picker offers it", () => {
    const [value] = valuesOf(searchUnion(trekIndex(), "star trek"));

    expect(value.attribute.category).toBe("franchise");
    expect(value.placements.map((placed) => placed.tab)).toEqual(["games", "shows", "movies", "omnibus"]);
  });

  it("sets the franchise column on the tab a narrowing was pressed on", () => {
    const [value] = valuesOf(searchUnion(trekIndex(), "star trek"));

    expect(attributeAction(value.placements[0], [])).toEqual({
      type: "updateFilter",
      filter: "franchise",
      value: ["Star Trek"],
    });
  });

  it("counts a series on each tab in that tab's own rows, so no chip states the union's figure", () => {
    const [value] = valuesOf(searchUnion(trekIndex(), "star trek"));
    const on = (tab: string) => value.placements.find((placed) => placed.tab === tab)!.counts[tab];

    // One Star Trek show on the Shows tab; five entries on the composing tab, whose union counts
    // the three seasons inside it beside the game and the film.
    expect(on("shows")).toBe(3);
    expect(on("omnibus")).toBe(5);
  });
});

describe("the categories a query can name", () => {
  const index = () => {
    const held = trekLibrary();
    return buildSearchIndex(toOmniItems(held), held);
  };

  it("folds a category recorded by more than one tab into one entry, counted over its values", () => {
    const genre = index().categories.filter((entry) => entry.category === "genre");

    expect(genre).toHaveLength(1);
    // Sci-Fi from the show, the film and the book; Adventure from the game.
    expect(genre[0].size).toBe(2);
    // What it matches on is the label, so the entry is found by naming the category and nothing else.
    expect(genre[0].name).toBe("genre");
  });

  it("counts a category's values and not the levels above them, so its figure matches its rows", () => {
    const consoles = library({
      game: [
        videoGame({ name: "Tears of the Kingdom", platform: "Nintendo Switch" }),
        videoGame({ name: "Pokémon Platinum", platform: "Nintendo DS" }),
      ],
    });
    const built = buildSearchIndex(toOmniItems(consoles), consoles);
    const platform = built.categories.find((entry) => entry.category === "platform")!;

    // Two platforms under a Nintendo entry the index also holds — three entries, two values.
    expect(built.attributes.filter((entry) => entry.category === "platform")).toHaveLength(3);
    expect(platform.size).toBe(2);
  });

  it("drops a category of one findable value, that row and its value's being the same row twice", () => {
    // Every film here was seen in a cinema, so the venue holds one word: naming the category
    // and naming the value would put one narrowing on the list under two names.
    const categories = index().categories.map((entry) => entry.category);

    expect(categories).not.toContain("venue");
    // Style holds two words across this library, Stylised from the game and Realistic from the rest.
    expect(categories).toContain("style");
  });

  it("counts the franchise category off the franchise index, its values being absent from the other", () => {
    const built = index();
    const franchise = built.categories.find((entry) => entry.category === "franchise")!;

    expect(built.attributes.some((entry) => entry.category === "franchise")).toBe(false);
    expect(franchise.size).toBe(built.franchises.length);
  });
});

describe("the categories a query narrows to", () => {
  // The row itself is drawn by the box, which narrows it in place exactly as it narrows the tabs';
  // what is testable here is the ranking beneath it, which is the whole of what the row shows.
  const named = (query: string) => {
    const built = trekIndex();
    return rankHits(built.categories, query, built.categories.length).hits.map((hit) => hit.entry.category);
  };

  it("answers a category named outright", () => {
    expect(named("genre")).toEqual(["genre"]);
  });

  it("answers a word start, so half a category's name is enough to reach it", () => {
    expect(named("gen")).toEqual(["genre"]);
  });

  it("answers a bare substring too, a chip row narrowing in place costing what one chip costs", () => {
    // "at" starts none of them and is inside certificate — and, over the real library, inside
    // platform and format too. As a section of rows those would have buried the values a reader was
    // actually after; as chips they are the row answering, and the tabs' own line has always been
    // found the same way.
    expect(named("at")).toContain("certificate");
  });

  it("answers nothing where the query names no category, so the row goes rather than standing empty", () => {
    expect(named("zzz")).toEqual([]);
  });
});

describe("searchScope", () => {
  const held = () => {
    const rows = trekLibrary();
    return { index: buildSearchIndex(toOmniItems(rows), rows) };
  };

  it("lists every value of the category, biggest first, where the vocabulary fits the cut", () => {
    const [group] = searchScope(held().index, "genre", "");

    expect(group.hits).toHaveLength(2);
    expect(group.total).toBe(2);
    // Sci-Fi holds three rows to Adventure's one.
    expect(group.hits.map((hit) => (hit.entry as ValueSearchEntry).attribute.value)).toEqual(["Sci-Fi", "Adventure"]);
  });

  it("narrows to what the query matches, counted in matches as every other group is", () => {
    const [group] = searchScope(held().index, "genre", "adv");

    expect(group.hits.map((hit) => (hit.entry as ValueSearchEntry).attribute.value)).toEqual(["Adventure"]);
    // The header reads `cut(shown, total)`, so a total of the whole vocabulary would claim the
    // other eleven genres are behind this one and reachable by scrolling.
    expect(group.total).toBe(1);
  });

  it("answers with no group where the query matches nothing, rather than a header over the empty state", () => {
    expect(searchScope(held().index, "genre", "zzz")).toEqual([]);
  });

  it("lists the franchise index for the franchise category, whose values the other one skips", () => {
    const [group] = searchScope(held().index, "franchise", "");

    expect(group.hits.map((hit) => (hit.entry as ValueSearchEntry).franchise?.franchise)).toEqual([
      "Star Trek",
      "Revelation Space",
    ]);
  });

  it("answers nothing for a category the index does not hold", () => {
    expect(searchScope(held().index, "gameplay", "")).toEqual([]);
  });

  it("cuts a vocabulary too long to scan, the header stating what it held back", () => {
    // A phone book drawn out rather than described: the six vocabularies past sixty are the ones
    // the scope's own field exists for, and the header says so in the app's own sentence.
    const many = library({
      movie: Array.from({ length: SCOPE_ROWS + 12 }, (_, index) =>
        movie({ name: `Film ${index}`, director: `Director ${index}` }),
      ),
    });
    const [group] = searchScope(buildSearchIndex(toOmniItems(many), many), "director", "");

    expect(group.hits).toHaveLength(SCOPE_ROWS);
    expect(group.total).toBe(SCOPE_ROWS + 12);
  });

  it("cuts a narrowed list at the same figure, so typing can never draw more than a browse", () => {
    const many = library({
      movie: Array.from({ length: SCOPE_ROWS + 12 }, (_, index) =>
        movie({ name: `Film ${index}`, director: `Director ${index}` }),
      ),
    });
    const [group] = searchScope(buildSearchIndex(toOmniItems(many), many), "director", "director");

    expect(group.hits).toHaveLength(SCOPE_ROWS);
  });
});

describe("attributeWorks", () => {
  it("collapses the whole union's rows carrying one attribute into a card apiece", () => {
    const sciFi = buildAttributeIndex(pages(trekLibrary())).find(
      (entry) => entry.category === "genre" && entry.value === "Sci-Fi",
    )!;
    const works = attributeWorks(trekLibrary(), sciFi, TODAY);

    // The three seasons are one show; the film and the book stand beside it, newest first.
    expect(works.map((work) => work.medium)).toEqual(["book", "show", "movie"]);
  });

  it("shelves the rows a hit sets, so an entry standing for a set of cells shelves all of them", () => {
    const consoles = library({
      game: [
        videoGame({ name: "Tears of the Kingdom", platform: "Nintendo Switch" }),
        videoGame({ name: "Pokémon Platinum", platform: "Nintendo DS" }),
        videoGame({ name: "Half-Life", platform: "PC" }),
      ],
    });
    const company = buildAttributeIndex(pages(consoles)).find((entry) => entry.label === "company")!;

    // Read the other way — the cell put back through the value rule and compared to "Nintendo" —
    // this shelves nothing, a company being no platform any row carries.
    expect(
      attributeWorks(consoles, company, TODAY)
        .map((work) => work.name)
        .toSorted(),
    ).toEqual(["Pokémon Platinum", "Tears of the Kingdom"]);
  });
});
