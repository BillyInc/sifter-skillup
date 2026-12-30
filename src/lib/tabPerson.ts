/**
 * One browser tab, several people.
 *
 * What a person types can end up in a page's parameters: a claim code, a search,
 * the subjects of a student. Parameters outlive the person. The address of every
 * history entry has them, the router remembers them for the entries of this
 * visit, and pages lying under the one on screen still hold them. So when a
 * different account signs in, everything from before loses its parameters, all of
 * them: a new parameter is covered without being listed here. What names the
 * page itself ("domain/[id]") stays.
 *
 * Each history entry is given a number when it is written. The number goes up
 * when someone leaves, so an entry older than the person signed in now can be
 * told apart, also after a refresh. Only those numbers and the account's id are
 * stored, in this tab's sessionStorage; never an address or a parameter.
 */
import { sharedLinkPersonArrived, sharedLinkPersonLeft, sharedLinkPersonStayed } from "./sharedLink";

interface Route { name: string; key?: string; params?: object; path?: string; state?: State; [other: string]: unknown }
interface State { index?: number; routes: Route[]; [other: string]: unknown }
interface Container { getRootState: () => unknown; resetRoot: (state?: never) => void }

interface Tab {
  /** The account that is, or was last, signed in here. */
  person?: string;
  /** They have left and nobody has signed in since. */
  left?: boolean;
  /** The number history entries get now. */
  visit: number;
  /** The first number that belongs to `person`. */
  from: number;
}

const KEY = "sifter_tab_person";
let memory: Tab = { visit: 0, from: 0 };
/** Storage refused the last write (it is full): what it still holds is the person before. */
let unsaved = false;

function read(): Tab {
  if (unsaved) return memory;
  try {
    const saved = JSON.parse(globalThis.sessionStorage.getItem(KEY) ?? "null") as Tab | null;
    if (typeof saved?.visit === "number" && typeof saved.from === "number") return saved;
  } catch { /* a phone, or storage is blocked: this page's memory has to do */ }
  return memory;
}

function save(tab: Tab): void {
  memory = tab;
  try {
    globalThis.sessionStorage.setItem(KEY, JSON.stringify(tab));
    unsaved = false;
  } catch {
    unsaved = true;
  }
}

/** The account that is, or was last, signed in in this tab. */
export const tabPerson = (): string | undefined => read().person;

const browser = typeof window !== "undefined" && typeof window.history?.replaceState === "function" ? window : null;

const isFromSomeoneElse = (): boolean => {
  const tab = read();
  const visit = (browser?.history.state as { visit?: number } | null)?.visit ?? 0;
  // While nobody is signed in, the entries of whoever left are not shown either.
  return visit < (tab.left ? tab.visit : tab.from);
};

/** Takes the parameters out of the address of the entry on screen. */
const clearAddress = () => browser?.history.replaceState(browser.history.state, "", browser.location.pathname);

function onArrival(): void {
  // An entry without any state is a link that was just opened: it belongs to
  // whoever is here. Writing it gives it its number.
  if (browser?.history.state === null) browser.history.replaceState(null, "");
  else if (isFromSomeoneElse()) clearAddress();
}

/** A page the browser kept whole also still has its parameters in the router. */
function onPageShow(event: PageTransitionEvent): void {
  if (event.persisted && isFromSomeoneElse()) forgetOnScreen();
}

if (browser) {
  for (const name of ["pushState", "replaceState"] as const) {
    const write = browser.history[name].bind(browser.history);
    browser.history[name] = (data: object | null, unused: string, url?: string | URL | null) =>
      write({ ...data, visit: read().visit }, unused, url);
  }
  const { person, left } = read();
  if (person && !left) sharedLinkPersonStayed(person);
  // Now, before the router reads the address (see index.js).
  onArrival();
  // Also for the listeners: the router adds its own later.
  browser.addEventListener("popstate", onArrival);
  browser.addEventListener("pageshow", onPageShow);
}

let container: Container | null = null;

/** The app's navigation, so that pages which are open can be cleared as well. */
export function setTabNavigation(next: Container): void {
  container = next;
}

/** The parameters that are part of the page's own address, such as "domain/[id]". */
const ownParams = (name: string, params: object | undefined): object =>
  Object.fromEntries(Object.entries(params ?? {}).filter(([key]) =>
    name.includes(`[${key}]`) || name.includes(`[...${key}]`) || name === `+${key}`));

/** A copy without any other parameter. */
export function withoutParams(state: State): State {
  return {
    ...state,
    routes: state.routes.map(({ params, path: _path, state: inside, ...route }) => {
      // A tab that was named but never opened holds its page in its parameters.
      const { screen, params: screenParams } = (params ?? {}) as { screen?: string; params?: object };
      const unopened = !inside && screen ? { screen, params: ownParams(screen, screenParams) } : null;
      return {
        ...route,
        ...(params ? { params: { ...ownParams(route.name, params), ...unopened } } : null),
        ...(inside ? { state: withoutParams(inside) } : null),
      };
    }),
  };
}

function forgetOnScreen(): void {
  // Without its id the router no longer knows this entry, and forgets all the
  // others it remembers when it next writes, which the reset makes it do.
  browser?.history.replaceState({}, "", browser.location.pathname);
  const state = container?.getRootState() as State | undefined;
  if (state) container?.resetRoot(withoutParams(state) as never);
}

/**
 * Called with the account signed in in this tab, or null, together with showing it
 * and before the sign-in page goes on. That page has already read a claim code out
 * of the address, and passes it on itself.
 */
export function setTabPerson(id: string | number | null): void {
  const tab = read();
  if (id === null) {
    sharedLinkPersonLeft();
    if (!tab.person || tab.left) return;
    save({ ...tab, left: true, visit: tab.visit + 1 });
    // The page on screen goes to whoever is here now: a link opened from a card
    // stays through a refresh. The pages of an account take their leave of it.
    browser?.history.replaceState(browser.history.state, "");
    return;
  }
  const person = String(id);
  sharedLinkPersonArrived(person);
  if (!tab.person || tab.person === person) {
    if (tab.person !== person || tab.left) save({ ...tab, person, left: false });
    return;
  }
  // Anything since the last person left was opened by the one signing in now.
  const visit = tab.left ? tab.visit : tab.visit + 1;
  save({ person, visit, from: visit });
  forgetOnScreen();
}
