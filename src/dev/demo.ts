/** Developer tool: builds a simulated 8-week training history (for visual QA of Progress). Never used automatically. */
import { RNG } from '../core/rng';
import { EXERCISES } from '../exercises/registry';
import { emptyProfile, today, type Profile, type Attempt } from '../core/profile';
import { newState, update, nextLevel, pSuccess, offsetFor, targetRate } from '../core/adaptive';
import { buildRoutine } from '../core/routine';
import type { CategoryId } from '../core/types';

export function demoProfile(): Profile {
  const p = emptyProfile(); p.deviceId = 'demo'; p.onboarded = Date.now() - 56 * 864e5;
  const rng = new RNG('demo');
  const talent: Partial<Record<CategoryId, number>> = { fluid: 18, deductive: 22, inductive: 16, wm: 10, math: 26, spatial: 12, speed: 15, exec: 14, verbal: 30, critical: 20, ltm: 14, strategy: 17, creativity: 10 };
  const pool = EXERCISES.filter((e) => e.scoring !== 'open');
  for (let d = 56; d >= 0; d--) {
    if (rng.bool(0.22) && d > 0) continue;
    const day = new Date(Date.now() - d * 864e5); day.setHours(19, 0, 0, 0);
    const items = rng.int(25, 55); let t = day.getTime();
    const dk = today(day) + '|demo';
    p.days[dk] = { ms: 0, items: 0, score: 0, cats: {} };
    for (let i = 0; i < items; i++) {
      const e = rng.pick(pool); const growth = (56 - d) * 0.22;
      const trueLv = (talent[e.category] || 15) + growth + (e.id.length % 5);
      const st = p.ex[e.id] || newState(Math.max(1, (talent[e.category] || 15) - 6), targetRate(e.scoring));
      const lv = nextLevel(st, () => rng.next());
      const ok = rng.next() < pSuccess(trueLv + offsetFor(0.78), lv);
      const rt = rng.int(6000, 40000); t += rt + 5000;
      p.ex[e.id] = update(st, ok ? 1 : 0, lv, t);
      p.recent[e.id] = t;
      const a: Attempt = { id: 'demo-' + t.toString(36) + i, t, e: e.id, f: e.id + '-f', l: Math.round(lv * 10) / 10, s: ok ? 1 : 0, c: ok ? 1 : 0, rt, m: 'routine', d: 'demo', ...(st.n < 5 ? { nv: 1 as const } : {}) };
      p.attempts.push(a);
      const ds = p.days[dk]; ds.items++; ds.ms += rt; ds.score += ok ? 1 : 0; const cs = ds.cats[e.category] || [0, 0]; cs[0]++; cs[1] += ok ? 1 : 0; ds.cats[e.category] = cs;
      if (!ok && rng.bool(0.5)) p.mistakes[e.id + '|f'] = { key: e.id + '|f', e: e.id, f: e.id + '-f', l: lv, n: 1, streak: 0, due: t + 864e5, last: t, mastered: 0, updatedAt: t, seed: 'x' };
    }
  }
  const cats = (shift: number) => Object.fromEntries(Object.entries(talent).filter(([c]) => c !== 'creativity' && c !== 'ltm' && c !== 'strategy').map(([c, v]) => [c, { level: v! + shift, acc: 0.7, n: 5, novel: 5 }]));
  p.assessments.push({ id: 'demo-a', t: Date.now() - 56 * 864e5, kind: 'baseline', form: 'A', cats: cats(-6) as any, minutes: 22, d: 'demo' });
  p.assessments.push({ id: 'demo-b', t: Date.now() - 20 * 864e5, kind: 'benchmark', form: 'B', cats: cats(2) as any, minutes: 21, d: 'demo' });
  p.fav = { matrix: Date.now(), bayes: Date.now(), rot3d: Date.now(), sudoku: Date.now() };
  p.routines[today()] = buildRoutine(p, 45);
  return p;
}
