/**
 * Signing out removes what this device kept for the account. A sign-out dialog
 * uses this to say what the account has not confirmed, before it is removed.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { flushQueue, onQueueFlushed, onSavesChanged, unsentWork, type UnsentWork } from "@/lib/careerCache";

const count = (number: number | undefined, word: string) => (number ? [`${number} ${word}${number === 1 ? "" : "s"}`] : []);

export function signOutWarning(work: UnsentWork | null): string | null {
  const parts = work ? [
    ...count(work.saves, "saved item"),
    ...count(work.removals, "removed item"),
    ...count(work.notes, "note"),
    ...count(work.noteEdits, "note edit"),
    ...count(work.noteDeletions, "note deletion"),
    ...count(work.versionDeletions, "guidance version deletion"),
    ...(work.guidance ? ["your latest guidance choices"] : []),
    ...(work.setup ? ["your set-up details"] : []),
    ...(work.others ?? []).map((other) => `your latest ${other} changes`),
  ] : [];
  if (!parts.length) return null;
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0];
  const one = parts.length === 1 && parts[0].startsWith("1 ");
  // "May": a request that was sent already can still arrive.
  return `Not confirmed on your account yet: ${list}. If you sign out now, ${one ? "it" : "they"} may be lost.`;
}

/** Leaving stays possible when this device cannot say what waits. */
const readWarning = () => unsentWork().then(signOutWarning).catch(() => null);

/**
 * `warning` is what the dialog says while it is `open`. Call `mayLeave` just
 * before signing out: false means that the learner has not read the present
 * warning yet, and that it is on screen now.
 */
export function useSignOutWarning(open: boolean): { warning: string | null; mayLeave: () => Promise<boolean> } {
  const [warning, setWarning] = useState<string | null>(null);
  const shown = useRef<string | null>(null);
  const show = useCallback((next: string | null) => {
    shown.current = next;
    setWarning(next);
  }, []);

  useEffect(() => {
    if (!open) {
      show(null);
      return undefined;
    }
    let active = true;
    let latest = 0;
    const look = () => {
      latest += 1;
      const mine = latest;
      void readWarning().then((next) => { if (active && mine === latest) show(next); });
    };
    look();
    // With a connection it can still be sent, and then there is nothing to warn about.
    const stops = [onQueueFlushed(look), onSavesChanged(look)];
    void flushQueue().catch(() => undefined);
    return () => {
      active = false;
      stops.forEach((stop) => stop());
    };
  }, [open, show]);

  const mayLeave = useCallback(async () => {
    const read = shown.current;
    const now = await readWarning();
    if (now && now !== read) show(now);
    return !now || now === read;
  }, [show]);

  return { warning, mayLeave };
}
