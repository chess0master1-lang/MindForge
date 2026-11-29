/**
 * Daily routine generation.
 *
 * Time allocation is research-informed rather than equal (see Research → Methodology):
 *  • Most time goes to reasoning content with explicit rules and feedback (fluid, deductive,
 *    inductive, critical/probabilistic), mathematics and spatial training — skills that are
 *    directly useful and, for spatial ability and maths, durable and transferable within domain.
 *  • Knowledge growth (vocabulary, reading, facts) uses retrieval and spacing, the best-supported
 *    learning methods, and is the closest software analogue to education-like gains.
 *  • Working-memory, speed and attention drills get small doses: their effects are largely task-
 *    specific, so they serve as variety and measurement rather than as the core.
 *  • A review block re-tests previous mistakes on NEW instances (spaced, interleaved).
 * Weights then adapt: weaker and neglected categories receive more time (bounded so all stay balanced).
 */
import type { CategoryId } from './types';
import { RNG } from './rng';
import { EXERCISES } from '../exercises/registry';
import type { Profile, Routine, RoutineBlock } from './profile';
import { levelOf, today } from './profile';

export const BASE_WEIGHTS: Partial<Record<CategoryId | 'review', number>> = {
  fluid: 7, deductive: 5, inductive: 4, critical: 6, math: 7, spatial: 5, verbal: 5, review: 2, wm: 2, speed: 1, exec: 1,
};
const ORDER: (CategoryId | 'review')[] = ['fluid', 'math', 'deductive', 'spatial', 'critical', 'wm', 'inductive', 'verbal', 'exec', 'speed', 'review'];

export function categoryLevels(p: Profile): Partial<Record<CategoryId, number>> {
  const out: Partial<Record<CategoryId, number>> = {};
  const by: Record<string, number[]> = {};
  for (const e of EXERCISES) { const st = p.ex[e.id]; if (!st || st.n < 3) continue; (by[e.category] ||= []).push(levelOf(p, e.id, e.scoring)); }
  for (const [c, ls] of Object.entries(by)) out[c as CategoryId] = ls.reduce((a, b) => a + b, 0) / ls.length;
  return out;
}

export function allocate(p: Profile, minutes: number, rng: RNG): { cat: CategoryId | 'review'; minutes: number }[] {
  const lv = categoryLevels(p);
  const vals = Object.values(lv) as number[];
  const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
  const now = Date.now();
  const lastPlayed = (c: string) => Math.max(0, ...EXERCISES.filter((e) => e.category === c).map((e) => p.recent[e.id] || 0));
  const dueMistakes = Object.values(p.mistakes).filter((m) => !m.mastered && m.due <= now).length;
  const w: Record<string, number> = {};
  for (const [c, base] of Object.entries(BASE_WEIGHTS)) {
    let x = base!;
    if (c !== 'review' && lv[c as CategoryId] !== undefined && avg > 0) {
      const rel = (lv[c as CategoryId]! - avg) / Math.max(5, avg); // negative = weaker
      x *= Math.min(1.4, Math.max(0.75, 1 - rel * 0.8));
    }
    if (c !== 'review') { const days = (now - lastPlayed(c)) / 86400000; if (lastPlayed(c) && days > 3) x *= 1.15; }
    if (c === 'review') x = dueMistakes ? Math.min(5, 1.5 + dueMistakes * 0.3) : 0.8;
    w[c] = x;
  }
  // short sessions merge the small drill categories
  if (minutes <= 30) { w.wm = (w.wm || 0) + (w.speed || 0); delete w.speed; w.exec = (w.exec || 0); }
  const total = Object.values(w).reduce((a, b) => a + b, 0);
  let blocks = Object.entries(w).map(([c, x]) => ({ cat: c as CategoryId | 'review', minutes: (x / total) * minutes }));
  // minimum block length 2 min (fold tiny blocks into a combined "speed/control" or drop)
  const small = blocks.filter((b) => b.minutes < 2);
  blocks = blocks.filter((b) => b.minutes >= 2);
  const spare = small.reduce((a, b) => a + b.minutes, 0);
  if (spare >= 2) { const pick = small.sort((a, b) => b.minutes - a.minutes)[0]; blocks.push({ cat: pick.cat, minutes: spare }); }
  else if (spare > 0 && blocks.length) blocks[0].minutes += spare;
  // round to 0.5 min and fix sum
  blocks.forEach((b) => (b.minutes = Math.max(2, Math.round(b.minutes * 2) / 2)));
  let diff = minutes - blocks.reduce((a, b) => a + b.minutes, 0);
  const sorted = blocks.slice().sort((a, b) => b.minutes - a.minutes);
  for (let i = 0; Math.abs(diff) >= 0.5 && i < 40; i++) { const b = sorted[i % sorted.length]; const d = diff > 0 ? 0.5 : -0.5; if (b.minutes + d >= 2) { b.minutes += d; diff -= d; } }
  // interleave order: alternate figural/verbal/quantitative, review last
  void rng;
  return ORDER.map((c) => blocks.find((b) => b.cat === c)).filter((b): b is { cat: CategoryId | 'review'; minutes: number } => !!b);
}

/** Choose 1–2 exercises per block, favouring weak, neglected and unfamiliar exercises; avoid repeating yesterday's. */
export function pickExercises(p: Profile, cat: CategoryId, n: number, rng: RNG, yesterday: Set<string>): string[] {
  const pool = EXERCISES.filter((e) => e.category === cat && e.scoring !== 'open');
  const now = Date.now();
  const scored = pool.map((e) => {
    const st = p.ex[e.id];
    let s = 1;
    if (!st || st.n === 0) s += 1.2;                 // unfamiliar formats encourage transferable reasoning
    else {
      const days = (now - (p.recent[e.id] || 0)) / 86400000; s += Math.min(1.5, days / 4); // spacing
      const lv = levelOf(p, e.id, e.scoring); const peers = pool.map((x) => (p.ex[x.id] ? levelOf(p, x.id, x.scoring) : lv)); const avg = peers.reduce((a, b) => a + b, 0) / peers.length;
      if (lv < avg) s += 0.6;                         // weakness
    }
    if (yesterday.has(e.id)) s *= 0.4;
    if (e.long) s *= 0.35;                            // long puzzles are better in the library
    if (e.tags?.includes('bank')) s *= 0.8;
    return { id: e.id, s: s * (0.6 + rng.next() * 0.8) };
  });
  return scored.sort((a, b) => b.s - a.s).slice(0, n).map((x) => x.id);
}

export function buildRoutine(p: Profile, minutes: number, date = today()): Routine {
  const rng = new RNG('routine:' + date + ':' + p.deviceId + ':' + minutes);
  const y = new Date(); y.setDate(y.getDate() - 1);
  const yr = p.routines[today(y)];
  const yesterday = new Set(yr ? yr.blocks.flatMap((b) => b.exercises) : []);
  const blocks: RoutineBlock[] = allocate(p, minutes, rng).map((b) => ({
    cat: b.cat, minutes: b.minutes, doneMs: 0, done: false,
    exercises: b.cat === 'review' ? [] : pickExercises(p, b.cat, b.minutes >= 5 ? 2 : 1, rng.child(b.cat), yesterday),
  }));
  return { date, minutes, blocks, d: p.deviceId, updatedAt: Date.now() };
}

export const routineProgress = (r: Routine) => {
  const tot = r.blocks.reduce((a, b) => a + b.minutes * 60000, 0);
  const done = r.blocks.reduce((a, b) => a + (b.done ? b.minutes * 60000 : Math.min(b.doneMs, b.minutes * 60000)), 0);
  return tot ? done / tot : 0;
};
