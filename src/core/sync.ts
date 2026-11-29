/**
 * Optional cross-device sync through a user-owned Supabase project (free tier), using the
 * public REST endpoints directly (no SDK). Only the public "anon" key is ever used client-side;
 * per-user isolation is enforced by Postgres Row Level Security (see SYNC_SQL).
 *
 * Algorithm: pull → conflict-free merge (per-record last-writer-wins, attempt-log union) →
 * store locally → push merged. Training never waits on the network; failures are retried later.
 */
import { getProfile, mergeProfiles, mutate, replaceProfile, syncPayload, flush, type Profile } from './profile';

export const SYNC_SQL = `-- Run once in your Supabase project's SQL editor
create table if not exists public.mindforge_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.mindforge_profiles enable row level security;
create policy "own row - select" on public.mindforge_profiles for select using (auth.uid() = user_id);
create policy "own row - insert" on public.mindforge_profiles for insert with check (auth.uid() = user_id);
create policy "own row - update" on public.mindforge_profiles for update using (auth.uid() = user_id) with check (auth.uid() = user_id);`;

const ENV_URL = (import.meta as any).env?.VITE_SUPABASE_URL as string | undefined;
const ENV_ANON = (import.meta as any).env?.VITE_SUPABASE_ANON as string | undefined;
export const builtInConfig = () => (ENV_URL && ENV_ANON ? { url: ENV_URL, anon: ENV_ANON } : null);

export type SyncState = { status: 'off' | 'idle' | 'syncing' | 'error' | 'offline'; message?: string; last?: number };
let state: SyncState = { status: 'off' };
const subs = new Set<() => void>();
export const syncState = () => state;
export const onSync = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const setState = (s: Partial<SyncState>) => { state = { ...state, ...s }; subs.forEach((f) => f()); };

function cfg() { const s = getProfile().sync; if (s?.url && s.anon) return s; const b = builtInConfig(); return b ? { ...b, ...(s || {}) } : null; }
const clean = (u: string) => u.replace(/\/+$/, '');

async function auth(path: string, body: unknown) {
  const c = cfg(); if (!c) throw new Error('Sync is not configured');
  const r = await fetch(`${clean(c.url)}/auth/v1/${path}`, { method: 'POST', headers: { apikey: c.anon, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error_description || j.msg || j.message || `Auth failed (${r.status})`);
  return j;
}
function saveSession(j: any, email?: string) {
  mutate((p) => { p.sync = { ...(p.sync || { url: cfg()!.url, anon: cfg()!.anon }), url: cfg()!.url, anon: cfg()!.anon, email: email ?? p.sync?.email, token: j.access_token, refresh: j.refresh_token, userId: j.user?.id ?? p.sync?.userId, expires: Date.now() + (j.expires_in || 3600) * 1000 }; }, true);
}
export async function signUp(email: string, password: string) {
  const j = await auth('signup', { email, password });
  if (j.access_token) { saveSession(j, email); return 'signed-in'; }
  return 'confirm-email';
}
export async function signIn(email: string, password: string) { const j = await auth('token?grant_type=password', { email, password }); saveSession(j, email); await syncNow(); }
export function signOut() { mutate((p) => { if (p.sync) p.sync = { url: p.sync.url, anon: p.sync.anon }; }, true); setState({ status: 'off', message: undefined }); }
export function configure(url: string, anon: string) { mutate((p) => { p.sync = { url: url.trim(), anon: anon.trim() }; }, true); }
async function token(): Promise<string | null> {
  const s = getProfile().sync; if (!s?.token) return null;
  if ((s.expires || 0) - Date.now() > 60000) return s.token;
  if (!s.refresh) return null;
  const j = await auth('token?grant_type=refresh_token', { refresh_token: s.refresh }); saveSession(j); return j.access_token;
}
export const signedIn = () => !!getProfile().sync?.token;

let running: Promise<void> | null = null; let again = false;
export function syncNow(): Promise<void> {
  if (running) { again = true; return running; }
  running = (async () => {
    const c = cfg(); if (!c || !signedIn()) { setState({ status: 'off' }); return; }
    if (typeof navigator !== 'undefined' && !navigator.onLine) { setState({ status: 'offline', message: 'Offline — changes will sync when you reconnect.' }); return; }
    setState({ status: 'syncing', message: undefined });
    try {
      const tk = await token(); if (!tk) throw new Error('Please sign in again.');
      const uid = getProfile().sync!.userId;
      const H = { apikey: c.anon, Authorization: `Bearer ${tk}`, 'Content-Type': 'application/json' };
      const r = await fetch(`${clean(c.url)}/rest/v1/mindforge_profiles?select=data,updated_at&user_id=eq.${encodeURIComponent(uid!)}`, { headers: H });
      if (!r.ok) throw new Error(r.status === 404 ? 'Table missing — run the setup SQL.' : `Download failed (${r.status})`);
      const rows = await r.json();
      const local = getProfile();
      let merged: Profile = local;
      if (rows[0]?.data) { merged = mergeProfiles(local, { ...local, ...rows[0].data, sync: local.sync, deviceId: local.deviceId }); merged.sync = local.sync; merged.deviceId = local.deviceId; replaceProfile(merged); await flush(); }
      const body = JSON.stringify({ user_id: uid, data: syncPayload(merged), updated_at: new Date().toISOString() });
      const w = await fetch(`${clean(c.url)}/rest/v1/mindforge_profiles?on_conflict=user_id`, { method: 'POST', headers: { ...H, Prefer: 'resolution=merge-duplicates,return=minimal' }, body });
      if (!w.ok) throw new Error(`Upload failed (${w.status})`);
      mutate((p) => { if (p.sync) p.sync.lastSync = Date.now(); });
      setState({ status: 'idle', last: Date.now(), message: undefined });
    } catch (e: any) {
      setState({ status: 'error', message: e?.message || 'Sync failed' });
    }
  })().finally(() => { running = null; if (again) { again = false; void syncNow(); } });
  return running;
}
/** Background triggers: on load, when the app regains focus or connectivity, and periodically after changes. */
let timer: ReturnType<typeof setTimeout> | null = null;
export function scheduleSync(delay = 20000) { if (!signedIn()) return; if (timer) clearTimeout(timer); timer = setTimeout(() => void syncNow(), delay); }
export function initSync() {
  if (typeof window === 'undefined') return;
  if (signedIn()) { setState({ status: 'idle' }); void syncNow(); }
  window.addEventListener('online', () => void syncNow());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') scheduleSync(1500); else if (signedIn()) void syncNow(); });
}

/* ───────── File export / import (works without any account) ───────── */
export function exportJSON(): string { const p = getProfile(); const { sync, ...rest } = p; void sync; return JSON.stringify({ app: 'MindForge', version: 1, exported: new Date().toISOString(), profile: rest }); }
export function importJSON(text: string): { ok: boolean; message: string } {
  try {
    const j = JSON.parse(text); const remote = j?.profile; if (!remote || remote.v !== 1) return { ok: false, message: 'Not a MindForge backup file.' };
    const local = getProfile(); const merged = mergeProfiles(local, remote); merged.sync = local.sync; merged.deviceId = local.deviceId;
    replaceProfile(merged); return { ok: true, message: `Merged backup from ${new Date(j.exported).toLocaleDateString()}.` };
  } catch { return { ok: false, message: 'Could not read that file.' }; }
}
