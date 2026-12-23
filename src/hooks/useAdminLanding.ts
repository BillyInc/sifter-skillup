/**
 * What a signed-in admin's landing page depends on: their organisation, asked
 * from the server, and the last admin page on this device. Shared by the two
 * places that send a signed-in person to their home (`/` and the auth layout),
 * which pass no user id for anyone who is not an admin.
 *
 * When the organisation cannot be read the advisory Home is returned. That is
 * not a guess shown to anyone: AdminOrganizationGate holds the page and corrects
 * the address once the type is known.
 *
 * The result is tagged with the user it was read for. When the account changes
 * (signed out to signed in, or guest to account), `ready` is false on that very
 * render, so nobody is routed with the previous user's empty profile.
 */
import { useEffect, useState } from "react";
import { getEducatorProfile } from "@/lib/educatorProfile";
import { getAdminResume } from "@/lib/adminResume";
import { adminHomeForProfile } from "@/lib/adminAudience";

export function useAdminLanding(userId?: string | null): { ready: boolean; adminHref: string } {
  const [loaded, setLoaded] = useState<{ userId: string; adminHref: string } | null>(null);

  useEffect(() => {
    if (!userId) {
      setLoaded(null);
      return;
    }
    let active = true;
    void Promise.all([
      getEducatorProfile(userId).catch(() => null),
      getAdminResume(userId).catch(() => null),
    ]).then(([profile, resume]) => {
      if (active) setLoaded({ userId, adminHref: resume?.href ?? adminHomeForProfile(profile) });
    });
    return () => {
      active = false;
    };
  }, [userId]);

  const current = loaded && loaded.userId === userId ? loaded : null;
  return { ready: !userId || current !== null, adminHref: current?.adminHref ?? adminHomeForProfile(null) };
}
