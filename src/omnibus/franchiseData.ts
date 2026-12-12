import type { YearMonthDay } from "../common/date";
import { franchiseIndex } from "../common/franchiseIndex";
import { spansMedia, type CreditRole, type OmniItem } from "../common/medium";
import type { TopGroup } from "../common/statsData";
import { byStart, franchiseSummaryRows, franchiseYears, startOf } from "../app/cardHierarchyData";
import { galleryStripOrder, galleryValue, workOf, worksIn, type ShelfItem } from "../app/galleryData";
import { measureOf } from "../app/library";
import { moduleOf, omniArtwork } from "../app/media";
import type { Measure } from "../app/types";
import { mediumToLabel, MEDIA, type Medium } from "../utils/types";
import { lineOf } from "./timelineData";
import "../utils/arrayUtils";
import "../utils/mapUtils";
import { topFranchises } from "./topFranchisesData";

export { franchiseYears };

/** Every row of the union one franchise column names. */
export const franchiseItems = (items: OmniItem[], franchise: string): OmniItem[] =>
  items.filter((item) => item.franchise === franchise);

/**
 * Where a franchise stands among every franchise in the library by hours — a standalone work being
 * a franchise of one — the same population the Omnibus's own franchise figure counts. Read off the
 * Top franchises wall's own order under Hours, so the card in ninth place opens a page saying ninth.
 */
export const franchiseRank = (items: OmniItem[], franchise: string): { rank: number; of: number } => {
  const ranked = topFranchises(items, "Hours");
  return { rank: ranked.findIndex((card) => card.franchise === franchise) + 1, of: ranked.length };
};

/**
 * How many franchises the union holds, a standalone work's own name included — the Omnibus's own
 * franchise figure, and the population `franchiseRank` ranks within — and how many of them were met
 * in more than one medium, the one figure about franchises no single tab can state.
 */
export const franchiseTally = (items: readonly OmniItem[]): { franchises: number; acrossMedia: number } => {
  const index = franchiseIndex(items, (item) => item.franchise);
  return {
    franchises: index.size,
    acrossMedia: [...index.values()].filter(spansMedia).length,
  };
};

/** One line of the dossier. */
export interface DossierRow {
  label: string;
  value: string;
}

/**
 * The facts about a franchise no section below states: where it began and where it stands, its
 * biggest series, its best-rated entry and its longest game — and, for a field the whole franchise
 * shares, that one word, where a ranked card would be a single full bar.
 */
export const dossierRows = (items: OmniItem[], lines: FranchiseShelf[], today: YearMonthDay): DossierRow[] => {
  const biggest = lines.toSorted((a, b) => b.items.length - a.items.length)[0];
  const rows: DossierRow[] = franchiseSummaryRows(
    items,
    biggest && { name: biggest.name, label: String(biggest.items.length) },
    today,
  );

  const media = new Set(items.map((item) => item.medium));
  if (media.size === 1) rows.push({ label: "Media", value: `${mediumToLabel([...media][0])} only` });
  for (const top of STATED_TOPS) {
    const [only, ...others] = topNames(items, top);
    if (only === undefined || others.length) continue;
    // Said of every item where every item answers, and otherwise naming the media that carry no
    // such field — a book has no style — since "All Realistic" over a franchise with books in it
    // claims something of the books the sheet never recorded.
    const silent = [...new Set(items.filter((item) => !topValues(item, top).some(Boolean)).map((item) => item.medium))];
    const aside = silent.length ? `, ${silent.map(mediumToLabel).join(" and ")} aside` : "";
    rows.push({ label: TOP_LABELS[top], value: `All ${only}${aside}` });
  }
  return rows;
};

/** What a ranked card on this page can be pointed at. */
export const FRANCHISE_TOPS = ["genre", "where", "style", "decade"] as const;
export type FranchiseTop = (typeof FRANCHISE_TOPS)[number];

const TOP_LABELS: Record<FranchiseTop, string> = { genre: "Genre", where: "Where", style: "Style", decade: "Decade" };

/**
 * The fields the dossier states in a line where the whole franchise answers one value. Not the
 * decade: First and Latest already date the franchise to the day.
 */
const STATED_TOPS: readonly FranchiseTop[] = ["genre", "where", "style"];

/**
 * The values an item carries under a ranked card. A genre counts every genre an item carries, not
 * only its first: a franchise's first genre is nearly always one word — every Star Wars entry is
 * Sci-Fi — and the variety is in the rest.
 */
