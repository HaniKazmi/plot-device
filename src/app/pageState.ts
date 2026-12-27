import { useSyncExternalStore } from "react";
import { useLocation } from "react-router-dom";
import type { YearNumber } from "../common/date";
import { ALWAYS_TRUE, type PageDispatch, type PageState, type PageStore } from "../common/filterReducer";
import type { PageSchema } from "../common/filterSchema";
import type { PageModule } from "../common/medium";
import { omniPageModule } from "../omnibus/pageModule";
import { atTabRoot, useCurrentTab, type Tab } from "../tabs";
import type { Medium } from "../utils/types";
import { useLibrary, type LibraryValue } from "./library";
import { eachMedium } from "./media";

/**
 * The two halves of the library a page's own rows come out of: each medium's visible slice, and
 * the union across all four.
 */
export type PageRows = Pick<LibraryValue, "visible" | "items">;

/**
 * One tab as a page, plus the one answer the tab itself cannot give: which rows of what the shell
 * fetched are its own. A medium's are its visible slice, the composing tab's are the union — and a
 * `MediumModule` cannot say so, `library` being a shape in this folder and a domain module reaching
 * for it a cycle.
 */
type PageEntry = PageModule & {
  rows(library: PageRows): readonly unknown[] | undefined;
  /** The medium whose tab this is, absent for the composing tab, which is a page and no medium. */
  medium?: Medium;
};

/**
 * Every tab as a page, by tab id.
 *
 * Keyed by tab and not by medium, because the composing tab is a page with filters, a measure and
 * a scope like any other and is no medium at all. Each entry is that tab's own module — created
 * beside the reducer that owns its initial state — so this is a lookup and never a second
 * declaration of what a tab holds, and every surface standing above the tabs reads one shape
 * whichever page it is over.
 */
export const PAGE_MODULES: Record<string, PageEntry> = Object.fromEntries([
  ...eachMedium((medium, module): [string, PageEntry] => [
    module.tab.id,
    { ...module, rows: (library) => library.visible[medium] },
  ]),
  [omniPageModule.tab.id, { ...omniPageModule, rows: (library: PageRows) => library.items }],
]);

/**
 * Every tab's filters cleared at once, for the one change that narrows the library under a held
 * selection: guest mode switched on.
 */
export const resetPageFilters = () => {
  for (const page of Object.values(PAGE_MODULES)) page.pageState.dispatch({ type: "resetFilters" });
};

/**
 * One tab's state and its dispatch, for a surface that holds a tab id rather than a domain.
 *
 * The store is subscribed to directly rather than through its own `useValue`, so the hook call is
 * a plain one the React Compiler can see through rather than a method on a value looked up here.
 */
export const usePageState = (tabId: string): readonly [PageState, PageDispatch] => {
  const store = PAGE_MODULES[tabId].pageState;
  const state = useSyncExternalStore(store.subscribe, store.get, store.get);

  return [state, store.dispatch];
};

/**
 * Everything a surface standing above the tabs needs to draw one tab's own controls: what it can
 * be narrowed by, where that narrowing is held, what it counts in, the word it counts, the rows
 * its lists are built from, and the floor its year picker offers.
 */
export interface PageSurface {
  schema: PageSchema;
  store: PageStore;
  measures: readonly string[];
  noun: string;
  data: readonly unknown[];
  earliestYear: YearNumber;
}

/** How many rows a page's own settings have left it, for the population its control surface states. */
export const pageCount = (surface: PageSurface, state: PageState): number => {
  const filter = state.filter as (item: unknown) => boolean;
  if (filter === ALWAYS_TRUE) return surface.data.length;
  let count = 0;
  for (let i = 0; i < surface.data.length; i++) if (filter(surface.data[i])) count++;
  return count;
};

const pageOfData = (tabId: string, data: readonly unknown[] | undefined): PageSurface | undefined => {
  const page = PAGE_MODULES[tabId];
  if (!page || !data) return undefined;

  return {
    schema: page.filters,
    store: page.pageState,
    measures: page.measures,
    noun: page.noun,
    data,
    earliestYear: page.earliestYear(data),
  };
};

export const pageOf = (tabId: string, library: PageRows): PageSurface | undefined =>
  pageOfData(tabId, PAGE_MODULES[tabId]?.rows(library));

/**
 * The page a surface standing above the tabs is drawn over: which tab it is, what that tab can be
 * narrowed by, the state it is narrowed to, and where to send a change.
 *
 * `page` is `undefined` on a page standing under a tab, and while the tab's own rows are in flight.
 */
export const usePage = (): {
  tab: Tab;
  page: PageSurface | undefined;
  state: PageState;
  dispatch: PageDispatch;
} => {
  const tab = useCurrentTab();
  const library = useLibrary();
  const [state, dispatch] = usePageState(tab.id);
  const root = atTabRoot(useLocation().pathname);
  const data = root ? PAGE_MODULES[tab.id]?.rows(library) : undefined;

  return { tab, page: pageOfData(tab.id, data), state, dispatch };
};
