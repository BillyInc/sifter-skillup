import { useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { resolveJsStage } from "@/lib/beforeYouChoose";
import { featureFlags } from "@/lib/featureFlags";
import { identifyProgrammes, recordOpenedProgramme } from "@/lib/schoolClasses";
import { getStartingPoint } from "@/lib/startingPoint";

/**
 * Remember, on this device only, a programme a JS3 student opened, so they can
 * check their school's classes against it. Nothing is read or kept for anyone
 * else. One that cannot be compared is kept too, so the student is told why
 * instead of being asked to open a programme they have just opened.
 */
export function useRecordOpenedProgramme(programmeId: string): void {
  const { user } = useAuth();
  const userId = user?.id;
  useEffect(() => {
    if (!featureFlags.jsUserTypes || !userId || !programmeId) return undefined;
    let active = true;
    void (async () => {
      if (resolveJsStage(await getStartingPoint(userId)) !== "js3" || !active) return;
      const [programme] = await identifyProgrammes(userId, [programmeId]);
      if (active && programme?.name) await recordOpenedProgramme(userId, { programmeId, name: programme.name });
    })().catch(() => undefined); // A convenience: the page itself must not notice.
    return () => {
      active = false;
    };
  }, [programmeId, userId]);
}