const topValues = (item: OmniItem, top: FranchiseTop): string[] => {
  switch (top) {
    case "genre":
      return [item.genre, ...item.otherGenres];
    case "where":
      return [item.venue];
    case "style":
      return item.style ? [item.style] : [];
    case "decade":
      return [galleryValue(item, "decade")];
  }
};

/** Every value a ranked card on a field would rank, blanks dropped. */
const topNames = (items: readonly OmniItem[], top: FranchiseTop) =>
  new Set(items.flatMap((item) => topValues(item, top)).filter(Boolean));

/**
 * The fields worth a ranked card: those holding two values or more. A card of one value is a single
 * full bar, and the dossier states that value in a line instead (`dossierRows`, over the same
 * `topNames`), so for any field the card and the line cannot both stand or both be absent.
 */
export const rankedTops = (items: readonly OmniItem[]): FranchiseTop[] =>
  FRANCHISE_TOPS.filter((top) => topNames(items, top).size > 1);

/**
 * A ranked card's groups, measured in the page's own measure and largest first. Each group's `top`
 * is its own name, which is all the card needs to colour it.
 */
export const franchiseTop = (items: OmniItem[], top: FranchiseTop, measure: Measure): TopGroup<string>[] => {
  const groups = new Map<string, OmniItem[]>();
  for (const item of items)
    for (const value of topValues(item, top)) if (value) groups.setIfAbsent(value, []).push(item);
  return [...groups.entries()]
    .map(([name, members]) => ({ name, count: measureOf(members, measure), top: name }))
    .filter((group) => group.count > 0)
    .toSorted((a, b) => b.count - a.count);
};

/** One shelf of the franchise's library: a series, a medium or a year. */
export interface FranchiseShelf {
  key: string;
  name: string;
  /** The medium a shelf belongs to, where it belongs to one — every series does, a year does not. */
  medium?: Medium;
  /** True when this shelf represents a multi-entry series (clickable to open its series card). */
  isSeries?: boolean;
  items: ShelfItem[];
}

/** How the library is shelved. */
export const SHELVINGS = ["series", "medium", "year"] as const;
export type Shelving = (typeof SHELVINGS)[number];

/**
 * The franchise's entries as shelf items, carrying each entry's latest activity date (`metDate`) so
 * a show's seasons form a series shelf just as a book series or film series does.
 */
const libraryEntries = (items: OmniItem[], today: YearMonthDay): ShelfItem[] =>
  items.map((item): ShelfItem => ({ ...item, metDate: item.closeDate ?? today }));

/**
 * Grouping key for folding entries of the same work that share the exact same poster (e.g. seasons
 * of one show wearing the show's poster) on Medium and Year shelves, while keeping custom-artwork
 * seasons and remakes with distinct work ids separate.
 */
export const posterGroup = (item: OmniItem): string | undefined => {
  if (!moduleOf(item).workScope) return undefined;
  const work = workOf(item);
  const art = omniArtwork(item);
  return typeof work === "string" && art ? `${item.medium}\0${work}\0${art}` : undefined;
};

/**
 * Poster keys (`posterGroup`) worn by two or more distinct entries of a multi-entry work (such as
 * seasons sharing a show's poster). Used on unfolded franchise shelves so shared-poster seasons
 * carry an `S#` disambiguation badge while seasons with unique custom posters stay clean.
 */
