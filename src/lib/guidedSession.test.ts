/** While staff guide someone, links stay in the session and nothing is written to the staff member's own record. */
const mockCareer = {
  getGuidancePath: jest.fn(async () => ({ status: "real", data: { path: {} }, meta: {} })),
  saveGuidancePath: jest.fn(async () => ({ status: "real", data: { path: {} } })),
  saveItem: jest.fn(async () => ({ status: "real", data: { id: "x" } })),
  removeSavedItem: jest.fn(async () => ({ status: "real", data: null })),
};
const mockStudents = {
  getGuidancePath: jest.fn(async () => ({ path: {}, updatedAt: "2026-12-25" })),
  saveGuidancePath: jest.fn(async (_id: string, path: object) => ({ path })),
};
const mockHeaders = jest.fn(async () => undefined);
jest.mock("./careerData", () => ({ get careerData() { return mockCareer; } }));
jest.mock("./provisioningData", () => ({ get provisioningData() { return mockStudents; } }));
jest.mock("./onboardingDraft", () => ({ ...jest.requireActual("./onboardingDraft"), checkedWriteHeaders: () => mockHeaders() }));

import {
  guidedSession, guidedSessionOf, inGuidedSession, ITEM_NOT_REMOVED, ITEM_NOT_SAVED, NOTHING_SAVED_IN_SESSION, NOT_THIS_STUDENTS_PAGE, openGuidedSessions, setGuidedSession,
} from "./guidedSession";
import { makeExploreNav, ADMIN_EXPLORE_BASE, ExploreBaseProvider, useExploreNav } from "./exploreNav";
import { changeGuidancePath } from "./guidanceSave";
import { recordLearningInterest } from "./learningInterest";
import { removeSavedItem, saveItem } from "./savedItems";
import type { SavedItem } from "../types/career";
import React from "react";
import { renderHook } from "@testing-library/react-native";

const student = guidedSessionOf(true, {
  guidance_student_id: "stu-1", guidance_target: "authorised_student", guidance_entry: "/(admin)/guidance-start", user_type: "senior_secondary", class_name: "SS2", jamb_programme_id: "p1",
}, "secondary_school");
const walkIn = guidedSessionOf(true, { guidance_target: "provider_session", user_type: ["jamb"] }, "tutorial_centre");

let close: () => void;
beforeEach(() => { jest.clearAllMocks(); setGuidedSession(null); close = openGuidedSessions(); });
afterEach(() => close());

it("is read from an address that names who is guided, and only from a guidance page", () => {
  expect(student).toEqual({
    studentId: "stu-1",
    params: { guidance_student_id: "stu-1", guidance_target: "authorised_student", guidance_entry: "/(admin)/guidance-start", admin_type: "secondary_school", user_type: "senior_secondary", class_name: "SS2" },
  });
  expect(walkIn).toEqual({ studentId: undefined, params: { guidance_target: "provider_session", admin_type: "tutorial_centre", user_type: "jamb" } });
  expect(guidedSessionOf(false, { guidance_student_id: "stu-1" })).toBeNull();
  expect(guidedSessionOf(true, { user_type: "jamb" })).toBeNull();
});

it("ends when the last staff page closes", () => {
  const second = openGuidedSessions();
  setGuidedSession(student);
  second();
  expect(guidedSession()).toBe(student);
  close();
  expect(guidedSession()).toBeNull();
  close = openGuidedSessions();
});

const InAdmin = (props: { children?: React.ReactNode }) => React.createElement(ExploreBaseProvider, { base: ADMIN_EXPLORE_BASE, ...props } as React.ComponentProps<typeof ExploreBaseProvider>);

