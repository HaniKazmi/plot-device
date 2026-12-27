import { beforeEach, describe, expect, it } from "vitest";
import { PAGE_MODULES } from "../../src/app/pageState";
import { CURRENT_YEAR, type YearNumber } from "../../src/common/date";
import Tabs from "../../src/tabs";
import { activeCount, pageState as gamePageState } from "../../src/game/filters";
import { pageState as showPageState } from "../../src/show/filters";

/**
 * A tab's state outlives the tab: the stores are module-scope, so a reader coming back to a page
 * finds the measure, the scope and the filters they left on it, and a surface standing outside a
 * tab can set a filter on it before it is ever mounted.
 *
 * What that costs is exercised here — every test in this file shares the five stores, as the app
 * does — so each starts from the state the app opens on rather than from whatever ran before it.
 */
const opening = Object.entries(PAGE_MODULES).map(([id, page]) => [id, page.pageState.get()] as const);

beforeEach(() => opening.forEach(([id, state]) => PAGE_MODULES[id].pageState.set(state)));

describe("the page stores", () => {
  it("holds one for every tab", () => {
    const missing = Tabs.map((tab) => tab.id).filter((id) => !PAGE_MODULES[id]?.pageState);

    expect(missing).toEqual([]);
  });

  it("files each domain's own store under that domain's tab", () => {
    expect(PAGE_MODULES.games.pageState).toBe(gamePageState);
    expect(PAGE_MODULES.shows.pageState).toBe(showPageState);
  });

  it("keeps each tab's state to itself", () => {
    PAGE_MODULES.games.pageState.dispatch({ type: "measure", measure: "Hours" });

    expect(PAGE_MODULES.games.pageState.get().measure).toBe("Hours");
    expect(PAGE_MODULES.shows.pageState.get().measure).toBe("Episodes");
    expect(PAGE_MODULES.movies.pageState.get().measure).toBe("Films");
  });

  it("takes a filter for a tab nothing is standing inside", () => {
    PAGE_MODULES.shows.pageState.dispatch({ type: "updateFilter", filter: "network", value: ["Netflix"] });

    expect(showPageState.get().network).toEqual(["Netflix"]);
    expect(showPageState.get().filter).not.toBe(opening.find(([id]) => id === "shows")?.[1].filter);
  });

  it("notifies nobody for a press on the measure already held", () => {
    let notified = 0;
    const stop = PAGE_MODULES.games.pageState.subscribe(() => notified++);

    PAGE_MODULES.games.pageState.dispatch({ type: "measure", measure: "Hours" });
    const held = PAGE_MODULES.games.pageState.get();
    PAGE_MODULES.games.pageState.dispatch({ type: "measure", measure: "Hours" });

    expect(notified).toBe(1);
    expect(PAGE_MODULES.games.pageState.get()).toBe(held);

    stop();
  });

  it("notifies nobody for the scope already held", () => {
    let notified = 0;
    const stop = PAGE_MODULES.games.pageState.subscribe(() => notified++);

    PAGE_MODULES.games.pageState.dispatch({ type: "scope", yearTo: CURRENT_YEAR, yearType: "matching" });
    PAGE_MODULES.games.pageState.dispatch({ type: "scope", yearTo: CURRENT_YEAR, yearType: "matching" });

    expect(notified).toBe(1);

    stop();
  });
});

describe("what the badge counts and Clear clears", () => {
  const lastYear = (CURRENT_YEAR - 1) as YearNumber;

  it("counts a filter and not the scope beside it", () => {
    PAGE_MODULES.games.pageState.dispatch({ type: "scope", yearTo: lastYear, yearType: "matching" });

    expect(activeCount(gamePageState.get())).toBe(0);

    PAGE_MODULES.games.pageState.dispatch({ type: "updateFilter", filter: "endless", value: false });

    expect(activeCount(gamePageState.get())).toBe(1);
  });

  it("clears the filters and leaves the measure and the scope standing", () => {
    PAGE_MODULES.games.pageState.dispatch({ type: "updateFilter", filter: "endless", value: false });
    PAGE_MODULES.games.pageState.dispatch({ type: "updateFilter", filter: "franchise", value: ["Zelda"] });
    PAGE_MODULES.games.pageState.dispatch({ type: "measure", measure: "Hours" });
    PAGE_MODULES.games.pageState.dispatch({ type: "scope", yearTo: lastYear, yearType: "matching" });

    PAGE_MODULES.games.pageState.dispatch({ type: "resetFilters" });
    const cleared = gamePageState.get();

    expect(cleared.endless).toBe(true);
    expect(cleared.franchise).toEqual([]);
    expect(cleared.measure).toBe("Hours");
    expect(cleared.yearTo).toBe(lastYear);
    expect(cleared.yearType).toBe("matching");
    expect(activeCount(cleared)).toBe(0);
  });
});

describe("the series selects", () => {
  it("keys each medium's series apart, so the box never folds two media's series of one name", () => {
    // A series is a line inside one medium: the Harry Potter films and novels are two series. The
    // box folds entries on the category key, so a shared key would make them one entry narrowing
    // both tabs.
    const keys = Object.values(PAGE_MODULES).flatMap((page) =>
      page.filters.categories.filter((category) => category.label.endsWith("series")).map((category) => category.key),
    );

    expect(keys.toSorted()).toEqual(["bookSeries", "filmSeries", "gameSeries"]);
  });
});
