import { describe, it, expect, beforeEach } from 'vitest';
import { RNG } from '../src/core/rng';
import { newState, update, nextLevel, displayLevel, pSuccess, speedScore, accuracyScore, offsetFor } from '../src/core/adaptive';
import { emptyProfile, mergeProfiles, replaceProfile, getProfile, recordResult, type Profile } from '../src/core/profile';
import { allocate, buildRoutine, BASE_WEIGHTS } from '../src/core/routine';
import { EXERCISES, EX } from '../src/exercises/registry';
import { RoutineDriver, PracticeDriver, AssessmentDriver } from '../src/core/drivers';
import { makeItem } from '../src/core/session';
import { cpi, totals } from '../src/core/analytics';

describe('adaptive difficulty', () => {
  it('converges to a simulated learner’s true ability and keeps success near the target rate', () => {
    for (const trueLevel of [5, 30, 80, 150]) {
      const rng = new RNG('sim' + trueLevel); let st = newState(1); let succ = 0, n = 0;
      const theta = trueLevel + offsetFor(0.78);
      for (let i = 0; i < 260; i++) {
        const d = nextLevel(st, () => rng.next());
        const ok = rng.next() < pSuccess(theta, d);
        st = update(st, ok ? 1 : 0, d, Date.now() + i);
        if (i >= 120) { succ += ok ? 1 : 0; n++; }
      }
      expect(Math.abs(displayLevel(st) - trueLevel), `level ${trueLevel} est ${displayLevel(st).toFixed(1)}`).toBeLessThan(Math.max(6, trueLevel * 0.15));
      expect(succ / n).toBeGreaterThan(0.62); expect(succ / n).toBeLessThan(0.9);
    }
  });
  it('does not promote on volume alone: a learner at 50% on fixed easy items does not climb', () => {
    let st = newState(10); const rng = new RNG('vol');
    for (let i = 0; i < 300; i++) st = update(st, rng.bool(0.5) ? 1 : 0, 10, Date.now() + i);
    expect(displayLevel(st)).toBeLessThan(10);
  });
  it('levels are not capped at 100', () => {
    let st = newState(95); for (let i = 0; i < 200; i++) st = update(st, 1, displayLevel(st) + 3, Date.now() + i);
    expect(displayLevel(st)).toBeGreaterThan(120);
  });
  it('speed score never rewards guessing', () => {
    expect(speedScore(0.5, 200, 800, 0.5)).toBe(0);           // chance accuracy, very fast
    expect(speedScore(0.25, 150, 800, 0.25)).toBe(0);
    expect(speedScore(0.97, 700, 800, 0.5)).toBeGreaterThan(0.85);
    expect(speedScore(0.97, 2000, 800, 0.5)).toBeLessThan(speedScore(0.97, 700, 800, 0.5));
  });
  it('accuracy score: wrong = 0; hints and long times reduce credit but never below 0.45', () => {
    expect(accuracyScore(false, 1000, 10, false, false)).toBe(0);
    expect(accuracyScore(true, 5000, 10, false, false)).toBe(1);
    expect(accuracyScore(true, 5000, 10, true, false)).toBeCloseTo(0.65);
    expect(accuracyScore(true, 600000, 10, true, true)).toBeGreaterThanOrEqual(0.45);
  });
});

