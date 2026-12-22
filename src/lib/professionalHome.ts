/**
 * Pure logic for the professional Home.
 *
 * Everything shown comes from what the person typed (their stack and goal,
 * kept on this device and, once they save it there, in their account) and from existing Explore destinations. Nothing is
 * inferred from a job title, scored or compared to a role: a comparison needs
 * a per-role capability contract that the current API does
 * not provide, so none is attempted here.
 */
import type { StartingPointProfile } from "../types/onboarding";
import { GOAL_COPY, type ProfessionalGoal, type ProfessionalStack } from "./professionalStack";

export function isProfessional(p: StartingPointProfile | null | undefined): boolean {
  return p?.userType === "professional";
}

export type ProfessionalHomeStatus =
  /** The stack is still being read. */
  | "loading"
  /** Nothing is stored on this device (new device, cleared data). */
  | "empty"
  | "ready";

export function professionalHomeStatus(input: {
  loaded: boolean;
  stack: ProfessionalStack | null;
  goal: ProfessionalGoal | undefined;
}): ProfessionalHomeStatus {
  if (!input.loaded) return "loading";
  const has = Boolean(input.stack && (input.stack.role || input.stack.items.length)) || Boolean(input.goal);
  return has ? "ready" : "empty";
}

export type ProfessionalActionKind = "search_roles" | "browse_fields";

export interface ProfessionalNextAction {
  kind: ProfessionalActionKind;
  label: string;
  description: string;
  /** Text handed to the existing Explore roles search. Only the typed role. */
  query?: string;
}

/** The one next useful action, by goal. Opens existing Explore destinations. */
export function professionalNextAction(
  goal: ProfessionalGoal | undefined,
  stack: ProfessionalStack | null,
): ProfessionalNextAction {
  const role = stack?.role?.trim();
  if (goal === "explore_transition") {
    return {
      kind: "browse_fields",
      label: "Browse fields and roles",
      description:
        "Look through fields and the roles in them to see what other work involves. This is for looking around, not a recommendation.",
    };
  }
  return role
    ? {
        kind: "search_roles",
        label: `Search Explore for “${role}”`,
        description:
          "See whether this role is in the catalogue and what the work around it includes. A different title may be listed under another name.",
        query: role,
      }
    : {
        kind: "search_roles",
        label: "Search roles in Explore",
        description: "Look up the role you work in, or one close to it, and see what the work around it includes.",
      };
}

export const PROFESSIONAL_GOAL_LABEL = (goal: ProfessionalGoal | undefined) =>
  goal ? GOAL_COPY[goal].label : null;

export const PROFESSIONAL_EMPTY_NOTE =
  "No stack is saved on this device. Your stack stays on the device where you entered it, so it may be missing after a sign-out or on a new device. Use Update my stack to describe your work again.";

/** When the server can store the stack and has none for this person. */
export const PROFESSIONAL_EMPTY_ACCOUNT_NOTE =
  "No stack is saved to your account or on this device. Use Update my stack to describe your work.";

export const PROFESSIONAL_COMPARE_NOTE =
  "Comparing your stack with a role is not available yet: roles do not record the skills, tools and methods needed to make a fair comparison, so nothing is shown rather than a guess.";
