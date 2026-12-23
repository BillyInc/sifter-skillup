/**
 * educatorProfile: which organisation the signed-in admin works in, and their
 * seat in it.
 *
 * The server is the only source. GET /api/institutions/me/team returns the
 * organisation behind the caller's active seat and the caller's role in it, so
 * the answer is the same after a sign-out, on a second device, and when the
 * account has several institutions (the server picks the seat every other
 * /api/institutions/me and provisioning call uses).
 *
 * Callers get one of three answers, and must not turn the last two into a type:
 *  - a profile: the organisation and role the server confirmed;
 *  - null: the server knows no active seat for this account;
 *  - a rejection: not known (offline, server error, signed in elsewhere).
 *
 * The answer is kept in memory for the page's lifetime, never read from the
 * device. The device copy written at onboarding only supplies the registry code
 * typed there, for the same organisation, and the name shown while a claim
 * waits (typedOrganizationName). It never supplies a type, a role or access.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { EducatorProfile, Organization, OrganizationTeam, OrganizationType } from "../types/institution";
import { request } from "./api";
import { checkedWriteHeaders } from "./onboardingDraft";

const KEY = "@levelup_educator_profile_v1";
/**
 * Sign-in and every admin page wait for this answer, so it does not get the
 * three minutes a catalogue read may take: past this, the page offers a retry.
 */
export const ORGANIZATION_TIMEOUT_MS = 15_000;
/** The server returns at most this many members of a team. */
const TEAM_PAGE = 200;
const ORGANIZATION_TYPES: readonly OrganizationType[] = ["secondary_school", "university", "tutorial_centre", "jamb_cafe"];
const ADMIN_ROLES: readonly string[] = ["owner", "dean", "institution_admin", "admin"];

let memory: { userId: string; answer: Promise<EducatorProfile | null> } | null = null;

function keyFor(userId?: string | null): string {
  return userId ? `${KEY}:${userId}` : KEY;
}

/** What this account typed at onboarding on this device; sign-out removes it. */
async function typedAtOnboarding(userId: string): Promise<Partial<EducatorProfile> | null> {
  try {
    return JSON.parse((await AsyncStorage.getItem(`${KEY}:${userId}`)) ?? "null") as Partial<EducatorProfile> | null;
  } catch {
    return null;
  }
}

/** The registry code typed at onboarding, if it was for this organisation. */
async function typedRegistryCode(userId: string, organizationId: string): Promise<string | undefined> {
  const typed = await typedAtOnboarding(userId);
  return typed?.organizationId === organizationId ? typed.registryCode : undefined;
}

/**
 * The organisation name this account typed on this device, or null. Only for
 * the sentence that says a claim is waiting: it proves nothing about access.
 */
export async function typedOrganizationName(userId: string): Promise<string | null> {
  const name = (await typedAtOnboarding(userId))?.organizationName;
  return typeof name === "string" && name.trim() ? name.trim() : null;
}

/** The server wants this session's admin security code before it answers (428). */
export function needsSecurityCode(error: unknown): boolean {
  return (error as { status?: number } | null)?.status === 428;
}

async function fetchProfile(userId: string): Promise<EducatorProfile | null> {
  // Throws when this browser's session now belongs to someone else, so one
  // account never gets another account's organisation.
  const headers = await checkedWriteHeaders(userId);
  const team = await request<OrganizationTeam | null>("/api/institutions/me/team", { ...(headers ? { headers } : {}), timeoutMs: ORGANIZATION_TIMEOUT_MS });
  const organization: Organization | null = team?.organization ?? null;
  if (!organization) {
    // Members without their organisation: it exists but was not read.
    if (team?.members?.length) throw new Error("Your organisation could not be read.");
    return null;
  }
  if (!ORGANIZATION_TYPES.includes(organization.type)) throw new Error("The organisation type is not known.");
  const members = team?.members ?? [];
  const seat = members.find((member) => member.userId === userId);
  // The server leaves the list empty when it could not read it. A seat outside
  // the first page of a very large team stays without a role.
  if (!seat && members.length < TEAM_PAGE) throw new Error("Your seat in this organisation could not be read.");
  return {
    accountType: seat && ADMIN_ROLES.includes(seat.role) ? "institution_admin" : "educator",
    organizationType: organization.type,
    organizationId: organization.id,
    organizationName: organization.officialName || organization.name,
    organizationAddress: organization.address ?? "",
    organizationCity: organization.city ?? undefined,
    organizationState: organization.state ?? undefined,
    organizationCountry: organization.country ?? undefined,
    role: seat?.role,
    registryCode:
      organization.jambCode || organization.nucCode || organization.moeApprovalNo || organization.cacNo ||
      (await typedRegistryCode(userId, organization.id)),
    providerSessionOnly: organization.type === "tutorial_centre" || organization.type === "jamb_cafe",
    verificationStatus: organization.verificationStatus,
    verificationMethod: organization.verificationMethod ?? undefined,
    verificationProofSubmittedAt: organization.verificationProofSubmittedAt ?? undefined,
  };
}

/**
 * The confirmed organisation profile, or null when the account has no active
 * seat. Rejects when it is not known; the next call asks again. `refresh` asks
 * the server even when an answer is held.
 */
export function getEducatorProfile(
  userId?: string | null,
  options: { refresh?: boolean } = {},
): Promise<EducatorProfile | null> {
  if (!userId) return Promise.resolve(null);
  if (memory?.userId === userId && !options.refresh) return memory.answer;
  const entry = { userId, answer: fetchProfile(userId) };
  memory = entry;
  // Only a confirmed organisation is kept; "none" and a failure are asked again.
  const forget = () => { if (memory === entry) memory = null; };
  entry.answer.then((profile) => { if (!profile) forget(); }, forget);
  return entry.answer;
}

/** Record what was typed at onboarding, and ask the server again for the organisation it created. */
export async function saveEducatorProfile(
  profile: EducatorProfile,
  userId?: string | null,
): Promise<void> {
  memory = null;
  try {
    await AsyncStorage.setItem(keyFor(userId), JSON.stringify(profile));
  } catch {
    // Non-fatal: onboarding still completes even if local persistence fails.
  }
}

export async function clearEducatorProfile(userId?: string | null): Promise<void> {
  memory = null;
  try {
    await AsyncStorage.removeItem(keyFor(userId));
    if (userId) {
      await AsyncStorage.removeItem(KEY);
    }
  } catch {
    // ignore
  }
}
