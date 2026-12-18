/**
 * @jest-environment jsdom
 */
import React from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));

const mockSaveEdit = jest.fn();
jest.mock("../../lib/graduateProfileEdit", () => ({
  ...jest.requireActual("../../lib/graduateProfileEdit"),
  saveGraduateEdit: (...a: unknown[]) => mockSaveEdit(...a),
}));
// When false the stub ignores disabled/loading, so the editor's own guards are
// what stops a second press (a real button is disabled; a stale handler is not).
let mockHonourDisabled = true;
jest.mock("../ui", () => ({
  SifterButton: ({ label, onPress, disabled, loading }: any) => {
    const R = jest.requireActual("react");
    return R.createElement("button", { type: "button", onClick: onPress, disabled: mockHonourDisabled ? disabled || loading : false, "aria-label": label }, label);
  },
}));
jest.mock("../LocalLegalNotice", () => ({ __esModule: true, default: () => null }));
jest.mock("../onboarding/LiveAdmissionSearchField", () => ({
  LiveAdmissionSearchField: ({ label, value, kind, onSelect }: any) => {
    const R = jest.requireActual("react");
    return R.createElement(
      "div",
      { "data-testid": `field-${kind}` },
      R.createElement("span", { "data-testid": `value-${kind}` }, value),
      R.createElement("button", { type: "button", "data-testid": `pick-${kind}`, "aria-label": `pick ${label}`, onClick: () => onSelect(kind === "school" ? { id: "u2", name: "UI" } : { id: "J2", name: "Law" }) }, "pick"),
    );
  },
}));

import { GraduateProfileEditor } from "./GraduateProfileEditor";
import { GraduateHome, type GraduateHomeProps } from "./GraduateHome";
import { click, flush, mount, q } from "../onboarding/domTestHarness";

const SAVED: any = {
  userType: "graduate",
  completedAt: "2026-01-01",
  schoolName: "UNILAG",
  preferredSchoolId: "u1",
  programmeName: "Sociology",
  intendedProgramme: "Sociology",
  intendedJambProgrammeId: "J1",
};

function setup(over: Record<string, unknown> = {}) {
  const onSaved = jest.fn();
  const onCancel = jest.fn();
  const m = mount(<GraduateProfileEditor saved={SAVED} userId="u1" onSaved={onSaved} onCancel={onCancel} {...over} />);
  return { m, onSaved, onCancel };
}
const text = (el: HTMLElement | null) => el?.textContent ?? "";

beforeEach(() => {
  mockSaveEdit.mockReset();
  mockHonourDisabled = true;
});

it("opens prefilled from the saved profile, with a named heading that takes focus", () => {
  const { m } = setup();
  expect(text(q(m.container, '[data-testid="value-school"]'))).toBe("UNILAG");
  expect(text(q(m.container, '[data-testid="value-programme"]'))).toBe("Sociology");
  const heading = q(m.container, '[data-testid="graduate-editor-heading"]')!;
  expect(heading.textContent).toBe("Edit education details");
  expect(document.activeElement).toBe(heading);
  expect(q(m.container, 'button[aria-label="Save changes"]')).not.toBeNull();
  expect(q(m.container, 'button[aria-label="Cancel"]')).not.toBeNull();
  m.unmount();
});

it("Cancel discards edits, saves nothing, and leaves the saved profile object untouched", () => {
  const { m, onCancel, onSaved } = setup();
  click(q(m.container, '[data-testid="pick-programme"]')!);
  expect(text(q(m.container, '[data-testid="value-programme"]'))).toBe("Law");
  click(q(m.container, 'button[aria-label="Cancel"]')!);
  expect(onCancel).toHaveBeenCalledTimes(1);
  expect(onSaved).not.toHaveBeenCalled();
  expect(mockSaveEdit).not.toHaveBeenCalled();
  expect(SAVED.programmeName).toBe("Sociology");
  m.unmount();
});

it("saving with no change closes without a request", () => {
  const { m, onCancel } = setup();
  click(q(m.container, 'button[aria-label="Save changes"]')!);
  expect(mockSaveEdit).not.toHaveBeenCalled();
  expect(onCancel).toHaveBeenCalledTimes(1);
  m.unmount();
});

it("a changed programme is saved once and reported; choosing a new university drops the old programme", async () => {
  mockSaveEdit.mockResolvedValue({ ok: true, profile: { ...SAVED, programmeName: "Law" } });
  const { m, onSaved } = setup();
  click(q(m.container, '[data-testid="pick-school"]')!);
  expect(q(m.container, '[data-testid="value-programme"]')?.textContent ?? "").toBe("");
  click(q(m.container, '[data-testid="pick-programme"]')!);
  click(q(m.container, 'button[aria-label="Save changes"]')!);
  await flush();
  expect(mockSaveEdit).toHaveBeenCalledTimes(1);
  const [saved, draft, userId] = mockSaveEdit.mock.calls[0];
  expect(saved).toBe(SAVED);
  expect(draft).toMatchObject({ schoolName: "UI", programmeName: "Law", intendedJambProgrammeId: "J2" });
  expect(userId).toBe("u1");
  expect(onSaved).toHaveBeenCalledTimes(1);
  m.unmount();
});

