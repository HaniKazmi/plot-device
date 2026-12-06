import {
  Brush,
  Category,
  Grade,
  History,
  LocalMovies,
  Person,
  ShowChart,
  Stars,
  Theaters,
  VerifiedUser,
  Whatshot,
} from "@mui/icons-material";
import { Stack } from "@mui/material";
import type { ReactNode } from "react";
import {
  StatCard,
  StatList,
  type GridListLayout,
  type StatListBaseProps,
  StatSummary,
  TotalsBand,
  VitalsCard,
  YearVitalsPair,
} from "../common/Stats";
import { TopCategoryBand } from "../common/TopList";
import { GroupedStatList } from "../common/GroupedStatList";
import { Hero } from "../common/Hero";
import { Section, StatBand } from "../common/SectionRail";
import { type YearNumber } from "../common/date";
import type { YearType } from "../common/filterReducer";
import { useSelectBox } from "../common/SelectBoxHook";
import { stated } from "../common/population";
import type { Scheme } from "../utils/types";
import { movieSubtitle } from "./cardData";
import MovieCardMediaImage, { MovieFranchiseStrip } from "./CardMediaImage";
import { useMovieStripSource } from "./franchiseContext";
import { MOVIE_SECTIONS } from "./sections";
import {
  groupToColour,
  scoreBand,
  scoreBandToColour,
  scoreBands,
  VENUES,
  venueToColour,
  type Measure,
  type Movie,
} from "./types";
import {
  allTimeTotals,
  filmsInYear,
  latestWatched,
  measureOf,
  movieHeroStats,
  groupMoviesBy,
  movieTopOptions,
  perFilmAverages,
  statsCardLabelScore,
  movieKey,
  statsCardLabelWatched,
  yearlyAverages,
  type MovieTopOption,
} from "./statsData";
import "../utils/arrayUtils";
import { useScheme } from "../common/useScheme";
import { categoryKeys } from "../common/filterSchema";
import { movieFilters } from "./filters";

const Stats = ({
  data,
  upTo,
  measure,
  yearType,
  yearTo,
}: {
  data: Movie[];
  /** The rows up to the scope's year whatever its reading, for the cards titled that way. */
  upTo: Movie[];
  measure: Measure;
  yearType: YearType;
  yearTo: YearNumber;
}) => {
  const latest = latestWatched(data);

  return (
    <Stack spacing={2}>
      {/* The page's "now": every film has a watch date, so the most recent one is well defined
          and there is no tie-break to invent. Rendered only when anything survives the filters,
          which is the same test the rail's "Now" chip is built from. */}
      {latest && (
        <Section id={MOVIE_SECTIONS.latest}>
          <MovieHero movie={latest} />
        </Section>
      )}
      <Section id={MOVIE_SECTIONS.vitals}>
        <StatBand>
          {/* The first card and the average beside it count `upTo` rather than `data`: the scope
              read as a ceiling, which is what a card titled "All time" or "Up to 2019" states
              under either reading — fed the "In 2026" rows, it would restate the in-year figures
              under the wrong words. The in-year card narrows `data`, which under that reading is
              already the year. */}
          <YearVitalsPair
            yearTo={yearTo}
            yearType={yearType}
            allTime={allTimeTotals(upTo)}
            inYear={filmsInYear(data, yearTo)}
          />
          <StatSummary
            icon={<ShowChart />}
            title="Per Year"
            stats={yearlyAverages(upTo)}
          />
          <FilmAverage data={data} />
          <Vitals
            data={data}
            measure={measure}
          />
        </StatBand>
      </Section>
      <Section id={MOVIE_SECTIONS.top}>
        <StatBand>
          <TopCategories
            data={data}
            measure={measure}
          />
        </StatBand>
      </Section>
      <Section id={MOVIE_SECTIONS.explore}>
        <StatBand>
          <RecentlyWatched data={data} />
          <MostWatched
            data={data}
            measure={measure}
          />
        </StatBand>
      </Section>
    </Stack>
  );
};

/** The film watched most recently. */
const MovieHero = ({ movie }: { movie: Movie }) => {
  const scheme = useScheme();
  const hasStrip = useMovieStripSource(movie) !== undefined;

  return (
    <Hero
      item={movie}
      MediaComponent={MovieCardMediaImage}
      shape="banner"
      activity={{ did: "Watched", on: movie.startDate }}
      title={movie.name}
      subtitle={movieSubtitle(movie, scheme)}
      stats={movieHeroStats(movie)}
      // Only where there is a strip, so the panel lays its lower edge out for what it holds.
      strip={
        hasStrip && (
          <MovieFranchiseStrip
            movie={movie}
            variant="hero"
          />
        )
      }
    />
  );
};

/**
 * Score bands and venues — the two distinctions only this tab records, as one band each.
 * The certificate is deliberately not a third: it lives on the Top band, and three bands makes the card as
 * tall as the charts it introduces.
 */
