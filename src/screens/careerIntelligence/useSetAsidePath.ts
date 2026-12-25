/**
 * For a page that holds the guidance path and saves it whole. When the path it
 * is building on is set aside (the account's was changed elsewhere), the page
 * has to go back to the account's one: its next save would otherwise overwrite
 * it. The same goes for coming back after choosing in My World.
 */
import { useCallback, useEffect, useRef } from "react";
import { heldGuidancePath, onQueueFlushed } from "@/lib/careerCache";
import { careerData, type GuidanceReportPath } from "@/lib/careerData";

type Path = GuidanceReportPath["path"];
const heldId = () => heldGuidancePath().then((held) => held?.id, () => undefined);

/**
 * `onReload` gets the account's path, and whether another is waiting for the
 * learner's choice. The path is null when it could not be read: the page keeps
 * what it shows, and it is read again after the next send. Call the returned function when a choice is made, and what
 * it returns just before sending: false means the path was replaced since.
 */
export function useSetAsidePath(
  enabled: boolean,
  ownerId: string | undefined,
  pathname: string,
  onReload: (path: Path | null, waitingForChoice: boolean) => void,
): () => () => Promise<boolean> {
  const version = useRef(0);
  const checking = useRef<Promise<void>>(Promise.resolve());
  const known = useRef<Promise<string | undefined>>(Promise.resolve(undefined));
  const recheck = useRef<() => void>(() => undefined);
  const reload = useRef(onReload);
  reload.current = onReload;

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    known.current = heldId();
    const check = () => {
      checking.current = checking.current.then(async () => {
        const before = await known.current;
        const now = await heldId();
        if (!active || now === before) return;
        const saved = await careerData.getGuidancePath();
        if (!active) return;
        if (saved.status !== "real") {
          // Not an empty path: the learner's choices would seem to be gone.
          reload.current(null, Boolean(now));
          return;
        }
        known.current = Promise.resolve(now);
        version.current += 1;
        reload.current(saved.data?.path ?? {}, Boolean(now));
      }).catch(() => undefined);
    };
    recheck.current = check;
    const stop = onQueueFlushed(check);
    return () => {
      active = false;
      recheck.current = () => undefined;
      stop();
    };
  }, [enabled, ownerId]);

  // This page stays open under My World, where the learner makes the choice.
  useEffect(() => recheck.current(), [pathname]);

  return useCallback(() => {
    const madeOn = version.current;
    return async () => {
      await checking.current;
      return madeOn === version.current;
    };
  }, []);
}
