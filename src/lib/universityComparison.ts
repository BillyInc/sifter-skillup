/**
 * The universities picked for comparison. The university list and each
 * university's own page are separate pages, so the choice is kept here and both
 * show the same. It is only for looking: it is never part of the learning plan.
 */
import { useCallback, useSyncExternalStore } from "react";

const NONE: string[] = [];
const picked = new Map<string, string[]>();
const pages = new Map<string, Set<() => void>>();

/** `key`: whose comparison it is, and for which programme. It is forgotten once no page of it is open. */
export function useUniversityComparison(key: string): [string[], (schoolId: string) => void] {
  const listen = useCallback((tell: () => void) => {
    const open = pages.get(key) ?? new Set();
    pages.set(key, open.add(tell));
    return () => {
      open.delete(tell);
      // One page can take the place of another.
      setTimeout(() => { if (!open.size) { picked.delete(key); pages.delete(key); } }, 0);
    };
  }, [key]);
  const read = () => picked.get(key) ?? NONE;
  const ids = useSyncExternalStore(listen, read, read);
  const toggle = useCallback((schoolId: string) => {
    const now = picked.get(key) ?? NONE;
    picked.set(key, now.includes(schoolId) ? now.filter((id) => id !== schoolId) : [...now, schoolId]);
    pages.get(key)?.forEach((tell) => tell());
  }, [key]);
  return [ids, toggle];
}
