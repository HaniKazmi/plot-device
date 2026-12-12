import { memo, useDeferredValue } from "react";
import { Stack } from "@mui/material";
import type { Book } from "./types";
import { bookModule } from "./module";
import Finished from "../common/Finished";
import BookCardMediaImage from "./CardMediaImage";
import Stats from "./Stats";
import Sunburst from "./Sunburst";
import Barchart from "./Barchart";
import Timeline from "./Timeline";
import { ChartPair, Section } from "../common/SectionRail";
import { PageRail } from "../app/PageRail";
import { BOOK_SECTIONS, bookSections } from "./sections";
import { bookEpoch, BookEpochProvider, buildBookSiblingIndex, FranchiseContext } from "./franchiseContext";
import type { FilterState } from "./filterUtils";
import { currentlyReading } from "./statsData";
import {
  averageFigure,
  genreShelf,
  seriesGroup,
  sumFigure,
  wallPopulation,
  type FinishedExtraSort,
  type FinishedFold,
} from "../common/finishedData";
import { genreToColour, type Scheme } from "../utils/types";
import { useScheme } from "../common/useScheme";

/**
 * What the library can be shelved by beyond When and Franchise. Score and pages are figures rather
 * than strips of their own: "what was best" and "what was longest" are the same library read in
 * another order, and the library is where a whole order can be read.
 */
const bookShelves = (scheme: Scheme): readonly FinishedExtraSort<Book>[] => [
  genreShelf(scheme),
  { label: "Author", word: (book) => book.author },
  {
    label: "Score",
    value: (book) => book.score,
    groupValue: averageFigure((book: Book) => book.score),
    bucket: (score) => String(Math.round(score)),
  },
  // Bucketed by the hundred below 1,000 and by the thousand above it (never bare four digits,
  // which the rail would read as a year), so both individual books and multi-book series totals
  // stay compact chips.
  {
    label: "Pages",
    value: (book) => book.pages,
    groupValue: sumFigure((book: Book) => book.pages),
    bucket: (pages) => (pages >= 1000 ? `${Math.floor(pages / 1000)}k+` : `${Math.floor(pages / 100) * 100}+`),
  },
];

/**
 * A series as one card, fronted by the earliest book read in it and dated to when the series was
 * first met. A book the sheet names no series for stays a card of its own.
 */
const BOOK_UNIT: FinishedFold<Book> = {
  labels: ["Books", "Series"],
  of: seriesGroup,
  scope: "series",
};

/** What the wall's card borders speak, and the key beneath its header names. */
const BOOK_BORDER = { key: "genre", valueOf: (book: Book) => book.genre };

/**
 * The index and the scale every card strip on the tab reads, both built from the unfiltered data:
 * a strip answers for the whole series whatever the filters left, and a scale that opened where
 * the filtered data began would redraw every card's strip on a filter change.
 */
const SuspenseBlock = ({
  filteredData,
  upToData,
  unfilteredData,
  filterState,
}: {
  filteredData: Book[];
  upToData: Book[];
  unfilteredData: Book[];
  filterState: FilterState;
}) => (
  <FranchiseContext.Provider value={buildBookSiblingIndex(unfilteredData)}>
    <BookEpochProvider value={bookEpoch(unfilteredData)}>
      <Graphs
        data={filteredData}
        upTo={upToData}
        library={unfilteredData}
        filterState={filterState}
      />
    </BookEpochProvider>
  </FranchiseContext.Provider>
);

const Graphs = memo(
  ({ data, upTo, library, filterState }: { data: Book[]; upTo: Book[]; library: Book[]; filterState: FilterState }) => {
    const scheme = useScheme();

    const deferredData = useDeferredValue(data, []);
    // Answered once for the page: it decides both whether the hero is rendered and whether the
    // rail offers a chip pointing at it, and two derivations of one test are two that can differ.
    const reading = currentlyReading(data);

    return (
      <Stack spacing={2}>
        <PageRail
          sections={bookSections(reading.length > 0)}
          count={data.length}
        />
        <Stats
          data={data}
          upTo={upTo}
          reading={reading}
          measure={filterState.measure}
          yearType={filterState.yearType}
          yearTo={filterState.yearTo}
        />
        <Section id={BOOK_SECTIONS.timeline}>
          <Timeline
            data={deferredData}
            library={library}
            yearType={filterState.yearType}
            yearTo={filterState.yearTo}
          />
        </Section>
        <Section id={BOOK_SECTIONS.charts}>
          <ChartPair
            left={
              <Sunburst
                data={deferredData}
                measure={filterState.measure}
              />
            }
            right={
              <Barchart
                data={deferredData}
                measure={filterState.measure}
                yearType={filterState.yearType}
              />
            }
          />
        </Section>
        <Section id={BOOK_SECTIONS.library}>
          <Finished
            count={wallPopulation(data, bookModule.noun)}
            title="All Books"
            border={BOOK_BORDER}
            data={data}
            // Genre for the border: the ramp answers the neutral off its table and never throws, so
            // it cannot take a wall of hundreds of cards down on one unfamiliar value.
            colour={(item) => genreToColour(item.genre, scheme)}
            sorts={bookShelves(scheme)}
            unit={BOOK_UNIT}
            shape="cover"
            MediaComponent={BookCardMediaImage}
          />
        </Section>
      </Stack>
    );
  },
);

Graphs.displayName = "Graphs";

export default SuspenseBlock;
