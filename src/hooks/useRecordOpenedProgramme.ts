import { useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { resolveJsStage } from "@/lib/beforeYouChoose";
import { careerData } from "@/lib/careerData";
import { featureFlags } from "@/lib/featureFlags";
import { recordOpenedProgramme } from "@/lib/schoolClasses";
import { getStartingPoint } from "@/lib/startingPoint";

/**
 * Remember, on this device only, a programme a JS3 student opened, so they can
 * check their school's classes against it. Nothing is read or kept for anyone
 * else, and nothing is sent anywhere. Only a programme with a JAMB record is
 * kept: no other id can be compared.
 */
export function useRecordOpenedProgramme(programmeId: string): void {
  const { user } = useAuth();
  const userId = user?.id;
  useEffect(() => {
    if (!featureFlags.jsUserTypes || !userId || !programmeId) return undefined;
    let active = true;
    void (async () => {
      if (resolveJsStage(await getStartingPoint(userId)) !== "js3" || !active) return;
      const programme = (await careerData.getJambProgramme(programmeId)).data;
      if (active && programme?.jambName) {
        await recordOpenedProgramme(userId, { jambProgrammeId: programme.jambProgrammeId ?? programmeId, name: programme.jambName });
      }
    })().catch(() => undefined); // A convenience: the page itself must not notice.
    return () => {
      active = false;
    };
  }, [programmeId, userId]);
}