describe('daily routine', () => {
  beforeEach(() => replaceProfile(emptyProfile()));
  it('allocation sums to the requested duration with blocks of at least 2 minutes', () => {
    for (const m of [20, 30, 45, 60, 90]) {
      const blocks = allocate(getProfile(), m, new RNG('a'));
      const sum = blocks.reduce((a, b) => a + b.minutes, 0);
      expect(Math.abs(sum - m), `${m}: ${JSON.stringify(blocks)}`).toBeLessThanOrEqual(0.5);
      expect(blocks.every((b) => b.minutes >= 2)).toBe(true);
    }
  });
  it('weak domains receive more time than strong ones', () => {
    const p = getProfile();
    const base = allocate(p, 45, new RNG('b'));
    // make spatial very weak and fluid very strong
    for (const e of EXERCISES.filter((x) => x.category === 'spatial').slice(0, 3)) p.ex[e.id] = { ...newState(3), n: 20 };
    for (const e of EXERCISES.filter((x) => x.category === 'fluid').slice(0, 3)) p.ex[e.id] = { ...newState(60), n: 20 };
    for (const e of EXERCISES.filter((x) => x.category === 'math').slice(0, 3)) p.ex[e.id] = { ...newState(30), n: 20 };
    const adj = allocate(p, 45, new RNG('b'));
    const m = (bs: typeof base, c: string) => bs.find((b) => b.cat === c)?.minutes || 0;
    expect(m(adj, 'spatial')).toBeGreaterThan(m(base, 'spatial'));
    expect(m(adj, 'fluid')).toBeLessThan(m(base, 'fluid'));
  });
  it('routine picks real, non-open exercises and is reproducible for a given day', () => {
    const r1 = buildRoutine(getProfile(), 45, '2026-01-01'), r2 = buildRoutine(getProfile(), 45, '2026-01-01');
    expect(JSON.stringify(r1.blocks)).toBe(JSON.stringify(r2.blocks));
    for (const b of r1.blocks) for (const id of b.exercises) { expect(EX[id]).toBeTruthy(); expect(EX[id].scoring).not.toBe('open'); }
    expect(Object.keys(BASE_WEIGHTS).length).toBeGreaterThan(8);
  });
  it('routine driver runs to completion, records results and persists block progress', () => {
    const r = buildRoutine(getProfile(), 20, '2026-01-02');
    const drv = new RoutineDriver(r); let steps = 0;
    for (;;) {
      const pl = drv.next(); if (pl === null) break; if (pl === 'break') continue;
      const { item } = makeItem(EX[pl.exId], pl.level, pl.seed, new Set());
      drv.onResult(pl, item, { score: 0.8, correct: true, rtMs: 60000 }, 60000);
      if (++steps > 200) throw new Error('routine never finished');
    }
    expect(steps).toBeGreaterThan(5);
    expect(getProfile().routines['2026-01-02'].finishedAt).toBeTruthy();
    expect(getProfile().attempts.length).toBe(steps);
    expect(totals(getProfile()).items).toBe(steps);
  });
});

describe('practice & assessment drivers', () => {
  beforeEach(() => replaceProfile(emptyProfile()));
  it('unlimited practice keeps producing items and levels rise with success', () => {
    const d = new PracticeDriver('numseries', 'adaptive');
    for (let i = 0; i < 40; i++) { const pl = d.next()!; const { item } = makeItem(EX[pl.exId], pl.level, pl.seed, new Set()); d.onResult(pl, item, { score: 1, correct: true, rtMs: 5000 }, 5000); }
    expect(getProfile().ex.numseries.n).toBe(40);
    expect(d.summary().levelUps.length).toBe(1);
  });
  it('assessment covers 10 domains and seeds starting levels without claiming IQ', () => {
    const d = new AssessmentDriver('baseline'); let n = 0;
    for (;;) { const pl = d.next(); if (!pl) break; const { item } = makeItem(EX[pl.exId], pl.level, pl.seed, new Set()); d.onResult(pl, item, { score: 1, correct: n % 3 !== 0, rtMs: 8000 }, 8000); n++; }
    const a = d.finish();
    expect(Object.keys(a.cats).length).toBe(10);
    expect(getProfile().onboarded).toBeGreaterThan(0);
    expect(getProfile().ex.matrix).toBeTruthy();
    expect(cpi(getProfile())).not.toBeNull();
  });
});

