import { describe, expect, it } from "vitest";
import { YearMonthDay } from "../../src/common/date";
import { bucketGroups, cardRuns, finishedItems, foldLabel, IN_PROGRESS } from "../../src/common/finishedData";
import {
  asWork,
  formatSeasonPill,
  seasonEntryDescriptor,
  seasonKey,
  seasonRows,
  seasonStats,
  SHOW_UNIT,
  showSeriesDescriptor,
  showSeriesStats,
  showSubtitle,
  spanKey,
} from "../../src/show/cardData";
import { genreToColour } from "../../src/utils/types";
import { networkToColour } from "../../src/show/types";
import { season, showSeasons } from "../fixtures/shows";

describe("spanKey & seasonKey", () => {
  it("keys a season by show, season number, and start date so neither sibling shows nor rewatches collide", () => {
    expect(spanKey(season({ name: "Andor" }))).not.toBe(spanKey(season({ name: "Rogue One" })));

    const first = season({ name: "Andor", s: 1, startDate: YearMonthDay.get(2022, 9, 21) });
    const rewatch = season({ name: "Andor", s: 1, startDate: YearMonthDay.get(2025, 4, 1) });
    expect(seasonKey(first)).not.toBe(seasonKey(rewatch));
  });
});

describe("showSubtitle", () => {
  it("names the network then the genre, so the hero, the hover card and the Omnibus's Now card agree", () => {
    expect(showSubtitle(season({ network: "Apple TV+", genre: "Sci-Fi" }), "light")).toEqual([
      { text: "Apple TV+" },
      { text: "Sci-Fi", swatch: genreToColour("Sci-Fi", "light") },
    ]);
  });

  it("wears the network's own fill where its table holds one, and no swatch where it does not", () => {
    expect(showSubtitle(season({ network: "Netflix" }), "dark")[0].swatch).toBe(
      networkToColour({ network: "Netflix" }, "dark"),
    );
    expect(showSubtitle(season({ network: "A Network Nobody Coloured" }), "dark")[0].swatch).toBeUndefined();
  });

  it("wears the genre swatch the ledger row and every genre wedge on the tab wear", () => {
    expect(showSubtitle(season({ genre: "Horror" }), "dark")[1].swatch).toBe(genreToColour("Horror", "dark"));
  });
});

describe("seasonStats & seasonRows", () => {
  const today = YearMonthDay.get(2026, 2, 2);

  it("leads with the season's own episodes, hours, days and status", () => {
    const s = season({
      e: 9,
      minutes: 405,
      startDate: YearMonthDay.get(2026, 1, 5),
      endDate: YearMonthDay.get(2026, 1, 18),
      status: "Ended",
    });

    expect(seasonStats(s, today, "light").map((stat) => [stat.label, stat.value])).toEqual([
      ["Episodes", 9],
      ["Hours", 6],
      ["Days", 14],
      ["Status", "Ended"],
    ]);
  });

  it("omits Hours when the season has no recorded runtime and labels an open season Days In", () => {
    const s = season({ e: 6, minutes: 0, startDate: YearMonthDay.get(2026, 1, 20), endDate: undefined });

    expect(seasonStats(s, today, "light").map((stat) => stat.label)).toEqual(["Episodes", "Days In", "Status"]);
  });

  it("names the season and its subtitle on the season ledger while leaving show totals to the series scope", () => {
    const single = season({ s: 1, subtitle: "Water", showSeasons: 1 });
    const multi = showSeasons({ name: "Severance" }, { e: 9, minutes: 405 }, { e: 10, minutes: 500 });

    expect(seasonRows(single, "light").find((r) => r.label === "Season")?.value).toBe("S1 · Water");
    expect(seasonRows(multi[1], "light").some((r) => r.label === "Show")).toBe(false);
    expect(showSeriesStats(multi, "light").map((stat) => [stat.label, stat.value])).toEqual([
      ["Seasons", 2],
      ["Episodes", 19],
      ["Hours", 15],
      ["Status", multi[1].status],
    ]);
  });

  it("collapses series artwork when all seasons share one poster and marks distinctArt when custom art differs", () => {
    const shared = showSeasons({ name: "Severance", artwork: "sev.jpg" }, { s: 1 }, { s: 2 });
    const anthology = showSeasons(
      { name: "Fargo", artwork: "fargo.jpg" },
      { s: 1, artwork: "fargo-s1.jpg" },
      { s: 2, artwork: "fargo-s2.jpg" },
    );

    const sharedSeries = showSeriesDescriptor(shared, today);
    const anthologySeries = showSeriesDescriptor(anthology, today);

    expect(sharedSeries.distinctArt).toBe(false);
    expect(sharedSeries.artwork).toBe("sev.jpg");
    expect(anthologySeries.distinctArt).toBe(true);
    expect(seasonEntryDescriptor(anthology[0], today).badge).toBe("S1");
  });

  it("includes the Episode row when the season carries a runtime and drops it when absent", () => {
    expect(seasonRows(season({ episodeLength: 45 }), "light").find((r) => r.label === "Episode")?.value).toBe("45 min");
    expect(
      seasonRows(season({ episodeLength: undefined, minutes: 0 }), "light").some((r) => r.label === "Episode"),
    ).toBe(false);
  });
});

