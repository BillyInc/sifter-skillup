/** Queued notification writes carry the account that pressed Save. */
let mockUser: { id: string } | null = { id: "u1" };
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock("@/lib/notificationEngine", () => ({
  requestPushPermission: jest.fn().mockResolvedValue("push-token"),
  scheduleDailyReminder: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("@/lib/offlineStorage", () => ({ enqueueWrite: jest.fn().mockResolvedValue("queued") }));
jest.mock("@/components/DisclaimerFooter", () => () => null);
jest.mock("@/lib/trackContext", () => ({ resolveTrackContext: () => ({ mode: "workspace" }) }));

import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import NotificationSettingsScreen from "./NotificationSettingsScreen";
import { enqueueWrite } from "@/lib/offlineStorage";

const save = async () => {
  render(<ThemeProvider><NotificationSettingsScreen /></ThemeProvider>);
  fireEvent.press(screen.getByText(/save/i));
  await waitFor(() => expect((enqueueWrite as jest.Mock).mock.calls.length).toBeGreaterThan(0));
  await new Promise((r) => setTimeout(r, 0));
};

describe("NotificationSettingsScreen queued writes", () => {
  beforeEach(() => { (enqueueWrite as jest.Mock).mockClear().mockResolvedValue("queued"); mockUser = { id: "u1" }; });
  it("binds the token and prefs writes to the signed-in user", async () => {
    await save();
    const calls = (enqueueWrite as jest.Mock).mock.calls;
    expect(calls.map((c) => [c[0], c[4]])).toEqual([["/api/notifications/token", "u1"], ["/api/notifications/prefs", "u1"]]);
  });
  it("says Saved when the prefs write was queued", async () => {
    await save();
    await waitFor(() => expect(screen.getByText("Saved")).toBeTruthy());
  });
  it("does not claim it was saved remotely when nothing could be queued, and keeps the local choices", async () => {
    mockUser = null;
    (enqueueWrite as jest.Mock).mockResolvedValue("refused_no_owner");
    await save();
    await waitFor(() => expect(screen.getByText(/this device only/i)).toBeTruthy());
    expect(screen.queryByText("Saved")).toBeNull();
    expect(screen.getByText(/Daily reminder at 7:00 PM/)).toBeTruthy(); // the setting is still shown
  });
});
