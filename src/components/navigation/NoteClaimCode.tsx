import { useGlobalSearchParams, usePathname } from "expo-router";
import { useEffect, useState } from "react";

import { normaliseClaimCode } from "@/lib/claimLink";

/** The school claim code in the address, when the page open now is `path`. */
export function useClaimInAddress(path: string): string {
  const pathname = usePathname();
  const { claim } = useGlobalSearchParams<{ claim?: string | string[] }>();
  return pathname === path ? normaliseClaimCode(claim) : "";
}

/**
 * Shown by a layout while the session is being checked. The router drops the
 * page's parameters in that moment (its navigator is not on screen), so the
 * code is noted from the first render. In memory only: nothing is stored.
 */
export function NoteClaimCode({ path, onNote }: { path: string; onNote: (code: string) => void }) {
  const [code] = useState(useClaimInAddress(path));
  useEffect(() => {
    if (code) onNote(code);
  }, [code, onNote]);
  return null;
}
