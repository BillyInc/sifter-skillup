/**
 * @jest-environment jsdom
 */
/**
 * "Save as a plan" on the web, with the real plan rules and client on top of a
 * small stateful server. Only the network, the session token and the router are fake.
 */
import React, { act } from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("@/lib/featureFlags", () => ({ featureFlags: { savedPlans: true } }));
const mockPush = jest.fn();
let mockFocus: (() => void) | undefined;
let mockBlur: (() => void) | undefined;
jest.mock("expo-router", () => {
  const React = jest.requireActual("react");
  const router = { push: (...a: unknown[]) => mockPush(...a), replace: jest.fn(), back: jest.fn() };
  return {
    useRouter: () => router,
    useFocusEffect: (effect: () => void | (() => void)) => {
      React.useEffect(() => {
        let stop = effect();
        mockBlur = () => {
          stop?.();
          stop = undefined;
        };
        mockFocus = () => {
          mockBlur?.();
          stop = effect();
        };
        return () => mockBlur?.();
      }, [effect]);
    },
  };
});
let mockUser: { id: string; auth_provider: string } | null;
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));
const mockRequest = jest.fn();
let mockToken: string;
jest.mock("@/lib/api", () => ({
  API: { getToken: async () => mockToken },
  request: (...a: unknown[]) => mockRequest(...a),
}));

import AsyncStorage from "@react-native-async-storage/async-storage";
import { ApiError } from "@/lib/errors";
import { ADMIN_EXPLORE_BASE, ExploreBaseProvider } from "@/lib/exploreNav";
import { featureFlags } from "@/lib/featureFlags";
import { clearPlanDrafts } from "@/lib/planEditDraft";
import { forgetPlansSupport } from "@/lib/planOwner";
import { areaTarget, contextLines, fieldTarget, roleTarget } from "@/lib/planView";
import { writeProfessional } from "@/lib/professionalStack";
import type { PlanTarget } from "@/types/careerPlan";
import { click, flush, mount, q, qa, type, type Mounted } from "../onboarding/domTestHarness";
import { PersistentLearningPlanDockPortal } from "./PersistentLearningPlanDockPortal.web";
import { COPY_NOTICE, COPY_TARGET_NAME, SavePlanButton } from "./SavePlanSheet";

const token = (id: string) => `h.${Buffer.from(JSON.stringify({ user_id: id, sub: id })).toString("base64url")}.s`;
const UUID = "11111111-1111-4111-8111-111111111111";
const GRADUATE = { userType: "graduate", programmeName: "Example Programme", schoolName: "Example University", intendedJambProgrammeId: UUID };
const SCHOOL = "33333333-3333-4333-8333-333333333333";
const ROLE = roleTarget({ key: "D001|example role", name: "example role" })!;

let server: { profile: any; rows: any[]; fail: Record<string, () => unknown>; calls: string[] };
const real = (data: unknown) => ({ status: "real", data, meta: null });
const strip = (plan: any) => JSON.stringify({ ...plan, startingContext: { ...plan.startingContext, capturedAt: null }, target: plan.target && { ...plan.target, label: null } });
/** What the real endpoint does with a new plan, an edit and a repeat. */
async function serve(path: string, init: RequestInit = {}) {
  const method = init.method ?? "GET";
  server.calls.push(`${method} ${path}`);
  const plans = path.startsWith("/api/career/plans");
  const fail = server.fail[plans ? method : "profile"];
  if (fail) {
    const answer = fail();
    if (answer !== undefined) return answer;
  }
  if (path === "/api/student/starting-point") return real(server.profile);
  if (method === "GET") return real(structuredClone(server.rows));
  const sent = JSON.parse(String(init.body));
  if (method === "POST") {
    const old = server.rows.find((r) => r.id === sent.id);
    if (old && strip(old.plan) !== strip(sent.plan)) throw new ApiError("This plan could not be saved with that id.", 409);
    if (old) return real(structuredClone(old));
    if (sent.plan.startingContext.userType !== server.profile.userType) throw new ApiError("Your profile has changed. Reload and try again.", 409);
    const row = {
      id: sent.id, revision: 1, createdAt: "2026-12-22T10:00:00Z", updatedAt: "2026-12-22T10:00:00Z",
      plan: { ...sent.plan, startingContext: { ...sent.plan.startingContext, capturedAt: "2026-12-22T10:00:00Z" } },
      targetStatus: { status: sent.plan.target ? "available" : "none", currentLabel: null },
    };
    server.rows.unshift(row);
    return real(structuredClone(row));
  }
  const row = server.rows.find((r) => path.endsWith(r.id));
  row.plan = { ...row.plan, ...sent.changes };
  row.revision += 1;
  return real(structuredClone(row));
}
/** The save reaches the server, and its answer is lost. */
const loseAnswer = () => {
  server.fail.POST = () => {
    const [path, init] = mockRequest.mock.calls[mockRequest.mock.calls.length - 1];
    server.fail = {};
    return serve(path, init).then(() => { throw new TypeError("network"); });
  };
};
const refuse = (status: number, detail: string) => { server.fail.POST = () => { throw new ApiError(detail, status); }; };
const posts = () => mockRequest.mock.calls.filter(([, init]) => init?.method === "POST").map(([, init]) => JSON.parse(init.body));

