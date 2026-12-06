import { createContext, useContext, useState, type ReactNode } from "react";
import type { CardMediaImageProps, TypedCardMediaImage } from "./Card";
import type { ArtworkShape } from "./cardArrangement";
import type { CardZoomScope } from "./cardHierarchy";
import { DrilldownDialog } from "./DrilldownDialog";
import { StatList, type GridListLayout, type StatListBaseProps } from "./Stats";
import { groupCaption, type DrilldownGroup } from "./statsData";

interface GroupMediaBinding {
  MediaComponent: TypedCardMediaImage<never>;
  colourOf: (top: never) => CardMediaImageProps["colour"];
}

const GroupMediaContext = createContext<GroupMediaBinding | null>(null);

const GroupFrontMedia = <T,>(cardProps: Omit<CardMediaImageProps, "image" | "alt"> & { item: DrilldownGroup<T> }) => {
  const binding = useContext(GroupMediaContext);
  if (!binding) return null;
  const Inner = binding.MediaComponent as TypedCardMediaImage<T>;
  const getColour = binding.colourOf as (top: T) => CardMediaImageProps["colour"];
  return (
    <Inner
      {...cardProps}
      item={cardProps.item.top}
      colour={getColour(cardProps.item.top)}
    />
  );
};

/**
 * A strip of grouped cards that drills into a group: each card fronts its group with the group's
 * biggest item, and opening one lists that group's members fullscreen.
 *
 * The card owns everything that is the same on every tab — the card being the group's own handle,
 * mounting the dialog only while a group is picked, and the key a drill-down card carries
 * (the option prefixes it, so switching category remounts the grid rather than reusing cards under
 * a different grouping). What a domain supplies is what varies: its groups, how a group and a
 * member label themselves, which badge a member wears, the artwork and the colour its fronting
 * item wears.
 */
export const GroupedStatList = <T,>(props: {
  icon: ReactNode;
  title: string;
  controls?: ReactNode;
  /** The category the groups were built under; it prefixes the drill-down's card keys. */
  option: string;
  /** The groups, already measured and ordered largest-first. */
  groups: DrilldownGroup<T>[];
  labelComponent: (group: DrilldownGroup<T>) => string[][];
  /** The colour a group's fronting item wears, in whatever vocabulary the option speaks. */
  colourOf: (top: T) => CardMediaImageProps["colour"];
  MediaComponent: TypedCardMediaImage<T>;
  /** The order the drill-down opens in, applied to the one group picked. */
  dialogSort: (items: T[]) => T[];
  nameOf: (item: T) => string;
  dialogLabelComponent: (item: T) => string[][];
  dialogChipComponent?: (item: T) => CardMediaImageProps["chip"];
  width: StatListBaseProps<T>["width"];
  /** Grouped cards are one shape and the strip a grid; the drill-down takes the second spans. */
  pictureWidth: GridListLayout["pictureWidth"];
  dialogPictureWidth: GridListLayout["dialogPictureWidth"];
  shape?: ArtworkShape;
  divider?: boolean;
  /** How many groups the collapsed strip holds, where the shell's default is the wrong number. */
  collapsed?: number;
  /**
   * When set (`"series"` or `"franchise"`), clicking a group card opens the unified Card dialog at
   * that scope directly rather than mounting a separate `DrilldownDialog`.
   */
  cardScope?: CardZoomScope;
}) => {
  const { option, colourOf, MediaComponent, dialogSort, nameOf, dialogPictureWidth, shape, cardScope } = props;
  const [dialogContent, setDialogContent] = useState<DrilldownGroup<T> | null>(null);

  const dialog =
    !cardScope && dialogContent ? (
      <DrilldownDialog
        title={dialogContent.name}
        onClose={() => setDialogContent(null)}
        // Sorted at open rather than when the groups are built, which would sort every category on
        // every render to serve the one being drilled into.
        content={dialogSort(dialogContent.all)}
        cardKey={(entry) => option + "-statslistcard-" + nameOf(entry)}
        labelComponent={props.dialogLabelComponent}
        chipComponent={props.dialogChipComponent}
        pictureWidth={dialogPictureWidth}
        shape={shape}
        MediaComponent={MediaComponent}
      />
    ) : null;

  const binding: GroupMediaBinding = {
    MediaComponent: MediaComponent as TypedCardMediaImage<never>,
    colourOf: colourOf as (top: never) => CardMediaImageProps["colour"],
  };

  return (
    <GroupMediaContext.Provider value={binding}>
      <StatList
        icon={props.icon}
        controls={props.controls}
        title={props.title}
        content={props.groups}
        collapsed={props.collapsed}
        // The whole card opens the group, at every width. The picture takes the meaning it already
        // carries — it fronts the group rather than being an item of it — and the footer's own ›
        // is the affordance, where a worded button in that footer stands the row a line taller than
        // the plain `StatList` rows beside it and ends the pair of cards at different heights.
        onOpen={cardScope ? undefined : setDialogContent}
        initialScopeOf={cardScope ? () => cardScope : undefined}
        chevron
        // The card names the group it opens, not the member whose picture and words it wears.
        openLabelOf={(entry) => `Open ${props.labelComponent(entry).flat().join(", ")}`}
        labelComponent={props.labelComponent}
        captionOf={(entry) => groupCaption(props.labelComponent(entry), entry.name)}
        MediaComponent={GroupFrontMedia}
        nameComponent={(entry) => entry.name}
        width={props.width}
        pictureWidth={props.pictureWidth}
        dialogPictureWidth={dialogPictureWidth}
        shape={shape}
        divider={props.divider}
      />
      {dialog}
    </GroupMediaContext.Provider>
  );
};
