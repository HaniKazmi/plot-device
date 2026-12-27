import { ChevronRight } from "@mui/icons-material";
import { Box, CardContent, Divider, Stack, Typography } from "@mui/material";
import { SEAM_WIDTH, seamEdge, useArtworkPalette } from "./artworkPalette";
import { useCardArrangement } from "./cardArrangement";
import { stripCaption } from "./statsData";
import { LABEL_SX } from "./typography";

/**
 * The stacked `FooterComponent` at one line a row — its 10px insets, a caption line, a `subtitle2`
 * line and the seam.
 */
export const ROW_FOOTER_HEIGHT = 65;

const BESIDE_LABEL_LINES = 3;
const STRIP_CAPTION_LINE = 17;
const STRIP_CAPTION_INSET = 5;
const STRIP_CAPTION_LINES = 2;

export const STRIP_CAPTION_HEIGHT = SEAM_WIDTH + 2 * STRIP_CAPTION_INSET + STRIP_CAPTION_LINES * STRIP_CAPTION_LINE;

const FULL_WIDTH_NO_BASIS = { width: 0, minWidth: "100%" } as const;
const VERTICAL_FILL_SX = { position: "absolute", inset: 0, writingMode: "vertical-rl" } as const;

const STRIP_CAPTION_LINE_SX = {
  display: "block",
  fontWeight: 600,
  lineHeight: `${STRIP_CAPTION_LINE}px`,
  fontSize: 11,
  fontVariantNumeric: "tabular-nums",
} as const;

const CLOSING_CAPTION_LINE_SX = { display: "flex", alignItems: "center", columnGap: "2px" } as const;

const SPINE_TYPE_SX = {
  ...VERTICAL_FILL_SX,
  paddingY: `${STRIP_CAPTION_INSET + 1}px`,
  paddingX: `${STRIP_CAPTION_INSET}px`,
  overflow: "hidden",
  textAlign: "center",
} as const;

const SPINE_CHEVRON = 14;
const SPINE_TYPE_ABOVE_CHEVRON_SX = {
  ...SPINE_TYPE_SX,
  paddingBottom: `${STRIP_CAPTION_INSET + SPINE_CHEVRON}px`,
} as const;
const SPINE_CHEVRON_SX = {
  position: "absolute",
  bottom: `${STRIP_CAPTION_INSET}px`,
  left: "50%",
  transform: "translateX(-50%)",
  fontSize: SPINE_CHEVRON,
} as const;

