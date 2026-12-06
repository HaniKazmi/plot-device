import { describe, expect, it } from "vitest";
import { YearMonthDay } from "../../src/common/date";
import {
  bookCredit,
  bookFallbackHierarchy,
  bookSeriesDescriptor,
  bookSubtitle,
  readRange,
} from "../../src/book/cardData";
import { formatToColour, genreToColour } from "../../src/utils/types";
import { book } from "../fixtures/books";

describe("bookSubtitle", () => {
  it("names the format with its band's swatch, the author plainly, and the genre with the ramp's own", () => {
    expect(bookSubtitle(book(), "dark")).toEqual([
      { text: "eBook", swatch: formatToColour("eBook", "dark") },
      { text: "Alastair Reynolds" },
      { text: "Sci-Fi", swatch: genreToColour("Sci-Fi", "dark") },
    ]);
  });
});

describe("bookCredit", () => {
  it("is the subtitle less its format, for the Now card that names a book by its author", () => {
    expect(bookCredit(book(), "dark")).toEqual(bookSubtitle(book(), "dark").slice(1));
  });
});

describe("readRange", () => {
  it("runs from the start to the end, and to the present while the book is open", () => {
    expect(readRange(book())).toBe("15 Mar – 27 Mar 2026");
    expect(readRange(book({ startDate: YearMonthDay.get(2026, 5, 1), endDate: undefined }))).toBe(
      "1 May 2026 – present",
    );
  });
});

describe("bookSeriesDescriptor & bookFallbackHierarchy", () => {
  it("keeps series siblings on cold load when Franchise fell back to each book's title", () => {
    const today = YearMonthDay.get(2026, 6, 1);
    const epoch = YearMonthDay.get(2020, 1, 1);
    const rev1 = book({
      name: "Revelation Space",
      franchise: "Revelation Space",
      series: "Inhibitor Sequence",
      seriesNumber: 1,
      startDate: YearMonthDay.get(2021, 1, 1),
      endDate: YearMonthDay.get(2021, 1, 15),
    });
    const rev2 = book({
      name: "Redemption Ark",
      franchise: "Redemption Ark",
      series: "Inhibitor Sequence",
      seriesNumber: 2,
      startDate: YearMonthDay.get(2021, 2, 1),
      endDate: YearMonthDay.get(2021, 2, 15),
    });

    const series = bookSeriesDescriptor("Inhibitor Sequence", [rev2, rev1], today, epoch);
    expect(series.franchise).toBe("");
    expect(series.rows("light").map((row) => row.label)).not.toContain("Franchise");

    const fallback = bookFallbackHierarchy(rev1, [rev1], [rev1, rev2], today, epoch, () => null);
    expect(fallback.series?.entries.map((entry) => entry.title)).toEqual(["Revelation Space", "Redemption Ark"]);
  });
});
