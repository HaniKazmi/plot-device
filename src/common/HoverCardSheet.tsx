import { Box, SwipeableDrawer } from "@mui/material";
import type { ReactNode } from "react";
import { SheetBar, SheetGrabber } from "./SheetBar";
import { HoverCardHoldContext } from "./hoverCardHold";
import { sheetBarRow } from "./fullscreenSheet";

const MAT = 4;
const WIDTH = 500;
const SHEET_MAX_HEIGHT = "85dvh";

export const HoverCardOverlaySheet = ({
  open,
  colour,
  title,
  name,
  onClose,
  onExited,
}: {
  open: boolean;
  colour: string | undefined;
  title: ReactNode;
  name?: string;
  onClose: () => void;
  onExited: () => void;
}) => (
  <SwipeableDrawer
    anchor="bottom"
    open={open}
    onOpen={() => {}}
    onClose={onClose}
    disableSwipeToOpen
    slotProps={{
      root: { sx: { zIndex: "modal" } },
      transition: { appear: true, onExited },
      paper: {
        sx: {
          borderTopStyle: "solid",
          borderTopWidth: `${MAT}px`,
          maxHeight: SHEET_MAX_HEIGHT,
          paddingTop: name ? 0 : 1,
          paddingBottom: "env(safe-area-inset-bottom)",
        },
        style: colour ? { borderTopColor: colour } : undefined,
      },
    }}
  >
    {name ? (
      <SheetBar
        title={name}
        grabber
        onClose={onClose}
        sx={sheetBarRow}
      />
    ) : (
      <SheetGrabber />
    )}
    <HoverCardHoldContext.Provider value={{ hold: () => {}, release: () => {}, dismiss: onClose }}>
      <Box sx={{ maxWidth: WIDTH, marginInline: "auto", padding: 1 }}>{title}</Box>
    </HoverCardHoldContext.Provider>
  </SwipeableDrawer>
);
