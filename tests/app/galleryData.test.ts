import { describe, expect, it } from "vitest";
import { CURRENT_PLAINDATE, YearMonthDay } from "../../src/common/date";
import { toOmniItems } from "../../src/app/library";
import { workLabels } from "../../src/app/cardData";
import {
  GALLERY_CATEGORIES,
  GALLERY_SORTS,
  galleryColour,
  galleryGroups,
  galleryItems,
  galleryStripOrder,
  galleryValue,
  galleryWholeWorks,
  shelfItemOpenLabel,
  shelfItemScope,
} from "../../src/app/galleryData";
import { omniArtwork } from "../../src/app/media";
import { certificateBand, certificateToColour, genreToColour } from "../../src/utils/types";
import { book } from "../fixtures/books";
import { library } from "../fixtures/library";
import { movie } from "../fixtures/movies";
import { season, showSeasons } from "../fixtures/shows";
import { videoGame } from "../fixtures/gameRows";

// What an open item is dated at, which is what the app passes. Every fixture below closes, so
// nothing here is compared against it — a shelf's order is read off the dates the rows carry.
const TODAY = CURRENT_PLAINDATE;

const showWithSeason = (overrides = {}) => season({ endDate: YearMonthDay.get(2022, 6, 1), ...overrides });

describe("what a shelf is", () => {
  it("groups by a field all three media record, so none of them can vanish off the wall", () => {
    // `groupByCategory` skips an empty value, so a category one medium answers "" to would drop
    // that medium out of the gallery silently rather than visibly.
    const items = toOmniItems(library({ game: [videoGame()], show: [showWithSeason()], movie: [movie()] }));

    for (const category of GALLERY_CATEGORIES) {
      expect(items.every((item) => galleryValue(item, category) !== "")).toBe(true);
    }
  });

  it("reads a decade as the decade the reader met it, which is the only one shows carry", () => {
    // A show has no release date anywhere in the model, so a release decade over the union would
    // be a shelf two media stand on. The attribution year is total.
    const [item] = toOmniItems(
      library({
        movie: [movie({ releaseDate: YearMonthDay.get(1999, 3, 31), startDate: YearMonthDay.get(2018, 7, 4) })],
      }),
    );

    expect(galleryValue(item, "decade")).toBe("2010s");
  });

  it("shelves a certificate by its age band, so one tier is not two shelves in two notations", () => {
    // Games record PEGI and the other two BBFC, so the raw cell splits every tier by its suffix —
    // and the halves are then drawn in the same colour beside each other. The cards themselves
    // still state the certificate their own row carries.
    const [game] = toOmniItems(library({ game: [videoGame({ certificate: "16" })] }));
    const [film] = toOmniItems(library({ movie: [movie({ certificate: "15" })] }));

    expect(galleryValue(game, "certificate")).toBe(galleryValue(film, "certificate"));
    expect(game.certificate).toBe("16");
    expect(film.certificate).toBe("15");
  });

  it("marks a shelf only where the app already paints that field", () => {
    // A swatch on a field with no colour vocabulary teaches a legend no chart honours, and there is
    // no cross-media franchise vocabulary — each tab colours its own.
    expect(galleryColour("Sci-Fi", "genre", "light")).toBe(genreToColour("Sci-Fi", "light"));
    expect(
      galleryColour(
        galleryValue(toOmniItems(library({ game: [videoGame({ certificate: "16" })] }))[0], "certificate"),
        "certificate",
        "light",
      ),
    ).toBe(certificateToColour("15", "light"));
    expect(galleryColour("Severance", "franchise", "light")).toBeUndefined();
  });
});

describe("what the gallery can draw", () => {
  it("keeps only what has artwork, because a picture is the whole of a card here", () => {
    const items = toOmniItems(library({ game: [videoGame(), videoGame({ artwork: undefined })] }));

    expect(galleryItems(items)).toHaveLength(1);
  });

  it("has nothing to draw for a library with no artwork at all", () => {
    // The rail's chip is gated on this, so a page with nothing on the wall offers no chip to it.
    expect(galleryItems(toOmniItems(library({ game: [videoGame({ artwork: undefined })] })))).toEqual([]);
  });
});

