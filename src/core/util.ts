import type { RNG } from './rng';

export const esc = (s: string | number) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** smooth level→parameter mapping: grows from a (level 1) to b (level `at`), continuing slowly past it */
export function ramp(level: number, a: number, b: number, at = 100): number {
  const t = (level - 1) / (at - 1);
  if (t <= 1) return a + (b - a) * Math.max(0, t);
  return b + (b - a) * 0.15 * Math.log2(t); // extended mastery keeps growing slowly
}
export const iramp = (level: number, a: number, b: number, at = 100) => Math.round(ramp(level, a, b, at));

export function gcd(a: number, b: number): number { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; }
export const lcm = (a: number, b: number) => (a / gcd(a, b)) * b;
export function isPrime(n: number) {
  if (n < 2 || !Number.isInteger(n)) return false;
  for (let i = 2; i * i <= n; i++) if (n % i === 0) return false;
  return true;
}
export function factorial(n: number) { let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; }
export function nCr(n: number, r: number) {
  if (r < 0 || r > n) return 0;
  r = Math.min(r, n - r); let x = 1;
  for (let i = 1; i <= r; i++) x = (x * (n - r + i)) / i;
  return Math.round(x);
}
export const nPr = (n: number, r: number) => (r > n ? 0 : Math.round(factorial(n) / factorial(n - r)));
export const range = (n: number, start = 0) => Array.from({ length: n }, (_, i) => i + start);
export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
export const mean = (a: number[]) => (a.length ? sum(a) / a.length : 0);
export function median(a: number[]) {
  const s = a.slice().sort((x, y) => x - y); const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
export const sd = (a: number[]) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };

/** Exact fraction */
export class Frac {
  n: number; d: number;
  constructor(n: number, d = 1) {
    if (d === 0) throw new Error('zero denominator');
    if (d < 0) { n = -n; d = -d; }
    const g = gcd(n, d) || 1; this.n = n / g; this.d = d / g;
  }
  add(o: Frac) { return new Frac(this.n * o.d + o.n * this.d, this.d * o.d); }
  sub(o: Frac) { return new Frac(this.n * o.d - o.n * this.d, this.d * o.d); }
  mul(o: Frac) { return new Frac(this.n * o.n, this.d * o.d); }
  div(o: Frac) { return new Frac(this.n * o.d, this.d * o.n); }
  eq(o: Frac) { return this.n === o.n && this.d === o.d; }
  get value() { return this.n / this.d; }
  toString() { return this.d === 1 ? String(this.n) : `${this.n}/${this.d}`; }
  html() { return this.d === 1 ? String(this.n) : fracHtml(this.n, this.d); }
}
export const fracHtml = (n: number | string, d: number | string) =>
  `<span class="frac"><span>${n}</span><span>${d}</span></span>`;
export const sup = (b: string | number, e: string | number) => `${b}<sup>${e}</sup>`;
export const v = (name: string) => `<i class="mv">${name}</i>`; // math variable
export const math = (s: string) => `<span class="math">${s}</span>`;
export const fmtNum = (x: number) => (Number.isInteger(x) ? x.toLocaleString('en-US') : String(+x.toFixed(4)));
export const minus = (x: number) => (x < 0 ? `−${Math.abs(x)}` : String(x));

/**
 * Build a multiple-choice set: inserts the answer among distinct distractors.
 * Throws if not enough distinct distractors – generators retry on throw.
 */
export function choiceSet<T>(rng: RNG, answer: T, distractors: T[], count: number, keyFn: (x: T) => string = (x) => String(x)) {
  const seen = new Set([keyFn(answer)]);
  const ds: T[] = [];
  for (const d of distractors) {
    const k = keyFn(d);
    if (!seen.has(k)) { seen.add(k); ds.push(d); }
    if (ds.length >= count - 1) break;
  }
  if (ds.length < count - 1) throw new GenError('insufficient distinct distractors');
  const all = rng.shuffle([answer, ...ds]);
  const idx = all.findIndex((x) => keyFn(x) === keyFn(answer));
  return { choices: all, answer: idx };
}

export class GenError extends Error {}
/** Retry a generator until it succeeds (generators throw GenError on invalid/ambiguous instances). */
export function retry<T>(rng: RNG, fn: (r: RNG, attempt: number) => T, max = 60): T {
  let last: unknown;
  for (let i = 0; i < max; i++) {
    try { return fn(rng.child('try' + i), i); } catch (e) { last = e; if (!(e instanceof GenError)) throw e; }
  }
  throw new Error('generator failed after retries: ' + (last as Error)?.message);
}
export function assert(cond: unknown, msg = 'invalid instance'): asserts cond { if (!cond) throw new GenError(msg); }

export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const ordinal = (n: number) => n + (['th', 'st', 'nd', 'rd'][((n % 100) - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
export const plural = (n: number, w: string, p = w + 's') => `${n} ${n === 1 ? w : p}`;
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export function listAnd(xs: string[]) { return xs.length <= 1 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]; }
export function permutations<T>(arr: T[]): T[][] {
  if (arr.length <= 1) return [arr.slice()];
  const out: T[][] = [];
  arr.forEach((x, i) => { for (const p of permutations([...arr.slice(0, i), ...arr.slice(i + 1)])) out.push([x, ...p]); });
  return out;
}
export function cartesian<T>(lists: T[][]): T[][] {
  return lists.reduce<T[][]>((acc, l) => acc.flatMap((a) => l.map((x) => [...a, x])), [[]]);
}
