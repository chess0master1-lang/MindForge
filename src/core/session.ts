import { RNG } from './rng';
import type { Item, ExerciseDef } from './types';
import { EX } from '../exercises/registry';
import { exState, getProfile, type Profile } from './profile';
import { nextLevel, targetRate } from './adaptive';

export type Mode = 'adaptive' | 'fixed' | 'timed' | 'untimed' | 'review' | 'routine' | 'assessment';

/** Generate an item, avoiding recently seen instances (duplicate detection) and validating basic integrity. */
export function makeItem(def: ExerciseDef, level: number, seed: string, seen: Set<string>, wantFamily?: string): { item: Item; seed: string } {
  let fallback: { item: Item; seed: string } | null = null;
  const cardId = wantFamily?.startsWith('card:') ? wantFamily.slice(5) : null;
  for (let i = 0; i < (wantFamily ? 30 : 10); i++) {
    const s = seed + (i ? ':' + i : '') + (cardId ? '|card=' + encodeURIComponent(cardId) : '');
    let item: Item;
    try { item = def.generate(new RNG(s), level); } catch { continue; }
    if (!validate(item)) continue;
    if (!fallback) fallback = { item, seed: s };
    if (seen.has(item.key) && !cardId) continue;
    if (wantFamily && item.family !== wantFamily) { continue; }
    return { item, seed: s };
  }
  if (fallback) return fallback;
  // last resort: lower level slightly (never present an invalid item)
  const item = def.generate(new RNG(seed + ':fallback'), Math.max(1, level - 3));
  return { item, seed: seed + ':fallback' };
}

export function validate(it: Item): boolean {
  switch (it.kind) {
    case 'choice': return it.choices.length >= 2 && it.answer >= 0 && it.answer < it.choices.length && new Set(it.choices).size === it.choices.length;
    case 'multi': return it.answers.every((a) => a >= 0 && a < it.choices.length);
    case 'numeric': return Number.isFinite(it.answer);
    case 'order': return it.answer.length === it.entries.length && new Set(it.answer).size === it.answer.length;
    case 'text': return it.accept.length > 0;
    default: return true;
  }
}

export interface Planned { exId: string; level: number; mode: Mode; seed: string; reviewOf?: string; family?: string }

let counter = 0;
export function planNext(p: Profile, exId: string, mode: Mode, fixedLevel?: number): Planned {
  const def = EX[exId];
  const st = exState(p, exId, def.scoring);
  const r = new RNG(exId + ':' + Date.now() + ':' + counter++);
  const level = nextLevel(st, () => r.next(), targetRate(def.scoring), mode === 'fixed' ? 'fixed' : 'adaptive', fixedLevel);
  return { exId, level, mode, seed: exId + '-' + Date.now().toString(36) + '-' + (counter++).toString(36) };
}

/** Due mistakes, oldest first. */
export function dueMistakes(p: Profile, exId?: string) {
  const now = Date.now();
  return Object.values(p.mistakes).filter((m) => !m.mastered && m.due <= now && (!exId || m.e === exId) && EX[m.e]).sort((a, b) => a.due - b.due);
}
export function planReview(p: Profile, exId?: string): Planned | null {
  const m = dueMistakes(p, exId)[0] || Object.values(p.mistakes).filter((x) => !x.mastered && (!exId || x.e === exId) && EX[x.e]).sort((a, b) => a.due - b.due)[0];
  if (!m) return null;
  return { exId: m.e, level: m.l, mode: 'review', seed: 'rev-' + m.key + '-' + Date.now().toString(36), reviewOf: m.key, family: m.f };
}

export const seenSet = () => new Set(getProfile().seen);
