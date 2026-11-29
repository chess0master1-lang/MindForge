import type { CategoryId, ItemResult } from './types';
import { type AdaptState, newState, update, displayLevel, targetRate } from './adaptive';
import * as db from './db';

export interface Settings {
  theme: 'system' | 'light' | 'dark';
  minutes: number;          // daily routine duration
  breaks: boolean;
  sound: boolean;
  haptics: boolean;
  speech: boolean;          // spoken stimuli for auditory tasks
  showTimer: boolean;
  updatedAt: number;
}
export interface Attempt {
  id: string; t: number; e: string; f: string; l: number; s: number; c: 0 | 1; rt: number; m: string; nv?: 1; d: string; h?: 1;
}
export interface Mistake {
  key: string; e: string; f: string; l: number; n: number; streak: number; due: number; last: number; mastered: 0 | 1; updatedAt: number; seed: string;
}
export interface DayStat { ms: number; items: number; score: number; cats: Partial<Record<CategoryId, [number, number]>> }
export interface Assessment { id: string; t: number; kind: 'baseline' | 'benchmark'; form: string; cats: Partial<Record<CategoryId, { level: number; acc: number; n: number; novel: number }>>; minutes: number; d: string }
export interface RoutineBlock { cat: CategoryId | 'review'; minutes: number; exercises: string[]; doneMs: number; done: boolean; skipped?: boolean }
export interface Routine { date: string; minutes: number; blocks: RoutineBlock[]; startedAt?: number; finishedAt?: number; d: string; updatedAt: number }

export interface Profile {
  v: 1;
  deviceId: string;
  createdAt: number;
  settings: Settings;
  ex: Record<string, AdaptState>;
  fav: Record<string, number>;        // id → timestamp (negative = removed), last-writer-wins
  recent: Record<string, number>;     // id → last played timestamp
  mistakes: Record<string, Mistake>;
  days: Record<string, DayStat>;      // `${date}|${deviceId}`
  attempts: Attempt[];
  assessments: Assessment[];
  routines: Record<string, Routine>;  // by date (per device; LWW)
  rtBase: Record<string, number>;     // device class → simple RT baseline (ms)
  seen: string[];                     // recent item keys (duplicate avoidance)
  onboarded: number;
  sync?: { url: string; anon: string; email?: string; lastSync?: number; token?: string; refresh?: string; userId?: string; expires?: number };
}

export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const uid = () => (crypto?.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));

export function emptyProfile(): Profile {
  return {
    v: 1, deviceId: uid().slice(0, 8), createdAt: Date.now(),
    settings: { theme: 'system', minutes: 45, breaks: true, sound: true, haptics: true, speech: true, showTimer: true, updatedAt: 0 },
    ex: {}, fav: {}, recent: {}, mistakes: {}, days: {}, attempts: [], assessments: [], routines: {}, rtBase: {}, seen: [], onboarded: 0,
  };
}

/* ───────── Store with subscription ───────── */
let state: Profile = emptyProfile();
const subs = new Set<() => void>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let dirty = false;
export const getProfile = () => state;
export function subscribe(fn: () => void) { subs.add(fn); return () => { subs.delete(fn); }; }
const emit = () => subs.forEach((f) => f());

export async function loadProfile() {
  const p = await db.get<Profile>('profile');
  if (p && p.v === 1) state = { ...emptyProfile(), ...p, settings: { ...emptyProfile().settings, ...p.settings } };
  else await db.set('profile', state);
  emit();
  return state;
}
/** Mutate and persist (debounced write; `now` forces immediate write — used after every item). */
export function mutate(fn: (p: Profile) => void, now = false) {
  // structural sharing: copy containers (cheap) instead of deep-cloning the attempt log on every save
  const next: Profile = {
    ...state, settings: { ...state.settings }, ex: { ...state.ex }, fav: { ...state.fav }, recent: { ...state.recent },
    mistakes: { ...state.mistakes }, days: Object.fromEntries(Object.entries(state.days).map(([k, d]) => [k, { ...d, cats: { ...d.cats } }])),
    attempts: state.attempts.slice(), assessments: state.assessments.slice(), routines: { ...state.routines }, rtBase: { ...state.rtBase },
    seen: state.seen.slice(), sync: state.sync ? { ...state.sync } : undefined,
  };
  fn(next);
  state = next; dirty = true; emit();
  if (saveTimer) clearTimeout(saveTimer);
  if (now) void flush(); else saveTimer = setTimeout(() => void flush(), 400);
}
export async function flush() { if (!dirty) return; dirty = false; await db.set('profile', state); onSaved.forEach((f) => f()); }
export const onSaved = new Set<() => void>();
export function replaceProfile(p: Profile) { state = p; dirty = true; emit(); void flush(); }
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => { void flush(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void flush(); });
}

/* ───────── Exercise state helpers ───────── */
export function exState(p: Profile, id: string, scoring = 'accuracy'): AdaptState { return p.ex[id] || newState(1, targetRate(scoring)); }
export function levelOf(p: Profile, id: string, scoring = 'accuracy') { return displayLevel(exState(p, id, scoring), targetRate(scoring)); }

export function deviceClass() {
  if (typeof window === 'undefined') return 'node';
  const touch = matchMedia('(pointer: coarse)').matches;
  return (touch ? 'touch' : 'pointer') + '-' + (/iPhone|iPad|iPod/.test(navigator.userAgent) ? 'ios' : /Android/.test(navigator.userAgent) ? 'android' : 'desktop');
}

