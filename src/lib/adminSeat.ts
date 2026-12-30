/**
 * What a seat may do with students, so a screen never offers an action the
 * server will refuse. Mirrors PROVISIONING_WRITE_ROLES and GUIDANCE_WRITE_ROLES
 * in backend/routes/provisioning_routes.py; the server is the authority.
 *
 * A role that is not known (a seat outside the first page of a very large team)
 * keeps the action and lets the server decide. JS1-JS3 never do: see
 * canSeeJsStageCounts.
 */
import { JS_WRITE_ROLES } from "./jsStageIntelligence";

type Seat = { role?: string | null } | null | undefined;

const PROVISIONING_WRITE_ROLES = JS_WRITE_ROLES;
const GUIDANCE_WRITE_ROLES: readonly string[] = [...PROVISIONING_WRITE_ROLES, "counsellor", "course_advisor", "hod", "dean"];

const allows = (roles: readonly string[], seat: Seat) => !seat?.role || roles.includes(seat.role.trim());

/** Create, change, print or remove student accounts, and ask for consent. */
export const canManageStudents = (seat: Seat): boolean => allows(PROVISIONING_WRITE_ROLES, seat);

/** Save a guidance path for a student. */
export const canGuideStudents = (seat: Seat): boolean => allows(GUIDANCE_WRITE_ROLES, seat);

const ROLE_LABELS: Record<string, string> = { data_viewer: "viewer", hod: "head of department" };

/** A role in plain words for a sentence or meta line. */
export const seatRoleLabel = (role?: string | null): string =>
  role ? (ROLE_LABELS[role] ?? role.replace(/_/g, " ")) : "";
