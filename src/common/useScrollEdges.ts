import { useEffect, useRef, useState } from "react";
import { observeResize } from "./resizeObserver";

/**
 * Which ends of a horizontal scroller have content past them.
 *
 * Two rows on the page scroll sideways and hide their scrollbar — the section rail, where a bar
 * under a row of chips costs as much height as the row, and the gallery's shelves, where the strip
 * reserves room for one the platform then declines to draw. macOS Chrome uses overlay scrollbars
 * that appear only while scrolling, and no CSS opts out of that: `scrollbar-width` and
 * `::-webkit-scrollbar` both leave `offsetHeight - clientHeight` at zero. So a row of twenty
 * pictures shows six, and the only thing saying so is that the sixth is cut off.
 *
 * The answer is a pair of booleans rather than a rendered treatment: the callers fade into
 * different grounds — the rail sits on the page, the strips inside a card — and `ScrollFade` is
 * where the painting lives. What is genuinely shared here is the measuring.
 */
export interface ScrollEdges {
  /** Content scrolled off the leading edge, so there is something to go back to. */
  start: boolean;
  /** Content past the trailing edge, which is the one that says a row is longer than it looks. */
  end: boolean;
}

/**
 * A single pixel of slack at each end.
 *
 * `scrollLeft` is fractional under a zoom or a device pixel ratio that is not a whole number, so a
 * row scrolled fully to its end lands a fraction short of `scrollWidth - clientWidth` and an exact
 * comparison leaves the trailing fade lit for ever.
 */
const EDGE_SLACK = 1;

export const useScrollEdges = <T extends HTMLElement>() => {
  const ref = useRef<T>(null);
  const attached = useRef<T | null>(null);
  const teardown = useRef<(() => void) | undefined>(undefined);
  // Each edge is its own state, so a scroll that crosses neither — which is most of them — sets
  // the values already held and re-renders nothing.
  const [start, setStart] = useState(false);
  const [end, setEnd] = useState(false);

  // Syncs listeners whenever the ref attaches or moves to a new element (e.g. a chart that renders
  // null while empty and mounts its scroller once rows arrive), doing zero layout reads when the
  // node has not changed. Observes both the scroller and its direct element children so width
  // changes inside a single-wrapper scroller (picker labels, timeline span changes, async cards)
  // update edge fades without per-render layout reads.
  useEffect(() => {
    const node = ref.current;
    if (node === attached.current) return;
    teardown.current?.();
    teardown.current = undefined;
    attached.current = node;
    if (!node) return;

    let frame = 0;
    const measure = () => {
      frame = 0;
      setStart(node.scrollLeft > EDGE_SLACK);
      setEnd(node.scrollLeft + node.clientWidth < node.scrollWidth - EDGE_SLACK);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };

    const childObservers = new Map<Element, () => void>();
    const syncChildren = () => {
      const current = new Set<Element>();
      for (const child of node.children) {
        current.add(child);
        if (!childObservers.has(child)) childObservers.set(child, observeResize(child, schedule));
      }
      for (const [child, unobserve] of childObservers) {
        if (!current.has(child)) {
          unobserve();
          childObservers.delete(child);
        }
      }
    };

    measure();
    syncChildren();
    node.addEventListener("scroll", schedule, { passive: true });
    const unobserveSelf = observeResize(node, schedule);
    const mutations = new MutationObserver(() => {
      syncChildren();
      schedule();
    });
    mutations.observe(node, { childList: true });

    teardown.current = () => {
      if (frame) cancelAnimationFrame(frame);
      node.removeEventListener("scroll", schedule);
      unobserveSelf();
      for (const unobserve of childObservers.values()) unobserve();
      childObservers.clear();
      mutations.disconnect();
    };
  });

  useEffect(
    () => () => {
      teardown.current?.();
      teardown.current = undefined;
      attached.current = null;
    },
    [],
  );

  return [ref, { start, end }] as const;
};
