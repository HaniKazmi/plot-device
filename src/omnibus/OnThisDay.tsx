import { ChevronLeft, ChevronRight, Today } from "@mui/icons-material";
import { Box, Button, IconButton, Typography } from "@mui/material";
import { useState } from "react";
import type { TypedCardMediaImage } from "../common/Card";
import type { YearMonthDay } from "../common/date";
import { cut } from "../common/population";
import type { YearScope } from "../common/scope";
import { StatBand } from "../common/SectionRail";
import { SegmentedControl, type SegmentOption } from "../common/SelectionComponents";
import { StatList } from "../common/Stats";
import {
  COARSE_CONTROL_HEIGHT,
  CONTROL_HEIGHT,
  CONTROL_RADIUS,
  KIT_OUTLINED_SX,
  NUMERIC_LABEL_SX,
} from "../common/typography";
import { useScheme } from "../common/useScheme";
import OmniCardMediaImage from "../app/CardMediaImage";
import { MIXED_CARD_SIZING } from "../app/cardData";
import { mediumBand } from "../app/mediumBand";
import { mediumToShape } from "../app/types";
import type { OmniItem } from "../common/medium";
import {
  calendarDayOf,
  formatCalendarDay,
  onThisDay,
  onThisDayLabels,
  sameCalendarDay,
  stepCalendarDay,
  stepperYear,
  type CalendarDay,
  type OnThisDayEntry,
  type OnThisDayMode,
} from "./onThisDayData";

const MODES: readonly SegmentOption<OnThisDayMode>[] = [
  { value: "moments", label: "Moments" },
  { value: "everything", label: "Everything" },
];

/** The kit's own outlined frame holding the ‹ date › stepper at the same height as a segment. */
const STEPPER_SX = {
  display: "inline-flex",
  alignItems: "center",
  height: CONTROL_HEIGHT,
  overflow: "hidden",
  border: 1,
  borderColor: "divider",
  borderRadius: `${CONTROL_RADIUS}px`,
  backgroundColor: "background.paper",
  "@media (pointer: coarse)": { height: COARSE_CONTROL_HEIGHT },
} as const;

const STEP_BUTTON_SX = {
  padding: "2px",
  borderRadius: `${CONTROL_RADIUS - 1}px`,
  color: "text.secondary",
} as const;

const DATE_LABEL_SX = {
  ...NUMERIC_LABEL_SX,
  paddingX: 0.75,
  minWidth: 52,
  textAlign: "center",
  fontWeight: 500,
  whiteSpace: "nowrap",
} as const;

const EMPTY_SX = { color: "text.secondary", paddingY: 1 } as const;

/** Unwraps an `OnThisDayEntry` so `StatList` renders each item through its own domain card. */
const OnThisDayMediaImage: TypedCardMediaImage<OnThisDayEntry> = ({ item, ...props }) => (
  <OmniCardMediaImage
    {...props}
    item={item.item}
  />
);

/**
 * What happened on this calendar date across past years: works finished or started on the day,
 * with a switch to include works in progress on that date.
 *
 * Reuses `StatList` at one collapsed row so it sits compactly beneath Recently Finished while
 * keeping the mixed-shape card sizing, phone filmstrip, arrow-key stepping and fullscreen dialog.
 * The ‹ › steppers let the reader browse adjacent days without altering the page's filters; when a
 * stepped day has no matches, the card stays mounted with a quiet note so the controls stay put.
 */
const OnThisDay = ({ items, today, scope }: { items: OmniItem[]; today: YearMonthDay; scope: YearScope }) => {
  const scheme = useScheme();
  const todayDay = calendarDayOf(today);
  const [day, setDay] = useState<CalendarDay>(todayDay);
  const [mode, setMode] = useState<OnThisDayMode>("moments");

  const { moments, everything } = onThisDay(items, day, today, scope);
  const hasBoth = moments.length > 0 && everything.length > moments.length;
  // Default to moments when any exist; fall back to everything on days with no exact moments.
  const effectiveMode: OnThisDayMode = moments.length > 0 ? mode : "everything";
  const entries = effectiveMode === "moments" ? moments : everything;
  const isToday = sameCalendarDay(day, todayDay);
  const dateLabel = formatCalendarDay(day);
  const referenceYear = stepperYear(items, today, scope);

  const rawBand = mediumBand(scheme);
  const band = { height: rawBand.height, render: (entry: OnThisDayEntry) => rawBand.render(entry.item) };

  // Placed first in DOM order with `row` below `sm` and `row-reverse` from `sm` up, so the stepper
  // stays anchored at the leading edge on phones and at the trailing edge on desktop headers —
  // mounting `Today` or `Moments | Everything` never shifts `‹` or `›` out from under the pointer.
  const controls = (
    <Box
      sx={{
        display: "flex",
        flexDirection: { xs: "row", sm: "row-reverse" },
        flexWrap: "wrap",
        alignItems: "center",
        gap: 1,
      }}
    >
      <Box sx={STEPPER_SX}>
        <IconButton
          size="small"
          aria-label="Previous day"
          onClick={() => setDay(stepCalendarDay(day, -1, referenceYear))}
          sx={STEP_BUTTON_SX}
        >
          <ChevronLeft fontSize="small" />
        </IconButton>
        <Typography
          component="span"
          sx={DATE_LABEL_SX}
        >
          {dateLabel}
        </Typography>
        <IconButton
          size="small"
          aria-label="Next day"
          onClick={() => setDay(stepCalendarDay(day, 1, referenceYear))}
          sx={STEP_BUTTON_SX}
        >
          <ChevronRight fontSize="small" />
        </IconButton>
      </Box>
      {!isToday && (
        <Button
          size="small"
          variant="outlined"
          onClick={() => setDay(todayDay)}
          sx={KIT_OUTLINED_SX}
        >
          Today
        </Button>
      )}
      {hasBoth && (
        <SegmentedControl
          options={MODES}
          value={effectiveMode}
          onChange={setMode}
          ariaLabel="Show"
        />
      )}
    </Box>
  );

  return (
    <StatBand>
      <StatList
        icon={<Today />}
        title="On This Day"
        controls={controls}
        content={entries}
        count={cut}
        width={[12, 12, 12]}
        nameComponent={(entry) => entry.item.key}
        labelComponent={onThisDayLabels}
        band={band}
        stripShapeOf={(entry) => mediumToShape(entry.item.medium)}
        rowSizing={MIXED_CARD_SIZING}
        collapsedRows={1}
        empty={
          <Typography
            variant="body2"
            sx={EMPTY_SX}
          >
            {`Nothing on ${dateLabel} in past years.`}
          </Typography>
        }
        MediaComponent={OnThisDayMediaImage}
      />
    </StatBand>
  );
};

export default OnThisDay;
