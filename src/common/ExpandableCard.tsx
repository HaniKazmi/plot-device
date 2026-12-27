import { Fullscreen } from "@mui/icons-material";
import { Card, Dialog, IconButton, type SxProps, type Theme } from "@mui/material";
import type { ReactNode } from "react";
import { CutButton } from "./SelectionComponents";
import { SheetBar } from "./SheetBar";
import { useDialogMount } from "./useDialogMount";

/** How many cards an expanded strip or drill-down dialog shows before capping. */
export const EXPANDED_CARDS = 500;

/**
 * A card that can also present itself fullscreen.
 *
 * `renderContent` is called twice — once inline, once for the dialog — and is handed the
 * expand/collapse control to place wherever its header wants it. Only the body is gated on
 * `useDialogMount`'s `mounted`, so a strip of media cards is not built a second time behind a
 * closed dialog while the one `Dialog` this card holds stays where it is.
 */
export const ExpandableCard = ({
  renderContent,
  title,
  expandable: expandableProp,
  cutLabel,
  sx,
}: {
  renderContent: (isDialog: boolean, toggle: ReactNode) => ReactNode;
  /** What the layer is, for its bar. */
  title: string;
  expandable?: boolean;
  /** The worded cut, from `common/population.ts`'s `all`. */
  cutLabel?: string;
  sx?: SxProps<Theme>;
}) => {
  const expandable = expandableProp ?? true;
  const dialog = useDialogMount();

  const toggle = expandable ? (
    cutLabel ? (
      <CutButton
        label={cutLabel}
        onClick={dialog.show}
      />
    ) : (
      <IconButton
        aria-label="Expand"
        onClick={dialog.show}
      >
        <Fullscreen />
      </IconButton>
    )
  ) : null;

  return (
    <Card sx={sx}>
      {renderContent(false, toggle)}
      <Dialog
        open={dialog.open}
        fullScreen
        onClose={dialog.hide}
        slotProps={{ transition: { onExited: dialog.onExited } }}
      >
        {dialog.mounted && (
          <>
            <SheetBar
              title={title}
              onClose={dialog.hide}
            />
            {renderContent(true, null)}
          </>
        )}
      </Dialog>
    </Card>
  );
};
