import type { Distinct } from "../utils/types";

export type YearNumber = Distinct<number, "Year">;

export abstract class PlainDate {
  static from(string: string) {
    if (string.length === 10) {
      return YearMonthDay.get(
        parseInt(string.slice(0, 4), 10),
        parseInt(string.slice(5, 7), 10),
        parseInt(string.slice(8, 10), 10),
      );
    } else if (string.length === 4) {
      return Year.get(parseInt(string, 10));
    } else {
      throw new Error(`Unkown Date Format: ${string}`);
    }
  }

  abstract readonly iso: string;

  lte(date: PlainDate) {
    return this.iso <= date.iso;
  }

  abstract increment(): this;

  iterateToDate(endDate: PlainDate): this[] {
    const array: this[] = [];
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    for (let date = this; date.lte(endDate); date = date.increment()) {
      array.push(date);
    }

    return array;
  }

  toString(): string {
    return this.iso;
  }

  toJSON(): string {
    return this.iso;
  }

  valueOf(): string {
    return this.iso;
  }
}

export class Year extends PlainDate {
  static #cache = new Map<number, Year>();

  static get(year: number) {
    let val = this.#cache.get(year);
    if (!val) {
      val = new Year(year as YearNumber);
      this.#cache.set(year, val);
    }
    return val;
  }

  readonly iso: string;

  private constructor(public readonly year: YearNumber) {
    super();
    this.iso = year.toString();
  }

  increment() {
    return Year.get(this.year + 1) as this;
  }

  yearString(): string {
    return this.iso;
  }

  toYear() {
    return this;
  }
}

export class YearMonth extends PlainDate {
  static #cache = new Map<number, YearMonth>();

  static get(year: number, month: number) {
    const key = year * 100 + month;
    let val = this.#cache.get(key);
    if (!val) {
      val = new YearMonth(year as YearNumber, month);
      this.#cache.set(key, val);
    }
    return val;
  }

  readonly iso: string;

  private constructor(
    public readonly year: YearNumber,
    public readonly month: number,
  ) {
    super();
    this.iso = `${year}-${padZero(month)}`;
  }

  increment() {
    const [newYear, newMonth] = nextMonth(this.year, this.month);
    return YearMonth.get(newYear, newMonth) as this;
  }

  yearMonthString(): string {
    return this.iso;
  }

  monthString(): string {
    return monthStringsArray[this.month - 1];
  }

  override toJSON(): never {
    throw new Error("Not Implemented");
  }

  startOfMonth() {
    return YearMonthDay.get(this.year, this.month, 1);
  }
}

/** Days elapsed in a non-leap year before the first day of each 1-indexed month. */
const CUMULATIVE_MONTH_DAYS = [0, 0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];

const toDayNumber = (year: number, month: number, day: number) =>
  year * 365 +
  Math.floor((year - 1) / 4) +
  1 +
  CUMULATIVE_MONTH_DAYS[month] +
  (month > 2 && year % 4 === 0 ? 1 : 0) +
  (day - 1);

export class YearMonthDay extends PlainDate {
  static #cache = new Map<number, YearMonthDay>();

  static get(year: number, month: number, day: number) {
    const key = year * 10_000 + month * 100 + day;
    let val = this.#cache.get(key);
    if (!val) {
      val = new YearMonthDay(year as YearNumber, month, day);
      this.#cache.set(key, val);
    }
    return val;
  }

  static currentDate() {
    const date = new Date();
    return YearMonthDay.get(date.getFullYear(), date.getMonth() + 1, date.getDate());
  }

  readonly iso: string;
  readonly dayNumber: number;
  readonly #yearMonthIso: string;
  readonly #yearIso: string;

  private constructor(
    public readonly year: YearNumber,
    public readonly month: number,
    public readonly day: number,
  ) {
    super();
    this.#yearIso = year.toString();
    this.#yearMonthIso = `${this.#yearIso}-${padZero(month)}`;
    this.iso = `${this.#yearMonthIso}-${padZero(day)}`;
    this.dayNumber = toDayNumber(year, month, day);
  }

  yearMonthString() {
    return this.#yearMonthIso;
  }

