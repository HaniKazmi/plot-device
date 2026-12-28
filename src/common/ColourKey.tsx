import { Box, ButtonBase, Stack, Typography, useTheme, type Theme } from "@mui/material";
import { Close } from "@mui/icons-material";
import { INLINE_SWATCH_SIZE, Swatch } from "./Swatch";
import type { ReactNode } from "react";
import { focusRingSx, LABEL_SX, primaryWash } from "./typography";

const PILL_BASE_SX = {
  display: "inline-flex",
  alignItems: "center",
  gap: 0.625,
  padding: "2px 8px 2px 6px",
  borderRadius: 999,
  border: "1px solid transparent",
  transition: "opacity 0.15s, background-color 0.15s, border-color 0.15s",
  "@media (hover: hover)": {
    "&:hover": { backgroundColor: "action.hover" },
  },
} as const;

const pillSelectedSx = (theme: Theme) => ({
  backgroundColor: primaryWash(theme, 0.14),
  borderColor: theme.vars.palette.primary.main,
  color: theme.vars.palette.primary.main,
  "@media (hover: hover)": {
    "&:hover": { backgroundColor: primaryWash(theme, 0.22) },
  },
});

const BORDERED_SX = {
  borderBottom: 1,
  borderColor: "divider",
  paddingTop: 0.25,
  paddingBottom: 1.25,
} as const;

/**
 * A colour vocabulary's legend: the field it speaks, then a swatch and a word per value drawn.
 *
 * Every surface colouring its marks by a field the page does not otherwise spell out draws one
 * under its header — the library's card borders, a timeline coloured by whatever its select says.
 * Naming the field alone ("border · status") tells a reader that the colours mean something without
 * telling them what any of them means; a row of dots and words is a legend a reader can read the
 * marks by. Where the field is the reader's to choose, the picker choosing it leads the row in the
 * field's place, so the setting stands beside the colours it sets.
 *
 * When `onSelect` or `onHover` is given, each entry acts as a tactile pill: hovering dims marks
 * outside that bucket (where the pointer can hover), and pressing isolates it until pressed again.
 */
export const ColourKey = ({
  field,
  entries,
  control,
  highlighted,
  selected,
  onHover,
  onSelect,
  bordered,
}: {
  field: string;
  entries: readonly { value: string; colour: string }[];
  /** The picker choosing the field, which stands in the field's name where a surface offers one. */
  control?: ReactNode;
  /** The bucket currently focused by hover or pin; non-matching entries fade back. */
  highlighted?: string | null;
  /** The bucket pinned by a press, drawn with an active border and wash. */
  selected?: string | null;
  onHover?: (value: string | null) => void;
  onSelect?: (value: string) => void;
  /** Draws a hairline bottom rule separating the key strip from the chart body below it. */
  bordered?: boolean;
}) => {
  const theme = useTheme();
  const interactive = !!(onSelect || onHover);

  return (
    <Stack
      direction="row"
      spacing={interactive ? 0.5 : 1.5}
      sx={[
        { alignItems: "center", flexWrap: "wrap", rowGap: 0.5, paddingX: 2, paddingBottom: 1 },
        bordered ? BORDERED_SX : false,
      ]}
    >
      <Box sx={interactive && entries.length > 0 ? { marginRight: 0.75 } : undefined}>
        {control ?? (
          <Typography
            variant="caption"
            sx={{ ...LABEL_SX, color: "text.secondary" }}
          >
            {field}
          </Typography>
        )}
      </Box>
      {entries.map((entry) => {
        if (!interactive) {
          return (
            <Stack
              key={entry.value}
              direction="row"
              spacing={0.5}
              sx={{ alignItems: "center" }}
            >
              <Swatch
                colour={entry.colour}
                size={INLINE_SWATCH_SIZE}
              />
              <Typography variant="caption">{entry.value}</Typography>
            </Stack>
          );
        }

        const isSelected = selected === entry.value;
        const isDimmed = highlighted != null && highlighted !== entry.value;

        return (
          <ButtonBase
            key={entry.value}
            aria-pressed={isSelected}
            onClick={onSelect ? () => onSelect(entry.value) : undefined}
            onMouseEnter={onHover ? () => onHover(entry.value) : undefined}
            onMouseLeave={onHover ? () => onHover(null) : undefined}
            sx={[PILL_BASE_SX, focusRingSx(theme), isSelected ? pillSelectedSx(theme) : false]}
            style={{ opacity: isDimmed ? 0.35 : 1 }}
          >
            <Swatch
              colour={entry.colour}
              size={INLINE_SWATCH_SIZE}
            />
            <Typography
              variant="caption"
              sx={{ fontWeight: isSelected ? 600 : 400, lineHeight: 1.3 }}
            >
              {entry.value}
            </Typography>
            {isSelected && <Close sx={{ fontSize: 12, marginLeft: -0.125, opacity: 0.8 }} />}
          </ButtonBase>
        );
      })}
    </Stack>
  );
};
