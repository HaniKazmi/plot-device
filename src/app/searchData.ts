import { rankHits, type Hit, type Searchable } from "../common/searchData";
import { categoryTally, FRANCHISE_KEY, groupHolds, selectedPredicates, type PageSchema } from "../common/filterSchema";
import { franchiseIndex } from "../common/franchiseIndex";
import type { YearMonthDay } from "../common/date";
import { byDate } from "../common/finishedData";
import { MEDIA, mediumToLabel, type Medium } from "../utils/types";
import { eachMedium, moduleOf, omniWork } from "./media";
import { countByMedium, type OmniItem } from "../common/medium";
import type { PageAction } from "../common/filterReducer";
import { omniHours, type Library } from "./library";
import { galleryStripOrder, galleryWorks, workOf, type ShelfItem } from "./galleryData";
import { PAGE_MODULES, type PageRows } from "./pageState";
import "../utils/arrayUtils";
import "../utils/mapUtils";

/**
 * A franchise as the palette can find it: the raw column value, which is the key every index
 * holds it under, with how much of each medium it holds and the years it spans.
 */
export interface FranchiseSearchEntry extends Searchable {
  kind: "franchise";
  key: string;
  franchise: string;
  /**
   * How the works divide between the media: the breakdown of `works` and not of `size`, so the
   * dots beside a series and the cut at the end of its row are one figure said two ways.
   */
  counts: Partial<Record<Medium, number>>;
  span: [first: number, last: number];
  /**
   * How many works the view lists, which is what its own reading is worded by.
   *
   * Not `size`, which counts the union's entries — a season each, as the strip's caption does and
   * as the ranker breaks ties on. A reading says what pressing it shows, and the view collapses a
   * show to one card, so a franchise of three seasons and a film states three and not four.
   */
  works: number;
  /** Representative union item used to mount the franchise's Unified Card. */
  item: OmniItem;
}

/**
 * A work as the palette can find it — a game, a whole show, a film, a book — with the item that
 * stands for it and a line of facts the hit is told by.
 */
export interface ItemSearchEntry extends Searchable {
  kind: "item";
  key: string;
  medium: Medium;
  /** The union's own item, so a hit opens the card its home tab would; a show's latest season. */
  item: OmniItem;
  facts: string;
  year: number;
}

/**
 * One value of one filter category, as the box can find it: a genre, a network, a platform, an
 * author, a director, a format, a certificate tier.
 *
 * The vocabulary is each tab's own schema, so the box cannot offer a narrowing that tab's own
 * control surface does not draw. Franchise is one of these too, but built from the franchise index
 * rather than scanned out of the column (`franchiseAttribute`), the column being mostly works
 * naming themselves.
 *
 * `values` is what the hit stands for on a tab, which is the value itself everywhere but certificate:
 * the two boards write one tier as `15` and as `16`, so a hit on the tier has to set whichever of
 * them that tab's own rows carry.
 */
export interface AttributeEntry extends Searchable {
  kind: "attribute";
  key: string;
  /** The schema field a hit sets, the same string that tab's own category is keyed on. */
  category: string;
  /** What the category is called, for the line of facts under the hit's name. */
  label: string;
  /** The value as the hit states it: a certificate band, or the cell as written. */
  value: string;
  /**
   * The level this entry stands for, where it stands for one — the `FilterGroup`'s own label, so a
   * company entry says it is a company rather than leaving a reader to infer it from a `label`
   * differing from its category's. It is what the swatch is looked up through, and what the sweep
   * holding a group of one to its value tests.
   */
  level?: string;
  /**
   * How many of each tab's own rows hold the value, by tab id, in the order the tabs are walked.
   *
   * By tab and not by medium, because a page is what a narrowing acts on and the composing tab is
   * a page with filters like any other, holding the union across all four libraries.
   */
  counts: Record<string, number>;
  values: Record<string, string[]>;
}

/**
 * An attribute on one particular tab, which is what a hit actually is: "Shows · Comedy" names a
 * page and a narrowing of it together.
 *
 * A clone per tab rather than a tab carried beside the hit, so a reading knows the whole of what
 * pressing it does. The clone is made after ranking, whose fold cache is keyed on the entries the
 * ranker was handed.
 */
