import { savedGuidanceHref, savedGuidancePathLabel, savedGuidancePlace } from "./adminGuidanceResume";

const programme = { id: "p1", name: "Sociology" };
const university = { id: "u1", name: "ABU" };
const domains = [{ id: "D078", name: "Social Sciences" }];
const context = { guidanceStudentId: "s1", guidanceTarget: "authorised_student" as const, userType: "senior_secondary" as const, className: "SS2", focused: true };
const open = (path: Record<string, unknown>) => {
  const href = savedGuidanceHref(savedGuidancePlace(path), context);
  if (!href) return null;
  const [page, query] = href.split("?");
  return { page, query: Object.fromEntries(new URLSearchParams(query)) };
};

it("opens the last saved step, with the student in the address", () => {
  expect(open({ programme })).toEqual({ page: "/(admin)/workspace-explore/programme/p1", query: expect.objectContaining({ resume: "programme_preview", guidance_student_id: "s1", focus: "guidance" }) });
  expect(open({ programme })?.query.school_id).toBeUndefined();
  expect(open({ programme, university })).toEqual({ page: "/(admin)/workspace-explore/programme/p1", query: expect.objectContaining({ resume: "university_context", school_id: "u1" }) });
  expect(open({ programme, university, domains })).toEqual({ page: "/(admin)/workspace-explore/domain-guidance", query: expect.objectContaining({ programme_id: "p1", school_id: "u1", guidance_student_id: "s1" }) });
});

it("opens the search when no programme is saved", () => {
  for (const path of [{}, { university }, { domains }, { resume: { stage: "programmes" } }]) expect(open(path)).toBeNull();
});

it("says a programme is a JAMB one only when that is known", () => {
  expect(open({ programme, domains })?.query.jamb_programme_id).toBeUndefined();
  expect(open({ programme: { ...programme, jambProgrammeId: "p1" }, domains })?.query.jamb_programme_id).toBe("p1");
});

it("puts the saved choices in one line", () => {
  expect(savedGuidancePathLabel({ programme, university, domains, roles: [{ name: "Policy Analyst" }, {}] })).toBe("Programme: Sociology → University: ABU → Domains: Social Sciences → Roles: Policy Analyst");
  expect(savedGuidancePathLabel({})).toBe("");
});
