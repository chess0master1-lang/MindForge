/** Minimal propositional logic engine: AST, evaluation, truth tables, entailment. */
import type { RNG } from '../../core/rng';

export type F =
  | { t: 'v'; n: number }
  | { t: 'not'; a: F }
  | { t: 'and' | 'or' | 'imp' | 'iff' | 'xor'; a: F; b: F };

export const V = (n: number): F => ({ t: 'v', n });
export const Not = (a: F): F => ({ t: 'not', a });
export const And = (a: F, b: F): F => ({ t: 'and', a, b });
export const Or = (a: F, b: F): F => ({ t: 'or', a, b });
export const Imp = (a: F, b: F): F => ({ t: 'imp', a, b });
export const Iff = (a: F, b: F): F => ({ t: 'iff', a, b });
export const Xor = (a: F, b: F): F => ({ t: 'xor', a, b });

export function ev(f: F, env: boolean[]): boolean {
  switch (f.t) {
    case 'v': return env[f.n];
    case 'not': return !ev(f.a, env);
    case 'and': return ev(f.a, env) && ev(f.b, env);
    case 'or': return ev(f.a, env) || ev(f.b, env);
    case 'imp': return !ev(f.a, env) || ev(f.b, env);
    case 'iff': return ev(f.a, env) === ev(f.b, env);
    case 'xor': return ev(f.a, env) !== ev(f.b, env);
  }
}
export function atoms(f: F, s = new Set<number>()): Set<number> {
  if (f.t === 'v') s.add(f.n); else if (f.t === 'not') atoms(f.a, s); else { atoms(f.a, s); atoms(f.b, s); }
  return s;
}
export function envs(n: number): boolean[][] {
  const out: boolean[][] = [];
  for (let m = 0; m < 1 << n; m++) out.push(Array.from({ length: n }, (_, i) => !!(m & (1 << (n - 1 - i)))));
  return out;
}
const nv = (fs: F[]) => Math.max(0, ...fs.map((f) => Math.max(-1, ...atoms(f)) + 1));
export function entails(prem: F[], concl: F): boolean {
  const n = nv([...prem, concl]);
  return envs(n).every((e) => !prem.every((p) => ev(p, e)) || ev(concl, e));
}
export function consistent(fs: F[]): boolean { const n = nv(fs); return envs(n).some((e) => fs.every((p) => ev(p, e))); }
export function equivalent(a: F, b: F): boolean { const n = nv([a, b]); return envs(n).every((e) => ev(a, e) === ev(b, e)); }
export function size(f: F): number { return f.t === 'v' ? 1 : f.t === 'not' ? 1 + size(f.a) : 1 + size(f.a) + size(f.b); }

const SYM: Record<string, string> = { and: '∧', or: '∨', imp: '→', iff: '↔', xor: '⊕' };
export const VARS = ['p', 'q', 'r', 's', 't'];
export function sym(f: F, top = true): string {
  switch (f.t) {
    case 'v': return VARS[f.n];
    case 'not': return '¬' + sym(f.a, false);
    default: { const s = `${sym(f.a, false)} ${SYM[f.t]} ${sym(f.b, false)}`; return top ? s : `(${s})`; }
  }
}
/** English rendering given atom sentences (present-tense clauses). */
export function eng(f: F, A: string[], negA: string[]): string {
  switch (f.t) {
    case 'v': return A[f.n];
    case 'not': return f.a.t === 'v' ? negA[f.a.n] : `it is not the case that ${eng(f.a, A, negA)}`;
    case 'and': return `${eng(f.a, A, negA)} and ${eng(f.b, A, negA)}`;
    case 'or': return `either ${eng(f.a, A, negA)} or ${eng(f.b, A, negA)} (or both)`;
    case 'xor': return `exactly one of the following holds: ${eng(f.a, A, negA)}; ${eng(f.b, A, negA)}`;
    case 'imp': return `if ${eng(f.a, A, negA)}, then ${eng(f.b, A, negA)}`;
    case 'iff': return `${eng(f.a, A, negA)} if and only if ${eng(f.b, A, negA)}`;
  }
}
export function randF(r: RNG, nVars: number, depth: number, ops: F['t'][] = ['and', 'or', 'imp']): F {
  if (depth <= 0 || r.bool(0.25)) { const x = V(r.int(0, nVars - 1)); return r.bool(0.3) ? Not(x) : x; }
  const op = r.pick(ops);
  if (op === 'not') return Not(randF(r, nVars, depth - 1, ops));
  return { t: op as 'and', a: randF(r, nVars, depth - 1, ops), b: randF(r, nVars, depth - 1, ops) };
}
export const key = (f: F) => sym(f);

/** Everyday atomic clauses (positive, negative) for natural-language logic items. */
export const CLAUSES: [string, string][] = [
  ['the alarm rings', 'the alarm does not ring'],
  ['the train is late', 'the train is not late'],
  ['Maya brings the map', 'Maya does not bring the map'],
  ['the reactor is cooled', 'the reactor is not cooled'],
  ['the market opens', 'the market does not open'],
  ['the valve is open', 'the valve is closed'],
  ['the sample is contaminated', 'the sample is not contaminated'],
  ['the bridge is closed', 'the bridge is not closed'],
  ['Omar plays the cello', 'Omar does not play the cello'],
  ['the light is green', 'the light is not green'],
  ['the contract is signed', 'the contract is not signed'],
  ['the server restarts', 'the server does not restart'],
  ['the soil is wet', 'the soil is not wet'],
  ['Lena attends the meeting', 'Lena does not attend the meeting'],
  ['the comet is visible', 'the comet is not visible'],
  ['the patient has a fever', 'the patient does not have a fever'],
  ['the budget is approved', 'the budget is not approved'],
  ['the gate is locked', 'the gate is not locked'],
  ['the tide is high', 'the tide is not high'],
  ['the test is passed', 'the test is not passed'],
  ['the museum is open', 'the museum is not open'],
  ['Ravi wins the race', 'Ravi does not win the race'],
  ['the battery is charged', 'the battery is not charged'],
  ['the river floods', 'the river does not flood'],
];