export interface PlacedAttribute extends AttributeEntry {
  /** The tab the hit acts on, which is what `counts` and `values` are then read at. */
  tab: string;
}

/**
 * One value the box found, with every reading of it: the layer it opens, the page it narrows, and
 * each tab it can be carried to.
 *
 * One entry rather than one per reading, because the readings differ only in what pressing them
 * does — the name, the mark and the counts are the same value said again. Stated once with its
 * readings beneath it, a genre recorded in four libraries is a line and a strip of about 105px,
 * where six rows under three headers are 444 on a list area of 500 and a phone's 416.
 *
 * `franchise` is the series behind the value where there is one: what its layer reading opens, and
 * where the years beside its name come from. An attribute has neither, and opens a shelf over
 * every library recording it instead.
 */
export interface ValueSearchEntry {
  kind: "value";
  key: string;
  attribute: AttributeEntry;
  franchise?: FranchiseSearchEntry;
  /** The tab being read first, as `attributePlacements` orders them. */
  placements: PlacedAttribute[];
}

/**
 * A category as something a reader can name: "genre", "gameplay", "director".
 *
 * The values themselves are already in the index, so this holds none of them — what it is for is
 * to be *found*, and pressing it holds the box to its category rather than opening anything.
 * `name` is the category's own label, which is the whole of what it matches on, and `size` is how
 * many values it holds, which is what a tie between two named categories falls to.
 */
export interface CategorySearchEntry extends Searchable {
  key: string;
  /** The schema field its values are held on, which is what scoping the box names. */
  category: string;
}

export type SearchEntry = ItemSearchEntry | ValueSearchEntry;

export interface SearchIndex {
  franchises: FranchiseSearchEntry[];
  franchiseByName: Map<string, FranchiseSearchEntry>;
  items: ItemSearchEntry[];
  itemsByMedium: Record<Medium, ItemSearchEntry[]>;
  attributes: AttributeEntry[];
  /** The categories those attributes belong to, as things a query can name. */
  categories: CategorySearchEntry[];
  /**
   * Per tab, how many of that tab's own rows each franchise its own picker offers holds.
   *
   * Keyed by that tab's own picker set, so a chip is drawn exactly where the page it lands on
   * offers the value, and the filter it sets is one that page can clear.
   */
  franchiseRows: Record<string, Map<string, number>>;
}

/**
 * The palette's index over the union. Built once per library rather than per keystroke, since the
 * second-rank text is read off four different records and a keystroke should cost a scan of
 * strings already assembled.
 *
 * A franchise's size is its entries — a season each, as the strip's caption counts — and a work's
 * its hours, so among hits of one rank the one the reader spent longest with stands first. A show
 * is one work however many seasons it ran, through the rule the gallery collapses shelves by, and
 * its latest season is the item its hit opens: the show's card is about the show, with that
 * season as the one its strip rings.
 */
const franchiseRowsByTab = (pages: PageRows): Record<string, Map<string, number>> => {
  const byTab: Record<string, Map<string, number>> = {};
  for (const [tab, page] of Object.entries(PAGE_MODULES)) {
    const rows = page.rows(pages);
    const category = categoryOf(page.filters, FRANCHISE_KEY);
    if (!rows || !category) continue;
    // Through the picker, so a rule added to the franchise category reaches the counts as well as
    // the chips.
    const { values, counts } = categoryTally(category, rows);
    byTab[tab] = new Map(values.map((franchise) => [franchise, counts.get(franchise) ?? 0]));
  }
  return byTab;
};

/**
 * The last index built, against the two arrays it was built from.
 *
 * The surface holding it is re-rendered by its own field, by `useDeferredValue`'s second pass and
 * by every press on the page's filter store, so the call site is reached several times per
 * keystroke — where what it walks is the whole union five times over and cannot change between
 * them. One slot, because one library is indexed at a time: `items` and the visible library turn
 * over together when a sheet lands, and the entry they replace is one nothing can ask for again.
 */
let lastIndex: { items: OmniItem[]; library: Library; index: SearchIndex } | undefined;

