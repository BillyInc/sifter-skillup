import * as runtime from "./d078Runtime";

export type D078Runtime = typeof runtime;

/**
 * Native: the D078 code and data ship inside the app, so they are always there
 * and work offline. The web version is d078RuntimeAccess.web.ts.
 */
export function peekD078Runtime(): D078Runtime | null {
  return runtime;
}

export function loadD078Runtime(): Promise<D078Runtime> {
  return Promise.resolve(runtime);
}

export function retryD078Runtime(): Promise<D078Runtime> {
  return Promise.resolve(runtime);
}
