import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

const mockUseAuth = jest.fn();
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => mockUseAuth() }));

const mockGetSubscriptions = jest.fn();
const mockSubscribe = jest.fn();
const mockUnsubscribe = jest.fn();
jest.mock("../../lib/careerData", () => ({
  careerData: {
    getSubscriptions: (...a: unknown[]) => mockGetSubscriptions(...a),
    subscribe: (...a: unknown[]) => mockSubscribe(...a),
    unsubscribe: (...a: unknown[]) => mockUnsubscribe(...a),
  },
}));

import { SubscribeButton } from "./SubscribeButton";

const row = (id: string, targetId: string, target = "opportunity") => ({ id, target, targetId, createdAt: "" });

async function setup(ids: string[] = ["o1"]) {
  const view = render(
    <ThemeProvider>
      {ids.map((id, i) => <SubscribeButton key={i} target="opportunity" targetId={id} />)}
    </ThemeProvider>,
  );
  await act(async () => {});
  return view;
}

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

const off = () => screen.queryAllByText("Subscribe");
const on = () => screen.queryAllByText("Subscribed");
async function press(node: ReturnType<typeof off>[number]) {
  await act(async () => { fireEvent.press(node); });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockUseAuth.mockReturnValue({ user: { id: "u1", auth_provider: "email" } });
  mockGetSubscriptions.mockResolvedValue({ status: "real", data: [] });
  mockSubscribe.mockResolvedValue({ status: "real", data: row("sub-new", "o1") });
  mockUnsubscribe.mockResolvedValue({ status: "real", data: null });
});

describe("SubscribeButton", () => {
  it("shows an existing subscription and removes it by the subscription id", async () => {
    mockGetSubscriptions.mockResolvedValue({ status: "real", data: [row("other", "o2"), row("sub-7", "o1")] });
    await setup();
    expect(on()).toHaveLength(1);
    await press(on()[0]);
    expect(mockUnsubscribe).toHaveBeenCalledWith("sub-7");
    expect(off()).toHaveLength(1);
  });

  it("does not match the same id under another target type", async () => {
    mockGetSubscriptions.mockResolvedValue({ status: "real", data: [row("sub-7", "o1", "organisation")] });
    await setup();
    expect(off()).toHaveLength(1);
  });

  it("subscribes, then unsubscribes with the id from the reply", async () => {
    await setup();
    await press(off()[0]);
    expect(mockSubscribe).toHaveBeenCalledWith("opportunity", "o1");
    await press(on()[0]);
    expect(mockUnsubscribe).toHaveBeenCalledWith("sub-new");
  });

  it.each([
    ["is refused", () => Promise.resolve({ status: "coming_soon", data: null })],
    ["throws", () => Promise.reject(new Error("offline"))],
  ])("stays subscribed and says so when unsubscribe %s", async (_name, result) => {
    mockGetSubscriptions.mockResolvedValue({ status: "real", data: [row("sub-7", "o1")] });
    mockUnsubscribe.mockImplementationOnce(result);
    await setup();
    await press(on()[0]);
    expect(on()).toHaveLength(1);
    expect(screen.getByText("Couldn't unsubscribe just now. Try again.")).toBeTruthy();
    expect(screen.queryByText(/come online/i)).toBeNull();
    await press(on()[0]);
    expect(off()).toHaveLength(1);
    expect(screen.queryByText(/Couldn't unsubscribe/)).toBeNull();
  });

  it("does not claim a subscription the server did not confirm", async () => {
    mockSubscribe.mockResolvedValue({ status: "coming_soon", data: null });
    await setup();
    await press(off()[0]);
    expect(off()).toHaveLength(1);
    expect(screen.getByText("Couldn't subscribe just now. Try again.")).toBeTruthy();
  });

  it("says so when the starting state could not be read", async () => {
    mockGetSubscriptions.mockResolvedValue({ status: "coming_soon", data: null });
    await setup();
    expect(screen.getByText("We couldn't check if you're subscribed.")).toBeTruthy();
  });

  it("ignores a list reply that arrives after the learner subscribed", async () => {
    const gate = deferred<unknown>();
    mockGetSubscriptions.mockReturnValue(gate.promise);
    await setup();
    await press(off()[0]);
    await act(async () => { gate.resolve({ status: "real", data: [] }); });
    expect(on()).toHaveLength(1);
  });

  it("sends one request for quick repeated presses", async () => {
    const gate = deferred<unknown>();
    mockSubscribe.mockReturnValue(gate.promise);
    await setup();
    const label = off()[0];
    act(() => { fireEvent.press(label); fireEvent.press(label); });
    await act(async () => { gate.resolve({ status: "real", data: row("sub-new", "o1") }); });
    expect(mockSubscribe).toHaveBeenCalledTimes(1);
  });

  it("shares one list request between cards, and reads again on return", async () => {
    const view = await setup(["o1", "o2", "o3"]);
    expect(mockGetSubscriptions).toHaveBeenCalledTimes(1);
    view.unmount();
    mockGetSubscriptions.mockResolvedValue({ status: "real", data: [row("sub-7", "o1")] });
    await setup(["o1"]);
    expect(mockGetSubscriptions).toHaveBeenCalledTimes(2);
    expect(on()).toHaveLength(1);
  });

  it("does not give a new account the previous account's pending list", async () => {
    const first = deferred<unknown>();
    mockGetSubscriptions.mockReturnValueOnce(first.promise);
    mockUseAuth.mockReturnValue({ user: { id: "u1" } });
    const view = await setup(["o1"]);
    view.unmount();
    mockUseAuth.mockReturnValue({ user: { id: "u2" } });
    await setup(["o1"]);
    expect(mockGetSubscriptions).toHaveBeenCalledTimes(2);
    await act(async () => { first.resolve({ status: "real", data: [row("sub-u1", "o1")] }); });
    expect(off()).toHaveLength(1);
    expect(on()).toHaveLength(0);
  });

  it("updates another button for the same item that is still on screen", async () => {
    await setup(["o1", "o1", "o2"]);
    await press(off()[0]);
    expect(on()).toHaveLength(2);
    expect(off()).toHaveLength(1);
  });

  it("makes no list request when nobody is signed in", async () => {
    mockUseAuth.mockReturnValue({ user: null });
    await setup();
    expect(mockGetSubscriptions).not.toHaveBeenCalled();
    expect(off()).toHaveLength(1);
  });
});
