import { describe, it, expect } from 'vitest';
import { RNG } from '../src/core/rng';
import { EXERCISES } from '../src/exercises/registry';
import { validate } from '../src/core/session';
import type { Item } from '../src/core/types';

declare const process: { env: Record<string, string | undefined> };
const LEVELS = [1, 3, 8, 15, 25, 40, 60, 85, 100, 130, 200, 400];
const PER_LEVEL = +(process.env.PER_LEVEL || 25);
const SLOW = new Set(['logicgrid', 'sudoku', 'kakuro', 'cages', 'maketarget', 'nonogram', 'lights', 'symeq']);

function check(it: Item, id: string) {
  expect(validate(it), id + ' validate').toBe(true);
  expect(typeof it.key).toBe('string'); expect(it.key.length).toBeGreaterThan(3);
  expect(typeof it.family).toBe('string');
  expect(it.prompt.length).toBeGreaterThan(3);
  expect(it.explain.steps.length + (it.explain.principle ? 1 : 0)).toBeGreaterThan(0);
  expect(it.explain.principle.length).toBeGreaterThan(10);
  if (it.kind === 'choice') {
    expect(it.choices.length).toBeGreaterThanOrEqual(2);
    expect(new Set(it.choices).size).toBe(it.choices.length);
    expect(Number.isInteger(it.answer)).toBe(true);
  }
  if (it.kind === 'numeric') { expect(Number.isFinite(it.answer)).toBe(true); expect(Math.abs(it.answer)).toBeLessThan(1e9); }
  if (it.kind === 'order') expect([...it.answer].sort((a, b) => a - b)).toEqual(it.entries.map((_, i) => i));
  if (it.kind === 'multi') { expect(it.answers.length).toBeGreaterThan(0); expect(new Set(it.answers).size).toBe(it.answers.length); }
  if (it.kind === 'text') expect(it.accept.every((a) => a.trim().length > 0)).toBe(true);
  if (it.kind === 'open') expect(it.rubric.length).toBeGreaterThanOrEqual(2);
  if (it.kind === 'custom') expect(it.data).toBeTruthy();
  // no "undefined"/"NaN" leaking into user-visible text
  const txt = JSON.stringify([it.prompt, it.stimulus, (it as any).choices, it.explain]);
  expect(txt.includes('undefined'), id + ' undefined in text: ' + txt.slice(0, 300)).toBe(false);
  expect(/\bNaN\b/.test(txt), id + ' NaN in text').toBe(false);
}

describe('every exercise generator produces valid items across all levels', () => {
  for (const ex of EXERCISES) {
    it(ex.id, () => {
      const n = SLOW.has(ex.id) ? Math.max(3, Math.round(PER_LEVEL / 6)) : PER_LEVEL;
      let count = 0; const t0 = Date.now();
      for (const lv of LEVELS) for (let i = 0; i < n; i++) { const item = ex.generate(new RNG(`${ex.id}:${lv}:${i}`), lv); check(item, ex.id); count++; }
      const per = (Date.now() - t0) / count;
      expect(per, `${ex.id} avg generation ${per.toFixed(1)}ms`).toBeLessThan(SLOW.has(ex.id) ? 1500 : 60);
    });
  }
});

describe('determinism and variety', () => {
  it('same seed → identical item', () => {
    for (const ex of EXERCISES) { const a = ex.generate(new RNG('det'), 20), b = ex.generate(new RNG('det'), 20); expect(a.key, ex.id).toBe(b.key); }
  });
  it('procedural exercises produce many distinct instances', () => {
    const low: string[] = [];
    for (const ex of EXERCISES) {
      if (ex.tags?.includes('bank') || ex.scoring === 'open' || SLOW.has(ex.id)) continue;
      const keys = new Set<string>(); const N = 60;
      for (let i = 0; i < N; i++) keys.add(ex.generate(new RNG('var' + i), 30).key);
      if (keys.size < N * 0.5) low.push(`${ex.id}:${keys.size}/${N}`);
    }
    expect(low, 'low-variety generators').toEqual([]);
  });
});