const GROUP_NAME_SX = { minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" } as const;
const GROUP_FIGURE_SX = { flexShrink: 0 } as const;

export const FooterComponent = ({
  labels,
  divider,
  caption,
  captionText,
  chevron,
}: {
  labels: string[][];
  divider?: boolean;
  chevron?: boolean;
  caption?: boolean;
  captionText?: string[];
}) => {
  const palette = useArtworkPalette();
  const beside = useCardArrangement() === "beside";
  const lines = caption ? (captionText ?? stripCaption(labels)).slice(0, STRIP_CAPTION_LINES) : [];

  if (caption && beside && lines.length === 0 && !chevron) return null;
  if (caption && beside)
    return (
      <CardContent
        sx={{
          flex: "0 0 auto",
          width: Math.max(lines.length, 1) * STRIP_CAPTION_LINE + 2 * STRIP_CAPTION_INSET,
          padding: 0,
          ":last-child": { paddingBottom: 0 },
          position: "relative",
          backgroundColor: palette.ground,
          color: palette.onGround,
          ...seamEdge(palette, true),
        }}
      >
        <Box sx={chevron ? SPINE_TYPE_ABOVE_CHEVRON_SX : SPINE_TYPE_SX}>
          {lines.map((line) => (
            <Typography
              key={line}
              variant="caption"
              noWrap
              sx={STRIP_CAPTION_LINE_SX}
            >
              {line}
            </Typography>
          ))}
        </Box>
        {chevron && <ChevronRight sx={{ ...SPINE_CHEVRON_SX, color: palette.muted }} />}
      </CardContent>
    );

  if (caption)
    return (
      <CardContent
        sx={{
          ...FULL_WIDTH_NO_BASIS,
          height: STRIP_CAPTION_HEIGHT,
          padding: `${STRIP_CAPTION_INSET}px 6px`,
          ":last-child": { paddingBottom: `${STRIP_CAPTION_INSET}px` },
          overflow: "hidden",
          display: "flex",
          alignItems: "center",
          backgroundColor: palette.ground,
          color: palette.onGround,
          borderTop: palette.seam,
        }}
      >
        <Box sx={{ minWidth: 0, width: "100%" }}>
          {lines.map((line, index) => {
            const closing = chevron === true && index === lines.length - 1;

            return (
              <Typography
                key={line}
                variant="caption"
                noWrap={!closing}
                sx={[STRIP_CAPTION_LINE_SX, closing && CLOSING_CAPTION_LINE_SX]}
              >
                {closing ? (
                  <Box
                    component="span"
                    sx={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                  >
                    {line}
                  </Box>
                ) : (
                  line
                )}
                {closing && <ChevronRight sx={{ fontSize: 14, color: palette.muted, flexShrink: 0 }} />}
              </Typography>
            );
          })}
        </Box>
      </CardContent>
    );

  return (
    <CardContent
      sx={{
        padding: "10px",
        ":last-child": { paddingBottom: "10px" },
        ...(beside ? { flex: "1 1 0", minWidth: 0, display: "flex", flexDirection: "column" } : { width: "100%" }),
        ...(beside && { justifyContent: "center" }),
        backgroundColor: palette.ground,
        color: palette.onGround,
        ...seamEdge(palette, beside),
      }}
    >
      {labels.map((stacks, index) => {
        const closing = chevron && index === labels.length - 1;
        const row = (
          <Stack
            key={`stacks-${index}`}
            direction="row"
            divider={
              divider && !beside ? (
                <Divider
                  orientation="vertical"
                  flexItem
                  sx={{ borderColor: palette.line }}
                />
              ) : null
            }
            sx={{
              justifyContent: beside ? "flex-start" : stacks.length === 1 ? "center" : "space-between",
              columnGap: beside ? 0.75 : 1,
              flexWrap: closing && !beside ? "nowrap" : "wrap",
              color: index < labels.length - 1 ? palette.muted : undefined,
              ...(closing && { flex: "1 1 0", minWidth: 0 }),
            }}
          >
            {stacks.map((val, cell) => (
              <Typography
                key={val}
                variant={index < labels.length - 1 ? "caption" : "subtitle2"}
                sx={[
                  index < labels.length - 1 ? LABEL_SX : { fontWeight: 600 },
                  beside
                    ? {
                        lineHeight: 1.3,
                        overflowWrap: "break-word",
                        minWidth: 0,
                        display: "-webkit-box",
                        WebkitBoxOrient: "vertical",
                        WebkitLineClamp: BESIDE_LABEL_LINES,
                        overflow: "hidden",
                      }
                    : {
                        whiteSpace: "nowrap",
                        ...(index < labels.length - 1 && {
                          "@container (max-width: 210px)": { fontSize: 10, letterSpacing: "0.04em" },
                        }),
                      },
                  closing === true && !beside && stacks.length > 1 && (cell === 0 ? GROUP_NAME_SX : GROUP_FIGURE_SX),
                ]}
              >
                {val}
              </Typography>
            ))}
          </Stack>
        );

        return closing ? (
          <Box
            key={`stacks-${index}`}
            sx={{ display: "flex", alignItems: "center", columnGap: 0.5 }}
          >
            {row}
            <ChevronRight sx={{ fontSize: 18, color: palette.muted, flexShrink: 0 }} />
          </Box>
        ) : (
          row
        );
      })}
    </CardContent>
  );
};