describe('progress merging (sync & import)', () => {
  const mk = (dev: string): Profile => { const p = emptyProfile(); p.deviceId = dev; return p; };
  it('union of attempts, last-writer-wins for exercise states, idempotent and order-independent', () => {
    replaceProfile(mk('A'));
    recordResult({ exId: 'matrix', cat: 'fluid', scoring: 'accuracy', key: 'k1', family: 'f', level: 5, res: { score: 1, correct: true, rtMs: 3000 }, mode: 'adaptive', seed: 's' });
    const a = structuredClone(getProfile());
    replaceProfile(mk('B'));
    recordResult({ exId: 'vocab', cat: 'verbal', scoring: 'accuracy', key: 'k2', family: 'g', level: 7, res: { score: 0, correct: false, rtMs: 3000 }, mode: 'adaptive', seed: 's2' });
    const b = structuredClone(getProfile());
    const ab = mergeProfiles(a, b), ba = mergeProfiles(b, a);
    expect(ab.attempts.length).toBe(2); expect(ba.attempts.length).toBe(2);
    expect(Object.keys(ab.ex).sort()).toEqual(['matrix', 'vocab']);
    expect(Object.keys(ab.mistakes)).toEqual(Object.keys(ba.mistakes));
    const abab = mergeProfiles(ab, b);
    expect(abab.attempts.length).toBe(2);
    // newer state wins
    const a2 = structuredClone(a); a2.ex.matrix = { ...a2.ex.matrix, theta: 99, updatedAt: Date.now() + 1000 };
    expect(mergeProfiles(a, a2).ex.matrix.theta).toBe(99);
    expect(mergeProfiles(a2, a).ex.matrix.theta).toBe(99);
  });
  it('day statistics from two devices on the same day are both kept', () => {
    const a = mk('A'), b = mk('B');
    a.days['2026-01-01|A'] = { ms: 600000, items: 10, score: 8, cats: {} };
    b.days['2026-01-01|B'] = { ms: 300000, items: 5, score: 4, cats: {} };
    const m = mergeProfiles(a, b);
    expect(totals(m).minutes).toBeCloseTo(15);
  });
});

describe('per-card spaced repetition for bank exercises', () => {
  it('a missed card is regenerated exactly (with fresh options) when reviewed', () => {
    for (const [ex, fam] of [['vocab', 'card:candid'], ['knowledge', 'card:3'], ['scilit', 'card:5'], ['wordrel', 'card:a:abundant'], ['rat', 'card:2']] as const) {
      const { item } = makeItem(EX[ex], 30, 'rev-x', new Set(), fam);
      expect(item.family, ex).toBe(fam);
    }
  });
  it('a wrong answer on a card schedules that card in the mistake database', () => {
    replaceProfile(emptyProfile());
    const { item } = makeItem(EX.vocab, 10, 's1', new Set());
    recordResult({ exId: 'vocab', cat: 'verbal', scoring: 'accuracy', key: item.key, family: item.family, level: 10, res: { score: 0, correct: false, rtMs: 3000 }, mode: 'adaptive', seed: 's1' });
    const m = Object.values(getProfile().mistakes)[0];
    expect(m.f).toBe(item.family); expect(m.f.startsWith('card:')).toBe(true);
  });
});

describe('performance with a long history', () => {
  it('recording a result stays fast with 20,000 logged attempts', () => {
    const p = emptyProfile();
    for (let i = 0; i < 20000; i++) p.attempts.push({ id: 'x' + i, t: i, e: 'matrix', f: 'f', l: 10, s: 1, c: 1, rt: 1000, m: 'adaptive', d: 'd' });
    replaceProfile(p);
    const t0 = performance.now();
    for (let i = 0; i < 100; i++) recordResult({ exId: 'matrix', cat: 'fluid', scoring: 'accuracy', key: 'k' + i, family: 'f', level: 10, res: { score: 1, correct: true, rtMs: 2000 }, mode: 'adaptive', seed: 's' });
    const per = (performance.now() - t0) / 100;
    expect(per, `${per.toFixed(2)} ms per result`).toBeLessThan(10);
    expect(getProfile().attempts.length).toBe(20000);
  });
});
