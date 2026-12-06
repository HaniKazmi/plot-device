import { useState } from "react";
import { printedHours } from "../utils/mathUtils";
import { groupToColour, type Measure, type Season } from "./types";
import Sunburst, { SunBurstControls } from "../common/Sunburst";
import { useScheme } from "../common/useScheme";

type OptionKeys = "name" | "status" | "startDate" | "style" | "genre" | "network" | "certificate" | "franchise";

const ShowSunburst = ({ data, measure }: { data: Season[]; measure: Measure }) => {
  const [controlStates, setControlStates] = useState<OptionKeys[]>(["status", "startDate", "name"]);

  const scheme = useScheme();

  return (
    <Sunburst
      title={`Where the ${measure.toLowerCase()} went`}
      data={data}
      groups={controlStates}
      options={{
        keyToVal: (season, key) => {
          switch (key) {
            case "startDate":
              return season.startDate.yearString();
            default:
              return String(season[key]);
          }
        },
        // Exact hours per season, so the wheel's geometry is the sum; the figure is floored where it
        // is printed, the way every other hours figure on the tab floors its sum, except under an
        // hour, where a floor would state 0 for a wedge the chart draws.
        getCount: ({ minutes, e }) => (measure === "Hours" ? minutes / 60 : measure === "Seasons" ? 1 : e),
        displayValue: measure === "Hours" ? printedHours : undefined,
        getColor: (season, firstGroup) => groupToColour(firstGroup, season, scheme) || undefined,
        getLeafName: ({ name, s }) => `${name} - S${s}`,
      }}
      controls={
        <SunBurstControls
          options={options}
          controlStates={controlStates}
          setControlStates={setControlStates}
          labels={{ name: "Show" }}
        />
      }
    />
  );
};

const options: OptionKeys[] = ["name", "status", "startDate", "style", "genre", "network", "certificate", "franchise"];

export default ShowSunburst;
