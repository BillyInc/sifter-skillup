/**
 * WebAdminShell rendered in jsdom with a controllable matchMedia: document
 * title set and restored, one nav landmark at any width, drawer unmounted and
 * focus moved when the viewport widens, and the matchMedia listener cleaned up.
 * @jest-environment jsdom
 */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";

import { getAdminNavGroups } from "../src/lib/adminNav";
import { WebAdminShell, useNarrowViewport } from "../src/screens/admin/AdminShell";

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false }),
  usePathname: () => "/admin/guidance",
  useGlobalSearchParams: () => ({}),
}));
jest.mock("../src/hooks/useAuth", () => ({ useAuth: () => ({ user: null, signOut: jest.fn() }) }));
jest.mock("../src/components/icons/GlyphIcon", () => ({ GlyphIcon: () => null }));
jest.mock("react-native", () => {
  const actual = jest.requireActual("react-native");
  return new Proxy(actual, { get: (target, key) => (key === "Image" ? () => null : target[key]) });
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Listener = () => void;
function installMatchMedia(initialNarrow: boolean, legacy = false) {
  const state = { narrow: initialNarrow, listeners: new Set<Listener>(), added: 0, removed: 0 };
  window.matchMedia = ((query: string) => {
    const mql: Record<string, unknown> = {
      media: query,
      get matches() {
        return state.narrow;
      },
    };
    const add = (_: unknown, l?: Listener) => {
      state.added += 1;
      state.listeners.add((l ?? (_ as Listener)) as Listener);
    };
    const remove = (_: unknown, l?: Listener) => {
      state.removed += 1;
      state.listeners.delete((l ?? (_ as Listener)) as Listener);
    };
    if (legacy) {
      mql.addListener = (l: Listener) => add(l);
      mql.removeListener = (l: Listener) => remove(l);
    } else {
      mql.addEventListener = (_t: string, l: Listener) => add(_t, l);
      mql.removeEventListener = (_t: string, l: Listener) => remove(_t, l);
    }
    return mql as unknown as MediaQueryList;
  }) as typeof window.matchMedia;
  return {
    state,
    setNarrow(next: boolean) {
      state.narrow = next;
      act(() => state.listeners.forEach((l) => l()));
    },
  };
}

const groups = getAdminNavGroups({ organizationType: "secondary_school", role: "owner" });
let root: Root;
let host: HTMLElement;

function Harness({ title = "Home", busy = false, children }: { title?: string; busy?: boolean; children?: React.ReactNode }) {
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [signOutOpen, setSignOutOpen] = React.useState(false);
  return (
    <WebAdminShell
      title={title}
      audience="school"
      profile={null}
      groups={groups}
      activeKey="guidance"
      focusedGuidance={false}
      guidancePathLabel=""
      isHome
      drawerOpen={drawerOpen}
      onDrawerOpen={() => setDrawerOpen(true)}
      onDrawerClose={() => setDrawerOpen(false)}
      onNavigate={() => {}}
      onBack={() => {}}
      onSignOut={() => {
        setDrawerOpen(false);
        setSignOutOpen(true);
      }}
      signOutOpen={signOutOpen}
      actionBusy={busy}
      onCancelAction={() => setSignOutOpen(false)}
      onRunAction={() => {}}
      adminSearch=""
      onAdminSearchChange={() => {}}
      onAdminSearchSubmit={() => {}}
    >
      {children}
    </WebAdminShell>
  );
}
const mount = (node: React.ReactNode) => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(node));
};
const navNames = () => Array.from(document.querySelectorAll("nav")).map((n) => n.getAttribute("aria-label"));
const openDrawer = () => act(() => (document.querySelector(".web-admin-menu") as HTMLButtonElement).click());

