import { monthStringsArray, YearMonthDay, type YearNumber } from "../common/date";
import type { OmniItem } from "../common/medium";
import type { YearScope } from "../common/scope";
import { moduleOf } from "../app/media";
import { omniTitle } from "./adapter";

/** One calendar month and day, independent of year. */
export interface CalendarDay {
  month: number;
  day: number;
}

/** How a work met a past anniversary: finished on the day, started on it, or running through it. */
export type OnThisDayKind = "finished" | "started" | "active";

/** Whether the strip shows exact starts/finishes alone, or includes works in progress on that day. */
export type OnThisDayMode = "moments" | "everything";

/**
 * One work matched for a calendar day, appearing at most once.
 *
 * A moment carries the single year it landed in (`startYear === endYear`). A work running across
 * the same calendar date in several prior years carries the span of matching years so one open or
 * multi-year work cannot repeat across the strip.
 */
export interface OnThisDayEntry {
  item: OmniItem;
  kind: OnThisDayKind;
  startYear: YearNumber;
  endYear: YearNumber;
}

export interface OnThisDayResult {
  moments: OnThisDayEntry[];
  everything: OnThisDayEntry[];
}

const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const LEAP_REFERENCE_YEAR = 2024;

const isLeapYear = (year: number): boolean => year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);

const daysInMonth = (month: number, year: number): number =>
  month === 2 && isLeapYear(year) ? 29 : MONTH_DAYS[month - 1];

export const calendarDayOf = (date: YearMonthDay): CalendarDay => ({
  month: date.month,
  day: date.day,
});

export const sameCalendarDay = (a: CalendarDay, b: CalendarDay): boolean => a.month === b.month && a.day === b.day;

/** A calendar day as a reader says one — "4 Dec". */
export const formatCalendarDay = ({ month, day }: CalendarDay): string => `${day} ${monthStringsArray[month - 1]}`;

/**
 * Steps a calendar day backward or forward by one day, wrapping across New Year using `referenceYear`
 * to decide whether February has 29 days (so stepping back from 1 Mar lands on actual yesterday).
 */
export const stepCalendarDay = (current: CalendarDay, delta: -1 | 1, referenceYear: number): CalendarDay => {
  if (delta === 1) {
    if (current.day < daysInMonth(current.month, referenceYear)) {
      return { month: current.month, day: current.day + 1 };
    }
    return current.month === 12 ? { month: 1, day: 1 } : { month: current.month + 1, day: 1 };
  }

  if (current.day > 1) {
    return { month: current.month, day: current.day - 1 };
  }
  const prevMonth = current.month === 1 ? 12 : current.month - 1;
  return { month: prevMonth, day: daysInMonth(prevMonth, referenceYear) };
};

const matchesCalendarDay = (date: YearMonthDay, target: CalendarDay): boolean =>
  date.month === target.month && date.day === target.day;

const yearAllowed = (year: number, todayYear: number, scope?: YearScope): boolean => {
  if (year >= todayYear) return false;
  if (!scope) return true;
  return scope.yearType === "matching" ? year === scope.yearTo : year <= scope.yearTo;
};

/**
 * Matches one item against a calendar day across prior years (`< today.year`), respecting `scope`
 * when provided so open spans cannot claim years outside the page's active year scope.
 *
 * Priority is `finished > started > active`, guaranteeing at most one entry per item: a single-day
 * film or book counts once as `finished`, and a work started on an anniversary and finished on a
 * later one carries its finish.
 */
