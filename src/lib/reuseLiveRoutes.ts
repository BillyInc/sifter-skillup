/**
 * Website only. Browser Back and Forward without losing the app.
 *
 * Expo Router remembers the navigation state of each browser history entry, but
 * only in this page's memory: a refresh empties it, and in the installed
 * version (55.0.11) pressing Back overwrites the newest entry. For an entry it
 * no longer knows it builds a state from the address, in which no route has a
 * key. React Navigation takes a route without a key as a new one, so it removes
 * every screen and layout, the root layout and its sign-in included, and mounts
 * them again.
 *
 * This gives the routes that are already on screen their own keys back, so only
 * the page that really changes is replaced.
 */
interface NextRoute { key?: string; name: string; params?: object; state?: NextState; [other: string]: unknown }
interface NextState { stale?: boolean; index?: number; routes: NextRoute[]; [other: string]: unknown }
interface LiveRoute { key: string; name: string; params?: object; state?: LiveState }
interface LiveState { type?: string; routes: LiveRoute[] }

/**
 * What makes two routes with one name the same page. Expo Router copies the
 * page's own parameters to every layout above it, so a layout is told apart only
 * by those in its folder name, such as "students/[userId]".
 */
function address({ name, params }: { name: string; params?: object }, isLayout: boolean): string {
  const own = Object.entries((params ?? {}) as Record<string, unknown>)
    .filter(([key, value]) => value !== undefined && (!isLayout || name.includes(`[${key}]`) || name.includes(`[...${key}]`)))
    .map(([key, value]) => [key, String(value)])
    .sort(([a], [b]) => (a < b ? -1 : 1));
  return JSON.stringify([name, own]);
}

const samePage = (live: LiveRoute, next: NextRoute) => address(live, !!next.state) === address(next, !!next.state);

function reuse(live: LiveRoute, next: NextRoute): NextRoute {
  const state = next.state ? reuseLiveRoutes(next.state, live.state) : live.state;
  return { ...next, key: live.key, ...(state ? { state: state as NextState } : null) };
}

export function reuseLiveRoutes(next: NextState, live: LiveState | undefined): NextState {
  // A remembered entry already has its keys.
  if (!live || next.stale === false) return next;

  if (live.type === "tab") {
    // There is one of each tab. The other tabs stay as the person left them.
    const index = next.index ?? 0;
    const opened = next.routes[index];
    if (!opened || !live.routes.some((route) => route.name === opened.name)) return next;
    return {
      ...next,
      index: live.routes.findIndex((route) => route.name === opened.name),
      routes: live.routes.map((route) => (route.name === opened.name ? reuse(route, opened) : (route as NextRoute))),
    };
  }

  // The same page can be in a stack twice: start from the one on top, which is on screen.
  const free = [...live.routes].reverse();
  const routes = [...next.routes].reverse().map((route) => {
    const at = free.findIndex((candidate) => samePage(candidate, route));
    return at < 0 ? route : reuse(free.splice(at, 1)[0], route);
  });
  return { ...next, routes: routes.reverse() };
}

interface Container {
  resetRoot: (state?: never) => void;
  getRootState: () => unknown;
}

/** Make this container's resets reuse the routes on screen. Returns the undo. */
export function keepAppOnReset(container: Container): () => void {
  const reset = container.resetRoot as (state?: unknown) => void;
  container.resetRoot = (state?: unknown) =>
    reset(state ? reuseLiveRoutes(state as NextState, container.getRootState() as LiveState | undefined) : state);
  return () => { container.resetRoot = reset; };
}
