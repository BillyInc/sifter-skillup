import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { provisioningData } from "@/lib/provisioningData";
import { getRecentStudents } from "@/lib/recentStudents";
import type { RosterStudent } from "@/types/institution";
import { FindStudent, findStudents } from "./FindStudent";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("@/lib/provisioningData", () => ({ provisioningData: { getRoster: jest.fn() } }));
jest.mock("@/lib/recentStudents", () => ({ getRecentStudents: jest.fn() }));

const student = (userId: string, fullName: string, more: Partial<RosterStudent> = {}): RosterStudent =>
  ({ userId, fullName, studentClass: "SS2", studentType: "ss2", stream: "science", provenance: "provisioned", visible: true, hasConsent: false, ...more });
const roster = [
  student("s1", "Ada Obi"), student("s2", "Adébáyò Ojo", { stream: "art" }), student("s3", "Chidi Ada-Eze"),
  student("s4", "Hidden Ada", { visible: false }), student("s5", "Junior Bello", { studentClass: "JS2", studentType: "js2", stream: null }),
];
const withoutName = jest.fn();
const open = async (recent: string[] = []) => {
  (provisioningData.getRoster as jest.Mock).mockResolvedValue({ students: roster });
  (getRecentStudents as jest.Mock).mockResolvedValue(recent);
  render(<ThemeProvider><FindStudent adminId="a1" onWithoutName={withoutName} /></ThemeProvider>);
  await screen.findByText("Who are you helping?");
};
const type = (value: string) => fireEvent.changeText(screen.getByLabelText("Find a student by name"), value);
beforeEach(() => jest.clearAllMocks());

it("matches the start of any part of a name, with or without accents, in any order", () => {
  const ids = (query: string) => findStudents(roster, query).map((row) => row.userId);
  expect(ids("ada")).toEqual(["s1", "s3", "s4"]);
  expect(ids("ojo adebayo")).toEqual(["s2"]);
  expect(ids("bi")).toEqual([]);
  expect(ids("  ")).toEqual([]);
});

it("opens the student's guidance with one tap on the name", async () => {
  await open();
  type("ada o");
  fireEvent.press(await screen.findByRole("button", { name: "Guide Ada Obi, SS2 · Science" }));
  expect(mockPush).toHaveBeenCalledWith("/(admin)/students/s1/guidance?student_class=SS2&student_type=ss2&stream=science");
});

it("never lists a student the organisation may not see, and says why a junior student is not listed", async () => {
  await open();
  type("hidden");
  expect(await screen.findByText(/No student with that name/)).toBeTruthy();
  type("junior");
  expect(screen.getByText(/JS1 to JS3/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Junior Bello/ })).toBeNull();
});

it("offers the last students opened, without one who is no longer visible", async () => {
  await open(["s2", "s4", "gone"]);
  expect(await screen.findByText("Opened last")).toBeTruthy();
  expect(screen.getAllByRole("button", { name: /^Guide / })).toHaveLength(1);
  type("zzz");
  expect(screen.queryByText("Opened last")).toBeNull();
});

it("can go on without a name, and try again when the list does not load", async () => {
  await open();
  (provisioningData.getRoster as jest.Mock).mockRejectedValue(new Error("offline"));
  screen.unmount();
  render(<ThemeProvider><FindStudent adminId="a1" onWithoutName={withoutName} /></ThemeProvider>);
  expect(await screen.findByText(/could not load your students/)).toBeTruthy();
  (provisioningData.getRoster as jest.Mock).mockResolvedValue({ students: roster });
  type("chidi");
  fireEvent.press(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("button", { name: /^Guide Chidi/ })).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: "Help someone without a name" }));
  expect(withoutName).toHaveBeenCalled();
});