export const buildSearchIndex = (items: OmniItem[], library: Library): SearchIndex => {
  if (lastIndex && lastIndex.items === items && lastIndex.library === library) return lastIndex.index;

  const index = indexOver(items, library);
  lastIndex = { items, library, index };
  return index;
};

const indexOver = (items: OmniItem[], library: Library): SearchIndex => {
  // The two halves every page's rows come out of, which is all the per-tab walks below need: the
  // four visible slices, and the union the composing tab filters.
  const pages: PageRows = { visible: library, items };
  const franchises = [...franchiseIndex(items, (item) => item.franchise).entries()].map(
    ([franchise, members]): FranchiseSearchEntry => {
      const years = members.map((member) => member.year);
      // One member per work, which is what the view lists: the total and the breakdown come off
      // that one map, so a series cannot state four works and three media adding to five.
      const byWork = new Map<unknown, OmniItem>();
      for (const member of members) byWork.setIfAbsent(workOf(member), member);
      return {
        kind: "franchise",
        key: `franchise:${franchise}`,
        name: franchise,
        franchise,
        secondary: [],
        size: members.length,
        counts: countByMedium([...byWork.values()]),
        span: [Math.min(...years), Math.max(...years)],
        works: byWork.size,
        item: omniWork(representative(members)),
      };
    },
  );

  const works = new Map<unknown, OmniItem[]>();
  for (const item of items) works.setIfAbsent(workOf(item), []).push(item);

  const workEntries = [...works.values()].map((members): ItemSearchEntry => {
    // A hit names the work, so it wears the work's picture rather than its latest season's.
    const item = omniWork(representative(members));
    return {
      kind: "item",
      key: `item:${item.key}`,
      medium: item.medium,
      name: item.name,
      secondary: secondaryText(members),
      size: members.sum("hours"),
      item,
      facts: factsOf(item, members),
      year: Math.max(...members.map((member) => member.year)),
    };
  });

  const attributes = buildAttributeIndex(pages);
  const franchiseByName = new Map(franchises.map((entry) => [entry.franchise, entry]));
  const itemsByMedium: Record<Medium, ItemSearchEntry[]> = { game: [], show: [], movie: [], book: [] };
  for (const entry of workEntries) itemsByMedium[entry.medium].push(entry);

  return {
    franchises,
    franchiseByName,
    items: workEntries,
    itemsByMedium,
    attributes,
    categories: buildCategoryIndex(attributes, franchises),
    franchiseRows: franchiseRowsByTab(pages),
  };
};

/**
 * A franchise as a narrowing: the same value every tab's own `franchiseCategory` offers, in the
 * shape `attributePlacements` and `attributeAction` already read.
 *
 * Derived from a ranked franchise rather than scanned out of the column, so a franchise carries
 * all three readings a genre does — the view over the whole series, this page narrowed to it, and
 * another page narrowed to it — without the column's self-naming rows reaching any of them. Each
 * medium's own value is the franchise itself, that column holding one notation.
 *
 * Its counts are `franchiseRows`, each tab's own rows, and a tab absent from that map contributes
 * nothing, which is what keeps a hit off a page whose picker does not offer the value — with none
 * of them offering it the entry has no counts at all, `attributePlacements` yields nothing, and the
 * franchise keeps its view and no narrowings.
 */
const franchiseAttribute = (entry: FranchiseSearchEntry, rows: SearchIndex["franchiseRows"]): AttributeEntry => {
  const counts: Record<string, number> = {};
  const values: Record<string, string[]> = {};
  for (const tab of Object.keys(PAGE_MODULES)) {
    const held = rows[tab]?.get(entry.franchise);
    if (held === undefined) continue;
    counts[tab] = held;
    values[tab] = [entry.franchise];
  }

  return {
    kind: "attribute",
    key: `attribute:${FRANCHISE_KEY}:${entry.franchise}`,
    category: FRANCHISE_KEY,
    label: FRANCHISE_KEY,
    value: entry.franchise,
    name: entry.franchise,
    secondary: [],
    size: entry.size,
    counts,
    values,
  };
};

