import { Container, CssBaseline, ThemeProvider } from "@mui/material";
import { useState, type ReactNode } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { useAuthState } from "./app/authState";
import { EmptyCard } from "./app/EmptyCard";
import { FranchiseUnionProvider } from "./app/franchiseUnion";
import { LibraryProvider } from "./app/LibraryProvider";
import { resetPageFilters, usePage } from "./app/pageState";
import { SearchHost } from "./app/Search";
import { BottomTabs } from "./BottomTabs";
import { BOTTOM_TABS_CLEARANCE, safeAreaGutters } from "./common/chrome";
import { CURRENT_YEAR } from "./common/date";
import { ErrorBoundary } from "./common/ErrorBoundary";
import { INACTIVE_NOTHING_MATCHES, NothingMatchesContext } from "./common/nothingMatchesContext";
import { isAllTime, scopeLabel } from "./common/scope";
import { GoogleAuthProvider } from "./contexts/GoogleAuthContext";
import NavBar from "./NavBar";
import { ShortcutsHost } from "./Shortcuts";
import { barColour, useChromeTab, useEscapeLeavesSubPage, useTabKeys } from "./tabs";
import { getTheme } from "./theme";

/**
 * Whether the page being drawn has been narrowed to nothing, answered once for every shell on it.
 *
 * The test is the page's own population and not any one chart's: a library with nothing in it draws
 * no message and offers no way back, and only the page knows which of its two settings — the
 * filters or the year scope — the reader has moved. Answered here, above the outlet, because the
 * tab's own tree is a dozen shells deep and each of them would otherwise be handed a node it never
 * looks at.
 *
 * It costs one pass of the page's own predicate over its library per filter change — the same pass
 * the box's footer makes for the same figure — and the outlet below it is the caller's own element,
 * so a change here re-renders this and not the page.
 */
const NothingMatchesProvider = ({ children }: { children: ReactNode }) => {
  const { page, state, dispatch } = usePage();
  const filtersActive = page !== undefined && page.store.activeCountOf(state) > 0;
  const scoped = !isAllTime(state.yearTo, state.yearType, CURRENT_YEAR);
  const data = page?.data;
  const filter = state.filter as (item: unknown) => boolean;
  const active = data !== undefined && (filtersActive || scoped) && !data.some(filter);

  const value = active
    ? {
        active: true,
        filtersActive,
        scope: scoped ? scopeLabel(state.yearTo, state.yearType, CURRENT_YEAR) : undefined,
        clearFilters: () => dispatch({ type: "resetFilters" }),
        // The whole scope, exactly as the picker's own "All time" sets it.
        clearScope: () => dispatch({ type: "scope", yearTo: CURRENT_YEAR, yearType: "upto" }),
      }
    : INACTIVE_NOTHING_MATCHES;

  return <NothingMatchesContext value={value}>{children}</NothingMatchesContext>;
};

/**
 * The boundary around the page, keyed on the path it stands over.
 *
 * A boundary holds its error until something remounts it, and the reader's own way out of a page
 * that threw is another page — keyed on the path, a change of tab or of franchise builds a fresh
 * boundary and the next page draws, where one boundary for the app would keep the card up until a
 * reload. The tab id would not do: a franchise's page draws under the Omnibus tab, and a throw on
 * one franchise would follow the reader to the next. The key is the whole reason this is a
 * component: `ErrorBoundary` is domain-blind and reads no route.
 */
const PageBoundary = ({ children }: { children: ReactNode }) => {
  const { pathname } = useLocation();

  return <ErrorBoundary key={pathname}>{children}</ErrorBoundary>;
};

const PageContent = () =>
  useAuthState() === "empty" ? (
    <EmptyCard />
  ) : (
    <NothingMatchesProvider>
      <Outlet />
    </NothingMatchesProvider>
  );

const ShellBody = () => {
  useEscapeLeavesSubPage();
  useTabKeys();
  const [guestMode, setGuestMode] = useState(false);
  // Entering guest mode narrows every library under whatever each tab holds selected, and a value
  // the narrowed library no longer offers has no chip left to clear it — so the filters go with it.
  const switchGuestMode = (on: boolean) => {
    if (on) resetPageFilters();
    setGuestMode(on);
  };

  return (
    <GoogleAuthProvider>
      {/* Above the bar as well as the tabs: every tab reads its own sheet from here, and the bar
          answers for the library as a whole — what a page can show before anything is authorised
          is a question about the cache, not about the token. */}
      <LibraryProvider guestMode={guestMode}>
        <NavBar
          guestMode={guestMode}
          setGuestMode={switchGuestMode}
        />
        <Container
          maxWidth={"xl"}
          // The bottom navigation is fixed, so it paints over whatever the page ends with unless the
          // page stops short of it. Only below `sm`, where the bar is drawn at all. The side gutters
          // restate the container's own with the device's insets added (`safeAreaGutters`).
          sx={(theme) => ({ paddingBottom: { xs: BOTTOM_TABS_CLEARANCE, sm: 0 }, ...safeAreaGutters(theme) })}
        >
          {/* Above every tab, because a card on any of them draws the franchise across all four. */}
          <FranchiseUnionProvider>
            {/* Below the bar and the providers, and around the page alone: a throw in a chart, a
                converter's colour lookup or a card leaves the app bar, the tabs and the search
                standing, which is what the reader leaves the broken page by. The search host is a
                sibling rather than a child, so a page's throw cannot take it down with the page,
                and the boundary's path key cannot remount it and drop the query it holds. */}
            <PageBoundary>
              <PageContent />
            </PageBoundary>
            {/* Inside the provider, since the palette lists the union's own items; opened from the
                app bar above through a store rather than a flag lifted over both. */}
            <SearchHost />
          </FranchiseUnionProvider>
        </Container>
        <BottomTabs />
        <ShortcutsHost />
      </LibraryProvider>
    </GoogleAuthProvider>
  );
};

const Shell = () => {
  const currTab = useChromeTab();
  const theme = getTheme(currTab);

  return (
    <ThemeProvider
      theme={theme}
      noSsr
    >
      {/* One `theme-color` meta per scheme, each the tab's own bar colour: what a browser that
          reads one — Android Chrome, an installed app — paints its chrome in, where the manifest's
          own `theme_color` would name the Omnibus's purple whatever tab is open. Safari reads
          neither and samples the document instead, which the `CssBaseline` override paints
          in the same colour. */}
      <meta
        name="theme-color"
        content={theme.palette.primary.main}
        media="(prefers-color-scheme: light)"
      />
      <meta
        name="theme-color"
        content={barColour(currTab, "dark")}
        media="(prefers-color-scheme: dark)"
      />
      <CssBaseline />
      <ShellBody />
    </ThemeProvider>
  );
};

export default Shell;
