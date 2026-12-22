/**
 * Room a page must leave under its last line so that what floats over it (the
 * notes button, the collapsed learning-plan dock) does not cover that line.
 * Phones and tablets only: both contexts stay false on wide web and in the Vite
 * shell, whose layouts are kept as they are.
 */
import { createContext, useContext } from "react";
import { useResponsive } from "../../hooks/useResponsive";

/** The notes button: 52px, 18px below it and 10px above. */
export const NOTES_FAB_SPACE = 80;
/** Gap under the dock when there is no notes button. */
export const DOCK_GAP = 14;
/** The collapsed dock (56px) and 8px above it. */
const DOCK_SPACE = 64;

/** True under a layout that floats the notes button over its pages. */
export const NotesFabContext = createContext(false);
/**
 * What the dock's host tells the open learning-plan tray: how tall it may be so
 * that its Minimize, Expand and Close buttons stay on screen. The tray reports
 * back when it is open. Null when the tray is not in the dock.
 */
export const DockRoomContext = createContext<{ maxHeight: number; setOpen: (open: boolean) => void } | null>(null);
/** True while the shell shows the learning-plan dock above its phone tab bar. */
export const PhoneDockContext = createContext(false);

export function useFloatingClearance(): number {
  const { isWeb, isDesktop } = useResponsive();
  const notes = useContext(NotesFabContext) && !(isWeb && isDesktop);
  const dock = useContext(PhoneDockContext);
  return (notes ? NOTES_FAB_SPACE : dock ? DOCK_GAP : 0) + (dock ? DOCK_SPACE : 0);
}
