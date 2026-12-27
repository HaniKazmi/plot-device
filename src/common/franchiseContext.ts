import { createContext, useContext } from "react";
import { CURRENT_YEAR, YearMonthDay } from "./date";
import { franchiseIndex } from "./franchiseIndex";
import { useFranchiseUnion } from "./franchiseUnion";

interface DomainSiblingIndex<T> {
  byFranchise: Map<string, T[]>;
  bySeries?: Map<string, T[]>;
  epoch?: YearMonthDay;
}

const DEFAULT_EPOCH = YearMonthDay.get(CURRENT_YEAR, 1, 1);

/**
 * Franchise and series siblings (and an optional library epoch) for card strips and cold-load
 * fallbacks, threaded down as context.
 *
 * An item names its franchise and series but carries no pointer to the rest of them, and `common/`
 * is not allowed to reach into a domain for the full list, so each tab builds the index once and
 * provides it above everything that renders cards. Indexing series alongside franchise keeps
 * multi-entry series whose sheet rows left `Franchise` blank intact before all four libraries land.
 */
export const createFranchiseContext = <T extends { franchise: string }>(
  seriesOf?: (item: T) => string,
  epochOf?: (data: readonly T[]) => YearMonthDay,
) => {
  const FranchiseContext = createContext<DomainSiblingIndex<T> | undefined>(undefined);

  const buildSiblingIndex = (data: readonly T[]): DomainSiblingIndex<T> => ({
    byFranchise: franchiseIndex(data, (item) => item.franchise),
    bySeries: seriesOf ? franchiseIndex(data, seriesOf) : undefined,
    epoch: epochOf?.(data),
  });

  /**
   * The items sharing this item's franchise, itself included, or the item alone — which is the
   * answer for an unaffiliated item and for a card rendered with no index above it.
   */
  const useFranchiseItems = (item: T) => {
    const index = useContext(FranchiseContext);
    const franchise = item.franchise;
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

  /**
   * What this item's franchise strip draws from — the union across the four media once they are all
   * here, and this tab's own index until then — or nothing, for an item alone in its franchise.
   */
  const useStripSource = (item: T) => {
    const union = useFranchiseUnion(item.franchise);
    const own = useFranchiseItems(item);
    return (union ?? own).length > 1 ? { union, own } : undefined;
  };

  /** The library-wide scale epoch stored on the sibling index, falling back to the current year. */
  const useEpoch = () => useContext(FranchiseContext)?.epoch ?? DEFAULT_EPOCH;

  return { FranchiseContext, buildSiblingIndex, useFranchiseItems, useSeriesItems, useStripSource, useEpoch };
};
