/**
 * Web admin gate: same rules as the native admin layout (adminRouteDecision),
 * admin landing from /home, and return_to honoured for admin routes only.
 * UI gate, not a security boundary; the server still enforces access.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { renderHook, waitFor } from '@testing-library/react-native';

import { request } from '../src/lib/api';
import { adminRouteDecision } from '../src/lib/accountType';
import { adminReturnTo, isAdminWebPath, useWebRouteGate, webHrefFor } from '../web/src/adminRouteGate';
import type { WebUser } from '../web/src/webAuth';

jest.mock('../src/lib/api', () => ({ API: {}, request: jest.fn() }));

const base = { auth_provider: 'email', onboarding_completed: true, account_type_selected_at: '2026-11-01' };
const student = { id: 's1', ...base, account_type: 'student' } as WebUser;
const school = { id: 'a1', ...base, account_type: 'institution_admin' } as WebUser;
const educator = { id: 'e1', ...base, account_type: 'educator' } as WebUser;

beforeEach(async () => { await AsyncStorage.clear(); });

describe('adminRouteDecision (shared with native)', () => {
  const d = (user: any, o: Partial<{ loading: boolean; hydrated: boolean; accountType: any }> = {}) =>
    adminRouteDecision({ user, loading: false, hydrated: true, accountType: user?.account_type ?? 'pending', ...o });
  it('waits while auth or local type is unresolved', () => {
    expect(d(null, { loading: true })).toEqual({ kind: 'loading' });
    expect(d(student, { hydrated: false })).toEqual({ kind: 'loading' });
  });
  it('sends signed-out, student, guest, legacy and unfinished accounts away', () => {
    expect(d(null)).toEqual({ kind: 'redirect', href: '/(auth)/sign-in' });
    expect(d(student)).toEqual({ kind: 'redirect', href: '/(tabs)/home' });
    expect(d({ ...student, auth_provider: 'guest' })).toEqual({ kind: 'redirect', href: '/(tabs)/home' });
    expect(d({ ...student, account_type_selected_at: null })).toEqual({ kind: 'redirect', href: '/(auth)/onboarding?restart=1' });
    expect(d({ ...school, onboarding_completed: false })).toEqual({ kind: 'redirect', href: '/(auth)/onboarding' });
  });
  it('allows educator, institution_admin and internal staff', () => {
    expect(d(school)).toEqual({ kind: 'allow' });
    expect(d(educator)).toEqual({ kind: 'allow' });
    expect(d({ ...student, is_internal_staff: true })).toEqual({ kind: 'allow' });
  });
});

describe('web path helpers', () => {
  it('maps native hrefs to web paths', () => {
    expect(webHrefFor('/(tabs)/home')).toBe('/home');
    expect(webHrefFor('/(auth)/sign-in')).toBe('/login');
    expect(webHrefFor('/(auth)/onboarding?restart=1')).toBe('/onboarding?restart=1');
    expect(webHrefFor('/(admin)/guidance')).toBe('/admin/guidance');
  });
  it('recognises admin paths only', () => {
    expect(isAdminWebPath('/admin')).toBe(true);
    expect(isAdminWebPath('/admin/students/x/guidance')).toBe(true);
    expect(isAdminWebPath('/administrator')).toBe(false);
    expect(isAdminWebPath('/home')).toBe(false);
  });
  it('honours return_to for admin routes only', () => {
    const q = (v: string) => `?mode=login&return_to=${encodeURIComponent(v)}`;
    expect(adminReturnTo(q('/admin/students?tab=roster'))).toBe('/admin/students?tab=roster');
    expect(adminReturnTo(q('/(admin)/guidance'))).toBe('/admin/guidance');
    expect(adminReturnTo(q('/explore'))).toBeNull();
    expect(adminReturnTo(q('//evil.example/admin'))).toBeNull();
    expect(adminReturnTo(q('https://evil.example/admin'))).toBeNull();
    expect(adminReturnTo(q('/\\evil.example/admin'))).toBeNull();
    expect(adminReturnTo('?mode=login')).toBeNull();
  });
});

describe('useWebRouteGate', () => {
  const gate = (user: WebUser, path: string) => renderHook(() => useWebRouteGate(user, path));
  it('redirects a student off /admin/* and never allows it', async () => {
    const { result } = gate(student, '/admin/guidance');
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current).toEqual({ status: 'redirect', href: '/home' }));
  });
  it('allows admin accounts on /admin/*', async () => {
    const { result } = gate(school, '/admin/guidance');
    await waitFor(() => expect(result.current).toEqual({ status: 'allow' }));
    const e = gate(educator, '/admin/students');
    await waitFor(() => expect(e.result.current).toEqual({ status: 'allow' }));
  });
  it('sends admins from the student landing to the audience admin home', async () => {
    (request as jest.Mock).mockResolvedValue({ organization: { id: 'org-1', type: 'university', name: 'Test University' }, members: [{ userId: 'a1', role: 'owner' }] });
    const uni = gate(school, '/home');
    // No student-home flash while the role is still resolving.
    expect(uni.result.current).toEqual({ status: 'loading' });
    await waitFor(() => expect(uni.result.current).toEqual({ status: 'redirect', href: '/admin/dashboard' }));
    const sch = gate(educator, '/home');
    await waitFor(() => expect(sch.result.current).toEqual({ status: 'redirect', href: '/admin/guidance' }));
  });
  it('leaves students and every non-gated path alone', async () => {
    const home = gate(student, '/home');
    await waitFor(() => expect(home.result.current).toEqual({ status: 'allow' }));
    const other = gate(school, '/explore');
    await waitFor(() => expect(other.result.current).toEqual({ status: 'allow' }));
  });
  it('does not take an unfinished admin account off the student onboarding landing', async () => {
    const { result } = gate({ ...school, onboarding_completed: false } as WebUser, '/home');
    await waitFor(() => expect(result.current).toEqual({ status: 'allow' }));
  });
});

describe('WebApp wiring (source pins so a bulk-merge revert fails)', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const src: string = require('fs').readFileSync(require('path').join(__dirname, '../web/src/WebApp.tsx'), 'utf8');
  const body = (name: string) => {
    const start = src.indexOf(`function ${name}(`);
    expect(start).toBeGreaterThan(-1);
    const next = src.indexOf('\nfunction ', start + 1);
    const exp = src.indexOf('\nexport function ', start + 1);
    return src.slice(start, Math.min(...[next, exp].filter((n) => n > -1), src.length));
  };
  it('routes every authenticated path through the role gate', () => {
    const router = body('WebRouterApp');
    expect(router).not.toMatch(/<AuthenticatedWebApp\b/);
    expect(router.match(/<RoleGatedWebApp user=\{user\} path=/g)?.length).toBe(3);
    expect(router).toMatch(/return <RoleGatedWebApp user=\{user\} path=\{path\} \/>/);
    expect(src.match(/<AuthenticatedWebApp\b/g)?.length).toBe(1); // only inside RoleGate
  });
  it("uses the app's own page for the streaks address", () => {
    expect(src).toContain('const StreaksRoute = lazy(() => import("../../app/(tabs)/streaks/index"))');
    expect(src).toContain('if (path === "/streaks") return <StreaksRoute />;');
    expect(src).not.toContain('screens/StreaksScreen"');
  });
  it('mounts the shell only when the gate allows, and keys the gate by user', () => {
    expect(body('RoleGatedWebApp')).toMatch(/<RoleGate key=\{user\.id\} user=\{user\} path=\{path\} \/>/);
    const gate = body('RoleGate');
    expect(gate).toMatch(/useWebRouteGate\(user, path\)/);
    expect(gate).toMatch(/if \(gate\.status !== "allow"\) return <div className="loading"/);
    expect(gate).toMatch(/if \(redirectHref\) go\(redirectHref, true\)/);
    expect(gate.indexOf('gate.status !== "allow"')).toBeLessThan(gate.indexOf('<AuthenticatedWebApp'));
  });
  it('carries an admin return_to through sign-in and the auth screens', () => {
    expect(body('Login')).toMatch(/go\(adminReturnTo\(window\.location\.search\) \?\? "\/home", true\)/);
    const entry = body('AuthEntry');
    expect(entry).toMatch(/adminReturnTo\(window\.location\.search\)/);
    expect(entry).toMatch(/\?return_to=\$\{encodeURIComponent\(returnTo\)\}/);
    expect(body('WebRouterApp')).toMatch(/adminReturnTo\(window\.location\.search\)[\s\S]*<PostSignInRedirect href=\{returnTo\} \/>/);
  });
  it('uses one admin-path predicate (no raw startsWith("/admin") checks)', () => {
    expect(src).not.toMatch(/startsWith\("\/admin"\)/);
    expect(src).not.toMatch(/startsWith\("\/admin\/"\)/);
    expect(src).toMatch(/isAdminWebPath\(path\)/);
  });
  it('caps return_to length', () => {
    const q = (v: string) => `?return_to=${encodeURIComponent(v)}`;
    expect(adminReturnTo(q(`/admin/students?x=${'a'.repeat(600)}`))).toBeNull();
    expect(adminReturnTo(q('/admin/students?x=1'))).toBe('/admin/students?x=1');
  });
});
