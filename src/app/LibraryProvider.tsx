import type { ReactNode } from "react";
import type { MediumModule } from "../common/medium";
import useData from "../common/useData";
import { useGoogleAuth } from "../contexts/GoogleAuthContext";
import { MEDIA as MEDIA_ORDER, type Medium } from "../utils/types";
import { completeLibrary, LibraryContext, toOmniItems, visibleLibrary, type Library } from "./library";
import { MEDIA } from "./media";

const useSheet = <T,>(module: MediumModule<T>) => useData(module.data, module.tab);

/**
 * The four sheets, fetched once above every tab.
 *
 * Mounted inside the auth provider and above the bar, so everything on the page — a tab, the bar,
 * the search palette, a card's franchise strip across all four media — reads one copy of the
 * library. `useData` keeps a module-level cache and one in-flight promise per sheet, so this is not
 * what stops a second read; what it buys is that guest mode is applied once, the union is built
 * once, and a surface above the tabs can ask what the library holds.
 *
 * The four calls are written out rather than walked over the registry because a hook called in a
 * loop or a callback is a rules-of-hooks error. Each is typed for its own medium's records, which
 * is what makes the object below assignable with nothing asserted into it. Its type makes every
 * key required and only the value optional — `Partial<Library>` would let a fifth medium's slice
 * be left out and compile, where `completeLibrary` then answers `undefined` for good and the union
 * never builds, while `loaded` reports that sheet arrived.
 */
export const LibraryProvider = ({ guestMode, children }: { guestMode: boolean; children: ReactNode }) => {
  const [games, gamesLoaded, gamesError, refetchGames] = useSheet(MEDIA.game);
  const [shows, showsLoaded, showsError, refetchShows] = useSheet(MEDIA.show);
  const [movies, moviesLoaded, moviesError, refetchMovies] = useSheet(MEDIA.movie);
  const [books, booksLoaded, booksError, refetchBooks] = useSheet(MEDIA.book);
  const { signedIn } = useGoogleAuth();

  const raw: { [M in Medium]: Library[M] | undefined } = { game: games, show: shows, movie: movies, book: books };
  const loaded = { game: gamesLoaded, show: showsLoaded, movie: moviesLoaded, book: booksLoaded };
  const error = { game: gamesError, show: showsError, movie: moviesError, book: booksError };
  const visible = visibleLibrary(raw, guestMode);
  const whole = completeLibrary(visible);
  const items = whole && toOmniItems(whole);

  const value = {
    raw,
    visible,
    whole,
    items,
    loaded,
    error,
    refresh: () => {
      refetchGames();
      refetchShows();
      refetchMovies();
      refetchBooks();
    },
    reading: signedIn && MEDIA_ORDER.some((medium) => !loaded[medium] && !error[medium]),
  };

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
};