beforeEach(() => {
  document.title = "Original";
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("WebAdminShell document title", () => {
  it("sets '<heading> | Sifter LevelUp' and restores the previous title on unmount", () => {
    installMatchMedia(false);
    mount(<Harness title="Referrals" />);
    expect(document.title).toBe("Referrals | Sifter LevelUp");
    expect(document.querySelector("h1")?.textContent).toBe("Referrals");
    act(() => root.unmount());
    expect(document.title).toBe("Original");
    root = createRoot(host);
  });

  it("follows a changed heading", () => {
    installMatchMedia(false);
    mount(<Harness title="Referrals" />);
    act(() => root.render(<Harness title="Feedback" />));
    expect(document.title).toBe("Feedback | Sifter LevelUp");
  });

  it("reads an h1 that is already present when the page mounts, without waiting for a mutation", () => {
    installMatchMedia(false);
    mount(<Harness title="Knowledge library"><h1>Sociology</h1></Harness>);
    expect(document.title).toBe("Sociology | Knowledge library | Sifter LevelUp");
  });

  it("never shows a stale child title when navigating away from the Knowledge library", async () => {
    installMatchMedia(false);
    // Record every write to document.title: a MutationObserver would only see
    // the final value, and the stale one lives for a single commit.
    const seen: string[] = [];
    const descriptor = Object.getOwnPropertyDescriptor(Document.prototype, "title")!;
    Object.defineProperty(document, "title", {
      configurable: true,
      get: () => descriptor.get!.call(document),
      set: (value: string) => {
        seen.push(value);
        descriptor.set!.call(document, value);
      },
    });
    try {
      mount(<Harness title="Knowledge library"><h1>Sociology</h1></Harness>);
      await act(async () => {
        root.render(<Harness title="Home"><h1>Sociology</h1></Harness>);
      });
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    } finally {
      delete (document as { title?: string }).title;
    }
    expect(document.title).toBe("Home | Sifter LevelUp");
    expect(seen).toContain("Sociology | Knowledge library | Sifter LevelUp");
    expect(seen.filter((t) => /Sociology \| Home/.test(t))).toEqual([]);
  });

  it("disconnects its MutationObserver on unmount and when leaving the Knowledge library", async () => {
    installMatchMedia(false);
    const disconnect = jest.fn();
    const RealObserver = global.MutationObserver;
    global.MutationObserver = class {
      constructor(_cb: MutationCallback) {}
      observe() {}
      disconnect = disconnect;
      takeRecords() {
        return [];
      }
    } as unknown as typeof MutationObserver;
    try {
      mount(<Harness title="Knowledge library" />);
      expect(disconnect).not.toHaveBeenCalled();
      await act(async () => {
        root.render(<Harness title="Home" />);
      });
      expect(disconnect).toHaveBeenCalledTimes(1);
      await act(async () => {
        root.render(<Harness title="Knowledge library" />);
      });
      act(() => root.unmount());
      expect(disconnect).toHaveBeenCalledTimes(2);
      root = createRoot(host);
    } finally {
      global.MutationObserver = RealObserver;
    }
  });

  it("ignores an in-page h1 on every page except the Knowledge library", async () => {
    installMatchMedia(false);
    mount(<Harness title="Learner interest"><h1>What learners choose to learn</h1></Harness>);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(document.title).toBe("Learner interest | Sifter LevelUp");
  });

  it("uses a more specific h1 from the content region when one exists, else the shell heading", async () => {
    installMatchMedia(false);
    mount(<Harness title="Knowledge library" />);
    expect(document.title).toBe("Knowledge library | Sifter LevelUp");
    await act(async () => {
      root.render(<Harness title="Knowledge library"><h1>Sociology</h1></Harness>);
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(document.title).toBe("Sociology | Knowledge library | Sifter LevelUp");
    await act(async () => {
      root.render(<Harness title="Knowledge library" />);
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(document.title).toBe("Knowledge library | Sifter LevelUp");
  });
});

describe("WebAdminShell landmarks and drawer across a resize", () => {
  it("exposes only the sidebar nav when wide", () => {
    installMatchMedia(false);
    mount(<Harness />);
    expect(navNames()).toEqual(["Administrator navigation"]);
  });

  it("exposes only the drawer nav while narrow and open (the sidebar is CSS-hidden)", () => {
    installMatchMedia(true);
    mount(<Harness />);
    openDrawer();
    expect(document.querySelector(".web-admin-drawer")).not.toBeNull();
    expect(navNames()).toContain("Administrator navigation menu");
    expect(new Set(navNames()).size).toBe(navNames().length);
  });

  it("unmounts the drawer on widen, leaves one nav landmark, and moves focus to the main content", () => {
    const mm = installMatchMedia(true);
    mount(<Harness />);
    openDrawer();
    const drawer = document.querySelector(".web-admin-drawer") as HTMLElement;
    expect(document.activeElement).toBe(drawer);
    mm.setNarrow(false);
    expect(document.querySelector(".web-admin-drawer")).toBeNull();
    expect(document.querySelector(".web-admin-drawer-layer")).toBeNull();
    expect(navNames()).toEqual(["Administrator navigation"]);
    expect(document.activeElement).toBe(document.getElementById("main-content"));
    expect(document.activeElement).not.toBe(document.body);
  });

  it("does not steal focus when the drawer was never open", () => {
    const mm = installMatchMedia(true);
    mount(<Harness />);
    const input = document.querySelector(".web-admin-global-search input") as HTMLInputElement;
    input.focus();
    mm.setNarrow(false);
    expect(document.activeElement).toBe(input);
  });

  it("keeps the drawer closed when narrowing again", () => {
    const mm = installMatchMedia(true);
    mount(<Harness />);
    openDrawer();
    mm.setNarrow(false);
    mm.setNarrow(true);
    expect(document.querySelector(".web-admin-drawer")).toBeNull();
  });
});

describe("useNarrowViewport matchMedia subscription", () => {
  function Probe() {
    return <span data-narrow={String(useNarrowViewport())} />;
  }
  const flag = () => document.querySelector("span")!.getAttribute("data-narrow");

  it("removes its listener on unmount", () => {
    const mm = installMatchMedia(true);
    mount(<Probe />);
    expect(mm.state.added).toBe(1);
    expect(mm.state.listeners.size).toBe(1);
    act(() => root.unmount());
    expect(mm.state.removed).toBe(1);
    expect(mm.state.listeners.size).toBe(0);
    root = createRoot(host);
  });

  it("works with the legacy addListener/removeListener API", () => {
    const mm = installMatchMedia(true, true);
    mount(<Probe />);
    expect(flag()).toBe("true");
    mm.setNarrow(false);
    expect(flag()).toBe("false");
    act(() => root.unmount());
    expect(mm.state.listeners.size).toBe(0);
    root = createRoot(host);
  });

  it("treats the viewport as narrow when matchMedia is unavailable", () => {
    (window as { matchMedia?: unknown }).matchMedia = undefined;
    mount(<Probe />);
    expect(flag()).toBe("true");
  });
});

describe("WebAdminShell sign-out dialog", () => {
  const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
  const press = (key: string) =>
    act(() => void document.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));

  it("takes focus, keeps Tab inside, closes on Escape and gives focus back", () => {
    installMatchMedia(false);
    mount(<Harness />);
    const opener = document.querySelector<HTMLButtonElement>(".web-admin-account button")!;
    opener.focus();
    act(() => opener.click());
    expect(document.activeElement).toBe(dialog());
    const buttons = dialog()!.querySelectorAll("button");
    buttons[buttons.length - 1].focus();
    press("Tab");
    expect(document.activeElement).toBe(buttons[0]);
    press("Escape");
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("holds focus while sign-out is running and its buttons are disabled", () => {
    installMatchMedia(false);
    mount(<Harness busy />);
    act(() => document.querySelector<HTMLButtonElement>(".web-admin-account button")!.click());
    (document.activeElement as HTMLElement).blur();
    const tab = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    act(() => void document.dispatchEvent(tab));
    expect(tab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(dialog());
    press("Escape");
    expect(dialog()).not.toBeNull();
  });

  it("replaces the phone drawer and returns focus to the menu button", () => {
    installMatchMedia(true);
    mount(<Harness />);
    const menu = document.querySelector<HTMLButtonElement>(".web-admin-menu")!;
    menu.focus();
    openDrawer();
    act(() => document.querySelector<HTMLButtonElement>(".web-admin-drawer .web-admin-account button")!.click());
    expect(document.querySelector(".web-admin-drawer")).toBeNull();
    expect(document.activeElement).toBe(dialog());
    press("Escape");
    expect(document.activeElement).toBe(menu);
  });
});

describe("WebAdminShell when an earlier screen's shell is still mounted (Expo web stack)", () => {
  it("skips to its own content, not the first #main-content in the document", () => {
    installMatchMedia(false);
    mount(<><Harness title="Home" /><Harness title="Students" /></>);
    const mains = document.querySelectorAll("#main-content");
    act(() => document.querySelectorAll<HTMLAnchorElement>(".skip-link")[1].click());
    expect(document.activeElement).toBe(mains[1]);
  });
});
