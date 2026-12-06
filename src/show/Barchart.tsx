import { useSelectBox } from "../common/SelectBoxHook";
import { groupToColour, type Measure, type Season, type SeasonStringKeys } from "./types";
import Barchart from "../common/Barchart";
import { useScheme } from "../common/useScheme";
import type { YearType } from "../common/filterReducer";

type Option = SeasonStringKeys | "none";

const options: Option[] = ["none", "name", "status", "style", "genre", "network", "certificate", "franchise"];

const optionToName = (season: Season, option: Option) => {
  switch (option) {
    case "none":
      return "";
    default:
      return season[option];
  }
};

const ShowBarchart = ({ data, measure, yearType }: { data: Season[]; measure: Measure; yearType: YearType }) => {
  const scheme = useScheme();

  // Grouped by status from the start, so the columns are born carrying the one distinction the
  // tab is about — what is still running against what is done — rather than a single flat colour
  // the reader has to open a select box to break apart.
  const [group, controls] = useSelectBox(options, "status", "Split");
  const barchartData = (cumulative: boolean) =>
    data.map((season) => ({
      date: cumulative || yearType === "matching" ? season.startDate.toYearMonth() : season.startDate.toYear(),
      colour: groupToColour(group, season, scheme),
      name: optionToName(season, group),
      value: measure === "Seasons" ? 1 : measure === "Episodes" ? season.e : season.minutes,
    }));

  return (
    <Barchart
      title={`${measure} by year`}
      data={barchartData}
      postAggregate={measure === "Hours" ? (minutes) => Math.floor(minutes / 60) : undefined}
      unit={measure}
      controls={controls}
    />
  );
};

export default ShowBarchart;