/**
 * What the box can find, with a count per tab: one entry per category value, plus one per
 * toggle that names a set worth opening, over each tab's own schema and its own rows.
 *
 * Walked by tab and not by medium, because a narrowing acts on a page and the composing tab is a
 * page with filters like any other — walked by medium it could only ever be narrowed from the tab
 * the reader was already standing on, which is a box that says something different on every tab.
 *
 * Built beside the work index and with it, since both are a pass over the libraries and a
 * keystroke should cost a scan of strings already assembled. A blank cell is skipped — a category
 * a page answers `""` to is a hit nobody could name — and so is every category a tab's own
 * control surface would not draw, since the box offers exactly the narrowings the page holds.
 *
 * An entry is keyed on the category's own key and the value, so two tabs recording the same thing
 * under the same word — "Anime" under `style`, which Games, Shows and Movies all record and the
 * Omnibus carries through — fold into one entry a single shelf opens and every one of those tabs
 * can be narrowed to.
 */
export const buildAttributeIndex = (pages: PageRows): AttributeEntry[] => {
  const found = new Map<string, AttributeEntry>();

  const record = (
    key: string,
    fields: Pick<AttributeEntry, "category" | "label" | "value" | "level">,
    tab: string,
    cell: string,
  ) => {
    const entry = found.setIfAbsent(key, {
      kind: "attribute" as const,
      key,
      ...fields,
      name: fields.value,
      secondary: [],
      size: 0,
      counts: {},
      values: {},
    });
    entry.counts[tab] = (entry.counts[tab] ?? 0) + 1;
    const held: string[] = entry.values[tab] ?? [];
    if (!held.includes(cell)) held.push(cell);
    entry.values[tab] = held;
  };

  for (const [tab, page] of Object.entries(PAGE_MODULES)) {
    const rows = page.rows(pages);
    if (!rows) continue;
    for (const category of page.filters.categories) {
      // The values that category calls worth finding: all of them unless it says otherwise, which
      // franchise does with none.
      const found = category.found;
      if (found?.length === 0) continue;
      for (const item of rows) {
        const cell = category.valueOf(item);
        if (!cell) continue;
        const value = category.foundAs?.(cell) ?? cell;
        if (found && !found.includes(value)) continue;
        record(
          `attribute:${category.key}:${value}`,
          { category: category.key, label: category.label, value },
          tab,
          cell,
        );
        // The level above the values, where the category has one, so "Nintendo" is a hit setting
        // the seven platforms under it — the same narrowing its own parent chip makes, since both
        // readers write the category's own flat list. Keyed under the level's name and not the
        // value's, a group being free to share a name with one of its children.
        const level = category.group;
        if (level) {
          const group = level.of(value);
          record(
            `attribute:${category.key}:${level.label}:${group}`,
            { category: category.key, label: level.label, value: group, level: level.label },
            tab,
            cell,
          );
        }
      }
    }
  }

  // What the layer opens is the four libraries' own rows, which is exactly what `attributeItems`
  // gathers — so the composing tab's count, which reads those same works again in the union's
  // unit, is a figure a chip states and never part of the size the shelf is worded by. Derived
  // from the counts rather than accumulated beside them, one total being one total.
  for (const entry of found.values())
    entry.size = Object.entries(entry.counts)
      .filter(([tab]) => PAGE_MODULES[tab]?.medium)
      .map(([, count]) => count)
      .sum();

  // A group of one is its value, through the rule the control surface draws its runs by: PC, iOS
  // and Xbox each hold a single platform, and an entry for one is the same rows under a second
  // name, ranked beside the first and filtering to exactly what it filters to.
  return [...found.values()].filter((entry) => !entry.level || groupHolds(Object.values(entry.values).flat()));
};

/** One category of a tab's schema by the field it names, the key erased as every reader holds it. */
const categoryOf = (schema: PageSchema, key: string) =>
  schema.categories.find((candidate) => (candidate.key as string) === key);

/**
 * Whether an entry is one of its category's values rather than the level above them.
 *
 * A company stands for a set of platforms and is not one, so it is neither counted as a value nor
 * listed as one — asked separately in the two places, a category could state 15 over 17 rows.
 */