export interface RecordOpts { exId: string; cat: CategoryId; scoring: string; key: string; family: string; level: number; res: ItemResult; mode: string; seed: string; novel?: boolean }
/** Record an item result: adaptive update, attempt log, day stats, mistake database. Persists immediately. */
export function recordResult(o: RecordOpts) {
  mutate((p) => {
    const now = Date.now();
    const st = exState(p, o.exId, o.scoring);
    const firstExposure = st.n < 5;
    // every mode (adaptive, fixed, timed, review) is genuine evidence about ability at the served level
    const upd = update(st, o.res.score, o.level, now);
    p.ex[o.exId] = upd;
    p.recent[o.exId] = now;
    const a: Attempt = { id: p.deviceId + '-' + now.toString(36) + Math.random().toString(36).slice(2, 5), t: now, e: o.exId, f: o.family, l: Math.round(o.level * 10) / 10, s: Math.round(o.res.score * 100) / 100, c: o.res.correct ? 1 : 0, rt: Math.round(o.res.rtMs), m: o.mode, d: deviceClass(), ...(firstExposure ? { nv: 1 as const } : {}), ...(o.res.hint ? { h: 1 as const } : {}) };
    p.attempts.push(a);
    if (p.attempts.length > 20000) p.attempts.splice(0, p.attempts.length - 20000);
    const dk = today() + '|' + p.deviceId;
    const ds = p.days[dk] || { ms: 0, items: 0, score: 0, cats: {} };
    ds.items++; ds.score += o.res.score; ds.ms += Math.min(o.res.rtMs, 15 * 60000);
    const cs = ds.cats[o.cat] || [0, 0]; cs[0]++; cs[1] += o.res.score; ds.cats[o.cat] = cs;
    p.days[dk] = ds;
    p.seen.push(o.key); if (p.seen.length > 4000) p.seen.splice(0, p.seen.length - 4000);
    // mistake database keyed by structural family: spaced re-testing on NEW instances until mastered
    if (o.scoring !== 'open') {
      const mk = o.exId + '|' + o.family;
      const m = p.mistakes[mk];
      if (!o.res.correct) {
        p.mistakes[mk] = { key: mk, e: o.exId, f: o.family, l: o.level, n: (m?.n || 0) + 1, streak: 0, due: now + 10 * 60000, last: now, mastered: 0, updatedAt: now, seed: o.seed };
      } else if (m && !m.mastered) {
        const streak = m.streak + 1;
        const days = [1, 3, 7, 16][Math.min(streak - 1, 3)];
        p.mistakes[mk] = { ...m, streak, due: now + days * 86400000, mastered: streak >= 3 ? 1 : 0, updatedAt: now };
      }
    }
  }, true);
}
export function addTime(ms: number) { mutate((p) => { const dk = today() + '|' + p.deviceId; const ds = p.days[dk] || { ms: 0, items: 0, score: 0, cats: {} }; ds.ms += ms; p.days[dk] = ds; }); }

/* ───────── Merge (sync & import): conflict-free per-record rules ───────── */
export function mergeProfiles(local: Profile, remote: Profile): Profile {
  const out: Profile = structuredClone(local);
  out.settings = (remote.settings?.updatedAt || 0) > (local.settings.updatedAt || 0) ? { ...remote.settings } : local.settings;
  for (const [id, st] of Object.entries(remote.ex || {})) { const l = out.ex[id]; if (!l || st.updatedAt > l.updatedAt) out.ex[id] = st; }
  for (const [id, t] of Object.entries(remote.fav || {})) if (Math.abs(t) > Math.abs(out.fav[id] || 0)) out.fav[id] = t;
  for (const [id, t] of Object.entries(remote.recent || {})) if (t > (out.recent[id] || 0)) out.recent[id] = t;
  for (const [k, m] of Object.entries(remote.mistakes || {})) { const l = out.mistakes[k]; if (!l || m.updatedAt > l.updatedAt) out.mistakes[k] = m; }
  for (const [k, d] of Object.entries(remote.days || {})) { const l = out.days[k]; if (!l || d.items > l.items || (d.items === l.items && d.ms > l.ms)) out.days[k] = d; }
  const ids = new Set(out.attempts.map((a) => a.id));
  for (const a of remote.attempts || []) if (!ids.has(a.id)) out.attempts.push(a);
  out.attempts.sort((a, b) => a.t - b.t); if (out.attempts.length > 20000) out.attempts.splice(0, out.attempts.length - 20000);
  const aids = new Set(out.assessments.map((a) => a.id));
  for (const a of remote.assessments || []) if (!aids.has(a.id)) out.assessments.push(a);
  out.assessments.sort((a, b) => a.t - b.t);
  for (const [d, r] of Object.entries(remote.routines || {})) { const l = out.routines[d]; if (!l || r.updatedAt > l.updatedAt) out.routines[d] = r; }
  for (const [k, v] of Object.entries(remote.rtBase || {})) if (!out.rtBase[k]) out.rtBase[k] = v;
  out.seen = [...new Set([...(remote.seen || []), ...out.seen])].slice(-4000);
  out.onboarded = Math.max(local.onboarded || 0, remote.onboarded || 0);
  out.createdAt = Math.min(local.createdAt, remote.createdAt || local.createdAt);
  return out;
}
/** Portion of the profile that is synchronised (device-specific credentials excluded). */
export function syncPayload(p: Profile) { const { sync, deviceId, ...rest } = p; void sync; void deviceId; return rest; }
