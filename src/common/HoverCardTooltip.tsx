import type { TooltipProps } from "@mui/material";
import {
  cloneElement,
  lazy,
  Suspense,
  useEffect,
  type MouseEventHandler,
  type ReactElement,
  type ReactNode,
} from "react";
import { useCoarsePointer } from "./useCoarsePointer";
import { useDialogMount } from "./useDialogMount";

const loadPopper = () => import("./HoverCardPopper");
const loadSheet = () => import("./HoverCardSheet");

const LazyHoverCardPopper = lazy(() => loadPopper().then((module) => ({ default: module.HoverCardPopper })));
const LazyOverlayPopper = lazy(() => loadPopper().then((module) => ({ default: module.HoverCardOverlayPopper })));
const LazyOverlaySheet = lazy(() => loadSheet().then((module) => ({ default: module.HoverCardOverlaySheet })));

export const HOVER_CARD_ENTER_DELAY = 120;

/**
 * DOM element or Popper virtual element (`getBoundingClientRect` + optional `contextElement`).
 * Using a virtual anchor computed from the chart's own `<svg>` rect avoids WebKit/Safari's
 * `getBoundingClientRect` bugs on `<foreignObject>` and CSS-transformed `<g>` descendants.
 */
export type OverlayAnchor = {
  getBoundingClientRect: () => DOMRect;
  contextElement?: Element;
};

interface HoverCardProps {
  /** The bar's fill, which the mat and the arrow are drawn in. */
  colour: string;
  title: ReactNode;
  /**
   * What the card is about, for the sheet's own bar — every layer names itself and carries a ✕.
   * A caller whose marks hold nothing but a tooltip node leaves it off and the sheet is the
   * grabber alone: a bar stating nothing spends 48px of the screen saying so.
   */
  name?: string;
  placement?: TooltipProps["placement"];
  /**
   * Whether the card should ignore the pointer.
   */
  transparent?: boolean;
  /**
   * Whether pressing the anchor itself should put the hover card away immediately.
   */
  dismissOnPress?: boolean;
  /**
   * Whether the reader is pointing with a finger, where a chart has already asked.
   */
  coarse?: boolean;
  children: ReactElement<{ onClick?: MouseEventHandler<HTMLElement>; onMouseOver?: MouseEventHandler<HTMLElement> }>;
}

/**
 * How every chart in the app mounts an item's hover card.
 *
 * Splits the desktop Popper (`@popperjs/core` + MUI `Tooltip`) and touch bottom-sheet
 * (`SwipeableDrawer`) into separate lazy chunks so phones never download Popper and desktops never
 * download Drawer.
 */
export const HoverCardTooltip = (props: HoverCardProps) =>
  props.coarse === undefined ? (
    <DetectedHoverCard {...props} />
  ) : props.coarse ? (
    <EagerTouchHoverCard {...props} />
  ) : (
    <DesktopHoverCard {...props} />
  );

const DetectedHoverCard = (props: HoverCardProps) =>
  useCoarsePointer() ? <EagerTouchHoverCard {...props} /> : <DesktopHoverCard {...props} />;

/**
 * Keeps the touch click interceptor eager so a tap always opens the bottom sheet rather than
 * falling through to the child's own press handler, and loads `SwipeableDrawer` only when opened.
 */
const EagerTouchHoverCard = ({ colour, title, name, children }: HoverCardProps) => {
  const sheet = useDialogMount();

  return (
    <>
      {cloneElement(children, title ? { onClick: sheet.show } : {})}
      {sheet.mounted && (
        <Suspense fallback={null}>
          <LazyOverlaySheet
            open={sheet.open}
            colour={colour}
            title={title}
            name={name}
            onClose={sheet.hide}
            onExited={sheet.onExited}
          />
        </Suspense>
      )}
    </>
  );
};

const DesktopHoverCard = ({ colour, title, placement, transparent, dismissOnPress, children }: HoverCardProps) => (
  <Suspense fallback={children}>
    <LazyHoverCardPopper
      colour={colour}
      title={title}
      placement={placement}
      transparent={transparent}
      dismissOnPress={dismissOnPress}
    >
      {children}
    </LazyHoverCardPopper>
  </Suspense>
);

/**
 * Single shared hover-card overlay for dense charts (such as `Timeline`) that delegate pointer and
 * tap events on the chart container rather than mounting one `HoverCardTooltip` per bar.
 */
export const HoverCardOverlay = ({
  coarse,
  anchorEl,
  sheetOpen,
  sheetMounted,
  colour,
  title,
  name,
  onCloseSheet,
  onSheetExited,
}: {
  coarse: boolean;
  /** Hovered mark on desktop, or `null` when idle. */
  anchorEl: OverlayAnchor | null;
  sheetOpen: boolean;
  sheetMounted: boolean;
  colour: string | undefined;
  title: ReactNode;
  name?: string;
  onCloseSheet: () => void;
  onSheetExited: () => void;
}) => {
  // Warm the desktop popper chunk when the chart mounts so the first hover opens on schedule.
  useEffect(() => {
    if (!coarse) void loadPopper().catch(() => {});
  }, [coarse]);

  if (coarse) {
    return sheetMounted ? (
      <Suspense fallback={null}>
        <LazyOverlaySheet
          open={sheetOpen}
          colour={colour}
          title={title}
          name={name}
          onClose={onCloseSheet}
          onExited={onSheetExited}
        />
      </Suspense>
    ) : null;
  }

  return anchorEl && title ? (
    <Suspense fallback={null}>
      <LazyOverlayPopper
        anchorEl={anchorEl}
        colour={colour}
        title={title}
      />
    </Suspense>
  ) : null;
};