const matchItem = (
  item: OmniItem,
  target: CalendarDay,
  today: YearMonthDay,
  scope?: YearScope,
): OnThisDayEntry | undefined => {
  const { start, end } = moduleOf(item).span(item.source, today);

  if (
    item.closeDate &&
    yearAllowed(item.closeDate.year, today.year, scope) &&
    matchesCalendarDay(item.closeDate, target)
  ) {
    return { item, kind: "finished", startYear: item.closeDate.year, endYear: item.closeDate.year };
  }

  if (yearAllowed(start.year, today.year, scope) && matchesCalendarDay(start, target)) {
    return { item, kind: "started", startYear: start.year, endYear: start.year };
  }

  const ceiling = Math.min(end.year, today.year - 1, scope ? scope.yearTo : today.year - 1);
  const floor = scope?.yearType === "matching" ? Math.max(start.year, scope.yearTo) : start.year;
  if (floor > ceiling) return undefined;

  const afterStart = target.month > start.month || (target.month === start.month && target.day > start.day);
  const beforeEnd = target.month < end.month || (target.month === end.month && target.day < end.day);
  let firstYear = Math.max(floor, afterStart ? start.year : start.year + 1);
  let lastYear = Math.min(ceiling, beforeEnd ? end.year : end.year - 1);

  if (target.month === 2 && target.day === 29) {
    while (firstYear <= lastYear && !isLeapYear(firstYear)) firstYear++;
    while (lastYear >= firstYear && !isLeapYear(lastYear)) lastYear--;
  }

  if (firstYear > lastYear) return undefined;
  return { item, kind: "active", startYear: firstYear as YearNumber, endYear: lastYear as YearNumber };
};

const KIND_ORDER: Record<OnThisDayKind, number> = {
  finished: 0,
  started: 1,
  active: 2,
};

/**
 * Moments first (newest year first, Finished before Started), then works in progress (newest
 * matching year first). Ties break by hours descending, then key so the order is deterministic.
 */
const compareEntries = (a: OnThisDayEntry, b: OnThisDayEntry): number => {
  const aActive = a.kind === "active" ? 1 : 0;
  const bActive = b.kind === "active" ? 1 : 0;
  if (aActive !== bActive) return aActive - bActive;
  if (a.endYear !== b.endYear) return b.endYear - a.endYear;
  if (a.kind !== b.kind) return KIND_ORDER[a.kind] - KIND_ORDER[b.kind];
  if (a.startYear !== b.startYear) return b.startYear - a.startYear;
  if (a.item.hours !== b.item.hours) return b.item.hours - a.item.hours;
  return a.item.key.localeCompare(b.item.key);
};

/**
 * Everything in `items` that happened on `target` in prior years (`< today.year`), split into
 * exact moments (`finished` / `started`) and the full list including works in progress that day.
 */
export const onThisDay = (
  items: readonly OmniItem[],
  target: CalendarDay,
  today: YearMonthDay,
  scope?: YearScope,
): OnThisDayResult => {
  const everything: OnThisDayEntry[] = [];

  for (const item of items) {
    const entry = matchItem(item, target, today, scope);
    if (entry) everything.push(entry);
  }

  everything.sort(compareEntries);
  const moments = everything.filter((entry) => entry.kind !== "active");

  return { moments, everything };
};

/** Whether any item in `items` matches `target` in prior years, short-circuiting on the first hit. */
export const hasOnThisDay = (
  items: readonly OmniItem[],
  target: CalendarDay,
  today: YearMonthDay,
  scope?: YearScope,
): boolean => {
  for (let i = 0; i < items.length; i++) {
    if (matchItem(items[i], target, today, scope) !== undefined) return true;
  }
  return false;
};

/**
 * Reference year for `stepCalendarDay`: includes `29 Feb` whenever `today.year` is a leap year or
 * any prior-year entry in `items` matches `29 Feb`, so historical leap-day moments remain reachable
 * in non-leap years while stepping back from `1 Mar` still lands on `28 Feb` otherwise.
 */
export const stepperYear = (items: readonly OmniItem[], today: YearMonthDay, scope?: YearScope): number =>
  isLeapYear(today.year) || hasOnThisDay(items, { month: 2, day: 29 }, today, scope) ? LEAP_REFERENCE_YEAR : today.year;

const VERB: Record<OnThisDayKind, string> = {
  finished: "Finished",
  started: "Started",
  active: "In progress",
};

/**
 * The strip under a thumbnail: the matching year (or year range) and verb over the item's title,
 * matching `omniLabels`'s bottom-up hierarchy.
 */
export const onThisDayLabels = (entry: OnThisDayEntry): string[][] => {
  const year = entry.startYear === entry.endYear ? String(entry.endYear) : `${entry.startYear}–${entry.endYear}`;
  return [[`${year} · ${VERB[entry.kind]}`], [omniTitle(entry.item)]];
};