let view: Mounted;
const body = () => document.body;
const text = () => body().textContent ?? "";
const named = (name: string) =>
  qa(body(), "[role='button'],[role='link'],[role='radio'],button").find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name);
const press = async (name: string) => {
  const found = named(name);
  if (!found) throw new Error(`no "${name}" in: ${qa(body(), "[role='button']").map((b) => b.getAttribute("aria-label")).join(" | ")}`);
  click(found);
  await flush(50);
};
const input = (label: string) => q(body(), `input[aria-label="${label}"]`) as HTMLInputElement;
const preview = () => q(body(), "[data-testid='plan-copy-preview']")!.textContent!;
const dialog = () => q(body(), "[role='dialog']");
const start = async (target: PlanTarget | null = ROLE) => {
  view = mount(<SavePlanButton target={target} />);
  await flush(50);
};
const openForm = async (target: PlanTarget | null = ROLE) => {
  await start(target);
  await press(target ? `Save as a plan: ${target.label}` : "Save as a plan");
};
const professional = async (goal: "grow_current_role" | "explore_transition" = "explore_transition") => {
  server.profile = { userType: "professional" };
  await writeProfessional("u1", { professionalStack: { role: "Accountant", items: ["Excel", "Month-end reporting"] }, professionalGoal: goal });
};

beforeEach(async () => {
  await AsyncStorage.clear();
  clearPlanDrafts();
  forgetPlansSupport();
  (featureFlags as { savedPlans: boolean }).savedPlans = true;
  mockPush.mockReset();
  mockRequest.mockReset().mockImplementation(serve);
  mockUser = { id: "u1", auth_provider: "email" };
  mockToken = token("u1");
  server = { profile: GRADUATE, rows: [], fail: {}, calls: [] };
});
afterEach(() => view?.unmount());

describe("who can save", () => {
  it.each(["graduate", "professional"])("offers it to a %s", async (userType) => {
    server.profile = { userType };
    await start();
    expect(named("Save as a plan: example role")).toBeTruthy();
  });
  it.each(["js1", "js2", "js3", "student", "jamb", "senior_secondary", "ss3_secondary", "skilled_worker", "something_new"])("not to %s, and asks for no plans", async (userType) => {
    server.profile = { userType };
    await start();
    expect(view.container.innerHTML).toBe("");
    expect(server.calls).toEqual(["GET /api/student/starting-point"]);
  });
  it("sends nothing for a guest, in admin Explore, or with the flag off", async () => {
    mockUser = { id: "u1", auth_provider: "guest" };
    await start();
    expect(view.container.innerHTML).toBe("");
    view.unmount();
    mockUser = { id: "u1", auth_provider: "email" };
    view = mount(<ExploreBaseProvider base={ADMIN_EXPLORE_BASE}><SavePlanButton target={ROLE} /></ExploreBaseProvider>);
    await flush(50);
    expect(view.container.innerHTML).toBe("");
    view.unmount();
    (featureFlags as { savedPlans: boolean }).savedPlans = false;
    await start();
    expect(view.container.innerHTML).toBe("");
    expect(server.calls).toEqual([]);
  });
  it("is hidden when the server has no plans, but not when they could not be read", async () => {
    server.fail.GET = () => { throw new ApiError("Not Found", 404); };
    await start();
    expect(view.container.innerHTML).toBe("");
    view.unmount();
    server.fail.GET = () => { throw new TypeError("network"); };
    await start();
    expect(named("Save as a plan: example role")).toBeTruthy();
  });
  it("goes away when the type has changed on the way back to the page", async () => {
    await start();
    server.profile = { userType: "js1" };
    act(() => mockFocus?.());
    await flush(50);
    expect(view.container.innerHTML).toBe("");
  });
});

