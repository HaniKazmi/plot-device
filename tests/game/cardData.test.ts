import { describe, expect, it } from "vitest";
import { YearMonthDay } from "../../src/common/date";
import { gameFallbackHierarchy, gameKey, gameRows, gameSeriesDescriptor, spanKey } from "../../src/game/cardData";
import { videoGame } from "../fixtures/gameRows";

describe("spanKey", () => {
  it("tells a replay apart from the first playthrough, which name and platform alone do not", () => {
    const first = videoGame({ startDate: YearMonthDay.get(2019, 1, 1) });
    const replay = videoGame({ startDate: YearMonthDay.get(2023, 1, 1) });

    expect(spanKey(first)).not.toBe(spanKey(replay));
    expect(gameKey(first)).toBe(`game-${spanKey(first)}`);
  });
});

describe("gameRows", () => {
  it("states the series just above the franchise, and leaves a standalone without the row", () => {
    const rows = gameRows(
      videoGame({ series: "Final Fantasy", seriesNumber: 7.1, franchise: "Final Fantasy" }),
      "light",
    );
    const labels = rows.map((row) => row.label);

    expect(rows.find((row) => row.label === "Series")?.value).toBe("#7.1 · Final Fantasy");
    expect(labels.indexOf("Series") + 1).toBe(labels.indexOf("Franchise"));
    expect(gameRows(videoGame({ series: "" }), "light").map((row) => row.label)).not.toContain("Series");
  });
});

describe("gameSeriesDescriptor & gameFallbackHierarchy", () => {
  it("resolves a cold-load series and omits Franchise when entries fell back to their own titles", () => {
    const today = YearMonthDay.get(2026, 1, 1);
    const g1 = videoGame({
      name: "Dishonored",
      franchise: "Dishonored",
      series: "Dishonored",
      seriesNumber: 1,
      startDate: YearMonthDay.get(2020, 1, 1),
      endDate: YearMonthDay.get(2020, 1, 10),
    });
    const g2 = videoGame({
      name: "Death of the Outsider",
      franchise: "Death of the Outsider",
      series: "Dishonored",
      seriesNumber: 2,
      startDate: YearMonthDay.get(2020, 2, 1),
      endDate: YearMonthDay.get(2020, 2, 8),
    });

    const series = gameSeriesDescriptor("Dishonored", [g2, g1], today);
    expect(series.franchise).toBe("");
    expect(series.rows("light").map((row) => row.label)).not.toContain("Franchise");

    const fallback = gameFallbackHierarchy(g1, [g1], [g1, g2], today, () => null);
    expect(fallback.series?.entries.map((entry) => entry.title)).toEqual(["Dishonored", "Death of the Outsider"]);
  });
});
