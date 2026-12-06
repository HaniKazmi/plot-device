import type { ReactNode } from "react";
import { CardColdFallback, CardMediaImage, CardPanel, TypedCardMediaImage, type PanelStat } from "../common/Card";
import type { CardZoomScope } from "../common/cardHierarchy";
import { VideoGame } from "./types";
import { useScheme } from "../common/useScheme";
import { CURRENT_PLAINDATE, YearMonthDay, formatDateRange } from "../common/date";
import { hoverCardArtworkSx } from "../common/cardArrangement";
import { FranchiseStrip, type StripVariant } from "../common/FranchiseStrip";
import type { FranchiseEntry } from "../common/franchiseUnion";
import { gameEntry, gameFallbackHierarchy, gameKey, gameSubtitle, VG_EPOCH } from "./cardData";
import { useFranchiseGames, useGameStripSource, useSeriesGames } from "./franchiseContext";

const GameColdFallback = ({ game, children }: { game: VideoGame; children: ReactNode }) => {
  const own = useFranchiseGames(game);
  const seriesOwn = useSeriesGames(game);
  return (
    <CardColdFallback
      entryKey={gameKey(game)}
      build={() => gameFallbackHierarchy(game, own, seriesOwn, CURRENT_PLAINDATE, (g) => <GameHoverCard item={g} />)}
    >
      {children}
    </CardColdFallback>
  );
};

const GameCardMediaImage: TypedCardMediaImage<VideoGame> = ({ item, ...props }) => (
  <CardMediaImage
    alt={item.name}
    image={item.artwork}
    entryKey={gameKey(item)}
    franchiseName={item.franchise}
    fallbackProvider={(children) => <GameColdFallback game={item}>{children}</GameColdFallback>}
    {...props}
  />
);

/**
 * The tab's own franchise in the strip's vocabulary, for the moment before the other three
 * libraries have landed, through the mapper the union draws with so the strip does not change
 * shape when the union arrives.
 */
const gameEntries = (games: VideoGame[], today: YearMonthDay): FranchiseEntry[] =>
  games.map((game) => gameEntry(game, today, () => <GameHoverCard item={game} />));

/**
 * The game's franchise across every medium it was met in, with this game as the subject; nothing
 * for a standalone. The union answers once all four libraries are here, and the tab's own index
 * answers until then, so a card opened in the first second of a visit still has its series.
 */
export const GameFranchiseStrip = ({ game, variant }: { game: VideoGame; variant?: StripVariant }) => {
  const source = useGameStripSource(game);
  if (!source) return null;

  const entries = source.union ?? gameEntries(source.own, CURRENT_PLAINDATE);

  return (
    <FranchiseStrip
      entries={entries}
      subject={gameKey(game)}
      franchise={game.franchise}
      epoch={VG_EPOCH}
      today={CURRENT_PLAINDATE}
      variant={variant}
      series={game}
    />
  );
};

/**
 * The figures a hover card carries, each only where the sheet holds it. Zero is unrecorded rather
 * than a measurement, which is why the test is truthiness: a tile reading zero hours says the game
 * was played for none, where saying nothing says the truth.
 */
const gameHoverStats = ({ hours, numDays }: VideoGame): PanelStat[] => {
  const stats: PanelStat[] = [];

  if (hours) stats.push({ value: hours, label: "Hours" });
  if (numDays) stats.push({ value: numDays, label: "Days" });

  return stats;
};

/**
 * The card a hovered bar shows: the artwork, what the game is, when it ran, how much of it there
 * was.
 *
 * A component rather than a shape each chart assembles, because the Omnibus shows the same card for
 * a game and a second assembly of it is a second thing to keep in step — one that can come to carry
 * different figures or a different arrangement from this one.
 */
export const GameHoverCard = ({ item, initialScope }: { item: VideoGame; initialScope?: CardZoomScope }) => {
  const scheme = useScheme();

  return (
    <GameCardMediaImage
      item={item}
      initialScope={initialScope}
      extractColour
      sx={hoverCardArtworkSx("banner")}
      footerComponent={
        <CardPanel
          title={item.name}
          subtitle={gameSubtitle(item, scheme)}
          dateRange={formatDateRange(item.startDate, item.endDate)}
          stats={gameHoverStats(item)}
        />
      }
    />
  );
};

export default GameCardMediaImage;
