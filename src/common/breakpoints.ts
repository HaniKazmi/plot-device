import { useMediaMatch } from "./mediaQuery";

/**
 * The two widths the app reads as values rather than writing as `sx` breakpoint keys, and nothing
 * else: everywhere a breakpoint only picks a style, the style carries it.
 *
 * Match MUI's default `sm` (600px) and `md` (900px) `down()` queries (`max-width: N - 0.05px`)
 * through one shared `matchMedia` listener each instead of a per-component subscription.
 */
const DOWN_SM = "(max-width:599.95px)";
const DOWN_MD = "(max-width:899.95px)";

/**
 * Whether the page is being read on a phone — below `sm`, the one width where a chart is not what
 * the reader came for.
 *
 * A media query rather than an `sx` breakpoint because the callers need the answer as a value: a
 * folded chart mounts nothing at all until it is opened, a dialog and a fullscreen sheet are
 * different trees rather than one tree at two sizes, and the tracked tabs put their charts after
 * their library **in DOM order**, which `useActiveSection` reads the page's order from. CSS can
 * hide a chart and it can reorder a flex container, and neither of those is any of these.
 */
export const usePhone = () => useMediaMatch(DOWN_SM);

/**
 * Whether a chart has the page to itself — below `md`, where `ChartPair` stacks rather than
 * standing its two charts side by side.
 *
 * The height a chart is drawn at follows from that, and it is read as a value rather than written
 * as an `sx` breakpoint because Highcharts sizes itself off its container's own height at the
 * moment it initialises: a percentage height on that container measures as the library's own 400px
 * default, and the chart is then drawn past the box holding it.
 */
export const useStackedCharts = () => useMediaMatch(DOWN_MD);