  toYear() {
    return Year.get(this.year);
  }

  /**
   * The days from this date up to and including `end`, both counted. Throws on an inverted pair,
   * which is a sheet cell worth stopping for rather than a negative figure to draw.
   */
  daysTo(end: YearMonthDay): number {
    if (this.dayNumber > end.dayNumber) {
      throw new Error("Invalid comparison");
    }

    return end.dayNumber - this.dayNumber + 1;
  }

  toYearMonth() {
    return YearMonth.get(this.year, this.month);
  }

  yearString() {
    return this.#yearIso;
  }

  addMonth() {
    const [newYear, newMonth] = nextMonth(this.year, this.month);
    return YearMonthDay.get(newYear, newMonth, this.day);
  }

  increment() {
    if (this.day < monthToDays(this.month, this.year)) {
      return YearMonthDay.get(this.year, this.month, this.day + 1) as this;
    }

    const [newYear, newMonth] = nextMonth(this.year, this.month);
    return YearMonthDay.get(newYear, newMonth, 1) as this;
  }

  startOfMonth() {
    return YearMonthDay.get(this.year, this.month, 1);
  }
}

const padZero = (num: number) => num.toString().padStart(2, "0");

const monthToDaysArray = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const monthStringsArray = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const monthToDays = (month: number, year: number) => {
  if (month === 2 && year % 4 === 0) {
    return 29;
  }

  return monthToDaysArray[month - 1];
};

const nextMonth = (year: YearNumber, month: number): [YearNumber, number] =>
  month === 12 ? [(year + 1) as YearNumber, 1] : [year, month + 1];

/**
 * A range the way a reader says one — "6 Sep – 20 Oct 2023", with the year given once when both
 * ends share it.
 *
 * `PlainDate.toString` is the machine form: it sorts, round-trips through storage and never
 * argues about a locale. This is the other job, and keeping the two apart is what stops either
 * being bent towards the other.
 */
export const formatDateRange = (start: YearMonthDay, end?: YearMonthDay) => {
  if (!end) return `${describeDate(start)} – present`;
  if (start === end) return describeDate(start);

  const sameYear = start.year === end.year;
  return `${describeDate(start, !sameYear)} – ${describeDate(end)}`;
};

/**
 * One date the way a reader says one — "6 Sep 2023". The single-ended half of `formatDateRange`,
 * for a line that already says which end of something it is quoting.
 */
export const formatDate = (date: YearMonthDay) => describeDate(date);

/**
 * A year as a scale labels one — "’24".
 *
 * Every axis and chip rail narrow enough to have a year set its width uses this form, so the one
 * spelling lives here: a right single quotation mark rather than an ASCII apostrophe, which a text
 * renderer draws as a straight tick, and two padded digits so a pre-2010 year is still two columns
 * wide and a column of them lines up.
 */
export const shortYear = (year: number) => `’${(year % 100).toString().padStart(2, "0")}`;

const describeDate = (date: YearMonthDay, withYear = true) =>
  `${date.day} ${date.toYearMonth().monthString()}${withYear ? ` ${date.year}` : ""}`;

export const CURRENT_PLAINDATE = YearMonthDay.currentDate();

export const CURRENT_YEAR = CURRENT_PLAINDATE.year;

/**
 * The days from `start` up to and including `today`, or nothing where `start` is after it.
 *
 * `daysTo` throws rather than answering backwards, and a start typed ahead of today is a sheet
 * cell rather than a crash: the honest figure is no day count at all. One home for that rule,
 * since every domain with something in progress counts the days it has been so far.
 */
export const daysSince = (start: YearMonthDay, today: YearMonthDay): number | undefined =>
  start.lte(today) ? start.daysTo(today) : undefined;

/**
 * The latest of the dates the items answer, for a list holding at least one.
 *
 * Reduced rather than `Math.max`ed: `PlainDate.valueOf` answers a string, so the numeric form
 * would take the maximum of a list of `NaN`.
 */
export const latestOf = <T>(items: readonly T[], dateOf: (item: T) => YearMonthDay): YearMonthDay =>
  items.reduce((latest, item) => (dateOf(item) > latest ? dateOf(item) : latest), dateOf(items[0]));
