/**
 * Whether Opportunities has anything to open: a listing, a scholarship or an
 * application window that has not closed. The menu shows the destination only
 * then. Nothing is remembered after a failed read, so the next page asks again.
 * "Nothing to open" is asked again after a while, so new listings show up.
 */
import { useEffect, useState } from "react";
import { careerData } from "@/lib/careerData";

const ASK_AGAIN_AFTER_MS = 5 * 60 * 1000;
let known: boolean | null = null;
let knownAt = 0;
let asking: Promise<boolean | null> | null = null;

async function read(): Promise<boolean | null> {
  let failed = false;
  const asks = [
    async () => careerData.getOpportunities(),
    async () => careerData.getScholarships(),
    async () => {
      const windows = await careerData.getApplicationWindows();
      return { ...windows, data: windows.data?.filter((row) => row.status !== "closed") ?? null };
    },
  ];
  // One at a time: the first list that has something is enough.
  for (const ask of asks) {
    try {
      const answer = await ask();
      if (answer.status === "real" && answer.data?.length) return true;
      if (answer.status === "error") failed = true;
    } catch {
      failed = true;
    }
  }
  return failed ? null : false;
}

/** `page` is where the person is now: a read that failed is tried again on the next one. */
export function useHasOpportunities(enabled: boolean, page: string): boolean {
  const [has, setHas] = useState(known === true);
  useEffect(() => {
    if (!enabled) return undefined;
    if (known || (known === false && Date.now() - knownAt < ASK_AGAIN_AFTER_MS)) {
      setHas(known);
      return undefined;
    }
    let active = true;
    asking ??= read().then((answer) => {
      known = answer;
      knownAt = Date.now();
      asking = null;
      return answer;
    });
    void asking.then((answer) => { if (active) setHas(answer === true); });
    return () => { active = false; };
  }, [enabled, page]);
  return enabled && has;
}

/** For tests. */
export function forgetOpportunities() {
  known = null;
  asking = null;
}