describe("shelving", () => {
  const items = () =>
    toOmniItems(
      library({
        game: [
          videoGame({ name: "Halo", genre: "Action", gameplay: "Shooter", hours: 40 }),
          videoGame({ name: "Halo 2", genre: "Action", gameplay: "Shooter", hours: 10 }),
        ],
        movie: [movie({ name: "Arrival", genre: "Sci-Fi", minutes: 120 })],
      }),
    );

  it("orders shelves by the page's measure, largest first", () => {
    const groups = galleryGroups(items(), "genre", "Hours", "size", TODAY);

    expect(groups.map((group) => group.name)).toEqual(["Action", "Sci-Fi"]);
    expect(groups[0].count).toBe(50);
  });

  it("reorders them under Items, where a fifty-hour game counts what a two-hour film does", () => {
    const groups = galleryGroups(items(), "genre", "Items", "size", TODAY);

    expect(groups.map((group) => group.count)).toEqual([2, 1]);
  });

  it("fronts a shelf with its biggest entry, which is also the first picture on it", () => {
    const groups = galleryGroups(items(), "genre", "Hours", "size", TODAY);

    expect(groups[0].top.name).toBe("Halo");
    expect(galleryStripOrder(groups[0].all, "size")[0].name).toBe("Halo");
  });

  it("shelves a franchise holding one work like any other, a standalone being a franchise of one", () => {
    const groups = galleryGroups(items(), "franchise", "Hours", "size", TODAY);

    expect(groups.find((group) => group.name === "Arrival")?.all.map((item) => item.name)).toEqual(["Arrival"]);
  });

  it("stands a show on a shelf once when its seasons share a poster", () => {
    const seasons = showSeasons(
      {},
      { endDate: YearMonthDay.get(2022, 6, 1), minutes: 600 },
      { endDate: YearMonthDay.get(2023, 6, 1), minutes: 300 },
    );
    const [group] = galleryGroups(toOmniItems(library({ show: seasons })), "genre", "Items", "size", TODAY);

    expect(group.all).toHaveLength(1);
    expect(group.count).toBe(1);
    expect(shelfItemScope(group.all[0])).toBe("series");
    expect(shelfItemOpenLabel(group.all[0])).toBe("Severance");
    expect(workLabels(group.all[0])[1]).toEqual(["Severance"]);
  });

  it("stands seasons with unique posters individually while folding those that share a poster", () => {
    const seasons = showSeasons(
      {},
      { endDate: YearMonthDay.get(2022, 6, 1), minutes: 600 },
      { endDate: YearMonthDay.get(2023, 6, 1), minutes: 300 },
      { endDate: YearMonthDay.get(2024, 6, 1), minutes: 450, artwork: "severance-s3.jpg" },
    );
    const items = toOmniItems(library({ show: seasons }));
    const [group] = galleryGroups(items, "genre", "Items", "size", TODAY);

    expect(group.all.map(omniArtwork)).toEqual(["severance.jpg", "severance-s3.jpg"]);
    expect(group.count).toBe(1);
    expect(group.all.map((item) => item.hours)).toEqual([15, 7.5]);
    expect(group.all.map(shelfItemScope)).toEqual(["series", undefined]);
    expect(group.all.map(shelfItemOpenLabel)).toEqual(["Severance", undefined]);
    expect(group.all.map((item) => workLabels(item)[1])).toEqual([["Severance"], ["Severance S3"]]);
    expect(galleryWholeWorks(items, TODAY)).toHaveLength(1);
  });

  it("keeps caption and scope consistent across When and Decade shelves when seasons split across buckets", () => {
    const sharedAcrossYears = showSeasons(
      { startDate: YearMonthDay.get(2019, 2, 18) },
      { endDate: YearMonthDay.get(2019, 6, 1) },
      { endDate: YearMonthDay.get(2023, 6, 1) },
    );
    const sharedDecades = galleryGroups(
      toOmniItems(library({ show: sharedAcrossYears })),
      "decade",
      "Items",
      "recent",
      TODAY,
    );
    expect(sharedDecades.map((g) => shelfItemScope(g.all[0]))).toEqual(["series", "series"]);
    expect(sharedDecades.map((g) => workLabels(g.all[0])[1])).toEqual([["Severance"], ["Severance"]]);

    const uniqueAcrossYears = showSeasons(
      { showArtwork: "" },
      { artwork: "chaos-head.jpg", endDate: YearMonthDay.get(2021, 6, 1) },
      { artwork: "steins-gate.jpg", endDate: YearMonthDay.get(2024, 6, 1) },
    );
    const byYear = galleryGroups(toOmniItems(library({ show: uniqueAcrossYears })), "when", "Items", "recent", TODAY);
    expect(byYear.map((g) => shelfItemScope(g.all[0]))).toEqual([undefined, undefined]);
    expect(byYear.map((g) => workLabels(g.all[0])[1])).toEqual([["Severance S2"], ["Severance S1"]]);
  });

  it("keeps a season whose only picture is on the season row itself", () => {
    const withSeasonPoster = season({
      showArtwork: "",
      artwork: "severance-s1.jpg",
      endDate: YearMonthDay.get(2022, 6, 1),
    });
    const withoutAnyPoster = season({ showArtwork: "", artwork: "", endDate: YearMonthDay.get(2022, 6, 1) });

    expect(galleryItems(toOmniItems(library({ show: [withSeasonPoster, withoutAnyPoster] })))).toHaveLength(1);
  });

  it("still counts every season's hours behind that one card", () => {
    const seasons = showSeasons(
      {},
      { endDate: YearMonthDay.get(2022, 6, 1), minutes: 600 },
      { endDate: YearMonthDay.get(2023, 6, 1), minutes: 300 },
    );
    const [group] = galleryGroups(toOmniItems(library({ show: seasons })), "genre", "Hours", "size", TODAY);

    expect(group.count).toBe(15);
  });

  it("stands it on each decade it was met in, since a shelf is collapsed within itself", () => {
    const seasons = showSeasons(
      { startDate: YearMonthDay.get(2019, 2, 18) },
      { endDate: YearMonthDay.get(2019, 6, 1) },
      { endDate: YearMonthDay.get(2022, 6, 1) },
    );
    const groups = galleryGroups(toOmniItems(library({ show: seasons })), "decade", "Items", "size", TODAY);

    expect(groups.map((group) => group.name).toSorted()).toEqual(["2010s", "2020s"]);
    expect(groups.every((group) => group.all.length === 1)).toBe(true);
  });

  it("keeps remakes sharing a title as distinct works on a shelf", () => {
    const remakes = library({
      movie: [
        movie({ name: "The Lion King", releaseDate: YearMonthDay.get(1994, 6, 15) }),
        movie({ name: "The Lion King", releaseDate: YearMonthDay.get(2019, 7, 19) }),
      ],
    });

    expect(galleryGroups(toOmniItems(remakes), "genre", "Items", "size", TODAY)[0].count).toBe(2);
  });

  it("keeps a shelf whose members it does group", () => {
    const grouped = toOmniItems(
      library({
        game: [
          videoGame({ name: "Halo", franchise: "Halo", hours: 40 }),
          videoGame({ name: "Halo 2", franchise: "Halo", hours: 10 }),
        ],
      }),
    );

    expect(galleryGroups(grouped, "franchise", "Hours", "size", TODAY).map((group) => group.name)).toEqual(["Halo"]);
  });
});

