import type { FunctionComponent } from "react";
import { HashRouter, Routes, Route } from "react-router-dom";
import Books from "./book/Book";
import VideoGames from "./game/Game";
import Movies from "./movie/Movie";
import Franchise from "./omnibus/Franchise";
import Omnibus from "./omnibus/Omnibus";
import Shell from "./Shell";
import Shows from "./show/Show";
import Tabs, { FRANCHISE_ROUTE, type TabId } from "./tabs";

// A Node-style `global`, for a dependency that expects one. Behind a `typeof` check because this
// is a module-scope statement: bare, merely importing this file throws wherever `window` is absent,
// which is every non-browser context that might reach the entry point.
if (typeof window !== "undefined") {
  (window as unknown as { global: typeof window }).global ||= window;
}

/**
 * Each routed tab's entry component, mapped here rather than on `Tab` in `tabs.ts`.
 *
 * Keeping entry imports here breaks the cycle `tabs.ts → entry → app/media → domain/module → tabs.ts`,
 * so `tabs.ts` stays pure metadata/chrome that any module can import directly without a TDZ hazard.
 * Keyed by `TabId` so adding a tab without wiring its component fails to compile.
 */
const TAB_COMPONENTS: Record<TabId, FunctionComponent> = {
  omnibus: Omnibus,
  games: VideoGames,
  shows: Shows,
  movies: Movies,
  books: Books,
};

function App() {
  const Root = TAB_COMPONENTS[Tabs[0].id];
  return (
    <HashRouter>
      <Routes>
        <Route
          path="/"
          element={<Shell />}
        >
          <Route
            index
            Component={Root}
          />
          {Tabs.map((tab) => (
            <Route
              key={tab.id}
              path={tab.id}
              Component={TAB_COMPONENTS[tab.id]}
            />
          ))}
          {/* A franchise's own page, standing under the Omnibus: the path's first segment names
              the tab the chrome draws around it. */}
          <Route
            path={FRANCHISE_ROUTE}
            Component={Franchise}
          />
          {/* Anything else lands where the index does, which is what keeps the outlet and the
              chrome naming one tab: `tabForPath` answers `Tabs[0]` for a path it does not know, so
              the bar and the theme draw this tab whether or not a route matches. Without the route
              they draw it over an outlet holding nothing — a blank page under a full app bar. */}
          <Route
            path="*"
            Component={Root}
          />
        </Route>
      </Routes>
    </HashRouter>
  );
}

export default App;
