import type { CategoryId } from './types';
import type { Profile } from './profile';
import { levelOf, today } from './profile';
import { EXERCISES, EX } from '../exercises/registry';
import { CATEGORIES } from '../exercises/categories';
import { categoryLevels } from './routine';

export const SCORED = CATEGORIES.filter((c) => c.scored).map((c) => c.id);
const DAY = 86400000;
export const dayKey = (t: number) => today(new Date(t));

export function dayMinutes(p: Profile): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, d] of Object.entries(p.days)) { const date = k.split('|')[0]; out[date] = (out[date] || 0) + d.ms / 60000; }
  return out;
}
export function totals(p: Profile) {
  const dm = dayMinutes(p);
  const minutes = Object.values(dm).reduce((a, b) => a + b, 0);
  const items = Object.values(p.days).reduce((a, b) => a + b.items, 0);
  const active = Object.values(dm).filter((m) => m >= 1).length;
  let streak = 0; const d = new Date();
  if ((dm[today(d)] || 0) < 5) d.setDate(d.getDate() - 1); // today not yet done doesn't break the streak
  while ((dm[today(d)] || 0) >= 5) { streak++; d.setDate(d.getDate() - 1); }
  const week = last(7).reduce((a, k) => a + (dm[k] || 0), 0);
  const month = last(30).reduce((a, k) => a + (dm[k] || 0), 0);
  return { minutes, items, active, streak, week, month, todayMin: dm[today()] || 0 };
}
export function last(n: number): string[] { const out: string[] = []; const d = new Date(); for (let i = n - 1; i >= 0; i--) { const x = new Date(d); x.setDate(d.getDate() - i); out.push(today(x)); } return out; }
export function heatmap(p: Profile, weeks = 26) {
  const dm = dayMinutes(p); const d = new Date(); const dow = (d.getDay() + 6) % 7; // Monday-first
  const start = new Date(d); start.setDate(d.getDate() - dow - (weeks - 1) * 7);
  const cells: { k: string; m: number; l: number; future: boolean }[] = [];
  for (let i = 0; i < weeks * 7; i++) { const x = new Date(start); x.setDate(start.getDate() + i); const k = today(x); const m = dm[k] || 0; cells.push({ k, m, l: m <= 0 ? 0 : m < 10 ? 1 : m < 25 ? 2 : m < 45 ? 3 : 4, future: x > d }); }
  return cells;
}

/**
 * MindForge Cognitive Performance Index (CPI).
 * CPI = 10 × the mean working level across the 12 objectively scored domains, where a domain's
 * working level is the average of its practised exercises' adaptive levels (each the difficulty
 * at which you succeed ≈78–80% of the time). Domains without enough data use the baseline
 * estimate if available. It is a summary of progress on MindForge's own difficulty scale —
 * not normed against a population, and not an IQ score.
 */
export function cpi(p: Profile) {
  const lv = categoryLevels(p);
  const base = p.assessments.find((a) => a.kind === 'baseline');
  const vals: number[] = []; let covered = 0;
  for (const c of SCORED) { const v = lv[c] ?? base?.cats[c]?.level; if (v !== undefined) { vals.push(v); covered++; } }
  if (covered < 3) return null;
  return { value: Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10), covered };
}

export function strengths(p: Profile) {
  const lv = categoryLevels(p);
  const arr = Object.entries(lv).filter(([c]) => SCORED.includes(c as CategoryId)).map(([c, v]) => ({ c: c as CategoryId, v: v! })).sort((a, b) => b.v - a.v);
  return { strong: arr.slice(0, 3), weak: arr.slice(-3).reverse(), all: arr };
}

