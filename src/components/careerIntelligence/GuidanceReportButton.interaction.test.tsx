import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { flushQueue } from "../../lib/careerCache";
import { savePlan } from "../../lib/planTurns";
import { GuidanceReportButton, invalidateGuidancePathCache, toggleGuidanceSelectionPath } from "./GuidanceReportButton";

const savedPaths: Record<string, unknown> = {};
const mockGuidedOpen = jest.fn();
type RouteAssertions = { learningFocus?: Array<{ routeKeys?: string[] }> };

let mockUser: { id: string } | null = { id: "student-1" };
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock("../../lib/careerData", () => ({
  careerData: {
    getGuidancePath: jest.fn(async () => ({ status: "real", data: { path: savedPaths.student ?? {} } })),
    saveGuidancePath: jest.fn(async ({ path }: { path: unknown }) => {
      savedPaths.student = path;
      return { status: "real" };
    }),
  },
}));
const mockStudentRead = jest.fn();
jest.mock("../../lib/provisioningData", () => ({ provisioningData: { getGuidancePath: (id: string) => mockStudentRead(id) } }));

describe("GuidanceReportButton learning-focus interaction", () => {
  beforeEach(() => {
    savedPaths.student = {};
    mockGuidedOpen.mockClear();
    jest.requireMock("../../lib/careerData").careerData.saveGuidancePath.mockClear();
    invalidateGuidancePathCache();
  });

  it("adds a focus item, exposes the tray action, then lets the learner remove it", async () => {
    render(
      <ThemeProvider>
        <GuidanceReportButton
          selection={{
            kind: "learningFocus",
            id: "domain:D078:tool:spss",
            name: "SPSS",
            contextLevel: "domain",
            contextKey: "D078",
            itemType: "tool",
            itemKey: "spss",
            domainId: "D078",
            domainName: "Social Sciences",
          }}
          onOpenPlan={mockGuidedOpen}
        />
      </ThemeProvider>,
    );

    fireEvent.press(screen.getByRole("button", { name: "Add to my focus" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Remove from my focus" })).toBeTruthy());
    expect(screen.getByRole("button", { name: "Open my learning tray" })).toBeTruthy();
    expect(mockGuidedOpen).toHaveBeenCalledTimes(1);

    fireEvent.press(screen.getByRole("button", { name: "Remove from my focus" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Add to my focus" })).toBeTruthy());
    expect(screen.queryByRole("button", { name: "Open my learning tray" })).toBeNull();
    expect((savedPaths.student as { learningFocus?: unknown[] }).learningFocus).toEqual([]);
    expect(mockGuidedOpen).toHaveBeenCalledTimes(1);
  });

  it.each([["domains", "D1", "Domain", "One"], ["subgroups", "a1", "Area", "Two"], ["roles", "D1|x", "Role", "Three"]] as const)("lets a %s choice be made once its own name is known", async (kind, id, title, name) => {
    const { careerData } = jest.requireMock("../../lib/careerData");
    const button = (shown: string) => <ThemeProvider><GuidanceReportButton selection={{ kind, id, name: shown }} /></ThemeProvider>;
    const page = render(button(title));
    await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Select" })); });
    expect(screen.getByRole("button", { name: "Select" }).props.accessibilityState.disabled).toBe(true);
    expect(careerData.saveGuidancePath).not.toHaveBeenCalled();
    page.rerender(button(name));
    fireEvent.press(screen.getByRole("button", { name: "Select" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Selected" })).toBeTruthy());
    expect((savedPaths.student as Record<string, unknown>)[kind]).toEqual([expect.objectContaining({ id, name })]);
    // A choice already made can be taken back while the page loads.
    page.rerender(button(title));
    fireEvent.press(screen.getByRole("button", { name: "Selected" }));
    await waitFor(() => expect((savedPaths.student as Record<string, unknown>)[kind]).toEqual([]));
  });

  it.each([[true, "Could not save this choice. Try again."], [false, "Create an account to save this report path."]])("after an unexpected error says what fits (signed in: %s)", async (signedIn, text) => {
    if (!signedIn) mockUser = null;
    try {
      jest.requireMock("../../lib/careerData").careerData.saveGuidancePath.mockRejectedValueOnce(new TypeError("unexpected"));
      render(<ThemeProvider><GuidanceReportButton selection={{ kind: "domains", id: "D1", name: "One" }} /></ThemeProvider>);
      await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Select" })); });
      expect(await screen.findByText(text)).toBeTruthy();
    } finally {
      mockUser = { id: "student-1" };
    }
  });

  it("is not shown to a guest, who has no plan, and reads nothing for one", async () => {
    const read = jest.requireMock("../../lib/careerData").careerData.getGuidancePath;
    read?.mockClear?.();
    mockUser = { id: "g1", auth_provider: "guest" } as never;
    try {
      render(<ThemeProvider><GuidanceReportButton selection={{ kind: "domains", id: "D1", name: "One" }} /></ThemeProvider>);
      await act(async () => undefined);
      expect(screen.queryByRole("button")).toBeNull();
      if (read?.mock) expect(read).not.toHaveBeenCalled();
    } finally {
      mockUser = { id: "student-1" };
    }
  });

  it("builds the next choice on one that is still waiting on this device", async () => {
    const { careerData } = jest.requireMock("../../lib/careerData");
    // The next read answers with the path that waits, as careerData does.
    const waits = async ({ path }: { path: unknown }) => { savedPaths.student = path; return { status: "pending", data: null, meta: { notice: "Saved on this device." } }; };
    careerData.saveGuidancePath.mockImplementationOnce(waits).mockImplementationOnce(waits);
    render(
      <ThemeProvider>
        <GuidanceReportButton selection={{ kind: "domains", id: "D1", name: "One" }} />
        <GuidanceReportButton selection={{ kind: "domains", id: "D2", name: "Two" }} />
      </ThemeProvider>,
    );
    fireEvent.press(screen.getAllByRole("button", { name: "Select" })[0]);
    await waitFor(() => expect(screen.getByRole("button", { name: "Selected" })).toBeTruthy(), { timeout: 5000 });
    expect(screen.getByText("Saved on this device.")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Select" }));
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Selected" })).toHaveLength(2), { timeout: 5000 });
    const { path } = careerData.saveGuidancePath.mock.lastCall[0];
    expect(path.domains.map((d: { id: string }) => d.id)).toEqual(["D1", "D2"]);
  });

  const domain = (id: string) => ({ kind: "domains" as const, id, name: id });
  const show = (...ids: string[]) =>
    render(<ThemeProvider>{ids.map((id) => <GuidanceReportButton key={id} selection={domain(id)} />)}</ThemeProvider>);
  const lastSaved = () =>
    jest.requireMock("../../lib/careerData").careerData.saveGuidancePath.mock.lastCall[0].path.domains.map((d: { id: string }) => d.id);

  it("saves nothing over a path that could not be read, and pressing again retries", async () => {
    savedPaths.student = { domains: [{ id: "kept", name: "kept" }] };
    const { careerData } = jest.requireMock("../../lib/careerData");
    const answers = careerData.getGuidancePath.getMockImplementation();
    careerData.getGuidancePath.mockImplementation(async () => ({ status: "error", data: null, meta: { notice: "Could not read your saved path." } }));
    show("D1");
    await act(async () => {});
    fireEvent.press(screen.getByRole("button", { name: "Select" }));
    await waitFor(() => expect(screen.getByText("Could not read your saved path.")).toBeTruthy());
    expect(careerData.saveGuidancePath).not.toHaveBeenCalled();
    careerData.getGuidancePath.mockImplementation(answers);
    fireEvent.press(screen.getByRole("button", { name: "Select" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Selected" })).toBeTruthy());
    expect(lastSaved()).toEqual(["kept", "D1"]);
  });

  it.each([["the learner's own plan", undefined], ["a student's plan", "stu-1"]])("a failed read of %s is not remembered as an empty plan", async (_whose, targetStudentId) => {
    savedPaths.student = { domains: [domain("D1")] };
    const { careerData } = jest.requireMock("../../lib/careerData");
    if (targetStudentId) mockStudentRead.mockRejectedValueOnce(new Error("no")).mockResolvedValue({ path: savedPaths.student });
    else careerData.getGuidancePath.mockResolvedValueOnce({ status: "error", data: null });
    const button = <ThemeProvider><GuidanceReportButton selection={domain("D1")} targetStudentId={targetStudentId} /></ThemeProvider>;
    const first = render(button);
    await act(async () => {});
    expect(screen.getByRole("button", { name: "Select" })).toBeTruthy();
    first.unmount();
    render(button);
    await act(async () => {});
    expect(screen.getByRole("button", { name: "Selected" })).toBeTruthy();
  });

  it.each([["chosen", [], [domain("D1")], "Select", "Selected", "Added to your guidance."], ["taken out", [domain("D1")], [], "Selected", "Select", "Removed from your guidance."]])("writes nothing, and does not undo it, when it was %s somewhere else already", async (_what, shown, stored, before, after, said) => {
    const { careerData } = jest.requireMock("../../lib/careerData");
    savedPaths.student = { domains: shown };
    show("D1");
    await act(async () => {});
    savedPaths.student = { domains: stored };
    fireEvent.press(screen.getByRole("button", { name: before }));
    expect(await screen.findByText(said)).toBeTruthy();
    expect(screen.getByRole("button", { name: after })).toBeTruthy();
    expect(careerData.saveGuidancePath).not.toHaveBeenCalled();
    expect(savedPaths.student).toEqual({ domains: stored });
  });

  describe("a read that began before a save and ends after it", () => {
    /** The first read is answered by hand, with what the account had when it began. */
    const slowRead = () => {
      const { careerData } = jest.requireMock("../../lib/careerData");
      const old = { status: "real", data: { path: savedPaths.student } };
      let answer = () => undefined as void;
      careerData.getGuidancePath.mockImplementationOnce(() => new Promise((resolve) => { answer = () => resolve(old); }));
      return () => act(async () => { answer(); });
    };

    it("does not set the button that saved back, nor one that opens later", async () => {
      const answer = slowRead();
      show("D1");
      fireEvent.press(screen.getByRole("button", { name: "Select" }));
      await screen.findByRole("button", { name: "Selected" });
      await answer();
      expect(screen.getByRole("button", { name: "Selected" })).toBeTruthy();
      screen.unmount();
      show("D1");
      await act(async () => {});
      expect(screen.getByRole("button", { name: "Selected" })).toBeTruthy();
    });

    it("is asked again when another page saved", async () => {
      const answer = slowRead();
      show("D1");
      await act(async () => { await savePlan("student-1", {}, true, async () => { savedPaths.student = { domains: [domain("D1")] }; return { status: "real" }; }); });
      await answer();
      expect(screen.getByRole("button", { name: "Selected" })).toBeTruthy();
    });

    it("is asked again when the copies were cleared meanwhile", async () => {
      const answer = slowRead();
      show("D1");
      savedPaths.student = { domains: [domain("D1")] };
      invalidateGuidancePathCache();
      await answer();
      expect(screen.getByRole("button", { name: "Selected" })).toBeTruthy();
    });

    it("is not asked again for a person who has gone", async () => {
      const { careerData } = jest.requireMock("../../lib/careerData");
      savedPaths.student = { domains: [domain("D1")] };
      const button = () => <ThemeProvider><GuidanceReportButton selection={domain("D1")} /></ThemeProvider>;
      const answer = slowRead();
      const view = render(button());
      try {
        await act(async () => { await savePlan("student-1", {}, true, async () => ({ status: "real" })); });
        mockUser = { id: "student-2" };
        savedPaths.student = {};
        view.rerender(button());
        await act(async () => {});
        const asked = careerData.getGuidancePath.mock.calls.length;
        await answer();
        expect(careerData.getGuidancePath.mock.calls.length).toBe(asked);
        expect(screen.getByRole("button", { name: "Select" })).toBeTruthy();
      } finally {
        mockUser = { id: "student-1" };
      }
    });
  });

  it("after the queue was sent, builds on the path in use then and not on its own copy", async () => {
    const { careerData } = jest.requireMock("../../lib/careerData");
    careerData.saveGuidancePath.mockResolvedValueOnce({ status: "pending", data: null });
    show("D1", "D2");
    fireEvent.press(screen.getAllByRole("button", { name: "Select" })[0]);
    await waitFor(() => expect(screen.getByRole("button", { name: "Selected" })).toBeTruthy());
    // D1 was set aside: the account has a path from another device.
    savedPaths.student = { domains: [domain("ELSEWHERE")] };
    await act(async () => { await flushQueue(); });
    fireEvent.press(screen.getByRole("button", { name: "Select" }));
    await waitFor(() => expect(lastSaved()).toEqual(["ELSEWHERE", "D2"]));
  });

  it("does not keep the answer of a read that was still running when the queue was sent", async () => {
    const { careerData } = jest.requireMock("../../lib/careerData");
    let answer: (value: unknown) => void = () => undefined;
    careerData.getGuidancePath.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
    show("D2");
    savedPaths.student = { domains: [domain("ELSEWHERE")] };
    await act(async () => { await flushQueue(); });
    await act(async () => { answer({ status: "real", data: { path: { domains: [domain("OLD")] } } }); });
    fireEvent.press(screen.getByRole("button", { name: "Select" }));
    await waitFor(() => expect(lastSaved()).toEqual(["ELSEWHERE", "D2"]));
  });

  it("when a path is set aside, says where to choose until the next press, and shows the account's choices", async () => {
    const { careerData } = jest.requireMock("../../lib/careerData");
    const setAside = "Saved on this device only. Open My World to choose which one to keep.";
    careerData.saveGuidancePath.mockResolvedValueOnce({ status: "coming_soon", data: null, meta: { notice: setAside } });
    savedPaths.student = { domains: [domain("D1")] };
    show("D1");
    // Removing D1 was not saved, so D1 is still in the path.
    fireEvent.press(await screen.findByRole("button", { name: "Selected" }));
    jest.useFakeTimers();
    try {
      await act(async () => { await jest.advanceTimersByTimeAsync(10_000); });
      expect(screen.getByText(setAside)).toBeTruthy();
      expect(screen.getByRole("button", { name: "Selected" })).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it("keeps focus membership and the selected role route scoped to the full route", () => {
    const researchRoute = {
      kind: "learningFocus" as const,
      id: "role:D078|sociologist:tool:nvivo",
      name: "NVivo",
      contextLevel: "role" as const,
      contextKey: "D078|sociologist",
      itemType: "tool",
      itemKey: "nvivo",
      programmeId: "sociology",
      domainId: "D078",
      domainName: "Social Sciences and Behavioural Research",
      subgroupId: "A01",
      subgroupName: "Sociology and Social Anthropology",
      roleId: "D078|sociologist",
      roleName: "Sociologist",
      routeKey: "sociology|D078|A01|D078|sociologist",
    };
    const firstRoute = toggleGuidanceSelectionPath({}, researchRoute) as RouteAssertions & Record<string, unknown>;
    expect(firstRoute.learningFocus?.[0]).toMatchObject({
      id: researchRoute.id,
      routeKeys: [researchRoute.routeKey],
    });
    expect(firstRoute.domains).toContainEqual(expect.objectContaining({ id: "D078", name: researchRoute.domainName }));
    expect(firstRoute.subgroups).toContainEqual(expect.objectContaining({ id: "A01", name: researchRoute.subgroupName, domainId: "D078" }));
    expect(firstRoute.roles).toContainEqual(expect.objectContaining({ id: "D078|sociologist", name: "Sociologist", domainId: "D078", subgroupId: "A01" }));

    const secondRoute = toggleGuidanceSelectionPath(firstRoute, {
      ...researchRoute,
      roleId: "D078|policy-analyst",
      roleName: "Policy analyst",
      routeKey: "sociology|D078|A02|D078|policy-analyst",
    }) as RouteAssertions & Record<string, unknown>;
    expect(secondRoute.learningFocus?.[0]?.routeKeys).toEqual([
      researchRoute.routeKey,
      "sociology|D078|A02|D078|policy-analyst",
    ]);

    const removedFromResearch = toggleGuidanceSelectionPath(secondRoute, researchRoute) as RouteAssertions & Record<string, unknown>;
    expect(removedFromResearch.learningFocus?.[0]?.routeKeys).toEqual(["sociology|D078|A02|D078|policy-analyst"]);
  });

  it("an item left out of this route shows as not chosen here, and one press adds it back", async () => {
    const id = "domain:D078:tool:spss";
    savedPaths.student = { learningFocus: [{ id, name: "SPSS" }], learningPlanRemovedIdsByRoute: { here: [id] } };
    render(<ThemeProvider><GuidanceReportButton selection={{ kind: "learningFocus", id, name: "SPSS", routeKey: "here" }} /></ThemeProvider>);
    fireEvent.press(await screen.findByRole("button", { name: "Add to my focus" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Remove from my focus" })).toBeTruthy());
    expect((savedPaths.student as { learningPlanRemovedIdsByRoute?: unknown }).learningPlanRemovedIdsByRoute).toBeUndefined();
    fireEvent.press(screen.getByRole("button", { name: "Remove from my focus" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Add to my focus" })).toBeTruthy());
  });

  it("removes a legacy global focus item from only the active route", () => {
    const routeKey = "sociology|D078|A01|D078|sociologist";
    const otherRouteKey = "sociology|D078|A02|D078|policy-analyst";
    const legacyPath = {
      learningFocus: [{
        id: "domain:D078:tool:spss",
        name: "SPSS",
        contextLevel: "domain",
        contextKey: "D078",
        itemType: "tool",
        itemKey: "spss",
      }],
    };

    const removed = toggleGuidanceSelectionPath(legacyPath, {
      kind: "learningFocus",
      id: "domain:D078:tool:spss",
      name: "SPSS",
      routeKey,
    });
    expect(removed.learningFocus).toEqual(legacyPath.learningFocus);
    expect(removed.learningPlanRemovedIdsByRoute).toEqual({ [routeKey]: ["domain:D078:tool:spss"] });
    expect((removed.learningPlanRemovedIdsByRoute as Record<string, string[]>)[otherRouteKey]).toBeUndefined();

    const restored = toggleGuidanceSelectionPath(removed, {
      kind: "learningFocus",
      id: "domain:D078:tool:spss",
      name: "SPSS",
      routeKey,
    });
    expect(restored.learningFocus).toEqual(legacyPath.learningFocus);
    expect(restored.learningPlanRemovedIdsByRoute).toBeUndefined();
    expect((restored.learningFocus as Array<{ routeKeys?: string[] }> | undefined)?.[0]?.routeKeys).toBeUndefined();
  });
});