describe("addresses", () => {
  const base = "/(admin)/workspace-explore";
  const has = (href: string) => Object.fromEntries(new URLSearchParams(href.split("?")[1]));

  it("are left alone without a session, and outside staff Explore", () => {
    expect(inGuidedSession(`${base}/domains`)).toBe(`${base}/domains`);
    setGuidedSession(student);
    for (const href of ["/(admin)/students", "/(tabs)/explore/domains", "/(auth)/sign-in"]) expect(inGuidedSession(href)).toBe(href);
  });

  it("name the student and the stage, and keep what they already say", () => {
    setGuidedSession(student);
    expect(has(inGuidedSession(`${base}/programme/p2?user_type=jamb`))).toEqual({
      ...student!.params, user_type: "jamb", focus: "guidance",
    });
    const own = inGuidedSession(`${base}/programme/p2?guidance_student_id=stu-2&focus=guidance`);
    expect(has(own)).toMatchObject({ guidance_student_id: "stu-2" });
    expect(own).not.toContain("guidance_target");
    expect(own.match(/focus=/g)).toHaveLength(1);
  });

  it.each([ADMIN_EXPLORE_BASE, "/(tabs)/explore"])("of every Explore link under %s", (under) => {
    setGuidedSession(walkIn);
    const nav = renderHook(() => useExploreNav(), {
      wrapper: under === ADMIN_EXPLORE_BASE ? InAdmin : undefined,
    }).result.current;
    const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
    nav.programme(router, "p1");
    nav.domain(router, "D001");
    nav.admissionHub(router, "programme");
    nav.guided(router, { programmeId: "p1" });
    nav.role(router, "D078|role");
    const hrefs = [...router.push.mock.calls, ...router.replace.mock.calls].map(([href]) => String(href));
    expect(hrefs).toHaveLength(5);
    for (const href of hrefs) expect(href.includes("guidance_target=provider_session")).toBe(under === ADMIN_EXPLORE_BASE);
    expect(nav.base).toBe(under);
  });

  it("have the same helpers for staff and learners", () => {
    const { result } = renderHook(() => useExploreNav(), { wrapper: InAdmin });
    expect(Object.keys(result.current)).toEqual(Object.keys(makeExploreNav("x")));
  });
});

describe("writes", () => {
  const change = (studentId?: string) => changeGuidancePath({ userId: "staff", studentId, edit: () => ({ path: { notes: ["n"] } as never }) });
  const row = { id: "s1", entityType: "programme", entityId: "p1" } as SavedItem;

  it.each([
    ["a student", student, NOT_THIS_STUDENTS_PAGE, ITEM_NOT_SAVED, ITEM_NOT_REMOVED],
    ["a walk-in", walkIn, NOTHING_SAVED_IN_SESSION, NOTHING_SAVED_IN_SESSION, NOTHING_SAVED_IN_SESSION],
  ])("while guiding %s, none reaches the staff member's own record", async (_name, session, notice, notSaved, notRemoved) => {
    setGuidedSession(session);
    expect(await change()).toEqual({ status: "failed", notice, refused: true });
    expect(await saveItem("programme", "p1", "Law")).toMatchObject({ status: "locked", meta: { notice: notSaved } });
    expect(await removeSavedItem(row)).toMatchObject({ status: "locked", meta: { notice: notRemoved } });
    recordLearningInterest("staff", "selection_added", "programme", "p1", "Law");
    await new Promise((resolve) => setTimeout(resolve, 0));
    for (const write of [mockCareer.saveGuidancePath, mockCareer.saveItem, mockCareer.removeSavedItem, mockHeaders]) expect(write).not.toHaveBeenCalled();
  });

  it("of a saved item never say that the page is another student's: it can be the student's own page", () => {
    expect([ITEM_NOT_SAVED, ITEM_NOT_REMOVED]).toEqual([
      "Not saved. Saved items belong to your own account, not to the student you are guiding.",
      "Not removed. Saved items belong to your own account, not to the student you are guiding.",
    ]);
  });

  it("for the student named are sent to that student", async () => {
    setGuidedSession(student);
    expect(await change("stu-1")).toMatchObject({ status: "saved" });
    expect(mockStudents.saveGuidancePath.mock.calls[0][0]).toBe("stu-1");
    expect(mockCareer.saveGuidancePath).not.toHaveBeenCalled();
  });

  it("go to the person's own record again after the session", async () => {
    setGuidedSession(student);
    setGuidedSession(null);
    expect(await change()).toMatchObject({ status: "saved" });
    expect(mockCareer.saveGuidancePath).toHaveBeenCalledTimes(1);
    await saveItem("programme", "p1", "Law");
    expect(mockCareer.saveItem).toHaveBeenCalledTimes(1);
  });
});
