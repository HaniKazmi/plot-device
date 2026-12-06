import { dataCacheKey, type DataConfig } from "../common/useData.ts";
import { readCertificate, readFullDate, readGenre, readStyle, sheetError, sheetRow } from "../common/sheetError.ts";
import { splitCell } from "../utils/stringUtils";
import { type Season, type Status } from "./types";
import "../utils/arrayUtils";

/**
 * An `Artwork` cell as a picture, or `undefined` for none. A link naming no object — the bucket's
 * own address, which is what the show row's `=CONCAT(<bucket>/, A#)` formula answers when dragged
 * onto a season row whose Title is blank — is no picture either: read as one, it would stand a
 * broken image over the show's working poster on every season it reached.
 */
const readArtwork = (cell: string | undefined) => {
  const url = cell?.trim();
  return url && !url.endsWith("/") ? url : undefined;
};

interface ShowHeader {
  name: string;
  showId: string;
  status: Status;
  style: Season["style"];
  genre: string;
  otherGenres: string[];
  network: string;
  certificate: Season["certificate"];
  franchise: string;
  artwork: string;
  seasons: Season[];
}

const describeSeason = (row: Record<string, string>, show: ShowHeader | undefined, index: number) =>
  `Row ${sheetRow(index)}, season ${row.Season || "?"} of "${show?.name ?? "?"}"`;

export const jsonConverter = (json: Record<string, string>[]): Season[] => {
  const groups: ShowHeader[] = [];
  const titleCounts = new Map<string, number>();
  let current: ShowHeader | undefined;

  json.forEach((row, index) => {
    // An absent key is `undefined`, which is `!== ""` — so a truncated row would read as a show
    // row and swallow the seasons below it. `Title` is column A, which is why that cannot happen:
    // the API ends a row at its last filled cell, never before its first.
    if (row.Title !== "") {
      const occurrence = (titleCounts.get(row.Title) ?? 0) + 1;
      titleCounts.set(row.Title, occurrence);
      current = {
        name: row.Title,
        showId: occurrence === 1 ? row.Title : `${row.Title}#${occurrence}`,
        status: row.Status as Status,
        // Only a show row carries a style; a season inherits its show's.
        style: readStyle(row.Style, `Row ${sheetRow(index)}, "${row.Title}", Style`),
        genre: readGenre(row.Genre, `Row ${sheetRow(index)}, "${row.Title}", Genre`),
        // A show with none carries an empty string, `Other Genres` sitting well before the last
        // column; `splitCell` answers `[]` to that and to an absent key alike.
        otherGenres: splitCell(row["Other Genres"]),
        network: row.Network,
        certificate: readCertificate(row.Certificate, `Row ${sheetRow(index)}, "${row.Title}", Certificate`),
        franchise: row.Franchise,
        artwork: readArtwork(row.Artwork) ?? "",
        seasons: [],
      };
      groups.push(current);
      return;
    }

    const where = describeSeason(row, current, index);
    if (!current) {
      return sheetError(where, "this is a season row, but no show has been declared above it");
    }
    const show = current;

    const startDate = readFullDate(row["Start Date"], `${where}, Start Date`);
    const endDate = row["End Date"] ? readFullDate(row["End Date"], `${where}, End Date`) : undefined;

    // Rejected rather than counted as zero: a NaN would propagate through the show's episode
    // total and every statistic derived from it, and a zero lies in every sum.
    const e = parseInt(row.Episodes);
    if (Number.isNaN(e)) sheetError(`${where}, Episodes`, `"${row.Episodes}" is not a number`);

    const length = parseInt(row["Episode Length (min)"]);
    // A blank cell and an unreadable one are one case: no runtime, so `undefined` on the model
    // rather than the `NaN` a garbled cell parses to, which the type does not admit.
    // An open season the sheet has no length for yet is the common case, so it is not reported:
    // its episodes count for 0 minutes until the cell is filled.
    const episodeLength = Number.isNaN(length) ? undefined : length;

    // One column carries two facts by row kind: the season count on a show row, and on a
    // season row the date an episode was last watched. Only the season half is read here.
    //
    // A finished season is dated by its own end — the day the finale was watched — so the field
    // answers "when was this season last watched" whatever state the season is in, and the hero
    // needs no second rule for a season that has closed. The end date taking precedence is also
    // what keeps a cell the sheet left behind on a finished row, which nobody clears, from
    // electing an old watch as the current one.
    const watched = row["Seasons / Last Watched"];
    const lastWatchedDate =
      endDate ?? (watched ? readFullDate(watched, `${where}, Seasons / Last Watched`) : undefined);

    const season: Season = {
      name: show.name,
      showId: show.showId,
      s: parseFloat(row.Season),
      e,
      // The column is blank for most seasons and padded on a few, so it is normalised here
      // rather than at each reader — and `undefined` is what the type has always claimed.
      subtitle: row.Subtitle.trim() || undefined,
      startDate,
      endDate,
      episodeLength,
      minutes: episodeLength ? episodeLength * e : 0,
      lastWatchedDate,
      // The sheet's last column, so a season row without a picture usually ends before it and
      // carries no key at all. Blank is the common case and means the show's picture.
      artwork: readArtwork(row.Artwork) ?? show.artwork,
      showArtwork: show.artwork,
      status: show.status,
      style: show.style,
      genre: show.genre,
      otherGenres: show.otherGenres,
      network: show.network,
      certificate: show.certificate,
      franchise: show.franchise,
      showSeasons: 0,
      showEpisodes: 0,
      showMinutes: 0,
    };

    show.seasons.push(season);
    if (endDate && startDate > endDate) sheetError(where, `starts ${startDate} but ends ${endDate}`);
  });

  const seasons: Season[] = [];
  for (const show of groups) {
    if (show.seasons.length === 0) {
      sheetError(`Show "${show.name}"`, "has no seasons, so there is nothing to summarise");
    }

    const showStart = show.seasons[0].startDate;
    const showEnd = show.seasons.at(-1)?.endDate;
    if (showEnd && showStart > showEnd) {
      sheetError(`Show "${show.name}"`, `starts ${showStart} but ends ${showEnd}`);
    }

    const showSeasons = show.seasons.length;
    const showEpisodes = show.seasons.sum("e");
    const showMinutes = show.seasons.sum("minutes");

    for (const season of show.seasons) {
      season.showSeasons = showSeasons;
      season.showEpisodes = showEpisodes;
      season.showMinutes = showMinutes;
      seasons.push(season);
    }
  }

  return seasons;
};

/**
 * Bump the version on any change to the model's shape, or a returning visitor's cache lacks the
 * field.
 */
export const showDataConfig: DataConfig<Season> = {
  storageKey: dataCacheKey("show", 10),
  converter: jsonConverter,
};
