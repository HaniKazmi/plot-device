import { Link } from "@mui/material";
import { useContext, type MouseEvent, type ReactNode } from "react";
import { CardFranchiseSelectContext, CardSeriesSelectContext } from "./cardHierarchy";
import { FRANCHISE_KEY } from "./filterSchema";
import { FranchisePageContext } from "./franchiseUnion";
import { SERIES_KEY } from "./series";
import { openValue } from "./valueLayer";

/**
 * Names that lead somewhere: a franchise to its card, any other value of a filter category to
 * the layer of everything carrying it. Both wear one look — underlined faintly at rest rather than
 * only under a pointer, since a finger has no hover to find it by, and in the ink around it, so a
 * name on an artwork's ground keeps the card's own tones — and both stop their press there: a name
 * inside a card or a pressable row is asking for itself and not for whatever the row opens.
 */
const LINK_SX = {
  textDecorationColor: "color-mix(in srgb, currentColor 35%, transparent)",
  "@media (hover: hover)": { "&:hover": { textDecorationColor: "currentColor" } },
} as const;

/** The look on a button, which otherwise brings its own type, alignment and baseline. */
const BUTTON_LINK_SX = { ...LINK_SX, font: "inherit", textAlign: "inherit", verticalAlign: "baseline" } as const;

/** What every name-as-link shares, beside its press and its look. */
const LINK_PROPS = { color: "inherit", underline: "always" } as const;

/**
 * A franchise named so that it opens its card — zooming an already-open card for that franchise in
 * place, rendering plain words when already at its top scope, and opening the card layer otherwise.
 */
export const FranchiseLink = ({ franchise, children }: { franchise: string; children?: ReactNode }) => {
  const inCard = useContext(CardFranchiseSelectContext);
  const pages = useContext(FranchisePageContext);
  const words = children ?? franchise;
  const status = franchise ? (inCard?.status(franchise) ?? "outside") : "current";
  if (status === "current" || (status === "outside" && !pages.href(franchise))) return words;

  return (
    <Link
      component="button"
      type="button"
      {...LINK_PROPS}
      onClick={(event: MouseEvent) => {
        event.stopPropagation();
        if (status === "zoom" && inCard) {
          inCard.select(franchise);
          return;
        }
        openValue(FRANCHISE_KEY, franchise);
      }}
      sx={BUTTON_LINK_SX}
    >
      {words}
    </Link>
  );
};

/**
 * A value of a filter category — a genre, a platform, a director — named so that it opens the
 * layer of everything carrying it (`openValue`), the one the search box opens for that value when
 * it is typed. A button rather than an address, since what it opens is a layer over the page and
 * not a place.
 */
export const AttributeLink = ({
  category,
  value,
  children,
}: {
  category: string;
  value: string;
  children?: ReactNode;
}) => (
  <Link
    component="button"
    type="button"
    {...LINK_PROPS}
    onClick={(event: MouseEvent) => {
      event.stopPropagation();
      openValue(category, value);
    }}
    sx={BUTTON_LINK_SX}
  >
    {children ?? value}
  </Link>
);

/**
 * A series named inside an open card's ledger: zooms the card in place to its series overview when
 * the series holds `2+` entries, and renders plain words everywhere else.
 */
export const SeriesLink = ({ series, children }: { series: string; children?: ReactNode }) => {
  const inCard = useContext(CardSeriesSelectContext);
  const words = children ?? series;
  if (!series || inCard?.status(series) !== "zoom") return words;

  return (
    <Link
      component="button"
      type="button"
      {...LINK_PROPS}
      onClick={(event: MouseEvent) => {
        event.stopPropagation();
        inCard.select(series);
      }}
      sx={BUTTON_LINK_SX}
    >
      {words}
    </Link>
  );
};

/** A value of any category named as its way in: a franchise to its page, a series to its card scope, anything else to its layer. */
export const ValueLink = ({ category, value, children }: { category: string; value: string; children?: ReactNode }) =>
  category === FRANCHISE_KEY ? (
    <FranchiseLink franchise={value}>{children}</FranchiseLink>
  ) : category === SERIES_KEY ? (
    <SeriesLink series={value}>{children}</SeriesLink>
  ) : (
    <AttributeLink
      category={category}
      value={value}
    >
      {children}
    </AttributeLink>
  );