describe("what is copied", () => {
  /** The preview's lines, from the body that was sent. */
  const linesOf = (plan: any) => [
    `Title: ${plan.title}`,
    ...contextLines(plan.startingContext).map((l) => `${l.label}: ${l.value}`),
    `Target: ${plan.target?.label ?? "No target yet"}`,
    `What I want to explore: ${plan.toExplore.join(", ") || "Nothing added"}`,
  ];
  it("graduate: lists the programme and school, says where they go, and sends exactly that", async () => {
    await openForm();
    expect(posts()).toEqual([]);
    type(input("What I want to explore: new item"), " SQL ");
    const before = preview();
    expect(before).toContain(COPY_NOTICE);
    await press("Save plan");
    expect(posts()).toEqual([{
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      plan: {
        schemaVersion: 1, kind: "graduate_programme", title: "Example Role", state: "active",
        startingContext: { userType: "graduate", capturedAt: null, currentRole: null, capabilities: [], programme: { jambProgrammeId: UUID, name: "Example Programme", schoolId: null, schoolName: "Example University" } },
        target: { kind: "role", id: "D001|example role", label: "example role", domainId: "D001", areaId: null },
        toExplore: ["SQL"],
      },
    }]);
    for (const line of linesOf(posts()[0].plan)) expect(before).toContain(line);
    expect(text()).toContain("Plan saved");
    await press("Open My plans");
    expect(mockPush).toHaveBeenCalledWith("/(tabs)/myworld");
    expect(dialog()).toBeNull();
  });
  it("graduate: leaving out the school leaves out its id as well as its name", async () => {
    server.profile = { ...GRADUATE, preferredSchoolId: SCHOOL };
    await openForm();
    await press("Save plan");
    expect(posts()[0].plan.startingContext.programme).toMatchObject({ schoolId: SCHOOL, schoolName: "Example University" });
    view.unmount();
    mockRequest.mockClear();
    await openForm();
    await press("Leave out the school");
    expect(preview()).not.toContain("Example University");
    await press("Save plan");
    expect(posts()[0].plan.startingContext.programme).toEqual({ jambProgrammeId: UUID, name: "Example Programme", schoolId: null, schoolName: null });
    expect(JSON.stringify(posts())).not.toContain(SCHOOL);
  });
  it("says that the target is saved under the catalogue's name, only when there is one", async () => {
    await openForm(fieldTarget("D078", "Social Sciences & Behavioural Research"));
    expect(preview()).toContain(COPY_TARGET_NAME);
    view.unmount();
    await professional();
    await openForm(null);
    expect(preview()).not.toContain(COPY_TARGET_NAME);
  });
  it("graduate: starting from skills leaves the programme out and needs a skill", async () => {
    await openForm();
    await press("Start from my skills");
    expect(preview()).not.toMatch(/Example Programme|Example University/);
    await press("Save plan");
    expect(text()).toContain("Add at least one skill this plan starts from.");
    expect(posts()).toEqual([]);
    type(input("What I already use: new item"), "Interviewing");
    await press("Try again");
    expect(posts()[0].plan).toMatchObject({ kind: "graduate_skills", startingContext: { programme: null, capabilities: ["Interviewing"] } });
  });
  it("graduate with no programme starts from skills, with no choice to make", async () => {
    server.profile = { userType: "graduate" };
    await openForm();
    expect(q(body(), "[role='radio']")).toBeNull();
    expect(text()).toContain("No completed programme is saved in your profile.");
  });
  it("professional: starts from the stack, and a removed skill is neither shown nor sent", async () => {
    await professional();
    await openForm();
    expect(preview()).toContain("Current role: Accountant");
    expect(preview()).toContain("What I already use: Excel, Month-end reporting");
    await press("Remove Month-end reporting");
    type(input("Current role"), "");
    expect(preview()).not.toMatch(/Month-end|Accountant/);
    const before = preview();
    await press("Save plan");
    expect(posts()[0].plan).toMatchObject({ kind: "career_transition", startingContext: { userType: "professional", programme: null, currentRole: null, capabilities: ["Excel"] } });
    for (const line of linesOf(posts()[0].plan)) expect(before).toContain(line);
    expect(JSON.stringify(posts())).not.toMatch(/Month-end|Accountant/);
  });
  it("professional Home: takes the plan type and title from the goal, with no target", async () => {
    await professional("grow_current_role");
    await openForm(null);
    expect(preview()).toContain("Target: No target yet");
    expect(input("Title").value).toBe("Grow in my current role");
    await press("Explore a transition");
    expect(input("Title").value).toBe("Explore a transition");
    await press("Save plan");
    expect(posts()[0].plan).toMatchObject({ kind: "career_transition", title: "Explore a transition", target: null });
  });
  it("wanting to explore something never makes it something already used", async () => {
    await professional();
    await openForm();
    type(input("What I want to explore: new item"), "excel");
    await press("Save plan");
    expect(text()).toContain("An item cannot be both something you use and something to explore.");
    expect(posts()).toEqual([]);
  });
  it("sends the area a D078 role was opened from, and the ids of fields and areas", async () => {
    for (const [target, sent] of [
      [roleTarget({ key: "D078|example role", name: "example role" }, "D078:example-area"), { kind: "role", areaId: "D078:example-area", domainId: "D078" }],
      [fieldTarget("D001", "Example field"), { kind: "domain", id: "D001", domainId: "D001", areaId: null }],
      [areaTarget("D001", UUID, "Example area"), { kind: "subgroup", id: UUID, domainId: "D001", areaId: null }],
    ] as const) {
      await openForm(target);
      await press("Save plan");
      expect(posts().pop().plan.target).toMatchObject(sent);
      view.unmount();
    }
  });
  it("promises nothing and compares nothing", async () => {
    await professional();
    await openForm();
    expect(text()).toContain("It does not promise a job, promotion or pay.");
    expect(text().replace("It does not promise a job, promotion or pay.", "")).not.toMatch(/%|promise|guarantee|match|missing|gap|\bready\b|transferable|score/i);
  });
});