const Vitals = ({ data, measure }: { data: Movie[]; measure: Measure }) => {
  const scheme = useScheme();

  const measureFunc = (movies: Movie[]) => measureOf(movies, measure);

  return (
    <VitalsCard>
      <TotalsBand
        title={"Score"}
        icon={<Grade />}
        data={data}
        measureFunc={measureFunc}
        group={[...scoreBands]}
        groupOf={(movie) => scoreBand(movie.score)}
        groupToColour={(ele) => scoreBandToColour(ele, scheme)}
        measureLabel={measure}
      />
      <TotalsBand
        title={"Seen in"}
        icon={<Theaters />}
        data={data}
        measureFunc={measureFunc}
        group={[...VENUES]}
        groupOf={(movie: Movie) => movie.venue}
        groupToColour={(ele) => venueToColour(ele, scheme)}
        measureLabel={measure}
      />
    </VitalsCard>
  );
};

const FilmAverage = ({ data }: { data: Movie[] }) => {
  const { minutes, score } = perFilmAverages(data);
  return (
    <StatCard
      icon={<LocalMovies />}
      title="Per Film"
      content={[
        ["Minutes", minutes],
        ["Score", score],
      ]}
    />
  );
};

const TopCategories = ({ data, measure }: { data: Movie[]; measure: Measure }) => {
  const scheme = useScheme();

  return (
    <TopCategoryBand
      defaults={["genre", "director", "franchise"]}
      options={movieTopOptions}
      icons={optionIcons}
      groups={(option) => groupMoviesBy(data, option, measure)}
      colourOf={(option, top: Movie) => groupToColour(option, top, scheme)}
      measureLabel={measure}
      categories={categoryKeys(movieFilters)}
    />
  );
};

const optionIcons: Record<MovieTopOption, ReactNode> = {
  genre: <Category />,
  director: <Person />,
  franchise: <Stars />,
  certificate: <VerifiedUser />,
  decade: <History />,
  venue: <Theaters />,
  style: <Brush />,
  score: <Grade />,
};

/**
 * The full list, the hero's film included: the hero is a spotlight on this strip, not a removal
 * from it, so the strip stays the one complete answer to "what was watched lately".
 */
const RecentlyWatched = ({ data }: { data: Movie[] }) => (
  <MovieStatList
    icon={<History />}
    title="Recently Watched"
    content={data.sortByKey("startDate")}
    labelComponent={statsCardLabelWatched}
  />
);

const movieMostWatchedOptions = ["name", ...movieTopOptions] as const;

const MostWatched = ({ data, measure }: { data: Movie[]; measure: Measure }) => {
  const [option, controls] = useSelectBox(movieMostWatchedOptions, "franchise", "By");

  if (option === "name") {
    return (
      <MostWatchedFilms
        data={data}
        controls={controls}
      />
    );
  }
  return (
    <MostWatchedCategory
      data={data}
      measure={measure}
      controls={controls}
      category={option}
    />
  );
};

const MostWatchedFilms = ({ data, controls }: { data: Movie[]; controls: ReactNode }) => {
  const most = data.filter((movie) => movie.minutes).sortByKey("minutes");
  return (
    <MovieStatList
      controls={controls}
      icon={<Whatshot />}
      title="Most Watched"
      content={most}
      labelComponent={statsCardLabelScore}
    />
  );
};

const MostWatchedCategory = ({
  data,
  measure,
  category,
  controls,
}: {
  data: Movie[];
  measure: Measure;
  category: MovieTopOption;
  controls: ReactNode;
}) => {
  const scheme = useScheme();

  return (
    <GroupedStatList
      icon={<Whatshot />}
      controls={controls}
      title="Most Watched"
      option={category}
      cardScope={category === "franchise" ? "franchise" : undefined}
      groups={groupMoviesBy(data, category, measure)}
      labelComponent={(group) => [[group.name, stated(group.count, measure)]]}
      colourOf={(top) => groupToColour(category, top, scheme)}
      MediaComponent={MovieCardMediaImage}
      dialogSort={(movies) => movies.toSorted((a, b) => b.minutes - a.minutes)}
      nameOf={movieKey}
      dialogLabelComponent={statsCardLabelWatched}
      dialogChipComponent={(movie) => movieScoreChip(movie, scheme)}
      {...movieStatListSharedProps}
    />
  );
};

/** The corner badge: the film's score, wearing its band's fill. Unscored films carry none. */
const movieScoreChip = (movie: Movie, scheme: Scheme) =>
  movie.score !== undefined
    ? { label: String(movie.score), colour: scoreBandToColour(scoreBand(movie.score), scheme) }
    : undefined;

const movieStatListSharedProps: Pick<StatListBaseProps<Movie>, "shape" | "divider" | "width"> & GridListLayout = {
  // Banners, the shape the sheet's artwork is drawn at and the library grid shows it at — the
  // same layout the Games tab gives its own.
  shape: "banner",
  divider: true,
  width: [12, 12, 6],
  pictureWidth: [12, 4, 6],
  dialogPictureWidth: [12, 6, 4],
};

const MovieStatList = (
  props: Omit<
    StatListBaseProps<Movie>,
    "MediaComponent" | "chipComponent" | "nameComponent" | keyof typeof movieStatListSharedProps
  >,
) => {
  const scheme = useScheme();

  return (
    <StatList
      chipComponent={(movie) => movieScoreChip(movie, scheme)}
      MediaComponent={MovieCardMediaImage}
      nameComponent={movieKey}
      {...movieStatListSharedProps}
      {...props}
    />
  );
};

export default Stats;
