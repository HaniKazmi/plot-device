let shared: ResizeObserver | undefined;
const callbacks = new WeakMap<Element, Set<() => void>>();

const getObserver = (): ResizeObserver => {
  if (!shared) {
    shared = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const listeners = callbacks.get(entry.target);
        if (!listeners) continue;
        for (const listener of listeners) listener();
      }
    });
  }
  return shared;
};

/**
 * Observes an element's box size through one lazily created shared `ResizeObserver`, avoiding
 * dozens of individual observers across filmstrips, strips, and labels.
 */
export const observeResize = (element: Element, onResize: () => void): (() => void) => {
  let listeners = callbacks.get(element);
  const first = !listeners;
  if (!listeners) {
    listeners = new Set();
    callbacks.set(element, listeners);
  }
  listeners.add(onResize);
  if (first) getObserver().observe(element);

  return () => {
    const held = callbacks.get(element);
    if (!held) return;
    held.delete(onResize);
    if (held.size === 0) {
      callbacks.delete(element);
      shared?.unobserve(element);
    }
  };
};
