/** @jest-environment jsdom */
/** Loading the D078 chunk on web: once, only when asked, and recoverable. */
type Access = typeof import("./d078RuntimeAccess");

const mockLoad = jest.fn();
jest.mock("./d078Runtime", () => mockLoad());

function networkError() {
  return Object.assign(new Error("Loading module failed"), { name: "AsyncRequireError" });
}

describe("d078RuntimeAccess.web", () => {
  let access: Access;
  const reload = jest.fn();
  const runtime = { __esModule: true, d078Node: () => undefined };
  let online = true;

  beforeEach(() => {
    jest.resetModules();
    mockLoad.mockReset();
    reload.mockReset();
    online = true;
    Object.defineProperty(globalThis, "window", { configurable: true, value: { location: { reload } } });
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: { get onLine() { return online; } } });
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    access = require("./d078RuntimeAccess.web");
  });

  it("loads nothing until a screen asks, then shares one load", async () => {
    mockLoad.mockReturnValue(runtime);
    expect(access.peekD078Runtime()).toBeNull();
    expect(mockLoad).not.toHaveBeenCalled();
    const first = access.loadD078Runtime();
    expect(access.loadD078Runtime()).toBe(first);
    const loaded = await first;
    expect(access.peekD078Runtime()).toBe(loaded);
    expect(await access.loadD078Runtime()).toBe(loaded);
    expect(mockLoad).toHaveBeenCalledTimes(1);
  });

  it("downloads again after a network failure, without reloading the page", async () => {
    mockLoad.mockImplementationOnce(() => { throw networkError(); }).mockReturnValue(runtime);
    await expect(access.loadD078Runtime()).rejects.toThrow("Loading module failed");
    expect(access.peekD078Runtime()).toBeNull();
    await access.retryD078Runtime();
    expect(access.peekD078Runtime()).not.toBeNull();
    expect(reload).not.toHaveBeenCalled();
  });

  it("reloads the page when the retry fails too, but never while offline", async () => {
    mockLoad.mockImplementation(() => { throw networkError(); });
    await expect(access.loadD078Runtime()).rejects.toThrow();
    await expect(access.retryD078Runtime()).rejects.toThrow();
    online = false;
    await expect(access.retryD078Runtime()).rejects.toThrow();
    expect(reload).not.toHaveBeenCalled();
    online = true;
    void access.retryD078Runtime().catch(() => undefined);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("reloads at once when the file was replaced by a new release", async () => {
    mockLoad.mockImplementation(() => { throw new Error('Requiring unknown module "123"'); });
    await expect(access.loadD078Runtime()).rejects.toThrow("unknown module");
    void access.retryD078Runtime().catch(() => undefined);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