describe("saving", () => {
  it("a double press saves once", async () => {
    await openForm();
    const save = named("Save plan")!;
    click(save);
    click(save);
    await flush(75);
    expect(posts()).toHaveLength(1);
    expect(server.rows).toHaveLength(1);
  });
  it("trying again after a lost answer sends the same plan and id, and makes one plan", async () => {
    await openForm();
    loseAnswer();
    await press("Save plan");
    expect(text()).toContain("We could not confirm that this was saved.");
    await press("Try again");
    expect(posts()).toHaveLength(2);
    expect(posts()[1]).toEqual(posts()[0]);
    expect(server.rows).toHaveLength(1);
    expect(text()).toContain("Plan saved");
  });
  it("keeps the id when the page is left and the form opened again", async () => {
    await openForm();
    loseAnswer();
    await press("Save plan");
    view.unmount();
    await openForm();
    await press("Save plan");
    expect(posts()[1].id).toBe(posts()[0].id);
    expect(server.rows).toHaveLength(1);
  });
  it("an id that belongs to someone else is replaced on the next try, and kept after that", async () => {
    refuse(409, "This plan could not be saved with that id.");
    await openForm();
    await press("Save plan");
    expect(q(body(), "[role='alert']")!.textContent).toContain("This plan could not be saved. Try again.");
    loseAnswer();
    await press("Try again");
    await press("Try again");
    const ids = posts().map((p) => p.id);
    expect(ids[1]).not.toBe(ids[0]);
    expect(ids[2]).toBe(ids[1]);
    expect(server.rows.map((r) => r.id)).toEqual([ids[1]]);
  });
  it("a save that finishes after the page has gone leaves no form to save again", async () => {
    await openForm();
    type(input("Title"), "Typed");
    let answer!: () => void;
    server.fail.POST = () => {
      const [path, init] = mockRequest.mock.calls[mockRequest.mock.calls.length - 1];
      server.fail = {};
      return new Promise((done) => { answer = () => done(serve(path, init)); });
    };
    await press("Save plan");
    view.unmount();
    answer();
    await flush(50);
    expect(server.rows).toHaveLength(1);
    await openForm();
    expect(input("Title").value).toBe("Example Role");
    await press("Save plan");
    expect(posts()[1].id).not.toBe(posts()[0].id);
  });
  it("a save that finishes late does not throw away a form opened again and edited", async () => {
    await openForm();
    type(input("Title"), "Typed");
    let answer!: () => void;
    server.fail.POST = () => {
      const [path, init] = mockRequest.mock.calls[mockRequest.mock.calls.length - 1];
      server.fail = {};
      return new Promise((done) => { answer = () => done(serve(path, init)); });
    };
    await press("Save plan");
    view.unmount();
    await openForm();
    type(input("Title"), "Edited since");
    answer();
    await flush(50);
    view.unmount();
    await openForm();
    expect(input("Title").value).toBe("Edited since");
    // The same plan: the server already has it, so the person chooses.
    await press("Save plan");
    expect(posts()[1].id).toBe(posts()[0].id);
    expect(server.rows).toHaveLength(1);
    await press("Keep my version");
    expect(server.rows[0].plan.title).toBe("Edited since");
  });
  /** Holds the next request. The answer comes when the returned function is called. */
  const holdNext = (method: string, outcome: "saved" | "lost" | "refused") => {
    let answer!: () => void;
    server.fail[method] = () => {
      const [path, init] = mockRequest.mock.calls[mockRequest.mock.calls.length - 1];
      server.fail = {};
      return new Promise((done, fail) => {
        answer = async () => {
          if (outcome === "refused") return fail(new ApiError("Try later.", 500));
          const saved = await serve(path, init);
          if (outcome === "saved") done(saved);
          else fail(new TypeError("network"));
        };
      });
    };
    return () => answer();
  };
  it.each(["lost", "refused"] as const)("a late save whose answer is %s keeps the form, and saving it again clears it", async (outcome) => {
    const answer = holdNext("POST", outcome);
    await openForm();
    type(input("Title"), "Typed");
    await press("Save plan");
    view.unmount();
    answer();
    await flush(50);
    await openForm();
    expect(input("Title").value).toBe("Typed");
    await press("Save plan");
    expect(posts()[1].id).toBe(posts()[0].id);
    expect(server.rows.map((r) => r.plan.title)).toEqual(["Typed"]);
    view.unmount();
    await openForm();
    expect(input("Title").value).toBe("Example Role");
  });
  it.each([["saved", "Example Role"], ["refused", "Second"]] as const)("a late Keep my version that is %s leaves %s in the form", async (outcome, title) => {
    await openForm();
    type(input("Title"), "First");
    loseAnswer();
    await press("Save plan");
    type(input("Title"), "Second");
    await press("Try again");
    const answer = holdNext("PUT", outcome);
    server.fail.PATCH = server.fail.PUT;
    await press("Keep my version");
    view.unmount();
    answer();
    await flush(50);
    expect(server.rows[0].plan.title).toBe(outcome === "saved" ? "Second" : "First");
    await openForm();
    expect(input("Title").value).toBe(title);
  });
  it("starts a new id for a new plan", async () => {
    await openForm();
    await press("Save plan");
    await press("Done");
    await press("Save as a plan: example role");
    await press("Save plan");
    expect(posts()[1].id).not.toBe(posts()[0].id);
    expect(server.rows).toHaveLength(2);
  });
  it.each([["Keep my version", "Second"], ["Use the saved version", "First"]])("saved, then changed: %s", async (choice, title) => {
    await openForm();
    type(input("Title"), "First");
    loseAnswer();
    await press("Save plan");
    type(input("Title"), "Second");
    await press("Try again");
    expect(text()).toContain("Your version: Second");
    expect(text()).toContain("Saved version: First");
    await press(choice);
    expect(server.rows.map((r) => r.plan.title)).toEqual([title]);
    expect(text()).toContain("Plan saved");
  });
  it("saved with another starting point: the person can keep it or save theirs as a second plan", async () => {
    await openForm();
    loseAnswer();
    await press("Save plan");
    await press("Start from my skills");
    type(input("What I already use: new item"), "Interviewing");
    await press("Try again");
    expect(text()).toContain("Saved: Start from my programme");
    expect(named("Keep my version")).toBeUndefined();
    await press("Save mine as another plan");
    expect(server.rows.map((r) => r.plan.kind)).toEqual(["graduate_skills", "graduate_programme"]);
  });
  it("at the limit it says so and keeps the form for the way back", async () => {
    refuse(422, "You can have up to 20 plans. Delete one to add another.");
    await openForm();
    type(input("Title"), "Kept");
    await press("Save plan");
    expect(q(body(), "[role='alert']")!.textContent).toMatch(/^You can have up to 20 plans\. Delete one to add another\./);
    await press("Open My plans");
    expect(mockPush).toHaveBeenCalledWith("/(tabs)/myworld");
    await press("Save as a plan: example role");
    expect(input("Title").value).toBe("Kept");
  });
  it.each([
    [422, "That target is not in the catalogue. Choose another one.", /not in the catalogue/],
    [422, "That area is not part of this role's field. Choose the role again.", /not part of this role's field/],
    [503, "We could not check this target. Try again.", /could not check this target/],
  ])("a target problem (%i %s) offers to save without one", async (status, detail, shown) => {
    refuse(status, detail);
    await openForm();
    await press("Save plan");
    expect(q(body(), "[role='alert']")!.textContent).toMatch(shown);
    expect(text()).not.toContain("could not confirm");
    server.fail = {};
    await press("Save without a target");
    expect(posts()[1]).toMatchObject({ id: posts()[0].id, plan: { target: null } });
    expect(text()).toContain("Plan saved");
  });
  it("a changed profile: loads today's details, keeps the title, and copies nothing old", async () => {
    await openForm();
    type(input("Title"), "Kept");
    type(input("What I already use: new item"), "Old skill");
    await press("Add to What I already use");
    type(input("What I want to explore: new item"), "SQL");
    await professional();
    await press("Save plan");
    expect(text()).toContain("Your profile has changed since you opened this form.");
    expect(server.rows).toEqual([]);
    await press("Load my current details");
    expect(preview()).toContain("Current role: Accountant");
    expect(preview()).not.toMatch(/Example Programme|Old skill/);
    await press("Save plan");
    expect(posts()[1].plan).toMatchObject({ title: "Kept", kind: "career_transition", startingContext: { userType: "professional", programme: null }, toExplore: ["SQL"] });
    await press("Done");
    await press("Save as a plan: example role");
    expect(preview()).toContain("Current role: Accountant");
  });
  it("a profile that can no longer save plans ends the form", async () => {
    await openForm();
    refuse(409, "Your profile has changed. Reload and try again.");
    await press("Save plan");
    server.profile = { userType: "js1" };
    await press("Load my current details");
    expect(text()).toContain("Saved plans are for graduates and professionals.");
    expect(input("Title")).toBeNull();
    await press("Close");
    expect(view.container.innerHTML).toBe("");
  });
  it("takes the form away when someone else has signed in", async () => {
    await openForm();
    type(input("Title"), "Private");
    mockToken = token("u2");
    await press("Save plan");
    expect(posts()).toEqual([]);
    expect(input("Title")).toBeNull();
    expect(text()).not.toMatch(/Private|Example Programme/);
  });
});

it("Save can be reached while the Social Sciences learning tray is open", async () => {
  const drawn = jest.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList);
  await start();
  const tray = mount(<PersistentLearningPlanDockPortal dock={<button>In the tray</button>}>{null}</PersistentLearningPlanDockPortal>);
  await press("Save as a plan: example role");
  await flush(50);
  const layer = (el: HTMLElement | null) => {
    while (el && !Number(getComputedStyle(el).zIndex)) el = el.parentElement;
    return Number(el && getComputedStyle(el).zIndex);
  };
  const save = named("Save plan")!;
  const inTray = named("In the tray")!;
  expect(layer(save)).toBeGreaterThan(layer(inTray));
  expect(save.closest("[inert]")).toBeNull();
  expect(inTray.closest("[inert]")).not.toBeNull();
  await press("Save plan");
  expect(posts()).toHaveLength(1);
  tray.unmount();
  drawn.mockRestore();
});

