import { afterEach, describe, expect, it, vi } from "vitest";
import { YearMonthDay } from "../../src/common/date";
import { jsonConverter, showDataConfig } from "../../src/show/converter";
import { seasonRow, showRow } from "../fixtures/showRows";

afterEach(() => vi.restoreAllMocks());

describe("flattening the sheet into seasons", () => {
  it("opens a show on a non-empty Title cell and stamps its fields onto each season after it", () => {
    const seasons = jsonConverter([
      showRow({ Title: "Severance" }),
      seasonRow({ Season: "1", Episodes: "9" }),
      seasonRow({ Season: "2", Episodes: "10", "Start Date": "2025-01-17", "End Date": "2025-03-21" }),
    ]);

    expect(seasons.map((s) => s.name)).toEqual(["Severance", "Severance"]);
    expect(seasons.map((s) => s.s)).toEqual([1, 2]);
  });

  it("starts a new show at the next non-empty Title cell", () => {
    const seasons = jsonConverter([
      showRow({ Title: "Severance" }),
      seasonRow(),
      showRow({ Title: "Andor" }),
      seasonRow({ "Start Date": "2022-09-21", "End Date": "2022-11-23" }),
    ]);

    expect(seasons.map((s) => s.name)).toEqual(["Severance", "Andor"]);
  });

  it("assigns distinct showIds when two show headers share the same Title, keeping remakes separate", () => {
    const seasons = jsonConverter([
      showRow({ Title: "Avatar: The Last Airbender", Style: "Stylised", Network: "Nickelodeon" }),
      seasonRow({ Season: "1", "Start Date": "2020-05-01", "End Date": "2020-05-10" }),
      showRow({ Title: "Avatar: The Last Airbender", Style: "Realistic", Network: "Netflix" }),
      seasonRow({ Season: "1", "Start Date": "2024-02-22", "End Date": "2024-03-01" }),
    ]);

    expect(seasons.map((s) => s.name)).toEqual(["Avatar: The Last Airbender", "Avatar: The Last Airbender"]);
    expect(seasons.map((s) => s.showId)).toEqual(["Avatar: The Last Airbender", "Avatar: The Last Airbender#2"]);
  });

  it("carries the show-level columns through as the sheet holds them", () => {
    const [season] = jsonConverter([showRow(), seasonRow()]);

    expect(season.style).toBe("Realistic");
    expect(season.genre).toBe("Sci-Fi");
    expect(season.network).toBe("Apple TV+");
    expect(season.certificate).toBe("15");
    expect(season.franchise).toBe("Severance");
    expect(season.artwork).toBe("severance.jpg");
    expect(season.showArtwork).toBe("severance.jpg");
  });

  it("gives a season its own picture where its row carries one, and its show's where it does not", () => {
    const seasons = jsonConverter([
      showRow(),
      seasonRow({ Season: "1", Artwork: " severance-s1.jpg " }),
      seasonRow({ Season: "2", Artwork: "" }),
      // The sheet's last column, so a row with nothing in it usually ends before it.
      seasonRow({ Season: "3", Artwork: undefined }),
    ]);

    expect(seasons.map((s) => s.artwork)).toEqual(["severance-s1.jpg", "severance.jpg", "severance.jpg"]);
    expect(seasons.every((s) => s.showArtwork === "severance.jpg")).toBe(true);
  });

  it("reads a link naming no object as no picture, so a dragged-down formula leaves the show's standing", () => {
    const [season] = jsonConverter([
      showRow({ Artwork: " severance.jpg " }),
      seasonRow({ Artwork: "https://storage.googleapis.com/hanikazmi_plotdevice_show/" }),
    ]);

    expect(season.artwork).toBe("severance.jpg");
    expect(season.showArtwork).toBe("severance.jpg");
  });

  it("rejects a show with no genre, naming the row and the show", () => {
    expect(() => jsonConverter([showRow({ Genre: "" }), seasonRow()])).toThrow(
      'Row 2, "Severance", Genre: no genre recorded',
    );
  });

  it("rejects a season dated to a bare year, which no chart can place", () => {
    expect(() => jsonConverter([showRow(), seasonRow({ "Start Date": "2022" })])).toThrow(
      '"2022" is a bare year, not a full date',
    );
  });

  it("rejects a bare year on the end as readily as on the start", () => {
    expect(() => jsonConverter([showRow(), seasonRow({ "Start Date": "2022-02-18", "End Date": "2022" })])).toThrow(
      '"2022" is a bare year, not a full date',
    );
  });

  it("leaves a season still running alone, where there is no end to agree with", () => {
    expect(() => jsonConverter([showRow(), seasonRow({ "Start Date": "2022-02-18", "End Date": "" })])).not.toThrow();
  });

  it("asks the question only of a row that opens a show, since a season carries no genre", () => {
    expect(() => jsonConverter([showRow(), seasonRow({ Genre: "" })])).not.toThrow();
  });

  it("rejects a style outside the shared three, guest mode depending on it", () => {
    expect(() => jsonConverter([showRow({ Style: "cartoon" }), seasonRow()])).toThrow(
      'Row 2, "Severance", Style: "cartoon" is not a style',
    );
    expect(() => jsonConverter([showRow({ Style: "" }), seasonRow()])).toThrow("is not a style");
  });

  it("reads the style off the show row alone, its season rows leaving the cell blank", () => {
    expect(() => jsonConverter([showRow({ Style: "Stylised" }), seasonRow({ Style: "" })])).not.toThrow();
  });

  it("splits the secondary genres on the comma the sheet separates them with", () => {
    const genres = (value: string) => jsonConverter([showRow({ "Other Genres": value }), seasonRow()])[0].otherGenres;

    expect(genres("Drama, Thriller")).toEqual(["Drama", "Thriller"]);
    expect(genres("Drama,Thriller")).toEqual(["Drama", "Thriller"]);
  });

  it("gives a show with no secondary genres an empty list, not a list holding an empty string", () => {
    expect(jsonConverter([showRow({ "Other Genres": "" }), seasonRow()])[0].otherGenres).toEqual([]);
    expect(jsonConverter([showRow({ "Other Genres": undefined }), seasonRow()])[0].otherGenres).toEqual([]);
  });

  it("rejects a certificate the colour map could not paint, naming the row and the show", () => {
    expect(() => jsonConverter([showRow({ Certificate: "" }), seasonRow()])).toThrow(
      'Row 2, "Severance", Certificate: "" is not a certificate',
    );
    expect(() => jsonConverter([showRow({ Certificate: "PG" }), seasonRow()])).toThrow("not a certificate");
    expect(() => jsonConverter([showRow({ Certificate: "360h  00m" }), seasonRow()])).toThrow("not a certificate");
  });

  it("accepts the bare ages every tab now records", () => {
    const certificate = (value: string) => jsonConverter([showRow({ Certificate: value }), seasonRow()])[0].certificate;

    expect(certificate("3")).toBe("3");
    expect(certificate("15")).toBe("15");
    expect(certificate("18")).toBe("18");
  });
});