export const sharedWorkPosters = (items: readonly OmniItem[]): ReadonlySet<string> => {
  const counts = new Map<string, number>();
  for (const item of items) {
    if (!moduleOf(item).workScope) continue;
    const key = posterGroup(item);
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return new Set([...counts.entries()].filter(([, count]) => count > 1).map(([key]) => key));
};

/**
 * Every series of two or more works among a set already in the order they were begun (`byStart`),
 * in the order the reader met them, each in its own order — its numbers first, its unnumbered
 * entries by when they were met. A series stays inside its own medium (`lineOf`), so the Witcher
 * games and the Witcher books are two lines however both are named.
 */
const linesOf = (works: ShelfItem[]): FranchiseShelf[] => {
  const lines = new Map<string, ShelfItem[]>();
  for (const work of works) {
    const line = lineOf(work);
    if (line) lines.setIfAbsent(line, []).push(work);
  }
  // The works were read oldest first, so each line's first work is the one it was met at, and a
  // stable sort on the number leaves an unnumbered work where it was met.
  return [...lines.entries()]
    .filter(([, members]) => members.length > 1)
    .map(([key, members]) => ({
      key,
      name: members[0].series,
      medium: members[0].medium,
      isSeries: true,
      items: members.toSorted((a, b) => (a.seriesNumber ?? Infinity) - (b.seriesNumber ?? Infinity)),
    }));
};

/** Every series of two or more works in a franchise, in the order the reader met them. */
export const franchiseLines = (items: OmniItem[], today: YearMonthDay): FranchiseShelf[] =>
  linesOf(byStart(libraryEntries(items, today), today));

/** The franchise's library cut into shelves, each shelf's entries in the order they were met. */
export const franchiseShelves = (items: OmniItem[], shelving: Shelving, today: YearMonthDay): FranchiseShelf[] => {
  const works = byStart(libraryEntries(items, today), today);
  switch (shelving) {
    case "series": {
      const lines = linesOf(works);
      const lined = new Set(lines.flatMap((line) => line.items.map((item) => item.key)));
      const rest = works.filter((work) => !lined.has(work.key));
      return rest.length ? [...lines, { key: "standalone", name: "Standalone", items: rest }] : lines;
    }
    case "medium":
      return MEDIA.map((medium) => ({
        key: medium,
        name: mediumToLabel(medium),
        medium,
        items: works.filter((work) => work.medium === medium),
      })).filter((shelf) => shelf.items.length > 0);
    case "year": {
      const years = new Map<number, ShelfItem[]>();
      for (const work of works) years.setIfAbsent(startOf(work, today).year, []).push(work);
      return [...years.entries()]
        .toSorted(([a], [b]) => b - a)
        .map(([year, members]) => ({ key: String(year), name: String(year), items: members }));
    }
  }
};

/** A shelf's works newest first, the gallery's own recent order, for the library's order picker. */
export const newestFirst = (items: ShelfItem[]) => galleryStripOrder(items, "recent");

/** The words a credit column is headed with, by the role it lists. */
export const CREDIT_ROLES: readonly { role: CreditRole; verb: string; medium: Medium; noun: [string, string] }[] = [
  { role: "author", verb: "Written", medium: "book", noun: ["author", "authors"] },
  { role: "director", verb: "Directed", medium: "movie", noun: ["director", "directors"] },
  { role: "developer", verb: "Developed", medium: "game", noun: ["studio", "studios"] },
  { role: "publisher", verb: "Published", medium: "game", noun: ["publisher", "publishers"] },
  { role: "network", verb: "Aired on", medium: "show", noun: ["network", "networks"] },
];

/** One person or studio in a credit column. */
export interface Maker {
  name: string;
  /** This franchise's rows they made. */
  items: OmniItem[];
  works: number;
  hours: number;
  /** What else in the library carries the same credit, by franchise, biggest first. */
  elsewhere: { franchise: string; works: number }[];
  /** Every row of the library carrying the credit, this franchise's included, for the layer. */
  everything: OmniItem[];
}

const creditKey = (role: CreditRole, name: string) => `${role}\u0000${name}`;

/** Every row of the library by each credit it carries, built in one pass so a column looks a name up. */
export const creditIndex = (library: readonly OmniItem[]): Map<string, OmniItem[]> => {
  const index = new Map<string, OmniItem[]>();
  for (const item of library)
    for (const credit of item.credits) index.setIfAbsent(creditKey(credit.role, credit.name), []).push(item);
  return index;
};

/** Everyone credited in one role across a franchise, the most prolific first. */
export const creditColumn = (items: OmniItem[], index: Map<string, OmniItem[]>, role: CreditRole): Maker[] => {
  const byName = new Map<string, OmniItem[]>();
  for (const item of items)
    for (const credit of item.credits) if (credit.role === role) byName.setIfAbsent(credit.name, []).push(item);

  return [...byName.entries()]
    .map(([name, own]) => {
      const everything = index.get(creditKey(role, name)) ?? own;
      const others = new Map<string, OmniItem[]>();
      for (const item of everything)
        if (item.franchise !== own[0].franchise) others.setIfAbsent(item.franchise, []).push(item);
      return {
        name,
        items: own,
        works: worksIn(own),
        hours: own.sum("hours"),
        elsewhere: [...others.entries()]
          .map(([franchise, rows]) => ({ franchise, works: worksIn(rows) }))
          .toSorted((a, b) => b.works - a.works),
        everything,
      };
    })
    .toSorted((a, b) => b.works - a.works || b.hours - a.hours || a.name.localeCompare(b.name));
};

/**
 * Whether every game in a franchise was published by the studio that made it, in which case a
 * publisher reading of the games says nothing the developer reading has not.
 */
export const selfPublished = (items: OmniItem[]): boolean =>
  items
    .filter((item) => item.medium === "game")
    .every((item) => {
      const named = (role: CreditRole) => item.credits.find((credit) => credit.role === role)?.name;
      return named("developer") === named("publisher");
    });
