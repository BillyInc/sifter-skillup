/** A release build of the phone app has a window without a location. The page must still load. */
jest.mock("@/lib/api", () => ({ request: jest.fn(), API: {} }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null }) }));
jest.mock("expo-router", () => ({ useRouter: () => ({}) }));

it("loads in a release build of the phone app", () => {
  const scope = globalThis as unknown as { __DEV__: boolean; window: { location?: unknown } };
  const wasDev = scope.__DEV__;
  expect(scope.window.location).toBeUndefined();
  scope.__DEV__ = false;
  try {
    expect(() => jest.requireActual("./EducatorOnboarding")).not.toThrow();
  } finally {
    scope.__DEV__ = wasDev;
  }
});
