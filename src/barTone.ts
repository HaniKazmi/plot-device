import type { Theme } from "@mui/material";

/**
 * The kit's parts re-toned for a tab's own bar colour, for the one row that stands on one: the
 * page's rail drawn inside the phone's bottom bar (`BottomTabs.tsx`).
 */
export const onBarSx = (dark: boolean, ground: string) => (theme: Theme) => {
  const inkChannel = dark ? theme.vars.palette.text.primaryChannel : theme.vars.palette.primary.contrastTextChannel;
  const ink = `rgb(${inkChannel})`;
  const line = `rgba(${inkChannel} / 0.55)`;
  const wash = `rgba(${inkChannel} / 0.12)`;
  const onInk = dark ? ground : theme.vars.palette.primary.main;
  return {
    "& .MuiChip-root": { color: ink, borderColor: line, backgroundColor: "transparent" },
    "& .MuiChip-root svg": { color: ink },
    "& .MuiChip-filled.MuiChip-colorPrimary": { backgroundColor: ink, color: onInk },
    "& .MuiButton-root": { color: ink, borderColor: line, backgroundColor: "transparent" },
    "& .MuiButton-root .MuiButton-endIcon": { color: ink },
    "& .MuiBadge-badge": { backgroundColor: ink, color: onInk },
    "@media (hover: hover)": {
      "& .MuiChip-root:hover, & .MuiButton-root:hover": { backgroundColor: wash },
    },
  };
};