it("does not submit twice while a save is in flight, and disables Cancel", async () => {
  mockHonourDisabled = false;
  let release!: (v: unknown) => void;
  mockSaveEdit.mockReturnValue(new Promise((r) => (release = r)));
  const { m, onSaved, onCancel } = setup();
  click(q(m.container, '[data-testid="pick-programme"]')!);
  const save = q(m.container, 'button[aria-label="Save changes"]')!;
  click(save);
  click(save);
  click(save);
  expect(mockSaveEdit).toHaveBeenCalledTimes(1);
  expect(q(m.container, 'button[aria-label="Saving…"]')).not.toBeNull();
  click(q(m.container, 'button[aria-label="Cancel"]')!);
  expect(onCancel).not.toHaveBeenCalled();
  mockHonourDisabled = true;
  release({ ok: true, profile: { ...SAVED, programmeName: "Law" } });
  await flush();
  expect(onSaved).toHaveBeenCalledTimes(1);
  m.unmount();
});

it("a real button is disabled while saving: submit and Cancel", async () => {
  mockSaveEdit.mockReturnValue(new Promise(() => {}));
  const { m } = setup();
  click(q(m.container, '[data-testid="pick-programme"]')!);
  click(q(m.container, 'button[aria-label="Save changes"]')!);
  expect((q(m.container, 'button[aria-label="Saving…"]') as HTMLButtonElement).disabled).toBe(true);
  expect((q(m.container, 'button[aria-label="Cancel"]') as HTMLButtonElement).disabled).toBe(true);
  m.unmount();
});

it("a failed save keeps the editor and the typed draft, announces the error, and allows a retry", async () => {
  mockSaveEdit.mockResolvedValueOnce({ ok: false, message: "We couldn't save your changes." });
  const { m, onSaved } = setup();
  click(q(m.container, '[data-testid="pick-programme"]')!);
  click(q(m.container, 'button[aria-label="Save changes"]')!);
  await flush();
  expect(onSaved).not.toHaveBeenCalled();
  const alert = q(m.container, '[role="alert"]')!;
  expect(alert.textContent).toBe("We couldn't save your changes.");
  expect(alert.getAttribute("aria-live")).toBe("assertive");
  expect(text(q(m.container, '[data-testid="value-programme"]'))).toBe("Law");
  expect((q(m.container, 'button[aria-label="Save changes"]') as HTMLButtonElement).disabled).toBe(false);
  mockSaveEdit.mockResolvedValueOnce({ ok: true, profile: { ...SAVED, programmeName: "Law" } });
  click(q(m.container, 'button[aria-label="Save changes"]')!);
  await flush();
  expect(mockSaveEdit).toHaveBeenCalledTimes(2);
  expect(onSaved).toHaveBeenCalledTimes(1);
  expect(q(m.container, '[role="alert"]')).toBeNull();
  m.unmount();
});

it("editing again after an error clears the stale message", async () => {
  mockSaveEdit.mockResolvedValueOnce({ ok: false, message: "nope" });
  const { m } = setup();
  click(q(m.container, '[data-testid="pick-programme"]')!);
  click(q(m.container, 'button[aria-label="Save changes"]')!);
  await flush();
  expect(q(m.container, '[role="alert"]')).not.toBeNull();
  click(q(m.container, '[data-testid="pick-school"]')!);
  expect(q(m.container, '[role="alert"]')).toBeNull();
  m.unmount();
});

describe("inside GraduateHome", () => {
  function Host({ saved }: { saved: any }) {
    const [editing, setEditing] = React.useState(false);
    const [profile, setProfile] = React.useState(saved);
    const props: GraduateHomeProps = {
      programme: { university: profile.schoolName, programme: profile.programmeName },
      programmeHref: null,
      connections: [],
      connectionsStatus: "none",
      onOpenProgramme: jest.fn(),
      onEdit: () => setEditing(true),
      editing,
      editor: <GraduateProfileEditor saved={profile} userId="u1" onSaved={(p) => { setProfile(p); setEditing(false); }} onCancel={() => setEditing(false)} />,
      onRetryConnections: jest.fn(),
      onOpenDomain: jest.fn(),
      onOpenSkillsMatcher: jest.fn(),
      onOpenSaved: jest.fn(),
    };
    return <GraduateHome {...props} />;
  }

  it("Edit opens the editor; Cancel returns focus to Edit and keeps the saved programme", () => {
    const m = mount(<Host saved={SAVED} />);
    const edit = q(m.container, '[data-testid="graduate-edit"]')!;
    click(edit);
    expect(q(m.container, '[data-testid="graduate-editor"]')).not.toBeNull();
    expect(edit.getAttribute("aria-expanded")).toBe("true");
    click(q(m.container, 'button[aria-label="Cancel"]')!);
    expect(q(m.container, '[data-testid="graduate-editor"]')).toBeNull();
    expect(document.activeElement).toBe(q(m.container, '[data-testid="graduate-edit"]'));
    expect(text(q(m.container, '[data-testid="graduate-programme-name"]'))).toBe("UNILAG · Sociology");
    m.unmount();
  });

  it("a saved edit persists across closing and reopening the editor", async () => {
    mockSaveEdit.mockResolvedValue({ ok: true, profile: { ...SAVED, schoolName: "UI", programmeName: "Law" } });
    const m = mount(<Host saved={SAVED} />);
    click(q(m.container, '[data-testid="graduate-edit"]')!);
    click(q(m.container, '[data-testid="pick-school"]')!);
    click(q(m.container, '[data-testid="pick-programme"]')!);
    click(q(m.container, 'button[aria-label="Save changes"]')!);
    await flush();
    expect(text(q(m.container, '[data-testid="graduate-programme-name"]'))).toBe("UI · Law");
    expect(document.activeElement).toBe(q(m.container, '[data-testid="graduate-edit"]'));
    click(q(m.container, '[data-testid="graduate-edit"]')!);
    expect(text(q(m.container, '[data-testid="value-programme"]'))).toBe("Law");
    m.unmount();
  });
});