const isValue = (entry: AttributeEntry) => !entry.level;

/**
 * The categories the index holds values for, as entries a query can name.
 *
 * Derived from the attribute index rather than walked out of the schemas a second time, so what a
 * category says it holds and what scoping it lists are one array: a count arrived at separately is
 * a count that can disagree with the rows under it.
 *
 * A level is skipped. A company stands for a set of the category's values rather than being one of
 * them, so counting it would state 17 platforms over the 15 the scope lists — the first thing a
 * reader notices. Franchise is added from its own index, its values being deliberately absent from
 * the attribute one (`found: []`).
 *
 * A category of one findable value is that value, through the rule the filter chips group by: a
 * category whose rows hold a single word — a vocabulary guest mode or a young library has left one
 * value of — would otherwise stand as a category row and a value row that are the same narrowing
 * twice.
 */
const buildCategoryIndex = (
  attributes: AttributeEntry[],
  franchises: FranchiseSearchEntry[],
): CategorySearchEntry[] => {
  const held = new Map<string, { label: string; values: string[] }>();
  for (const entry of attributes.filter(isValue)) {
    held.setIfAbsent(entry.category, { label: entry.label, values: [] }).values.push(entry.value);
  }
  if (franchises.length > 0) {
    held.set(FRANCHISE_KEY, { label: FRANCHISE_KEY, values: franchises.map((entry) => entry.franchise) });
  }

  return [...held]
    .filter(([, category]) => groupHolds(category.values))
    .map(([key, category]) => ({
      key: `category:${key}`,
      category: key,
      name: category.label,
      secondary: [],
      size: category.values.length,
    }));
};

/**
 * The values one category holds, as the box lists them once a reader has named it.
 *
 * Franchise reads its own index and every other category the attribute one, less the levels —
 * exactly the set `buildCategoryIndex` counted, so the header's figure and the rows beneath it
 * cannot come apart.
 */
const scopeValues = (index: SearchIndex, category: string): (AttributeEntry | FranchiseSearchEntry)[] =>
  category === FRANCHISE_KEY
    ? index.franchises
    : index.attributes.filter(isValue).filter((entry) => entry.category === category);

/**
 * Every tab an attribute hit narrows, in one fixed order whichever tab the reader is standing on.
 *
 * The tab in hand is one of them and not a reading of its own: a strip whose chips move about as
 * the reader changes tabs is one they have to re-read each time, where five chips in one order are
 * five places, one of which happens to be here. Which of them that is, is a comparison the press
 * makes and nothing the strip says.
 *
 * The counts are the placements: a tab gains a key on the first row found holding the value, so a
 * page whose schema has the category but whose rows hold none of it is absent — that press being
 * one that empties the page it was made on. The order is the order the index walked the tabs.
 */
export const attributePlacements = (entry: AttributeEntry): PlacedAttribute[] =>
  Object.keys(entry.counts).map((tab): PlacedAttribute => ({ ...entry, tab }));

/**
 * What a hit sets on its own tab: the values it stands for there, added to whatever that tab
 * already holds.
 *
 * Added rather than replacing, because a reader narrowing to two genres in a row means both — the
 * same thing a second chip pressed in This page means. The cells are the ones that tab's own rows
 * carry, which the index recorded in the same pass that counted them — a certificate tier setting
 * whichever of `15` and `16` this page is written in. `values` is keyed on a plain string, so the
 * type promises a list for a tab this entry was never placed on; the value itself is what a caller
 * naming its own tab falls back to, rather than a press that throws inside its own handler.
 */
export const attributeAction = (entry: PlacedAttribute, held: readonly string[]): PageAction => {
  const values = entry.values[entry.tab] ?? [entry.value];
  return {
    type: "updateFilter",
    filter: entry.category,
    value: [...held, ...values.filter((value) => !held.includes(value))],
  };
};

