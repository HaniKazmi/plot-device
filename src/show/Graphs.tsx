import { Stack } from "@mui/material";
import Finished from "../common/Finished";
import Barchart from "./Barchart";
import Sunburst from "./Sunburst";
import Stats from "./Stats";
import { ChartPair, Section } from "../common/SectionRail";
import { PageRail } from "../app/PageRail";
import { SHOW_SECTIONS, showSections } from "./sections";
import { currentlyWatching, heroSeason } from "./statsData";
import Timeline from "./Timeline";
import { networkToColour, type Season } from "./types";
import { showModule } from "./module";
import ShowCardMediaImage from "./CardMediaImage";
import { seasonKey, SHOW_UNIT } from "./cardData";
import { statusToColour, type Scheme } from "../utils/types";
import type { FilterState } from "./filterUtils";
import { buildShowSiblingIndex, FranchiseContext } from "./franchiseContext";
import { memo, useDeferredValue } from "react";
import { genreShelf, wallPopulation, type FinishedExtraSort } from "../common/finishedData";
import { useScheme } from "../common/useScheme";

/** What the wall's card borders speak, and the key beneath its header names. */
const SHOW_BORDER = { key: "status", valueOf: (season: Season) => season.status };

/**
 * What the library can be shelved by beyond When and Franchise. A network off the brand table
 * answers no colour, so its shelf carries no swatch rather than the neutral.
 */
const showShelves = (scheme: Scheme): readonly FinishedExtraSort<Season>[] => [
  genreShelf(scheme),
  {
    label: "Network",
    word: (season) => season.network,
    colour: (network) => networkToColour({ network }, scheme) || undefined,
  },
];

const SuspenseBlock = ({
  filteredData,
  upToData,
  unfilteredData,
  filterState,
}: {
  filteredData: Season[];
  upToData: Season[];
  unfilteredData: Season[];
  filterState: FilterState;
}) => (
  <FranchiseContext.Provider value={buildShowSiblingIndex(unfilteredData)}>
    <Graphs
      data={filteredData}
      upTo={upToData}
      filterState={filterState}
    />
  </FranchiseContext.Provider>
);

const Graphs = memo(({ data, upTo, filterState }: { data: Season[]; upTo: Season[]; filterState: FilterState }) => {
  const scheme = useScheme();

  const deferredData = useDeferredValue(data, []);
  // Answered once for the page: between them they decide what the "now" section holds and whether
  // the rail offers a chip pointing at it, and two derivations of one test are two that can differ.
  // The hero and the strip are separate questions — what was watched last, and what is in flight —
  // so a page can hold either without the other.
  const watching = currentlyWatching(data);
  const hero = heroSeason(data);
  const hasNow = hero !== undefined || watching.length > 0;

  return (
    <Stack spacing={2}>
      <PageRail
        sections={showSections(hasNow)}
        count={data.length}
      />
      <Stats
        data={data}
        upTo={upTo}
        hasNow={hasNow}
        hero={hero}
        watching={watching}
        measure={filterState.measure}
        yearType={filterState.yearType}
        yearTo={filterState.yearTo}
      />
      <Section id={SHOW_SECTIONS.timeline}>
        <Timeline
          data={deferredData}
          yearType={filterState.yearType}
          yearTo={filterState.yearTo}
        />
      </Section>
      <Section id={SHOW_SECTIONS.charts}>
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
      <Section id={SHOW_SECTIONS.library}>
        <Finished
          count={wallPopulation(data, showModule.noun)}
          title="All Shows"
          border={SHOW_BORDER}
          data={data}
          colour={(season) => statusToColour(season, scheme)}
          chipOf={(season) =>
            season.showSeasons > 1 ? { label: `S${season.s}`, colour: statusToColour(season, scheme) } : undefined
          }
          sorts={showShelves(scheme)}
          keyOf={seasonKey}
          unit={SHOW_UNIT}
          shape="poster"
          MediaComponent={ShowCardMediaImage}
        />
      </Section>
    </Stack>
  );
});

Graphs.displayName = "Graphs";

export default SuspenseBlock;
