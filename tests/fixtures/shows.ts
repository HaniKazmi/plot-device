import { YearMonthDay } from "../../src/common/date";
import type { Season } from "../../src/show/types";

/**
 * One `Season`, as the converter would have built it, for tests that start from the model rather
 * than from sheet rows.
 *
 * The last watch is derived the way the converter derives it — the end date where there is one,
 * the caller's own value otherwise — so a fixture cannot accidentally build a finished season
 * carrying no last watch.
 */
export const season = (overrides: Partial<Season> = {}): Season => {
  const e = overrides.e ?? 9;
  const minutes = overrides.minutes ?? 405;
  const showArtwork = overrides.showArtwork ?? overrides.artwork ?? "severance.jpg";
  const artwork = overrides.artwork ?? showArtwork;
  const name = overrides.name ?? "Severance";
  const built: Season = {
    name,
    showId: overrides.showId ?? name,
    s: 1,
    e,
    startDate: YearMonthDay.get(2022, 2, 18),
    episodeLength: 45,
    minutes,
    artwork,
    showArtwork,
    status: "Watching",
    style: "Realistic",
    genre: "Sci-Fi",
    otherGenres: ["Drama", "Thriller"],
    network: "Apple TV+",
    certificate: "15",
    franchise: "Severance",
    showSeasons: overrides.showSeasons ?? 1,
    showEpisodes: overrides.showEpisodes ?? e,
    showMinutes: overrides.showMinutes ?? minutes,
    ...overrides,
  };
  return {
    ...built,
    artwork: overrides.artwork ?? built.showArtwork,
    lastWatchedDate: built.endDate ?? built.lastWatchedDate,
  };
};

/**
 * A multi-season show as a flat `Season[]`, with `s` numbered from 1 and show totals rolled up
 * identically to `jsonConverter`.
 */
export const showSeasons = (showOverrides: Partial<Season>, ...entries: Partial<Season>[]): Season[] => {
  const showArtwork = showOverrides.showArtwork ?? showOverrides.artwork ?? "severance.jpg";
  const built = entries.map((entry, index) =>
    season({
      ...showOverrides,
      showArtwork,
      artwork: entry.artwork ?? showArtwork,
      s: index + 1,
      ...entry,
    }),
  );
  const totalSeasons = built.length;
  const totalEpisodes = built.reduce((sum, s) => sum + s.e, 0);
  const totalMinutes = built.reduce((sum, s) => sum + s.minutes, 0);
  return built.map((s) => ({
    ...s,
    showSeasons: totalSeasons,
    showEpisodes: totalEpisodes,
    showMinutes: totalMinutes,
  }));
};
