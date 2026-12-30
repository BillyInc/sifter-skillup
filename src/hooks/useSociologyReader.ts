import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { isAdminAccount } from "@/lib/accountType";
import { ADMIN_EXPLORE_BASE, useExploreNav } from "@/lib/exploreNav";
import type { GuidanceRouteContext } from "@/lib/guidanceRouteContext";
import { hasOwnSociologyProgramme } from "@/lib/sociologyReader";
import { getStartingPoint } from "@/lib/startingPoint";

/**
 * False until the reader's own saved starting point is known, for guests, and
 * on every page an administrator opens. `now` holds the latest answer for a
 * handler that runs later than the render it was made in: undefined while it is
 * not known, so that a save does not take that for a no.
 */
export function useSociologyReader(context: Pick<GuidanceRouteContext, "guidanceStudentId" | "guidanceTarget">): { sociology: boolean; now: React.MutableRefObject<boolean | undefined> } {
  const { user } = useAuth();
  const adminPages = useExploreNav().base === ADMIN_EXPLORE_BASE;
  const forSomeoneElse = Boolean(context.guidanceStudentId || (context.guidanceTarget && context.guidanceTarget !== "self"));
  const readerId = adminPages || forSomeoneElse || user?.auth_provider === "guest" || isAdminAccount(user?.account_type)
    ? undefined : user?.id;
  const [answer, setAnswer] = useState<{ id: string; sociology: boolean }>();
  useEffect(() => {
    if (!readerId) return undefined;
    let active = true;
    void getStartingPoint(readerId).catch(() => null)
      .then((profile) => { if (active && profile) setAnswer({ id: readerId, sociology: hasOwnSociologyProgramme(profile) }); });
    return () => { active = false; };
  }, [readerId]);
  const known = readerId ? (answer?.id === readerId ? answer.sociology : undefined) : user ? false : undefined;
  const now = useRef(known);
  now.current = known;
  return { sociology: known === true, now };
}