/**
 * The rows an attribute holds, across the four libraries, in the union's own unit.
 *
 * Filtered on each medium's own records and then mapped to `OmniItem`, rather than over the union:
 * each filter category reads the record its *tab* holds (including medium-specific fields such as
 * platform or developer that the union does not carry), and narrowing through the tab's own
 * predicate guarantees the shelf holds exactly what the narrowing beside it leaves on the page.
 *
 * Held to the cells the entry *sets* on that medium, through the very predicate that tab's own
 * picker would filter by, so the shelf and the narrowing beside it cannot answer with different
 * rows. Read the other way — the cell put back through the category's own fold and compared to its
 * name — an entry whose name is no cell shelves nothing: a company stands for its platforms and
 * matches none of them.
 */
const attributeItems = (library: Library, entry: AttributeEntry): OmniItem[] =>
  eachMedium((medium, module) => {
    const category = module.filters.categories.find((candidate) => (candidate.key as string) === entry.category);
    const values = entry.values[module.tab.id];
    if (!category || !values) return [];
    // A recorded medium always pushed a cell, so the list is never the empty selection that
    // `selectedPredicates` answers with no predicate at all.
    const [matches] = selectedPredicates(values, category.valueOf);
    return module.toOmniItems(library[medium].filter(matches));
  }).flat();

/**
 * The member that stands for a work: the highest-numbered entry where the work spans a numbered
 * run (a show's latest season), otherwise the first row.
 */
const representative = (members: OmniItem[]): OmniItem =>
  members.reduce((best, item) => ((item.seriesNumber ?? -Infinity) > (best.seriesNumber ?? -Infinity) ? item : best));

/**
 * What a hit can be found by besides its name, asked of each member's module: the people, places
 * and season subtitles a reader remembers a work by when the title escapes them. Blank cells and
 * duplicates across a show's seasons are dropped.
 */
const secondaryText = (members: OmniItem[]): string[] => [
  ...new Set(members.flatMap((member) => moduleOf(member).secondaryText(member.source)).filter(Boolean)),
];

/**
 * The line a hit is told by: the facts its hover card leads with, in each medium's own words.
 * Hours over every row of the work, so a show's are its seasons' together.
 */
const factsOf = (item: OmniItem, members: OmniItem[]): string => moduleOf(item).facts(item.source, omniHours(members));

/** One group of the palette's answer: the franchises, or one medium's works. */
export interface SearchGroup {
  key: string;
  label: string;
  medium?: Medium;
  hits: Hit<SearchEntry>[];
  total: number;
}

/** How many hits a group shows before the rest are stated as a count. */
const HITS_PER_GROUP = 5;

/**
 * How many values draw their readings without being asked.
 *
 * One value or two is the common case and arrives open, so a finger never pays a tap for nothing.
 * Past that only the value the reader is on draws its strip: four values' worth of chips is most
 * of the list before a single work is reached, and a query vague enough to match that many is one
 * the reader is still scanning. At `Infinity` every value draws its strip always, which is the
 * layout without this rule at all.
 */
export const OPEN_STRIP_LIMIT = 2;

/**
 * How many of a scoped category's values are drawn.
 *
 * Every vocabulary a reader can scan is whole inside it, and the cut bites only on the six past
 * sixty — the split `FilterCategory.searchable` is measured against, counted there rather than a
 * second time here. Those six are the ones the scope's own argument says you type into rather than
 * scroll, and 218 rows is that phone book drawn out rather than described: about eleven elements
 * apiece, which is a render the reader waits through to reach a list nobody reads to the end of.
 *
 * The header states the cut through `cut`, as every other group does, so what is held back says so
 * in the app's own sentence and the field beneath it is the way to the rest.
 */
export const SCOPE_ROWS = 50;

/**
 * One ranked value with its readings worked out, keeping the rank the merge is ordered on and the
 * run of the name the query matched — which indexes the value either way, `franchiseAttribute`
 * naming its entry after the franchise the ranker matched.
 */