describe("leaving", () => {
  it("closes at once when nothing was typed, and asks when something was", async () => {
    await openForm();
    act(() => void document.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape", bubbles: true })));
    await flush(50);
    expect(dialog()).toBeNull();
    await press("Save as a plan: example role");
    type(input("Title"), "Typed");
    await press("Cancel");
    expect(text()).toContain("Leave without saving?");
    await press("Keep editing");
    expect(input("Title").value).toBe("Typed");
    await press("Cancel");
    await press("Leave without saving");
    expect(dialog()).toBeNull();
    await press("Save as a plan: example role");
    expect(input("Title").value).toBe("Example Role");
  });
  it("hides behind another screen and comes back with the text", async () => {
    await openForm();
    type(input("Title"), "Typed");
    act(() => mockBlur?.());
    await flush(50);
    expect(dialog()).toBeNull();
    act(() => mockFocus?.());
    await flush(50);
    expect(input("Title").value).toBe("Typed");
  });
  it("one page's unsaved form does not open on another, or for another account", async () => {
    await openForm();
    type(input("Title"), "Typed");
    view.unmount();
    await openForm(fieldTarget("D001", "Example field"));
    expect(input("Title").value).toBe("Example Field");
    view.unmount();
    mockUser = { id: "u2", auth_provider: "email" };
    mockToken = token("u2");
    await openForm();
    expect(input("Title").value).toBe("Example Role");
  });
});
