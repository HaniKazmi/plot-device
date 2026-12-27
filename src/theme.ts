import { createTheme } from "@mui/material";
import {
  COARSE_CONTROL_HEIGHT,
  CONTROL_HEIGHT,
  CONTROL_RADIUS,
  focusRingSx,
  kitControlSx,
  NUMERIC_LABEL_SX,
  primaryWash,
} from "./common/typography";
import { barColour, DARK_PAPER, type Tab } from "./tabs";
import type {} from "@mui/material/themeCssVarsAugmentation";

// The dark scheme's own text, named once so `getTheme`'s palette and its `AppBar` override read
// one literal rather than two copies that could drift.
const DARK_TEXT = "#e8eaed";

// Themes are cached per tab: building one walks both colour schemes, typography, shadows and
// the whole CSS-variable map, and a stable identity also stops the MUI tree re-evaluating `sx`
// on navigation. Keyed on the tab itself, a franchise's page wearing a tab of its own under the
// Omnibus's id (`franchiseTab`), so bounded by the tabs and the franchises the table colours.
const themeCache = new Map<Tab, ReturnType<typeof createTheme>>();

export const getTheme = (tab: Tab) => {
  const cached = themeCache.get(tab);
  if (cached) return cached;

  const { primaryColour, secondaryColour, darkBar } = tab;
  const theme = createTheme({
    cssVariables: true,
    // Both schemes are written out because `colorSchemes.light` replaces the top-level `palette`
    // rather than adding to it: a value named on one side only leaves the other on MUI's stock
    // blue, so the tab accent would silently vanish in dark mode.
    //
    // The surface values are the ramp the index at hani.fyi and the simkl status page also use.
    // None of the three can share a stylesheet — the status page serves under `default-src 'none'`
    // — so each holds its own copy, and a change here is a change in all three.
    colorSchemes: {
      light: {
        palette: {
          primary: { main: primaryColour },
          secondary: { main: secondaryColour },
          background: { default: "#f6f7f9", paper: "#ffffff" },
          text: { primary: "#1b1f24", secondary: "#6a737d" },
          divider: "#e1e4e8",
        },
      },
      dark: {
        palette: {
          // The bar's own `rule` rather than the primary that tint is mixed from. A primary is
          // solved against the white paper: on the dark one Games' carries 3.6:1 and Shows' 3.4,
          // enough for a band and short of what a lit segment's 12px word or a picker's lit edge
          // needs, where `rule` is that same hue solved lighter and clears 5:1 on the paper
          // (`DarkBar`, `tabs.ts`). The bar keeps the tint, through the `AppBar.darkBg` override
          // below; a chart's single-group series keeps the light literal, `Barchart` reading
          // `theme.palette` rather than `theme.vars`.
          primary: { main: darkBar.rule },
          secondary: { main: secondaryColour },
          background: { default: "#14171a", paper: DARK_PAPER },
          text: { primary: DARK_TEXT, secondary: "#9aa4af" },
          divider: "#2c3238",
          AppBar: { darkBg: darkBar.tint, darkColor: DARK_TEXT },
        },
      },
    },
    shape: { borderRadius: 8 },
    // `CssBaseline` otherwise sets Roboto, which is not loaded here and resolves to Helvetica.
    // `system-ui` is the one stack all three sites can name: the status page can load no webfont.
    typography: {
      fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
      // `h6` is the section-title role every card header takes, so weighting and tightening it
      // here is what makes a page of cards read as one set of headings rather than as whatever
      // each shell happened to ask for. 650 is a step above the body's semibold without reaching
      // the bold the panel titles inside a card use, which keeps a heading above its own content.
      h6: { fontWeight: 650, letterSpacing: "-0.01em" },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: (theme) => ({
          // The grey flash a mobile browser paints on every tap target is drawn at the target's
          // own box, so on a chart it lights a whole row group behind a bar a few pixels wide.
          // The app answers a tap with the card it opens, which is a stronger acknowledgement
          // than a flash. Inherited, so the body is the only place it has to be said.
          body: { WebkitTapHighlightColor: "transparent" },
          // What shows past the page's ends when a phone rubber-bands, and what Safari samples
          // for its status bar and extends under it: the tab's own bar colour, while the app bar
          // stands at the top. Both `html` and `body`, since Safari reads the body's and paints nothing
          // above the document's edge, so a bar reaching up past it shows nothing. At every
          // width: a desktop Safari rubber-bands too, and the app bar is what stands at the top
          // there as well. The dark half is stated under the same media query MUI emits the dark
          // palette in, there being no `colorSchemeSelector`.
          "html, body": {
            backgroundColor: barColour(tab, "light"),
            "@media (prefers-color-scheme: dark)": { backgroundColor: barColour(tab, "dark") },
          },
          // On iOS, the page's own ground once the bar has scrolled away (`useBarAway`,
          // `NavBar.tsx`): Safari's fade under the status bar then lies over the page's content,
          // where the bar's colour is a band of the tab's hue over cards it has nothing to do with.
          // iOS alone, `-webkit-touch-callout` being supported by iOS and iPadOS Safari and
          // nothing else: a desktop Safari tints a solid toolbar from the same colour, and there a
          // swap at one scroll offset flashes the whole toolbar from one colour to the other. The
          // attribute outranks both rules above, the dark one included, and the token answers per
          // scheme.
          "@supports (-webkit-touch-callout: none)": {
            "html[data-bar-away], html[data-bar-away] body": {
              backgroundColor: theme.vars.palette.background.default,
            },
          },
          // The page's ground moves onto the app's own root, the body having given it up: the
          // root is what the page is drawn in, and it stands at least a screen tall so a short
          // page does not end on the bar colour.
          "#root": {
            minHeight: "100svh",
            backgroundColor: theme.vars.palette.background.default,
          },
        }),
      },
      // A hairline instead of a raised edge, which is how the other two sites separate a card from
      // the page. Floating surfaces — menus, dialogs, popovers — keep their elevation: a shadow is
      // what says they sit above the content rather than in it, and a border cannot say that.
      MuiCard: {
        defaultProps: {
          variant: "outlined",
        },
        styleOverrides: {
          // Hover has to follow the variant, because the two have nothing in common to change: an
          // outlined card owns a border and no shadow, an elevation card the reverse. Setting the
          // border colour on a card that has no border is a rule that silently does nothing.
          //
          // Behind `hover: hover` because a touch screen has no leave event: the last card tapped
          // keeps its lit border until the next tap lands elsewhere, and a wall of cards ends up
          // with one apparently selected that the reader only scrolled past.
          root: ({ theme, ownerState }) => ({
            "@media (hover: hover)": {
              "&:hover":
                ownerState.variant === "outlined"
                  ? { borderColor: theme.vars.palette.primary.main }
                  : { boxShadow: theme.shadows[4] },
            },
          }),
        },
      },
      // Flattened, and `enableColorOnDark` stays off: the accent fills the bar at full strength in
      // the light scheme, and holding it at that strength against the dark page too would be the
      // light bar's own treatment redrawn on the wrong ground. The dark scheme instead takes each
      // tab's own 22% tint through the `AppBar.darkBg` override above, distinguishable from its
      // neighbours without paying that saturation cost.
      MuiAppBar: {
        defaultProps: {
          elevation: 0,
        },
      },
      // The segment: one of a small closed set, lit in the tab's own primary. The lit wash is
      // twice MUI's own `selectedOpacity`, which at 8% on the dark paper is a tint a reader has
      // to hunt for; the word turns primary and gains a weight with it, so the state survives
      // being read at 12px.
      MuiToggleButton: {
        styleOverrides: {
          root: ({ theme }) => ({
            ...kitControlSx(theme),
            color: theme.vars.palette.text.primary,
            backgroundColor: theme.vars.palette.background.paper,
            // Reset before the hover is stated, because MUI's own rule sits outside any pointer
            // query: a touch screen has no leave event, so the last segment tapped would keep
            // the hovered wash until another tap landed elsewhere and two would read as lit.
            "&:hover": { backgroundColor: theme.vars.palette.background.paper },
            "&.Mui-selected": {
              color: theme.vars.palette.primary.main,
              fontWeight: 600,
              backgroundColor: primaryWash(theme, 0.16),
              "&:hover": { backgroundColor: primaryWash(theme, 0.16) },
            },
            "@media (hover: hover)": {
              "&:hover": { backgroundColor: primaryWash(theme, 0.08) },
              "&.Mui-selected:hover": { backgroundColor: primaryWash(theme, 0.24) },
            },
          }),
        },
      },
      // The group's own corner, which MUI takes from `shape.borderRadius` — the card's 8, where
      // a control is a 6. The buttons inside square their touching edges off that value, so the
      // two have to agree or the group's outline steps at its ends.
      MuiToggleButtonGroup: {
        styleOverrides: {
          root: { borderRadius: CONTROL_RADIUS },
        },
      },
      // The action: one icon, one meaning — open as a layer, reveal in place, close. A square
      // the size of a segment, so a header's controls stand level whichever of the two they are.
      // The app bar states its own size (`NavBar.tsx`): the bar is a filled surface with nothing
      // beside its buttons to be level with, where a 28px square reads as a control that shrank.
      MuiIconButton: {
        styleOverrides: {
          root: ({ theme }) => ({
            width: CONTROL_HEIGHT,
            height: CONTROL_HEIGHT,
            padding: 0,
            borderRadius: CONTROL_RADIUS,
            "& .MuiSvgIcon-root": { fontSize: 18 },
            "&:hover": { backgroundColor: "transparent" },
            "@media (hover: hover)": { "&:hover": { backgroundColor: primaryWash(theme, 0.08) } },
            "@media (pointer: coarse)": { width: COARSE_CONTROL_HEIGHT, height: COARSE_CONTROL_HEIGHT },
            ...focusRingSx(theme),
          }),
        },
      },
      // The rail chip: navigation, and the one part of the kit drawn as a pill. Sized on the
      // small chip alone, which is what a rail asks for — a chip standing over artwork or in a
      // list of values is a label rather than a mark on a scale and keeps MUI's own size.
      MuiChip: {
        styleOverrides: {
          root: ({ theme }) => ({
            "& .MuiChip-label:empty": { paddingLeft: 0 },
            ...focusRingSx(theme),
          }),
          sizeSmall: {
            "@media (pointer: coarse)": {
              height: COARSE_CONTROL_HEIGHT,
              borderRadius: COARSE_CONTROL_HEIGHT / 2,
            },
            // Tabular figures because most of these labels are years: proportional digits change a
            // label's width with the numerals in it, so a row of them shifts sideways as the
            // highlight moves through it. On the label rather than the chip, since the chip's own
            // rule about an empty one has to keep outweighing this.
            "& .MuiChip-label": {
              ...NUMERIC_LABEL_SX,
              paddingLeft: 9,
              paddingRight: 9,
              "@media (pointer: coarse)": { paddingLeft: 11, paddingRight: 11 },
            },
          },
        },
      },
      // The worded action — a picker's own button, a count that is its own control. Only the
      // small size, which is the kit's: the app bar's buttons are the bar's furniture and stand
      // at the size a filled bar gives them.
      MuiButton: {
        styleOverrides: {
          sizeSmall: ({ theme }) => ({
            ...kitControlSx(theme),
            // A word carrying an action, against the segments' plain labels beside it.
            fontWeight: 600,
            // MUI's own floor is 64px, which pads "Date" out to twice its width in a header
            // where the controls are read as a row.
            minWidth: 0,
          }),
        },
      },
      // A menu item is read, not scanned: 14px against the kit's 12, since the menu is the one
      // surface where the options are stated in full rather than abbreviated to fit a row.
      MuiMenuItem: {
        styleOverrides: {
          root: { fontSize: 14 },
        },
      },
      MuiCardHeader: {
        styleOverrides: {
          content: {
            alignSelf: "flex-start",
          },
          root: {
            paddingBottom: 4,
          },
        },
      },
    },
  });

  themeCache.set(tab, theme);
  return theme;
};
