/**
 * Signing out removes what this device kept for the account. A sign-out dialog
 * uses this to say what the account has not confirmed, before it is removed.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { flushQueue, keepOnSignOut, onQueueFlushed, onSavesChanged, signOutWork, type UnsentWork } from "@/lib/careerCache";

const count = (number: number, word: string) => (number ? [`${number} ${word}${number === 1 ? "" : "s"}`] : []);

function named(work: UnsentWork | null, guidance = "your latest guidance choices"): string | null {
  const parts = work ? [
    ...count(work.saves, "saved item"),
    ...count(work.removals, "removed item"),
    ...count(work.notes, "note"),
    ...(work.guidance ? [guidance] : []),
  ] : [];
  if (!parts.length) return null;
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0];
}

/** `work` waits on this device. `onItsWay` was sent and has no answer yet: signing out does not stop it. */
export function signOutWarning(work: UnsentWork | null, onItsWay: UnsentWork | null = null): string | null {
  // Two paths are two changes only when an older one was set aside here.
  const [waits, sending] = [named(work, onItsWay?.guidance ? "your earlier guidance choices" : undefined), named(onItsWay)];
  return [
    ...(waits ? [`Not confirmed on your account yet: ${waits}. If you sign out now, this device deletes these changes and cannot send them later.`] : []),
    ...(sending ? [`Still being sent to your account: ${sending}. If sending fails while Sifter is still open, this device keeps it for your next sign-in, unless another account signs in here first.`] : []),
  ].join(" ") || null;
}

/** Leaving stays possible when this device cannot say what waits. */
const readWarning = () => signOutWork().then(
  ({ waits, onItsWay, kept }) => ({ says: signOutWarning(waits, onItsWay), kept }),
  () => ({ says: null, kept: [] }),
);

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
      void readWarning().then(({ says }) => { if (active && mine === latest) show(says); });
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
    const { says, kept } = await readWarning();
    if (says && says !== read) {
      show(says);
      return false;
    }
    // From here on a request can fail before the sign-out is done.
    keepOnSignOut(kept);
    return true;
  }, [show]);

  return { warning, mayLeave };
}