describe("asWork", () => {
  it("steps a season's custom poster back to the show's poster when the show has one", () => {
    const custom = season({ artwork: "s2.jpg", showArtwork: "show.jpg" });
    const shared = season({ artwork: "show.jpg", showArtwork: "show.jpg" });
    const seasonOnly = season({ artwork: "s1.jpg", showArtwork: "" });

    expect(asWork(custom).artwork).toBe("show.jpg");
    expect(asWork(shared)).toBe(shared);
    expect(asWork(seasonOnly)).toBe(seasonOnly);
  });

  it("falls back to an earlier season's poster on showSeriesDescriptor when showArtwork and the latest season are blank", () => {
    const partial = showSeasons(
      { showArtwork: "", artwork: "" },
      { s: 1, artwork: "s1.jpg", endDate: YearMonthDay.get(2022, 6, 1) },
      { s: 2, artwork: "", endDate: YearMonthDay.get(2023, 6, 1) },
    );
    const descriptor = showSeriesDescriptor(partial, YearMonthDay.get(2026, 1, 1));

    expect(descriptor.artwork).toBe("s1.jpg");
    expect(formatSeasonPill(descriptor.entries)).toBe("S1–S2");
  });
});

describe("SHOW_UNIT folding", () => {
  const seasons = () =>
    showSeasons(
      { name: "Andor", artwork: "andor.jpg" },
      { s: 1, startDate: YearMonthDay.get(2022, 9, 21), endDate: YearMonthDay.get(2022, 11, 23) },
      { s: 2, startDate: YearMonthDay.get(2022, 12, 1), endDate: YearMonthDay.get(2022, 12, 20) },
      {
        s: 3,
        startDate: YearMonthDay.get(2022, 12, 21),
        endDate: YearMonthDay.get(2022, 12, 28),
        artwork: "andor-s3.jpg",
      },
    );

  it("folds seasons of the same show sharing one poster, keeping custom-artwork seasons separate", () => {
    const wall = finishedItems(seasons(), "When");
    const runs = cardRuns(bucketGroups(wall, "When"), SHOW_UNIT.of);

    expect(runs).toHaveLength(1);
    // S3 has custom artwork so it stands alone; S2 and S1 share "andor.jpg" and fold into one card.
    expect(runs[0].items.map((card) => card.members.map((s) => s.s))).toEqual([[3], [2, 1]]);
    expect(foldLabel(SHOW_UNIT, runs[0].items[1].item)).toBe("Andor");
  });

  it("defaults to folded Shows opening at the series scope", () => {
    expect(SHOW_UNIT.defaultFolded).toBe(true);
    expect(SHOW_UNIT.labels).toEqual(["Seasons", "Shows"]);
    expect(SHOW_UNIT.scope).toBe("series");
  });

  it("dates each season on its own, shelving an open season under In progress", () => {
    const two = showSeasons(
      { name: "Andor", artwork: "andor.jpg" },
      { s: 1, startDate: YearMonthDay.get(2022, 9, 21), endDate: YearMonthDay.get(2022, 11, 23) },
      { s: 2, startDate: YearMonthDay.get(2025, 4, 22), endDate: undefined },
    );

    const wall = finishedItems(two, "When");
    expect(bucketGroups(wall, "When").map((run) => run.label)).toEqual([IN_PROGRESS, "2022"]);
    expect(new Set(two.map(seasonKey)).size).toBe(2);
  });
});
