import { Box, Popper, Tooltip, type TooltipProps } from "@mui/material";
import type { Instance as PopperInstance } from "@popperjs/core";
import {
  cloneElement,
  useRef,
  useState,
  type MouseEvent,
  type MouseEventHandler,
  type ReactElement,
  type ReactNode,
} from "react";
import { HoverCardHoldContext } from "./hoverCardHold";
import type { OverlayAnchor } from "./HoverCardTooltip";

const MAT = 4;
const WIDTH = 500;
const CARD_WIDTH = `min(${WIDTH}px, calc(100vw - 16px))`;
const ENTER_DELAY = 120;
const LEAVE_DELAY = 150;

export interface HoverCardPopperProps {
  colour: string;
  title: ReactNode;
  placement?: TooltipProps["placement"];
  transparent?: boolean;
  dismissOnPress?: boolean;
  children: ReactElement<{ onClick?: MouseEventHandler<HTMLElement>; onMouseOver?: MouseEventHandler<HTMLElement> }>;
}

const HIDDEN_SX = { visibility: "hidden" } as const;
const TRANSPARENT_SX = { pointerEvents: "none" } as const;
const HIDDEN_TRANSPARENT_SX = { ...HIDDEN_SX, ...TRANSPARENT_SX } as const;

const popperSx = (hidden: boolean, transparent: boolean) =>
  hidden ? (transparent ? HIDDEN_TRANSPARENT_SX : HIDDEN_SX) : transparent ? TRANSPARENT_SX : undefined;

export const HoverCardPopper = ({
  colour,
  title,
  placement,
  transparent,
  dismissOnPress,
  children,
}: HoverCardPopperProps) => {
  const popper = useRef<PopperInstance | null>(null);
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [held, setHeld] = useState(0);
  const observe = (node: HTMLDivElement | null) => {
    if (!node) return;
    const observer = new ResizeObserver(() => void popper.current?.update());
    observer.observe(node);
    return () => observer.disconnect();
  };

  const showing = hovered && !pressed;

  return (
    <Tooltip
      arrow
      open={showing || held > 0}
      onOpen={() => setHovered(true)}
      onClose={() => setHovered(false)}
      enterDelay={ENTER_DELAY}
      enterNextDelay={ENTER_DELAY}
      leaveDelay={transparent ? 0 : LEAVE_DELAY}
      title={
        <HoverCardHoldContext.Provider
          value={{
            hold: () => setHeld((n) => n + 1),
            release: () => setHeld((n) => Math.max(0, n - 1)),
            dismiss: () => setHovered(false),
          }}
        >
          <div ref={observe}>{title}</div>
        </HoverCardHoldContext.Provider>
      }
      placement={placement}
      slotProps={{
        tooltip: {
          sx: (theme) => ({
            backgroundColor: colour,
            padding: `${MAT}px`,
            borderRadius: `${Number(theme.shape.borderRadius) + MAT}px`,
            boxShadow: theme.shadows[8],
            width: CARD_WIDTH,
            maxWidth: CARD_WIDTH,
          }),
        },
        arrow: { sx: { color: colour } },
        popper: {
          popperRef: popper,
          sx: popperSx(held > 0 && !showing, transparent ?? false),
          modifiers: [
            { name: "flip", options: { fallbackPlacements: ["top", "bottom"] } },
            { name: "preventOverflow", options: { altAxis: true, padding: 8 } },
          ],
        },
      }}
    >
      {transparent || dismissOnPress
        ? cloneElement(children, {
            onClick: (event: MouseEvent<HTMLElement>) => {
              setPressed(true);
              setHovered(false);
              children.props.onClick?.(event);
            },
            onMouseOver: (event: MouseEvent<HTMLElement>) => {
              if (pressed && event.currentTarget.contains(event.target as Node)) {
                setPressed(false);
                setHovered(false);
              }
              children.props.onMouseOver?.(event);
            },
          })
        : children}
    </Tooltip>
  );
};

const ARROW_SIZE = 10;

const OVERLAY_POPPER_SX = (theme: { zIndex: { tooltip: number } }) => ({
  zIndex: theme.zIndex.tooltip,
  pointerEvents: "none",
  '&[data-popper-placement*="top"] .HoverCardOverlay-arrow': {
    bottom: -ARROW_SIZE / 2,
  },
  '&[data-popper-placement*="bottom"] .HoverCardOverlay-arrow': {
    top: -ARROW_SIZE / 2,
  },
});

const ARROW_SX = {
  position: "absolute",
  width: ARROW_SIZE,
  height: ARROW_SIZE,
  "&::before": {
    content: '""',
    display: "block",
    width: "100%",
    height: "100%",
    transform: "rotate(45deg)",
    backgroundColor: "currentColor",
  },
} as const;

export const HoverCardOverlayPopper = ({
  anchorEl,
  colour,
  title,
}: {
  anchorEl: OverlayAnchor | null;
  colour: string | undefined;
  title: ReactNode;
}) => {
  const popper = useRef<PopperInstance | null>(null);
  const [arrowEl, setArrowEl] = useState<HTMLSpanElement | null>(null);
  const observe = (node: HTMLDivElement | null) => {
    if (!node) return;
    const observer = new ResizeObserver(() => void popper.current?.update());
    observer.observe(node);
    return () => observer.disconnect();
  };

  return (
    <Popper
      // Carries MUI's tooltip popper class so sub-page Escape navigation stands down while a
      // hover card is open and lets Escape close the card first.
      className="MuiTooltip-popper"
      open={Boolean(anchorEl && title)}
      anchorEl={anchorEl}
      popperRef={popper}
      placement="top"
      sx={OVERLAY_POPPER_SX}
      modifiers={[
        { name: "offset", options: { offset: [0, 10] } },
        { name: "arrow", enabled: Boolean(arrowEl), options: { element: arrowEl, padding: 8 } },
        { name: "flip", options: { fallbackPlacements: ["top", "bottom"] } },
        { name: "preventOverflow", options: { altAxis: true, padding: 8 } },
      ]}
    >
      <Box
        ref={observe}
        sx={(theme) => ({
          position: "relative",
          padding: `${MAT}px`,
          borderRadius: `${Number(theme.shape.borderRadius) + MAT}px`,
          boxShadow: theme.shadows[8],
          width: CARD_WIDTH,
          maxWidth: CARD_WIDTH,
        })}
        style={colour ? { backgroundColor: colour } : undefined}
      >
        <Box
          component="span"
          ref={setArrowEl}
          className="HoverCardOverlay-arrow"
          sx={ARROW_SX}
          style={colour ? { color: colour } : undefined}
        />
        <Box sx={{ position: "relative" }}>{title}</Box>
      </Box>
    </Popper>
  );
};
