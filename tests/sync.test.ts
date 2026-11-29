/** Cross-device sync tested against an in-memory mock of the Supabase auth + REST endpoints. */
import { describe, it, expect, beforeEach } from 'vitest';
import { emptyProfile, replaceProfile, getProfile, recordResult, mutate, type Profile } from '../src/core/profile';
import { configure, signUp, signIn, syncNow, syncState, exportJSON, importJSON, signOut } from '../src/core/sync';

type Row = { user_id: string; data: any; updated_at: string };
function mockSupabase() {
  const users = new Map<string, { id: string; pw: string }>(); const rows = new Map<string, Row>(); const tokens = new Map<string, string>();
  let online = true;
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const fetchMock = async (input: any, init: any = {}) => {
    if (!online) throw new TypeError('Failed to fetch');
    const url = new URL(String(input)); const body = init.body ? JSON.parse(init.body) : null; const h = init.headers || {};
    if (h.apikey !== 'anon-key') return json(401, { message: 'bad apikey' });
    if (url.pathname === '/auth/v1/signup') { if (users.has(body.email)) return json(400, { msg: 'exists' }); const id = 'u-' + users.size; users.set(body.email, { id, pw: body.password }); const t = 'tok-' + id; tokens.set(t, id); return json(200, { access_token: t, refresh_token: 'r-' + id, expires_in: 3600, user: { id } }); }
    if (url.pathname === '/auth/v1/token') { if (url.searchParams.get('grant_type') === 'password') { const u = users.get(body.email); if (!u || u.pw !== body.password) return json(400, { error_description: 'Invalid login credentials' }); const t = 'tok-' + u.id + '-' + Math.random(); tokens.set(t, u.id); return json(200, { access_token: t, refresh_token: 'r-' + u.id, expires_in: 3600, user: { id: u.id } }); } }
    const uid = tokens.get(String(h.Authorization || '').replace('Bearer ', ''));
    if (!uid) return json(401, { message: 'JWT invalid' });
    if (url.pathname === '/rest/v1/mindforge_profiles' && (init.method || 'GET') === 'GET') { const want = url.searchParams.get('user_id')!.replace('eq.', ''); if (want !== uid) return json(200, []); const r = rows.get(uid); return json(200, r ? [{ data: r.data, updated_at: r.updated_at }] : []); }
    if (url.pathname === '/rest/v1/mindforge_profiles' && init.method === 'POST') { if (body.user_id !== uid) return json(403, { message: 'RLS violation' }); rows.set(uid, { ...body }); return new Response(null, { status: 201 }); }
    return json(404, {});
  };
  return { fetchMock, rows, setOnline: (v: boolean) => (online = v) };
}

const rec = (ex: string, key: string, correct = true) => recordResult({ exId: ex, cat: 'fluid', scoring: 'accuracy', key, family: 'f-' + key, level: 10, res: { score: correct ? 1 : 0, correct, rtMs: 4000 }, mode: 'adaptive', seed: key });
const device = (id: string): Profile => { const p = emptyProfile(); p.deviceId = id; return p; };

describe('cloud sync between an iPhone and a desktop', () => {
  let m: ReturnType<typeof mockSupabase>;
  beforeEach(() => { m = mockSupabase(); (globalThis as any).fetch = m.fetchMock; Object.defineProperty(globalThis, 'navigator', { value: { onLine: true, userAgent: 'node' }, configurable: true }); });

  it('progress made on one device appears on the other; offline work syncs when connectivity returns', async () => {
    // iPhone: create account, train, sync
    replaceProfile(device('iphone')); configure('https://demo.supabase.co', 'anon-key');
    expect(await signUp('me@example.com', 'secret123')).toBe('signed-in');
    rec('matrix', 'a1'); rec('matrix', 'a2', false);
    await syncNow(); expect(syncState().status).toBe('idle');
    const phone = structuredClone(getProfile());

    // Desktop: sign in, pull iPhone progress, train more, push
    replaceProfile(device('desktop')); configure('https://demo.supabase.co', 'anon-key');
    await signIn('me@example.com', 'secret123');
    expect(getProfile().attempts.map((a) => a.id).sort()).toEqual(phone.attempts.map((a) => a.id).sort());
    expect(getProfile().ex.matrix.n).toBe(2);
    rec('numseries', 'b1');
    await syncNow();
    const desk = structuredClone(getProfile());

    // iPhone goes offline, trains; sync fails gracefully; training is unaffected
    replaceProfile(phone); m.setOnline(false);
    rec('vocab', 'c1');
    await syncNow(); expect(['error', 'offline']).toContain(syncState().status);
    expect(getProfile().attempts.length).toBe(3);
    // back online → merge both ways
    m.setOnline(true); await syncNow(); expect(syncState().status).toBe('idle');
    expect(new Set(getProfile().attempts.map((a) => a.e))).toEqual(new Set(['matrix', 'numseries', 'vocab']));
    const server = [...m.rows.values()][0].data;
    expect(server.attempts.length).toBe(4);
    expect(server.sync).toBeUndefined(); // credentials never uploaded
    void desk;
  });

  it('wrong password is rejected and users are isolated', async () => {
    replaceProfile(device('x')); configure('https://demo.supabase.co', 'anon-key');
    await signUp('a@example.com', 'aaaaaa'); rec('matrix', 'z'); await syncNow();
    replaceProfile(device('y')); configure('https://demo.supabase.co', 'anon-key');
    await expect(signIn('a@example.com', 'wrong!')).rejects.toThrow(/Invalid/);
    await signUp('b@example.com', 'bbbbbb'); await syncNow();
    expect(getProfile().attempts.length).toBe(0); // b cannot see a's data
    signOut(); expect(getProfile().sync?.token).toBeUndefined();
  });
});

describe('backup file export / import', () => {
  it('round-trips and merges without overwriting', () => {
    replaceProfile(device('p1')); rec('matrix', 'k1'); const file = exportJSON();
    expect(file).not.toContain('"token"');
    replaceProfile(device('p2')); rec('vocab', 'k2');
    const r = importJSON(file); expect(r.ok).toBe(true);
    expect(getProfile().attempts.length).toBe(2);
    expect(importJSON('{"nope":1}').ok).toBe(false);
    mutate(() => {});
  });
});
