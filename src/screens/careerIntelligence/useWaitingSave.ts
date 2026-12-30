/**
 * A save made without a connection waits on this device, and the page says so.
 * When it has reached the account, that message is no longer true: this puts
 * the right one in its place. A message about anything else stays.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { careerAccount, heldGuidancePath, isCurrentAccount, lastQueuedGuidance, onQueueFlushed, waitingGuidancePath } from "@/lib/careerCache";
import { PATH_SET_ASIDE_NOTICE } from "@/lib/careerData";

export interface WaitingSave {
  /** What the page says while the save waits. */
  said: string;
  /** What is true once it has arrived. */
  then: string | null;
}

type SetNotice = (update: (current: string | null) => string | null) => void;

/**
 * Call the returned function with every save that waits, and with null when a
 * later one has arrived by itself. `onSettled` hears whether it reached the
 * account; if not, it was set aside for the learner to choose in My World.
 */
export function useWaitingSave(setNotice: SetNotice, onSettled?: (landed: boolean) => void): (save: WaitingSave | null) => void {
  const [waiting, setWaiting] = useState<WaitingSave | null>(null);
  const settled = useRef(onSettled);
  settled.current = onSettled;

  useEffect(() => {
    if (!waiting) return;
    let active = true;
    const account = careerAccount();
    const queued = lastQueuedGuidance();
    const check = () => {
      void (async () => {
        if (await waitingGuidancePath()) return;
        const held = await heldGuidancePath();
        const landed = !held || held.id === queued?.heldBefore;
        if (!active || !isCurrentAccount(account)) return;
        active = false;
        setNotice((current) => (current !== waiting.said ? current : landed ? waiting.then : PATH_SET_ASIDE_NOTICE));
        settled.current?.(landed);
        setWaiting(null);
      })().catch(() => undefined);
    };
    const stop = onQueueFlushed(check);
    if (queued) check(); // it may have been sent before this page began to listen
    return () => {
      active = false;
      stop();
    };
  }, [waiting, setNotice]);

  return useCallback((save) => setWaiting(save), []);
}
