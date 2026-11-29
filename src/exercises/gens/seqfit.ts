/**
 * Independent sequence-model fitters used to verify that a generated sequence has exactly one
 * defensible continuation. Every fitter that matches all visible terms contributes a prediction;
 * a sequence is accepted only if all predictions agree with the intended answer.
 */
import { isPrime } from '../../core/util';

export interface Fit { name: string; value: number; }
const allEq = (a: number[]) => a.every((x) => Math.abs(x - a[0]) < 1e-9);
const diffs = (a: number[]) => a.slice(1).map((x, i) => x - a[i]);
const PRIMES: number[] = []; for (let i = 2; PRIMES.length < 60; i++) if (isPrime(i)) PRIMES.push(i);

export function fits(seq: number[]): Fit[] {
  const n = seq.length, out: Fit[] = [], last = seq[n - 1];
  const d1 = diffs(seq), d2 = diffs(d1), d3 = diffs(d2);
  if (allEq(d1)) out.push({ name: 'arith', value: last + d1[0] });
  if (seq.every((x) => x !== 0)) {
    const r = seq.slice(1).map((x, i) => x / seq[i]);
    if (allEq(r)) { const v = last * r[0]; if (Number.isInteger(v)) out.push({ name: 'geom', value: v }); }
  }
  if (n >= 4 && allEq(d2)) out.push({ name: 'poly2', value: last + d1[d1.length - 1] + d2[0] });
  if (n >= 5 && allEq(d3)) out.push({ name: 'poly3', value: last + d1[d1.length - 1] + d2[d2.length - 1] + d3[0] });
  if (n >= 4 && seq.slice(2).every((x, i) => x === seq[i] + seq[i + 1])) out.push({ name: 'fib', value: seq[n - 1] + seq[n - 2] });
  if (n >= 5 && seq.slice(3).every((x, i) => x === seq[i] + seq[i + 1] + seq[i + 2])) out.push({ name: 'trib', value: seq[n - 1] + seq[n - 2] + seq[n - 3] });
  // affine recurrence x' = a x + b for small integer a
  for (const a of [-3, -2, 2, 3, 4]) {
    const b = seq[1] - a * seq[0];
    if (n >= 4 && seq.slice(1).every((x, i) => x === a * seq[i] + b)) out.push({ name: 'affine' + a, value: a * last + b });
  }
  // interleaved arithmetic
  if (n >= 6) {
    const ev = seq.filter((_, i) => i % 2 === 0), od = seq.filter((_, i) => i % 2 === 1);
    if (allEq(diffs(ev)) && allEq(diffs(od))) {
      const nxt = n % 2 === 0 ? ev[ev.length - 1] + diffs(ev)[0] : od[od.length - 1] + diffs(od)[0];
      out.push({ name: 'interleave', value: nxt });
    }
    // interleaved geometric
    if (ev.every((x) => x !== 0) && od.every((x) => x !== 0)) {
      const re = ev.slice(1).map((x, i) => x / ev[i]), ro = od.slice(1).map((x, i) => x / od[i]);
      if (allEq(re) && allEq(ro) && !(allEq(diffs(ev)) && allEq(diffs(od)))) {
        const nxt = n % 2 === 0 ? ev[ev.length - 1] * re[0] : od[od.length - 1] * ro[0];
        if (Number.isInteger(nxt)) out.push({ name: 'interleave-geom', value: nxt });
      }
    }
  }
  // alternating operations: +p, ×q (starting either way)
  if (n >= 5) {
    for (const start of [0, 1]) {
      const adds = d1.filter((_, i) => i % 2 === start);
      const mulsIdx = d1.map((_, i) => i).filter((i) => i % 2 !== start);
      const ratios = mulsIdx.map((i) => (seq[i] === 0 ? NaN : seq[i + 1] / seq[i]));
      if (adds.length >= 2 && ratios.length >= 2 && allEq(adds) && allEq(ratios) && Number.isFinite(ratios[0]) && ratios[0] !== 1) {
        const nextIsAdd = (n - 1) % 2 === start;
        const v = nextIsAdd ? last + adds[0] : last * ratios[0];
        if (Number.isInteger(v)) out.push({ name: 'altop' + start, value: v });
      }
    }
  }
  // differences form a geometric sequence
  if (n >= 5 && d1.every((x) => x !== 0)) {
    const r = d1.slice(1).map((x, i) => x / d1[i]);
    if (allEq(r) && r[0] !== 1) { const v = last + d1[d1.length - 1] * r[0]; if (Number.isInteger(v)) out.push({ name: 'diffgeom', value: v }); }
  }
  // x_i = x_{i-1} * (i + k)
  for (let k = 0; k <= 3; k++) {
    if (n >= 4 && seq.slice(1).every((x, i) => x === seq[i] * (i + 1 + k))) out.push({ name: 'mulidx' + k, value: last * (n + k) });
  }
  // x_i = x_{i-1} + (i + k)th prime  /  primes + c
  for (let k = 0; k < 6; k++) {
    if (n >= 4 && seq.every((x, i) => x - PRIMES[i + k] === seq[0] - PRIMES[k])) out.push({ name: 'primes' + k, value: PRIMES[n + k] + seq[0] - PRIMES[k] });
  }
  // squares/cubes of consecutive integers (+c) are covered by poly2/poly3; alternating sign arithmetic:
  if (n >= 5) {
    const abs = seq.map((x, i) => x * (i % 2 ? -1 : 1));
    const da = diffs(abs);
    if (allEq(da) && !allEq(d1)) { const vAbs = abs[n - 1] + da[0]; out.push({ name: 'altsign', value: vAbs * (n % 2 ? -1 : 1) }); }
  }
  return out;
}

/** true when every fitting model agrees on `answer` (and at least one model fits) */
export function unambiguous(seq: number[], answer: number) {
  const f = fits(seq);
  return f.length > 0 && f.every((x) => x.value === answer);
}
