import type { ReactNode } from "react";
import { CardColdFallback, CardMediaImage, CardPanel, TypedCardMediaImage } from "../common/Card";
import type { CardZoomScope } from "../common/cardHierarchy";
import type { Movie } from "./types";
import { CURRENT_PLAINDATE, formatDate } from "../common/date";
import { hoverCardArtworkSx } from "../common/cardArrangement";
import { FranchiseStrip, type StripVariant } from "../common/FranchiseStrip";
import type { FranchiseEntry } from "../common/franchiseUnion";
import { movieEntry, movieFallbackHierarchy, movieSubtitle } from "./cardData";
import { useFranchiseMovies, useMovieStripSource, useSeriesMovies } from "./franchiseContext";
import { MOVIE_EPOCH, movieItemKey } from "./statsData";
import { useScheme } from "../common/useScheme";

const MovieColdFallback = ({ movie, children }: { movie: Movie; children: ReactNode }) => {
  const own = useFranchiseMovies(movie);
  const seriesOwn = useSeriesMovies(movie);
  return (
    <CardColdFallback
      entryKey={movieItemKey(movie)}
      build={() => movieFallbackHierarchy(movie, own, seriesOwn, (m) => <MovieHoverCard item={m} />)}
    >
      {children}
    </CardColdFallback>
  );
};

const MovieCardMediaImage: TypedCardMediaImage<Movie> = ({ item, ...props }) => (
  <CardMediaImage
    alt={item.name}
    image={item.artwork}
    entryKey={movieItemKey(item)}
    franchiseName={item.franchise}
    fallbackProvider={(children) => <MovieColdFallback movie={item}>{children}</MovieColdFallback>}
    {...props}
  />
);

/**
 * The tab's own franchise in the strip's vocabulary, for the moment before the other three
 * libraries have landed, through the mapper the union draws with.
 */
const movieEntries = (movies: Movie[]): FranchiseEntry[] =>
  movies.map((movie) => movieEntry(movie, () => <MovieHoverCard item={movie} />));

/**
 * The film's franchise across every medium it was met in, with this film as the subject; nothing
 * for a standalone. The union answers once all four libraries are here, and the tab's own index
 * answers until then.
 */
export const MovieFranchiseStrip = ({ movie, variant }: { movie: Movie; variant?: StripVariant }) => {
  const source = useMovieStripSource(movie);
  if (!source) return null;

  const entries = source.union ?? movieEntries(source.own);

  return (
    <FranchiseStrip
      entries={entries}
      subject={movieItemKey(movie)}
      franchise={movie.franchise}
      epoch={MOVIE_EPOCH}
      today={CURRENT_PLAINDATE}
      variant={variant}
      series={movie}
    />
  );
};

/**
 * The card a hovered mark shows: the artwork, what the film is, when it was seen, and its figures.
 *
 * A component rather than a shape each chart assembles, because the Omnibus shows the same card for
 * a film and a second assembly of it is a second thing to keep in step. A film's artwork is a 16:9
 * banner, so the card is the games card's arrangement — the panel under the picture — and not the
 * poster's, which seats the words beside it in a column a banner has no width to spare for. The
 * subtitle is the pair the tab's hero says, and the score is dropped where the film was never
 * scored rather than reading zero.
 */
export const MovieHoverCard = ({ item, initialScope }: { item: Movie; initialScope?: CardZoomScope }) => {
  const scheme = useScheme();

  return (
    <MovieCardMediaImage
      item={item}
      initialScope={initialScope}
      extractColour
      sx={hoverCardArtworkSx("banner")}
      footerComponent={
        <CardPanel
          title={item.name}
          subtitle={movieSubtitle(item, scheme)}
          dateRange={formatDate(item.startDate)}
          stats={[
            ...(item.score !== undefined ? [{ value: item.score, label: "Score" }] : []),
            { value: item.minutes, label: "Min" },
          ]}
        />
      }
    />
  );
};

export default MovieCardMediaImage;
