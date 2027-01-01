/** The route a learner has chosen so far, for the My World card: what it holds and the page that opens it. */
import type { GuidancePath } from "./guidanceSave";
import type { ExploreNav } from "./exploreNav";
import type { GuidanceRouteContext } from "./guidanceRouteContext";
import { neutralSavedName, storedSavedName, type NameableSavedItem } from "./savedItemNames";

type Entry = Record<string, unknown>;
type Nav = Parameters<ExploreNav["role"]>[0];

export const MY_WORLD_PATH = "/(tabs)/myworld";

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const entries = (value: unknown): Entry[] => (Array.isArray(value) ? value.filter((entry): entry is Entry => Boolean(entry && typeof entry === "object")) : []);
/** The newest choice is stored last. */
const latest = (value: unknown) => entries(value).filter((entry) => text(entry.id)).at(-1);

export interface RouteRow { label: string; value: string }

const items = (value: unknown, entityType: NameableSavedItem["entityType"]): NameableSavedItem[] =>
  entries(value).map((entry) => ({ entityType, entityId: text(entry.id), label: text(entry.name) }));

/** The stored fields, areas and roles, for looking up a name that was not stored. */
export const currentRouteItems = (path: GuidancePath): NameableSavedItem[] =>
  [...items(path.domains, "domain"), ...items(path.subgroups, "subgroup"), ...items(path.roles, "role")].filter((item) => item.entityId);

/** Only the choices that are really stored, in the order they are made. One whose name is not known is left out. */
export function currentRouteRows(path: GuidancePath, nameOf: (item: NameableSavedItem) => string = (item) => storedSavedName(item) ?? ""): RouteRow[] {
  const names = (value: unknown, type: NameableSavedItem["entityType"]) => items(value, type)
    .map((item) => ({ item, name: nameOf(item) })).filter(({ item, name }) => name && name !== neutralSavedName(item)).map(({ name }) => name);
  const row = (one: string, many: string, values: string[]): RouteRow[] =>
    (values.length ? [{ label: values.length > 1 ? many : one, value: values.join(", ") }] : []);
  return [
    ...row("Programme", "Programmes", [text(path.programme?.name)].filter(Boolean)),
    ...row("University", "Universities", [text(path.university?.name)].filter(Boolean)),
    ...row("Field", "Fields", names(path.domains, "domain")),
    ...row("Specialisation", "Specialisations", names(path.subgroups, "subgroup")),
    ...row("Job", "Jobs", names(path.roles, "role")),
  ];
}

const programmeIds = (path: GuidancePath) => ({
  programmeId: text(path.programme?.id),
  jambProgrammeId: text(path.programme?.jambProgrammeId) || text(path.programme?.jamb_programme_id),
});

/** Their programme page has no list of universities to choose from. */
const WITHOUT_UNIVERSITY_LIST = ["student", "graduate"];

/** Opens the universities of the saved programme, when choosing one is the step that is left. Null when it is not, or this reader has no such list. */
export function universityListOpener(path: GuidancePath, userType: string | null | undefined, nav: ExploreNav): ((router: Nav) => void) | null {
  const { programmeId, jambProgrammeId } = programmeIds(path);
  const id = programmeId || jambProgrammeId;
  if (!id || text(path.university?.name) || WITHOUT_UNIVERSITY_LIST.includes(userType ?? "")) return null;
  return (router) => nav.programme(router, id, {
    jambProgrammeId: jambProgrammeId || undefined,
    entryPath: MY_WORLD_PATH,
    focused: true,
    // Browser Back returns to My World.
    preserveHistory: true,
    resumeStage: "university_offerings",
    openedFrom: "my_world",
  });
}

/** Opens the last step of the route, with its programme and university. Null when nothing can be opened. */
export function currentRouteOpener(path: GuidancePath, nav: ExploreNav): { kind: "role" | "area" | "field" | "programme"; open: (router: Nav) => void } | null {
  const { programmeId, jambProgrammeId } = programmeIds(path);
  const [role, area, field] = [latest(path.roles), latest(path.subgroups), latest(path.domains)];
  const context: GuidanceRouteContext = {
    programmeId: programmeId || undefined,
    jambProgrammeId: jambProgrammeId || undefined,
    schoolId: text(path.university?.id) || undefined,
    entryPath: MY_WORLD_PATH,
    focused: true,
    // Browser Back returns to My World.
    preserveHistory: true,
  };
  if (role) {
    const areaId = text(role.subgroupId);
    const domainId = text(role.domainId);
    return { kind: "role", open: (router) => nav.role(router, encodeURIComponent(text(role.id)), { ...context, domainId: domainId || undefined, areaId: areaId || undefined }) };
  }
  if (area) {
    const domainId = text(area.domainId) || text(field?.id);
    return { kind: "area", open: (router) => (domainId ? nav.subgroup(router, domainId, text(area.id), context) : nav.subgroupDirect(router, text(area.id), context)) };
  }
  if (field) return { kind: "field", open: (router) => nav.domain(router, encodeURIComponent(text(field.id)), context) };
  const id = programmeId || jambProgrammeId;
  return id ? { kind: "programme", open: (router) => nav.programme(router, id, context) } : null;
}
