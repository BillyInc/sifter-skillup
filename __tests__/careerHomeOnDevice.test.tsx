/** Home never calls choices or items saved while they wait on this device, and says so again once they were sent. */
import React from "react";
import { act, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "../src/theme";

let mockFocus: () => void = () => {};
let mockFlushed: (sent: Set<string>, refused: Set<string>) => void = () => {};
jest.mock("expo-router", () => {
  const router = { push: jest.fn(), replace: jest.fn() };
  return {
    useRouter: () => router,
    useFocusEffect: (run: () => void) => { mockFocus = run; jest.requireActual("react").useEffect(run, [run]); },
  };
});
jest.mock("@/lib/careerCache", () => ({
  ...jest.requireActual("@/lib/careerCache"),
  onQueueFlushed: (listener: typeof mockFlushed) => { mockFlushed = listener; return () => undefined; },
}));
jest.mock("@/lib/adminData", () => ({ adminData: { getMyOrganization: async () => ({ status: "real", data: null }) } }));
jest.mock("@/hooks/useResponsive", () => ({ useResponsive: () => ({ isMobile: true }) }));
jest.mock("../src/components/careerIntelligence", () => ({
  DataStateView: ({ state, children }: { state: { data: unknown }; children: (data: unknown) => unknown }) => (state.data ? children(state.data) : null),
}));
jest.mock("../src/components/brand/LevelUpLogo", () => ({ LevelUpLogo: () => null }));
let mockUser = { id: "u1", username: "Ada", auth_provider: "email" };
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));
let mockType = "jamb";
jest.mock("../src/lib/startingPoint", () => ({ getStartingPoint: async () => ({ userType: mockType }) }));
jest.mock("../src/lib/onboardingDraft", () => ({ getOnboardingDraft: async () => null }));
let mockGuidance: unknown = null;
let mockSaved: unknown[] = [];
let mockGuidanceReads: jest.Mock | null = null;
jest.mock("../src/lib/careerData", () => ({
  careerData: {
    getJambProgrammeDomains: async () => ({ status: "real", data: { jambName: "", domains: [] } }),
    getSavedItems: async () => ({ status: "real", data: mockSaved }),
    getGuidancePath: () => (mockGuidanceReads ? mockGuidanceReads() : Promise.resolve(mockGuidance)),
  },
}));

import CareerHomeScreen from "../src/screens/CareerHomeScreen";

const settle = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const guidance = (waits: boolean, resume?: string) => ({
  status: "real",
  data: { path: { academicContext: { userType: mockType }, domains: [{ id: "D001", name: "Software" }], ...(resume ? { resume: { status: resume } } : {}) } },
  ...(waits ? { meta: { verification: "pending" } } : {}),
});
const item = (waits: boolean) => ({ id: waits ? "local_role_D001|dev" : "row-1", entityType: "role", entityId: "D001|dev", label: "Developer" });

type Json = { props?: Record<string, unknown>; children?: (Json | string)[] | null };
const spoken = (node: Json | string): string[] => (typeof node === "string" ? [node]
  : [...(typeof node.props?.accessibilityLabel === "string" ? [node.props.accessibilityLabel] : []), ...(node.children ?? []).flatMap(spoken)]);
/** Everything shown or spoken that says something was saved: not "No … is saved", and not what a tile leads to. */
const claims = () => [screen.toJSON() as Json | Json[]].flat().flatMap(spoken)
  .filter((line) => /\bsaved\b/i.test(line) && !/^No |^Your (saved items|account, saved items|saved options$)|^Open My World, your saved options$/.test(line));
const ON_DEVICE = "These choices are only on this device. We'll keep trying to send them to your account.";
const show = async () => { render(<ThemeProvider><CareerHomeScreen /></ThemeProvider>); await settle(); };

beforeEach(() => {
  mockUser = { id: "u1", username: "Ada", auth_provider: "email" };
  mockGuidanceReads = null;
  mockSaved = [];
});

const TYPES = ["js1", "js2", "js3", "senior_secondary", "ss3_secondary", "jamb", "student", "graduate", "professional", "skilled_worker"];
it.each(TYPES.flatMap((type) => [undefined, "in_progress"].map((resume) => [type, resume] as const)))("%s, resume %s: waiting, then sent with Home open", async (type, resume) => {
  mockType = type;
  mockGuidance = guidance(true, resume); // offline, or the server keeps refusing, or read again after a reload
  mockSaved = [item(true)];
  await show();
  expect(screen.getByText(/Domains: Software/)).toBeTruthy();
  expect(screen.getByText(ON_DEVICE)).toBeTruthy();
  expect(screen.getByText("Role · Only on this device")).toBeTruthy();
  expect(claims()).toEqual([]);

  mockGuidance = guidance(false, resume);
  mockSaved = [item(false)];
  await act(async () => { mockFlushed(new Set(["op-1"]), new Set()); });
  await settle();
  expect(screen.queryByText(/only on this device/i)).toBeNull();
  if (resume) expect(screen.getByText("Your unfinished choices are saved. Continue from the last completed step.")).toBeTruthy();
});

it("names the button and the title for where the choices are", async () => {
  mockType = "skilled_worker";
  mockGuidance = guidance(true);
  await show();
  expect(screen.getByText("Your guidance")).toBeTruthy();
  expect(screen.getAllByText("Open your guidance").length).toBeGreaterThan(0);
  mockGuidance = guidance(false);
  await act(async () => { mockFlushed(new Set(), new Set(["op-1"])); });
  await settle();
  expect(screen.getByText("Your saved guidance")).toBeTruthy();
  expect(screen.getAllByText("Open saved guidance").length).toBeGreaterThan(0);
  expect(screen.queryByText("Open your guidance")).toBeNull();
});

it("looks again when the learner comes back to Home", async () => {
  mockType = "jamb";
  mockGuidance = guidance(false, "in_progress");
  await show();
  expect(screen.queryByText(ON_DEVICE)).toBeNull();
  mockGuidance = guidance(true, "in_progress"); // changed offline on another tab of the app
  await act(async () => { mockFocus(); });
  await settle();
  expect(screen.getByText(ON_DEVICE)).toBeTruthy();
  expect(claims()).toEqual([]);
});

it("reads once when opened, not when a flush sent nothing, and keeps the newest answer", async () => {
  mockType = "jamb";
  const answers: ((value: unknown) => void)[] = [];
  mockGuidanceReads = jest.fn(() => new Promise((resolve) => { answers.push(resolve); }));
  await show();
  expect(answers).toHaveLength(1);
  await act(async () => { mockFlushed(new Set(), new Set()); });
  expect(answers).toHaveLength(1);
  await act(async () => { mockFlushed(new Set(["op-1"]), new Set()); });
  expect(answers).toHaveLength(2);
  await act(async () => { answers[1](guidance(false, "in_progress")); });
  await settle();
  await act(async () => { answers[0](guidance(true, "in_progress")); }); // the older read answers last
  await settle();
  expect(screen.queryByText(ON_DEVICE)).toBeNull();
  expect(screen.getByText(/Your unfinished choices are saved/)).toBeTruthy();
});

it("a guest is never asked for", async () => {
  mockUser = { id: "g1", username: "Guest", auth_provider: "guest" };
  mockGuidanceReads = jest.fn();
  await show();
  await act(async () => { mockFocus(); mockFlushed(new Set(["op-1"]), new Set()); });
  expect(mockGuidanceReads).not.toHaveBeenCalled();
});
