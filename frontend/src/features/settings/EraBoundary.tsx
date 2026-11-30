import { Fragment, type ReactNode } from "react";
import { useEra } from "../../lib/format/era";

/** A different era means every date on screen changes: remount the pages so none keeps the old text. */
export function EraBoundary({ children }: { children: ReactNode }) {
  const era = useEra();

  return <Fragment key={era}>{children}</Fragment>;
}
