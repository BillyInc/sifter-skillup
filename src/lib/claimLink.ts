/**
 * The claim code printed on a school's login card, carried between screens.
 *
 * The card opens `/settings/my-school?claim=CODE`. A signed-out student is sent
 * to create an account or sign in first, so the code travels with them in the
 * page address. It is deliberately not kept in browser storage: the address
 * survives a refresh, but the next person to open the app on a shared device
 * starts without it. Only this one parameter is carried, never the rest of the
 * original address.
 *
 * Never log the code or send it to analytics: it opens a student's account.
 */

/** Where the card points, and where an unused code can be entered again. */
export const CLAIM_PATH = "/settings/my-school";
export const CLAIM_HREF = "/(tabs)/settings/my-school";

const MAX_LENGTH = 64;
// Codes are letters and digits in hyphenated groups (SCHOOL-SS2-1A2B3C4D5E6F).
// The first group comes from the school's name, so accented letters can occur.
const CODE_RE = /^[A-Z0-9À-ÖØ-ɏḀ-ỿ]+(?:-[A-Z0-9À-ÖØ-ɏḀ-ỿ]+)*$/;

/** The code in upper case, or "" when the value cannot be a claim code. */
export function normaliseClaimCode(value: string | string[] | null | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== "string") return "";
  const code = raw.trim().toUpperCase();
  return code.length >= 6 && code.length <= MAX_LENGTH && CODE_RE.test(code) ? code : "";
}

/** `href` with the claim code added, or unchanged when there is no valid code. */
export function withClaimCode(href: string, value: string | string[] | null | undefined): string {
  const code = normaliseClaimCode(value);
  if (!code) return href;
  return `${href}${href.includes("?") ? "&" : "?"}claim=${encodeURIComponent(code)}`;
}

export const CLAIM_LEGAL_NOTE =
  "You opened a claim link from your school. After you create your account, the code on your card is used to connect it to the one your school set up.";
export const CLAIM_SIGN_UP_NOTE =
  "The claim code from your school's card is filled in below. It is used when you create your account. If the code is not yours, clear it first.";
export const CLAIM_SIGN_IN_NOTE =
  "The claim code from your school's card is filled in below. It is used when you log in. If the code is not yours, clear it first.";
