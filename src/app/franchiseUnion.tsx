import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useLibrary, type Library } from "./library";
import { CardHierarchyContext, type CardHierarchyLookup } from "../common/cardHierarchy";
import { CURRENT_PLAINDATE, type YearMonthDay } from "../common/date";
import { FranchisePageContext, FranchiseUnionContext, type FranchisePages } from "../common/franchiseUnion";
import type { OmniItem } from "../common/medium";
import type { buildCardHierarchy } from "./cardHierarchyData";
import { buildFranchiseUnion } from "./franchiseUnionData";
import { franchiseAt, franchisePath } from "../tabs";

/**
 * The hover card, loaded with the chunk that draws it rather than with the shell.
 *
 * This provider mounts above every tab, so what it imports at module scope is in the first bundle
 * a visitor downloads. The four domains' cards and everything they draw with are in the tabs'
 * lazy chunks, and a thunk keeps them there. Prefetched when the browser is idle once the library
 * has landed so it never competes with first-paint charts and artwork, while still arriving before
 * a pointer hovers a bead. Module scope rather than inside the component, because the React
 * Compiler cannot lower an import expression.
 */
const loadHoverCard = () => import("./CardMediaImage");
const loadCardHierarchy = () => import("./cardHierarchyData");
const OmniHoverCard = lazy(() => loadHoverCard().then((module) => ({ default: module.OmniHoverCard })));

const hoverCard = (item: OmniItem) => () => (
  <Suspense fallback={null}>
    <OmniHoverCard item={item} />
  </Suspense>
);

const lazyHierarchy = (
  builder: typeof buildCardHierarchy,
  whole: Library,
  items: OmniItem[],
  today: YearMonthDay,
): CardHierarchyLookup => {
  let built: CardHierarchyLookup | undefined;
  const resolve = () => (built = built ?? builder(whole, items, today));
  return {
    forEntry: (entryKey) => resolve().forEntry(entryKey),
    forSeries: (seriesId) => resolve().forSeries(seriesId),
    forFranchise: (franchise) => resolve().forFranchise(franchise),
  };
};

const scheduleIdle = (task: () => void): (() => void) => {
  if (typeof window !== "undefined" && "requestIdleCallback" in window) {
    const id = window.requestIdleCallback(task, { timeout: 1500 });
    return () => window.cancelIdleCallback(id);
  }
  const id = setTimeout(task, 200);
  return () => clearTimeout(id);
};

/**
 * Provides the union to every tab, built from the items the library provider already holds, and
 * where each franchise's own page is (`FranchisePageContext`), so a name anywhere can lead there.
 *
 * Mounted above the router because a Star Trek film's card on the Movies tab draws the seasons
 * from the Shows sheet: only this composing layer reaches into all four domains, and only the
 * shell sits above all four tabs. The items are `undefined` until all four libraries have landed,
 * so the union is too, and a card falls back to the strip its own index draws until then.
 *
 * The union is built from those items rather than from the libraries again: guest mode is applied
 * once, above, and a second flattening here is a second chance to disagree about which rows it
 * hides.
 */
export const FranchiseUnionProvider = ({ children }: { children: ReactNode }) => {
  const [hierarchyBuilder, setHierarchyBuilder] = useState<typeof buildCardHierarchy | undefined>(undefined);
  const { whole, items } = useLibrary();
  const hasItems = items !== undefined;

  useEffect(() => {
    if (!hasItems) return;
    let active = true;
    // Load the tiny hierarchy builder immediately once data is ready (computation remains lazy
    // until a card dialog actually queries it), while keeping hover-card prefetch idle-deferred.
    void loadCardHierarchy()
      .then((hierarchyModule) => {
        if (active) setHierarchyBuilder(() => hierarchyModule.buildCardHierarchy);
      })
      .catch(() => {});
    const cancel = scheduleIdle(() => {
      void loadHoverCard().catch(() => {});
    });
    return () => {
      active = false;
      cancel();
    };
  }, [hasItems]);

  const union = items ? buildFranchiseUnion(items, CURRENT_PLAINDATE, hoverCard) : undefined;
  const hierarchy =
    whole && items && hierarchyBuilder ? lazyHierarchy(hierarchyBuilder, whole, items, CURRENT_PLAINDATE) : undefined;
  const here = franchiseAt(useLocation().pathname);
  // Through a ref, so the value every link reads keeps its identity across navigations: under a
  // hash router `navigate` is a new function at every path, and held in the value it would
  // re-render every name in the app on each one.
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);
  useLayoutEffect(() => {
    navigateRef.current = navigate;
  });
  const pages: FranchisePages = {
    // Every franchise has a page, a standalone work's included, once the library it is drawn from
    // has landed; the one being read leads nowhere.
    href: (franchise) => (items && franchise && franchise !== here ? `#${franchisePath(franchise)}` : undefined),
    open: (franchise) => {
      navigateRef.current(franchisePath(franchise));
      window.scrollTo({ top: 0 });
    },
  };

  return (
    <FranchiseUnionContext.Provider value={union}>
      <CardHierarchyContext.Provider value={hierarchy}>
        <FranchisePageContext.Provider value={pages}>{children}</FranchisePageContext.Provider>
      </CardHierarchyContext.Provider>
    </FranchiseUnionContext.Provider>
  );
};
