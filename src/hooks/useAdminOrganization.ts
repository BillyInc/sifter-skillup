import { createContext, useCallback, useEffect, useState } from "react";
import { getEducatorProfile, needsSecurityCode } from "@/lib/educatorProfile";
import type { EducatorProfile } from "@/types/institution";

export type AdminOrganizationState =
  /** Not answered yet, or the request failed: the organisation type is unknown. */
  | { status: "loading" | "error"; profile: null }
  /** The server answers only after this session's admin security code. */
  | { status: "code"; profile: null }
  /** The server knows no active seat for this account. */
  | { status: "none"; profile: null }
  | { status: "ready"; profile: EducatorProfile };

/** The profile AdminOrganizationGate confirmed, or null outside it and without a seat. */
export const AdminOrganizationContext = createContext<EducatorProfile | null>(null);

/** What the gate knows about the organisation, for pages that open without one. Null outside the gate. */
export const AdminOrganizationStatusContext = createContext<AdminOrganizationState["status"] | null>(null);

const LOADING: AdminOrganizationState = { status: "loading", profile: null };

/**
 * The signed-in admin's organisation, as the server returned it. The state is
 * tagged with the user it was read for, so a changed account reads as loading
 * on that very render instead of showing the previous account's organisation.
 */
export function useAdminOrganization(userId?: string | null): AdminOrganizationState & { retry: () => void } {
  const [held, setHeld] = useState<{ userId: string; state: AdminOrganizationState } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!userId) {
      setHeld(null);
      return undefined;
    }
    let active = true;
    const set = (state: AdminOrganizationState) => { if (active) setHeld({ userId, state }); };
    getEducatorProfile(userId, attempt ? { refresh: true } : undefined).then(
      (profile) => set(profile ? { status: "ready", profile } : { status: "none", profile: null }),
      (error) => set({ status: needsSecurityCode(error) ? "code" : "error", profile: null }),
    );
    return () => { active = false; };
  }, [userId, attempt]);

  const retry = useCallback(() => {
    setHeld(null);
    setAttempt((value) => value + 1);
  }, []);
  return { ...(held && held.userId === userId ? held.state : LOADING), retry };
}