describe("rolling show totals onto each season", () => {
  const twoSeasons = () => [
    showRow(),
    seasonRow({
      Season: "1",
      Episodes: "9",
      "Start Date": "2022-02-18",
      "End Date": "2022-04-08",
      "Episode Length (min)": "45",
    }),
    seasonRow({
      Season: "2",
      Episodes: "10",
      "Start Date": "2025-01-17",
      "End Date": "2025-03-21",
      "Episode Length (min)": "50",
    }),
  ];

  it("stamps show season count, episodes and minutes onto every season of the show", () => {
    const [s1, s2] = jsonConverter(twoSeasons());

    expect(s1.showSeasons).toBe(2);
    expect(s1.showEpisodes).toBe(19);
    expect(s1.showMinutes).toBe(9 * 45 + 10 * 50);
    expect(s2.showSeasons).toBe(2);
    expect(s2.showEpisodes).toBe(19);
    expect(s2.showMinutes).toBe(9 * 45 + 10 * 50);
  });

  it("keeps each season's own dates intact, including an open latest season", () => {
    const [s1, s2] = jsonConverter([
      showRow(),
      seasonRow({ Season: "1", "Start Date": "2022-02-18", "End Date": "2022-04-08" }),
      seasonRow({ Season: "2", "Start Date": "2025-01-17", "End Date": "" }),
    ]);

    expect(s1.endDate).toBe(YearMonthDay.get(2022, 4, 8));
    expect(s2.endDate).toBeUndefined();
  });

  it("rejects seasons listed out of sheet order, whose first and last rows date the show backwards", () => {
    expect(() =>
      jsonConverter([
        showRow({ Title: "Severance" }),
        seasonRow({ Season: "2", "Start Date": "2025-01-17", "End Date": "2025-03-21" }),
        seasonRow({ Season: "1", "Start Date": "2022-02-18", "End Date": "2022-04-08" }),
      ]),
    ).toThrow('Show "Severance": starts 2025-01-17 but ends 2022-04-08');
  });
});

