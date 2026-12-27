import { YearMonthDay } from "../common/date";
import { createFranchiseContext } from "../common/franchiseContext";
import { earliestYear } from "../common/statsData";
import type { Book } from "./types";

/**
 * Where every book card strip's scale opens: the January of the earliest start in the library.
 * Read from the data rather than fixed because the sheet's earliest read may move earlier as older
 * books are entered.
 */
export const bookEpoch = (data: readonly Book[]) =>
  YearMonthDay.get(
    earliestYear(data, (book) => book.startDate.year),
    1,
    1,
  );

const {
  FranchiseContext,
  buildSiblingIndex: buildBookSiblingIndex,
  useFranchiseItems: useFranchiseBooks,
  useSeriesItems: useSeriesBooks,
  useStripSource: useBookStripSource,
  useEpoch: useBookEpoch,
} = createFranchiseContext<Book>((book) => book.series, bookEpoch);

/** Franchise siblings and epoch for the card strip, provided by the tab that already holds the data. */
export { FranchiseContext, buildBookSiblingIndex, useFranchiseBooks, useSeriesBooks, useBookStripSource, useBookEpoch };
