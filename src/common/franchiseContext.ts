import { createContext, useContext } from "react";
import { franchiseIndex } from "./franchiseIndex";

export interface DomainSiblingIndex<T> {
  byFranchise: Map<string, T[]>;
  bySeries?: Map<string, T[]>;
}

/**
 * Franchise and series siblings for card strips and cold-load fallbacks, threaded down as context.
 *
 * An item names its franchise and series but carries no pointer to the rest of them, and `common/`
 * is not allowed to reach into a domain for the full list, so each tab builds the index once and
 * provides it above everything that renders cards. Indexing series alongside franchise keeps
 * multi-entry series whose sheet rows left `Franchise` blank intact before all four libraries land.
 */
export const createFranchiseContext = <T>(franchiseOf: (item: T) => string, seriesOf?: (item: T) => string) => {
  const FranchiseContext = createContext<DomainSiblingIndex<T> | undefined>(undefined);

  const buildSiblingIndex = (data: readonly T[]): DomainSiblingIndex<T> => ({
    byFranchise: franchiseIndex(data, franchiseOf),
    bySeries: seriesOf ? franchiseIndex(data, seriesOf) : undefined,
  });

  /**
   * The items sharing this item's franchise, itself included, or the item alone — which is the
   * answer for an unaffiliated item and for a card rendered with no index above it.
   */
  const useFranchiseItems = (item: T) => {
    const index = useContext(FranchiseContext);
    const franchise = franchiseOf(item);
    return (franchise ? index?.byFranchise.get(franchise) : undefined) ?? [item];
  };

  /**
   * The items sharing this item's series, itself included, or the item alone.
   */
  const useSeriesItems = (item: T) => {
    const index = useContext(FranchiseContext);
    const series = seriesOf?.(item);
    return (series ? index?.bySeries?.get(series) : undefined) ?? [item];
  };

  return { FranchiseContext, buildSiblingIndex, useFranchiseItems, useSeriesItems };
};
