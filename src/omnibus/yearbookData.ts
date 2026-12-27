import type { YearNumber } from "../common/date";
import type { OmniItem } from "../common/medium";
import { MEDIA, type Medium } from "../utils/types";
import { closedLaterFirst } from "./adapter";

/** One year of the union: everything it counts, and the work each medium is remembered by. */
export interface YearbookYear {
  year: YearNumber;
  items: OmniItem[];
  /** One per medium the year holds, in the page's medium order. */
  headliners: OmniItem[];
}

/**
 * Which of two works a year is remembered by, before the other.
 *
 * The time spent on it, except for a film: a film's hours are its runtime, so the longest film of a
 * year would lead it whatever was thought of it, where its score says which one mattered. A tie
 * goes to the one closed later, the year's end being nearer to how it is remembered; a work still
 * going counts as the latest of all.
 */
const isAhead = (candidate: OmniItem, incumbent: OmniItem, medium: Medium): boolean => {
  const diff =
    medium === "movie" ? (candidate.score ?? -1) - (incumbent.score ?? -1) : candidate.hours - incumbent.hours;
  return diff !== 0 ? diff > 0 : closedLaterFirst(candidate, incumbent) < 0;
};

/**
 * The union a year at a time, newest first: each year's own items, counted on the year they count
 * towards (`OmniItem.year`) as the By year chart counts them, and the one work per medium that
 * stands for it.
 */
export const yearbook = (items: readonly OmniItem[]): YearbookYear[] => {
  const byYear = Map.groupBy(items, (item) => item.year);
  return [...byYear.entries()]
    .toSorted(([a], [b]) => b - a)
    .map(([year, inYear]) => {
      const best: Partial<Record<Medium, OmniItem>> = {};
      for (let i = 0; i < inYear.length; i++) {
        const item = inYear[i];
        const incumbent = best[item.medium];
        if (!incumbent || isAhead(item, incumbent, item.medium)) best[item.medium] = item;
      }
      const headliners: OmniItem[] = [];
      for (const medium of MEDIA) {
        const winner = best[medium];
        if (winner) headliners.push(winner);
      }
      return { year, items: inYear, headliners };
    });
};