const valueHit = (index: SearchIndex, hit: Hit<AttributeEntry | FranchiseSearchEntry>): Hit<ValueSearchEntry> => {
  // A franchise is lifted to the narrowing shape here rather than by each caller: three groups are
  // built over these two indexes, and a rule stated once per group is a rule three ways to get
  // wrong. It is also what the callers' own comments claim — that a value reached one way and the
  // same value reached another are one thing on screen — which only construction can promise.
  const franchise = hit.entry.kind === "franchise" ? hit.entry : undefined;
  const attribute = franchise ? franchiseAttribute(franchise, index.franchiseRows) : (hit.entry as AttributeEntry);
  return {
    rank: hit.rank,
    matched: hit.matched,
    entry: {
      kind: "value",
      key: `value:${attribute.key}`,
      attribute,
      franchise,
      placements: attributePlacements(attribute),
    },
  };
};

/**
 * The palette's answer to a query: the values it matched, then the works themselves. A group with
 * nothing to say is left out.
 *
 * The values lead because a value answers with more than itself — the whole library holding it,
 * the page narrowed to it, the tab it lives on — where a work is one card. They are one group and
 * not one per reading: a genre and the four tabs recording it are one thing said five ways, so the
 * box states the value once and hangs the readings under it.
 *
 * Franchises and attributes are ranked apart, since they are two indexes, and merged into one list
 * rather than concatenated: a genre matching a query exactly is a better answer than a series
 * matching it at a word start, and the reverse holds as readily. Each is ranked over its whole
 * index and the merge cut afterwards — cutting each half first would state a total it had stopped
 * counting at, and would drop attributes the group had room for on a query franchises answered
 * better. Franchises lead the merge and the sort is stable, so a franchise takes a tie: its view
 * says more about a value than a shelf of works does.
 */
export const searchUnion = (index: SearchIndex, query: string, limit = HITS_PER_GROUP): SearchGroup[] => {
  const attributes = rankHits(index.attributes, query, limit);
  const franchises = rankHits(index.franchises, query, limit);

  // Merged rather than concatenated, then cut, and only the survivors have their readings worked
  // out: a hit in the merged top N has fewer than N ahead of it and so fewer than N from its own
  // half, which is what lets each half be cut at the same figure first. The totals are still the
  // whole indexes', `rankHits` counting what it matched before its own cut, so the merged group
  // states what it is showing five of rather than a figure it stopped counting at.
  const ranked = [...franchises.hits, ...attributes.hits]
    .toSorted((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity))
    .slice(0, limit);
  const values = ranked.map((hit) => valueHit(index, hit));

  const groups: SearchGroup[] = [
    {
      key: "values",
      label: "Genres, tags and series",
      hits: values,
      total: franchises.total + attributes.total,
    },
    ...MEDIA.map((medium) => ({
      key: medium,
      label: mediumToLabel(medium),
      medium,
      ...rankHits(index.itemsByMedium[medium], query, limit),
    })),
  ];
  return groups.filter((group) => group.total > 0);
};

/**
 * A set of the union's rows collapsed the way the gallery shelves them — per `(work, artwork)`,
 * folding shared-poster seasons while keeping unique season posters distinct — newest first.
 */
const worksOf = (items: OmniItem[], today: YearMonthDay): ShelfItem[] =>
  galleryStripOrder(galleryWorks(items, "franchise", today), "recent");

/**
 * The entry for a value named elsewhere in the app — a genre on a card's ledger, a publisher on a
 * Top list — so pressing it opens the layer the box opens for the same value typed.
 *
 * Matched on the value as the entry states it, and failing that on any cell a tab records for it:
 * a certificate is stated as its band, where a card names the cell its own sheet holds. A level —
 * a company standing for its platforms — is never the answer, a name on a card being one value.
 */
export const findAttribute = (index: SearchIndex, category: string, value: string): AttributeEntry | undefined => {
  let byCell: AttributeEntry | undefined;
  for (const entry of index.attributes) {
    if (entry.category !== category || !isValue(entry)) continue;
    if (entry.value === value) return entry;
    byCell = byCell ?? (Object.values(entry.values).some((cells) => cells.includes(value)) ? entry : undefined);
  }
  return byCell;
};

/** The franchise entry for a franchise named elsewhere in the app (`openValue`). */
export const findFranchise = (index: SearchIndex, franchise: string): FranchiseSearchEntry | undefined =>
  index.franchiseByName.get(franchise);

