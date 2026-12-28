import { useState } from "react";
import { SegmentedControl, type SegmentOption } from "../common/SelectionComponents";
import { useColourBy } from "../common/useColourBy";
import { TimelineSection, type TimelineLayout } from "../common/TimelineSection";
import { stated } from "../common/population";
import { groupToColour, type Season } from "./types";
import type { PicturePress, TimelineData } from "../common/timelineLayout";
import { CardPanel } from "../common/Card";
import { CURRENT_PLAINDATE, formatDateRange, type YearNumber } from "../common/date";
import type { CardZoomScope } from "../common/cardHierarchy";
import { hoverCardArtworkSx, pictureAtHeight } from "../common/cardArrangement";
import type { YearType } from "../common/filterReducer";
import { useScheme } from "../common/useScheme";
import ShowCardMediaImage, { ShowHoverCard } from "./CardMediaImage";
import { asWork, showSubtitle, spanKey } from "./cardData";
import { seasonHours, showSpans, type ShowSpan } from "./statsData";
import { pageState } from "./filters";

/**
 * Across and the grid. Not Stacked: a season airs over months and often across New Year, so a row
 * per year cuts it into pieces that Across draws as one bar.
 */
const LAYOUTS: readonly TimelineLayout[] = ["Across", "Grid"];

/**
 * What the timeline can be coloured by: every key the tab's own `groupToColour` answers, status
 * first, as the wall's border and the status band draw a season.
 */
const COLOUR_KEYS = ["status", "genre", "network", "certificate", "style", "franchise"] as const;

/** What one bar stands for: a season, or a show with its seasons combined. */
type Bar = "season" | "show";

const BARS: readonly SegmentOption<Bar>[] = [
  { value: "season", label: "Seasons" },
  { value: "show", label: "Shows" },
];

/**
 * The card a hovered combined-show bar on the Timeline shows: kept here rather than in
 * `CardMediaImage.tsx` so `module.lazy.ts` does not pull timeline span code into the union chunk.
 */
const ShowSpanHoverCard = ({ span }: { span: ShowSpan }) => {
  const scheme = useScheme();

  return (
    <ShowCardMediaImage
      item={asWork(span.latest)}
      initialScope="series"
      landscape
      extractColour
      sx={hoverCardArtworkSx("poster")}
      footerComponent={
        <CardPanel
          layout="beside"
          title={span.name}
          subtitle={showSubtitle(span.latest, scheme)}
          dateRange={formatDateRange(span.start, span.open ? undefined : span.end)}
          stats={[
            { value: span.seasons.length, label: span.seasons.length === 1 ? "Season" : "Seasons" },
            { value: span.episodes, label: "Eps" },
            { value: seasonHours(span.minutes), label: "Hours" },
          ]}
        />
      }
    />
  );
};

const pictureOf = (season: Season, initialScope?: CardZoomScope) => (height: number, press: PicturePress) => (
  <ShowCardMediaImage
    item={season}
    initialScope={initialScope}
    lazy
    sx={pictureAtHeight("poster", height)}
    {...press}
  />
);

const ShowTimeline = ({ data, yearType, yearTo }: { data: Season[]; yearType: YearType; yearTo: YearNumber }) => {
  const colour = useColourBy(
    COLOUR_KEYS,
    "status",
    (season: Season, key, scheme) => groupToColour(key, season, scheme),
    (season, key) => String(season[key]),
  );
  const [bar, setBar] = useState<Bar>("season");
  const groupData = bar === "show";

  const showData: TimelineData[] = groupData
    ? showSpans(data, CURRENT_PLAINDATE).map((span) => ({
        key: span.key,
        name: span.name,
        tooltip: () => <ShowSpanHoverCard span={span} />,
        colour: colour.fill(span.latest),
        colourGroup: colour.group(span.latest),
        start: span.start,
        end: span.end,
        open: span.open,
        picture: pictureOf(asWork(span.latest), "series"),
      }))
    : data.map((season) => {
        const title = `${season.name} - S${season.s}`;
        return {
          key: spanKey(season),
          name: title,
          tooltip: () => (
            <ShowHoverCard
              item={season}
              title={title}
            />
          ),
          colour: colour.fill(season),
          colourGroup: colour.group(season),
          start: season.startDate,
          end: season.endDate ?? CURRENT_PLAINDATE,
          open: !season.endDate,
          picture: pictureOf(season),
        };
      });

  return (
    <TimelineSection
      title={groupData ? "Every show" : "Every season"}
      // Shows alone. The page's rail chip states the season count; a bar per show is the grouped
      // population nothing else on the rail counts.
      count={groupData ? stated(showData.length, "shows") : undefined}
      data={showData}
      controls={
        <>
          <SegmentedControl
            options={BARS}
            value={bar}
            onChange={setBar}
            ariaLabel="One bar per"
          />
        </>
      }
      colourKey={colour.colourKey(data)}
      yearType={yearType}
      yearTo={yearTo}
      dispatch={pageState.dispatch}
      layouts={LAYOUTS}
      gridYears={3}
      shape="poster"
      // Seasons stand nearly three to every playthrough a year — 912 against 341 — so a desktop card
      // holds three years rather than Games' five.
      spans={{ desktop: "3", phone: "1" }}
    />
  );
};

export default ShowTimeline;
