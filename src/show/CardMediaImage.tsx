import type { ReactNode } from "react";
import { CardColdFallback, CardMediaImage, CardPanel, TypedCardMediaImage } from "../common/Card";
import type { CardZoomScope } from "../common/cardHierarchy";
import type { Season } from "./types";
import { useScheme } from "../common/useScheme";
import { CURRENT_PLAINDATE, YearMonthDay, formatDateRange } from "../common/date";
import { hoverCardArtworkSx } from "../common/cardArrangement";
import { FranchiseStrip, type StripVariant } from "../common/FranchiseStrip";
import type { FranchiseEntry } from "../common/franchiseUnion";
import {
  asWork,
  seasonEntry,
  seasonKey,
  SHOW_EPOCH,
  showFallbackHierarchy,
  showSubject,
  showSubtitle,
} from "./cardData";
import { useFranchiseSeasons, useSeriesSeasons, useShowStripSource } from "./franchiseContext";
import { seasonHours, type ShowSpan } from "./statsData";

const ShowColdFallback = ({ season, children }: { season: Season; children: ReactNode }) => {
  const own = useFranchiseSeasons(season);
  const seriesOwn = useSeriesSeasons(season);
  return (
    <CardColdFallback
      entryKey={seasonKey(season)}
      build={() => showFallbackHierarchy(season, own, seriesOwn, CURRENT_PLAINDATE, (s) => <ShowHoverCard item={s} />)}
    >
      {children}
    </CardColdFallback>
  );
};

const ShowCardMediaImage: TypedCardMediaImage<Season> = ({ item, ...props }) => (
  <CardMediaImage
    // A season names its number as well, or a wall of one show's seasons reads one name over and over.
    alt={`${item.name} S${item.s}`}
    image={item.artwork}
    entryKey={seasonKey(item)}
    franchiseName={item.franchise}
    fallbackProvider={(children) => <ShowColdFallback season={item}>{children}</ShowColdFallback>}
    {...props}
  />
);

/**
 * Every sibling season in the strip's vocabulary, for the moment before the other three libraries
 * have landed, through the mapper the union draws with.
 */
const seasonEntries = (seasons: Season[], today: YearMonthDay): FranchiseEntry[] =>
  seasons.map((season) => seasonEntry(season, today, () => <ShowHoverCard item={season} />));

/**
 * The show's franchise across every medium it was met in, with every season of this show as the
 * subject and this season as the focus the strip rings harder.
 */
export const ShowFranchiseStrip = ({ season, variant }: { season: Season; variant?: StripVariant }) => {
  const source = useShowStripSource(season);
  if (!source) return null;

  const entries = source.union ?? seasonEntries(source.own, CURRENT_PLAINDATE);

  return (
    <FranchiseStrip
      entries={entries}
      subject={showSubject(season)}
      focus={seasonKey(season)}
      franchise={season.franchise}
      epoch={SHOW_EPOCH}
      today={CURRENT_PLAINDATE}
      variant={variant}
    />
  );
};

/**
 * The card a hovered season bar shows: the artwork, what was watched, when, and how much of it.
 *
 * The subtitle carries the season's own name where the sheet gives it one, then the pair the tab's
 * hero says. Parts with no text are dropped, so a season without a name of its own simply reads
 * network and genre.
 */
export const ShowHoverCard = ({
  item,
  title,
  initialScope,
}: {
  item: Season;
  title?: string;
  initialScope?: CardZoomScope;
}) => {
  const scheme = useScheme();

  return (
    <ShowCardMediaImage
      item={item}
      initialScope={initialScope}
      landscape
      extractColour
      sx={hoverCardArtworkSx("poster")}
      footerComponent={
        <CardPanel
          layout="beside"
          title={title ?? `${item.name} S${item.s}`}
          subtitle={[{ text: item.subtitle ?? "" }, ...showSubtitle(item, scheme)]}
          dateRange={formatDateRange(item.startDate, item.endDate)}
          stats={[
            { value: item.e, label: "Eps" },
            { value: seasonHours(item.minutes), label: "Hours" },
          ]}
        />
      }
    />
  );
};

/**
 * The card a hovered combined-show bar on the Timeline shows: the show's poster, rolled-up show
 * stats across the span, and clicking opens its latest season card directly.
 */
export const ShowSpanHoverCard = ({ span }: { span: ShowSpan }) => {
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

export default ShowCardMediaImage;