/** The works an attribute holds, for the shelf its own row opens over every library recording it. */
export const attributeWorks = (library: Library, entry: AttributeEntry, today: YearMonthDay): ShelfItem[] =>
  worksOf(attributeItems(library, entry), today);

/**
 * The franchises met most recently, for the palette before anything is typed: ordered by the latest
 * close date (or `today` while an entry is open) across each franchise's items.
 */
export const recentFranchises = (items: OmniItem[], today: YearMonthDay, limit: number): string[] => {
  const byFranchise = new Map<string, { met: YearMonthDay; works: Set<unknown> }>();
  for (const item of items) {
    if (!item.franchise) continue;
    const met = item.closeDate ?? today;
    const entry = byFranchise.get(item.franchise);
    if (!entry) {
      byFranchise.set(item.franchise, { met, works: new Set([workOf(item)]) });
    } else {
      if (byDate(met, entry.met) > 0) entry.met = met;
      entry.works.add(workOf(item));
    }
  }
  return [...byFranchise.entries()]
    .toSorted(([, a], [, b]) => byDate(b.met, a.met) || b.works.size - a.works.size)
    .slice(0, limit)
    .map(([name]) => name);
};

/**
 * One category's values, which is what Find lists once the reader has named it.
 *
 * Ranked where something is typed and biggest first where nothing is: `rankHits` answers an empty
 * phrase with nothing at all, and a scope opened on a blank field is a browse rather than a query.
 * Cut at `SCOPE_ROWS` either way, which is far above `HITS_PER_GROUP`: this is a vocabulary the
 * reader asked to see rather than a ranked answer with more behind it, and every vocabulary short
 * enough to scan comes back whole.
 *
 * The rows are the value rows a query already answers with, through `valueHit`, so a genre reached
 * by scoping Genre and the same genre reached by typing its name are one thing on screen.
 */
export const searchScope = (index: SearchIndex, category: string, query: string): SearchGroup[] => {
  const held = index.categories.find((entry) => entry.category === category);
  if (!held) return [];

  const values = scopeValues(index, category);
  const ranked = query.trim() ? rankHits(values, query, SCOPE_ROWS) : undefined;
  const hits =
    ranked?.hits ??
    values
      .toSorted((a, b) => b.size - a.size)
      .slice(0, SCOPE_ROWS)
      .map((entry) => ({ entry }));

  // `total` is what was matched rather than what the vocabulary holds, as every other group's is:
  // the header reads `cut(shown, total)`, so a scope of 218 narrowed to one director saying
  // "1 of 218" claims 217 answers are held back that no scrolling produces. With nothing typed the
  // two are the same figure. A group with nothing in it goes, on the rule `searchUnion` ends with —
  // a header stating "0" above the line saying nothing was found is the box answering twice.
  return hits.length === 0
    ? []
    : [
        {
          key: "scope",
          label: held.name,
          total: ranked?.total ?? values.length,
          hits: hits.map((hit) => valueHit(index, hit)),
        },
      ];
};

/**
 * Those franchises as the values they are, which is what the box offers before a letter is typed.
 *
 * The same shape a typed query answers with: a franchise offered here and the same franchise found
 * by name are one thing, and drawn two ways they read as two — a row that opens the view in one
 * place and a value with three readings in the other. Nothing is ranked, these being shown because
 * they are worth offering rather than because they answered, so the hits carry no rank and no
 * matched run.
 *
 * A franchise the index no longer holds — one hidden by guest mode since — is dropped rather than
 * shown as a blank, and with none left there is no group: a list of groups rather than one, so the
 * box draws what it offers and what a query answers with through one mapping.
 */
export const recentValues = (index: SearchIndex, items: OmniItem[], today: YearMonthDay): SearchGroup[] => {
  const lately = recentFranchises(items, today, HITS_PER_GROUP)
    .map((franchise) => index.franchiseByName.get(franchise))
    .filter((entry) => entry !== undefined);

  if (lately.length === 0) return [];
  return [
    {
      key: "lately",
      label: "Franchises met lately",
      total: lately.length,
      hits: lately.map((entry) => valueHit(index, { entry })),
    },
  ];
};
