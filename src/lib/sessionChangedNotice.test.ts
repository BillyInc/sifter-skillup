import { FINISH_ERROR_SESSION_CHANGED } from "./onboardingDraft";
import { trayStatusMessage } from "./sessionChangedNotice";

describe("trayStatusMessage", () => {
  it("withholds the session-changed message from the tray, which the page announces", () => {
    expect(trayStatusMessage(FINISH_ERROR_SESSION_CHANGED)).toBeNull();
  });
  it("passes every other message through unchanged", () => {
    expect(trayStatusMessage("Saved to My World.")).toBe("Saved to My World.");
    expect(trayStatusMessage(null)).toBeNull();
    expect(trayStatusMessage(undefined)).toBeUndefined();
  });
});
