import { useLayoutEffect, useRef, useState } from "react";
import { observeResize } from "./resizeObserver";

const useElementReading = <T extends Element, V>(read: (node: T) => V, initial: V) => {
  const ref = useRef<T>(null);
  const [value, setValue] = useState<V>(initial);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;

    const take = () => setValue(read(node));
    take();

    return observeResize(node, take);
  }, [read]);

  return [ref, value] as const;
};

const widthOf = (node: Element) => node.clientWidth;

/**
 * The width an element actually has, kept current as it changes. Answered as `undefined` until the
 * first layout-effect measurement before paint.
 */
export const useElementWidth = <T extends Element>() => useElementReading<T, number | undefined>(widthOf, undefined);

const lineCountOf = (node: HTMLElement) => {
  const lineHeight = parseFloat(getComputedStyle(node).lineHeight);
  return lineHeight > 0 ? Math.max(1, Math.round(node.getBoundingClientRect().height / lineHeight)) : 1;
};

/** How many lines an element's text runs to, kept current as its box resizes. */
export const useLineCount = <T extends HTMLElement>() => useElementReading<T, number>(lineCountOf, 1);