describe("ordering the shelves", () => {
  const spanningShow = () =>
    showSeasons(
      { name: "Spanning", genre: "Drama", startDate: YearMonthDay.get(2010, 1, 1) },
      // The big season is the old one, so a work's recency and its representative differ.
      { endDate: YearMonthDay.get(2011, 6, 1), minutes: 6000 },
      { endDate: YearMonthDay.get(2024, 6, 1), minutes: 60 },
    );

  const mixed = () =>
    toOmniItems(
      library({
        game: [videoGame({ name: "Halo", genre: "Shooter", hours: 40, endDate: YearMonthDay.get(2015, 3, 2) })],
        show: spanningShow(),
        movie: [movie({ name: "Arrival", genre: "Sci-Fi", minutes: 120, startDate: YearMonthDay.get(2026, 2, 1) })],
      }),
    );

  it("puts the shelf met most recently first, where size would put the largest", () => {
    const bySize = galleryGroups(mixed(), "genre", "Hours", "size", TODAY);
    const byRecency = galleryGroups(mixed(), "genre", "Hours", "recent", TODAY);

    expect(bySize.map((group) => group.name)).toEqual(["Drama", "Shooter", "Sci-Fi"]);
    expect(byRecency.map((group) => group.name)).toEqual(["Sci-Fi", "Drama", "Shooter"]);
  });

  it("dates a work by its last entry, not by the entry that fronts it", () => {
    // The representative is the biggest member, so a show that was huge in its first season and
    // closed quietly years later would otherwise be shelved under the year it was big in.
    const [drama] = galleryGroups(toOmniItems(library({ show: spanningShow() })), "genre", "Hours", "recent", TODAY);

    expect(drama.all[0].year).toBe(2011);
    expect(drama.metDate.toString()).toBe("2024-06-01");
  });

  it("dates an item that has not closed as met now, since that is when it is being met", () => {
    // An open item is what the reader is in the middle of. Sorting it by the day it started would
    // put a game begun two years ago behind everything finished since.
    const open = toOmniItems(
      library({
        game: [
          videoGame({ name: "Playing", genre: "Shooter", endDate: undefined, startDate: YearMonthDay.get(2019, 1, 1) }),
        ],
        movie: [movie({ name: "Arrival", genre: "Sci-Fi", startDate: YearMonthDay.get(2026, 2, 1) })],
      }),
    );

    expect(galleryGroups(open, "genre", "Items", "recent", TODAY).map((group) => group.name)).toEqual([
      "Shooter",
      "Sci-Fi",
    ]);
  });

  it("keeps the measure on the card whichever way the shelves are ordered", () => {
    // The sort decides the order and never the figure: a shelf still states its own hours.
    const [shelf] = galleryGroups(mixed(), "genre", "Hours", "recent", TODAY);

    expect(shelf.name).toBe("Sci-Fi");
    expect(shelf.count).toBe(2);
  });

  it("orders the pictures the way it orders the shelves, and fronts the shelf with the first", () => {
    // A gallery whose shelves came newest first while every strip still led with a decade-old
    // entry would be answering both questions at once.
    const shooter = toOmniItems(
      library({
        game: [
          videoGame({ name: "Halo", genre: "Shooter", hours: 40, endDate: YearMonthDay.get(2015, 3, 2) }),
          videoGame({ name: "Halo 2", genre: "Shooter", hours: 10, endDate: YearMonthDay.get(2024, 5, 9) }),
        ],
      }),
    );

    const [bySize] = galleryGroups(shooter, "genre", "Hours", "size", TODAY);
    const [byRecency] = galleryGroups(shooter, "genre", "Hours", "recent", TODAY);

    expect(bySize.all.map((item) => item.name)).toEqual(["Halo", "Halo 2"]);
    expect(byRecency.all.map((item) => item.name)).toEqual(["Halo 2", "Halo"]);
    expect(bySize.top.name).toBe("Halo");
    expect(byRecency.top.name).toBe("Halo 2");
  });

  it("ranks an unrecorded playtime last, since zero hours is the smallest shelf member", () => {
    // `sortByKey` sends a falsy value to the front whichever direction it sorts, and an item the
    // sheet has no hours for carries zero — so ordering through it would open the strip with the
    // one entry that has nothing to show, and `top` is the first of that strip.
    const [shelf] = galleryGroups(
      toOmniItems(
        library({
          game: [
            videoGame({ name: "Unlogged", genre: "Shooter", hours: undefined }),
            videoGame({ name: "Epic", genre: "Shooter", hours: 90 }),
          ],
        }),
      ),
      "genre",
      "Hours",
      "size",
      TODAY,
    );

    expect(shelf.all.map((item) => item.name)).toEqual(["Epic", "Unlogged"]);
    expect(shelf.top.name).toBe("Epic");
  });

  it("leaves a show standing on each decade it was met in, whichever sort is on", () => {
    // The recency travels beside the attribution year rather than over it: written over it, both
    // copies of a decade-spanning show would claim the later decade and empty the earlier shelf.
    for (const sort of GALLERY_SORTS) {
      const groups = galleryGroups(toOmniItems(library({ show: spanningShow() })), "decade", "Items", sort, TODAY);

      expect(groups.map((group) => group.name).toSorted()).toEqual(["2010s", "2020s"]);
    }
  });
});

describe("books on the wall", () => {
  it("shelves a book by genre, franchise, decade and certificate tier", () => {
    const [item] = toOmniItems(library({ book: [book({ genre: "Sci-Fi", franchise: "Cosmere", certificate: "15" })] }));

    expect(galleryValue(item, "genre")).toBe("Sci-Fi");
    expect(galleryValue(item, "franchise")).toBe("Cosmere");
    expect(galleryValue(item, "decade")).toBe("2020s");
    // On the tier and not the cell, so a BBFC 15 book shelves with a PEGI 16 game.
    expect(galleryValue(item, "certificate")).toBe(certificateBand("15"));
  });

  it("places each book row on its shelf as its own work", () => {
    const items = toOmniItems(
      library({
        book: [book({ name: "Dune", releaseDate: YearMonthDay.get(1965, 8, 1) }), book()],
      }),
    );

    const [shelf] = galleryGroups(galleryItems(items), "genre", "Hours", "size", TODAY);

    expect(shelf.all).toHaveLength(2);
  });
});
