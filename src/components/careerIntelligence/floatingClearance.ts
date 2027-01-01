/**
 * Where the learning-plan dock sits, and the strip the shell keeps free for it
 * under the page, so the collapsed dock never covers what someone is reading.
 */
import { createContext } from "react";

/** Gap between the dock and the tab bar. */
export const DOCK_GAP = 14;
/** Distance from the bottom of a wide window, which has no tab bar. */
export const WIDE_DOCK_BOTTOM = 16;
/** The collapsed dock (56px) and 8px above it. */
export const DOCK_SPACE = 64;

/**
 * What the dock's host tells the open learning-plan tray: how tall it may be so
 * that its Minimize, Expand and Close buttons stay on screen. The tray reports
 * back when it is open. On a phone, where an open tray covers the page, it
 * closes when `section` changes. Null when the tray is not in the dock.
 */
export const DockRoomContext = createContext<{ maxHeight: number; setOpen: (open: boolean) => void; section?: string } | null>(null);
/** True while the shell shows the learning-plan dock. */
export const ShellDockContext = createContext(false);