export function weeklyTrend(p: Profile, weeks = 12, cat?: CategoryId) {
  const now = Date.now();
  const out: { w: number; acc: number | null; rt: number | null; lvl: number | null; n: number }[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const lo = now - (i + 1) * 7 * DAY, hi = now - i * 7 * DAY;
    const as = p.attempts.filter((a) => a.t >= lo && a.t < hi && (!cat || EX[a.e]?.category === cat) && EX[a.e]?.scoring !== 'open');
    const acc = as.length ? as.reduce((s, a) => s + a.c, 0) / as.length : null;
    const rts = as.filter((a) => a.c && a.rt > 0 && EX[a.e]?.scoring === 'accuracy').map((a) => a.rt);
    const rt = rts.length ? rts.sort((x, y) => x - y)[Math.floor(rts.length / 2)] / 1000 : null;
    const corr = as.filter((a) => a.c);
    const lvl = corr.length ? corr.reduce((s, a) => s + a.l, 0) / corr.length : null;
    out.push({ w: i, acc, rt, lvl, n: as.length });
  }
  return out;
}
export function exerciseHistory(p: Profile, exId: string) {
  const as = p.attempts.filter((a) => a.e === exId);
  // rolling level: mean of the levels of the last 8 successful attempts
  const pts: { t: number; l: number }[] = []; const win: number[] = [];
  for (const a of as) { if (a.c) { win.push(a.l); if (win.length > 8) win.shift(); pts.push({ t: a.t, l: win.reduce((x, y) => x + y, 0) / win.length }); } }
  return pts;
}
export function improvement(p: Profile) {
  const now = Date.now();
  const avgLevel = (lo: number, hi: number) => { const as = p.attempts.filter((a) => a.t >= lo && a.t < hi && a.c); return as.length >= 5 ? as.reduce((s, a) => s + a.l, 0) / as.length : null; };
  const w1 = avgLevel(now - 7 * DAY, now), w0 = avgLevel(now - 14 * DAY, now - 7 * DAY);
  const m1 = avgLevel(now - 30 * DAY, now), m0 = avgLevel(now - 60 * DAY, now - 30 * DAY);
  return { week: w1 !== null && w0 !== null ? (w1 - w0) / Math.max(1, w0) : null, month: m1 !== null && m0 !== null ? (m1 - m0) / Math.max(1, m0) : null };
}
/** Performance on first exposures (first five items of each exercise) — a guard against practice effects. */
export function novelPerformance(p: Profile) {
  const as = p.attempts.filter((a) => a.nv && EX[a.e]?.scoring !== 'open');
  if (!as.length) return null;
  const recent = as.filter((a) => a.t > Date.now() - 60 * DAY);
  const acc = (xs: typeof as) => (xs.length ? xs.reduce((s, a) => s + a.c, 0) / xs.length : null);
  return { n: as.length, acc: acc(as)!, recentAcc: acc(recent), level: as.reduce((s, a) => s + a.l, 0) / as.length };
}
export function mistakeStats(p: Profile) {
  const ms = Object.values(p.mistakes);
  const open = ms.filter((m) => !m.mastered);
  const byEx: Record<string, number> = {}; for (const m of open) byEx[m.e] = (byEx[m.e] || 0) + m.n;
  const top = Object.entries(byEx).sort((a, b) => b[1] - a[1]).slice(0, 5);
  return { open: open.length, mastered: ms.length - open.length, due: open.filter((m) => m.due <= Date.now()).length, top };
}
export function recentExercises(p: Profile, n = 8) { return Object.entries(p.recent).sort((a, b) => b[1] - a[1]).map(([id]) => id).filter((id) => EX[id]).slice(0, n); }
export function recommended(p: Profile, n = 8) {
  const lv = categoryLevels(p); const weak = Object.entries(lv).sort((a, b) => a[1]! - b[1]!).map(([c]) => c);
  const out: string[] = [];
  // 1) never-tried exercises in weak or unexplored categories, 2) mistakes due
  const untried = EXERCISES.filter((e) => !p.ex[e.id] && e.scoring !== 'open');
  const unexplored = SCORED.filter((c) => lv[c] === undefined);
  for (const c of [...unexplored, ...weak]) { const e = untried.find((x) => x.category === c && !out.includes(x.id)); if (e) out.push(e.id); if (out.length >= n) break; }
  for (const e of untried) { if (out.length >= n) break; if (!out.includes(e.id)) out.push(e.id); }
  // everything tried: recommend exercises from weak domains that have gone longest without practice
  if (out.length < n) {
    const rank = (c: string) => { const i = weak.indexOf(c); return i < 0 ? 99 : i; };
    const tried = EXERCISES.filter((e) => p.ex[e.id] && e.scoring !== 'open' && !out.includes(e.id))
      .sort((a, b) => rank(a.category) - rank(b.category) || (p.recent[a.id] || 0) - (p.recent[b.id] || 0));
    for (const e of tried) { if (out.length >= n) break; if (rank(e.category) < 4 || out.length < n / 2) out.push(e.id); }
  }
  return out.slice(0, n);
}
export function levelsFor(p: Profile) { return EXERCISES.map((e) => ({ id: e.id, l: p.ex[e.id] ? levelOf(p, e.id, e.scoring) : null, best: p.ex[e.id]?.best || 0, n: p.ex[e.id]?.n || 0 })); }
export function benchmarkDue(p: Profile) {
  const last = [...p.assessments].sort((a, b) => b.t - a.t)[0];
  if (!last) return 'baseline';
  return Date.now() - last.t > 30 * DAY ? 'benchmark' : null;
}