describe("season fields", () => {
  it("parses the season number as a float, so half seasons are representable", () => {
    const [season] = jsonConverter([showRow(), seasonRow({ Season: "1.5" })]);

    expect(season.s).toBe(1.5);
  });

  it("records minutes as 0 when the runtime column is blank, not undefined", () => {
    const [season] = jsonConverter([showRow(), seasonRow({ "Episode Length (min)": "" })]);

    expect(season.minutes).toBe(0);
    expect(season.showMinutes).toBe(0);
  });

  it("leaves a blank subtitle undefined, which is what the type has always claimed", () => {
    const [season] = jsonConverter([showRow(), seasonRow({ Subtitle: "" })]);

    expect(season.subtitle).toBeUndefined();
  });

  it("trims a padded subtitle, because the sheet has a few", () => {
    const [season] = jsonConverter([showRow(), seasonRow({ Subtitle: " Despair Arc" })]);

    expect(season.subtitle).toBe("Despair Arc");
  });

  it("keeps a subtitle that is there", () => {
    const [season] = jsonConverter([showRow(), seasonRow({ Subtitle: "Water" })]);

    expect(season.subtitle).toBe("Water");
  });

  it("rejects an unparseable episode cell by row", () => {
    expect(() => jsonConverter([showRow({ Title: "Severance" }), seasonRow({ Season: "1", Episodes: "" })])).toThrow(
      'season 1 of "Severance", Episodes',
    );
  });

  it("counts a season with episodes and no runtime as 0 minutes without complaint", () => {
    const [season] = jsonConverter([
      showRow({ Title: "Ted Lasso" }),
      seasonRow({ Season: "4", Episodes: "6", "Episode Length (min)": "" }),
    ]);

    expect(season.episodeLength).toBeUndefined();
    expect(season.minutes).toBe(0);
  });

  it("reads an unreadable runtime cell as no runtime", () => {
    const [season] = jsonConverter([showRow(), seasonRow({ Episodes: "10", "Episode Length (min)": "TBD" })]);

    expect(season.episodeLength).toBeUndefined();
    expect(season.minutes).toBe(0);
  });
});

describe("last watched, per season", () => {
  it("parses the date off the cell while the season is still running", () => {
    const [season] = jsonConverter([showRow(), seasonRow({ "End Date": "", "Seasons / Last Watched": "2026-08-28" })]);

    expect(season.lastWatchedDate).toBe(YearMonthDay.get(2026, 8, 28));
  });

  it("dates a finished season by its end, over a cell the sheet left on the row", () => {
    const [season] = jsonConverter([
      showRow(),
      seasonRow({ "End Date": "2026-04-08", "Seasons / Last Watched": "2026-03-01" }),
    ]);

    expect(season.lastWatchedDate).toBe(YearMonthDay.get(2026, 4, 8));
    expect(season.lastWatchedDate).not.toBe(YearMonthDay.get(2026, 3, 1));
  });

  it("dates every season for itself, a finished one and the one still running alike", () => {
    const seasons = jsonConverter([
      showRow(),
      seasonRow({ Season: "1", "End Date": "2025-11-02", "Seasons / Last Watched": "" }),
      seasonRow({ Season: "2", "Start Date": "2026-01-05", "End Date": "", "Seasons / Last Watched": "2026-08-28" }),
    ]);

    expect(seasons.map((season) => season.lastWatchedDate)).toEqual([
      YearMonthDay.get(2025, 11, 2),
      YearMonthDay.get(2026, 8, 28),
    ]);
  });

  it("leaves the field undefined on a running season the cell does not mark", () => {
    const [season] = jsonConverter([showRow(), seasonRow({ "End Date": "", "Seasons / Last Watched": "" })]);

    expect(season.lastWatchedDate).toBeUndefined();
  });
});

describe("a show with no seasons", () => {
  it("keeps a season however early it started", () => {
    const seasons = jsonConverter([
      showRow(),
      seasonRow({ Season: "1", "Start Date": "2004-01-01", "End Date": "2004-06-01" }),
      seasonRow({ Season: "2", "Start Date": "2022-02-18", "End Date": "2022-04-08" }),
    ]);

    expect(seasons.map((s) => s.s)).toEqual([1, 2]);
    expect(seasons[0].startDate).toBe(YearMonthDay.get(2004, 1, 1));
  });

  it("throws by name when a show has no season rows at all", () => {
    expect(() => jsonConverter([showRow({ Title: "Lost" })])).toThrow(
      'Show "Lost": has no seasons, so there is nothing to summarise',
    );
  });
});

describe("date ordering assertions", () => {
  it("rejects an inverted date pair by row, naming both dates", () => {
    expect(() =>
      jsonConverter([
        showRow({ Title: "Severance" }),
        seasonRow({ Season: "1", "Start Date": "2022-04-08", "End Date": "2022-02-18" }),
      ]),
    ).toThrow('season 1 of "Severance": starts 2022-04-08 but ends 2022-02-18');
  });

  it("accepts a correctly ordered run", () => {
    expect(() => jsonConverter([showRow(), seasonRow()])).not.toThrow();
  });
});

describe("bad rows", () => {
  it("names the row and column when a season date will not parse", () => {
    expect(() =>
      jsonConverter([showRow({ Title: "Severance" }), seasonRow({ Season: "1", "Start Date": "" })]),
    ).toThrow('Row 3, season 1 of "Severance", Start Date: Unkown Date Format');
  });

  it("says so when a season row appears before any show", () => {
    expect(() => jsonConverter([seasonRow()])).toThrow("no show has been declared above it");
  });
});

describe("the cache config", () => {
  it("keys the cache on the domain and a version, so a shape change can bump it", () => {
    expect(showDataConfig.storageKey).toBe("show-data-cache-v10");
    expect(showDataConfig.converter).toBe(jsonConverter);
  });
});
