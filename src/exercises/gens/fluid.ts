import type { RNG } from '../../core/rng';
import type { ChoiceItem, NumericItem, Item } from '../../core/types';
import { assert, choiceSet, retry, esc, LETTERS, isPrime, permutations, cap, listAnd } from '../../core/util';
import { fits, unambiguous } from './seqfit';
import { SHAPES, shape, svgWrap, layout, radiusFor, FILLS, SIDES, SHAPE_NAME, FILL_NAME, cellGrid, type ShapeKind } from '../svg';

/* ───────────────────────────── Number series ───────────────────────────── */
const PR: number[] = []; for (let i = 2; PR.length < 60; i++) if (isPrime(i)) PR.push(i);

interface SeqSpec { terms: number[]; rule: string; family: string; complexity: number }
function makeSeries(rng: RNG, level: number, len: number): SeqSpec {
  const fams: [string, number, number][] = [ // name, min level, complexity
    ['arith', 1, 1], ['geom', 3, 2], ['poly2', 8, 3], ['fib', 10, 3], ['interleave', 14, 4], ['affine', 18, 4],
    ['diffgeom', 24, 4], ['squares', 12, 3], ['altop', 30, 5], ['mulidx', 36, 5], ['primes', 40, 5], ['trib', 46, 5],
    ['cubes', 50, 5], ['poly3', 60, 6], ['altsign', 55, 5],
  ];
  const avail = fams.filter((f) => f[1] <= level);
  const w = avail.map((f) => 1 + Math.max(0, 6 - Math.abs(level - f[1] - 8) / 4));
  const [fam, , cx] = rng.weighted(avail, w);
  const big = level > 30 ? 3 : level > 15 ? 2 : 1;
  const t: number[] = []; let rule = '';
  switch (fam) {
    case 'arith': { const a = rng.int(-10 * big, 30 * big), d = rng.pick([-1, 1]) * rng.int(2, 6 * big + 3); for (let i = 0; i < len; i++) t.push(a + i * d); rule = d >= 0 ? `Add ${d} each time (arithmetic sequence).` : `Subtract ${-d} each time (arithmetic sequence).`; break; }
    case 'geom': { const a = rng.int(1, 5 + big), r = rng.pick(level > 25 ? [2, 3, -2, 4] : [2, 3]); for (let i = 0; i < len; i++) t.push(a * r ** i); rule = `Multiply by ${r} each time (geometric sequence).`; break; }
    case 'poly2': { const a = rng.int(-5, 20), d = rng.int(-3, 6), e = rng.pick([1, 2, 3, -1, -2]) ; let x = a, dd = d; for (let i = 0; i < len; i++) { t.push(x); x += dd; dd += e; } rule = `The differences between terms change by ${e} each step (second differences are constant).`; break; }
    case 'fib': { const a = rng.int(1, 6 * big), b = rng.int(1, 8 * big); t.push(a, b); while (t.length < len) t.push(t[t.length - 1] + t[t.length - 2]); rule = 'Each term is the sum of the two before it.'; break; }
    case 'trib': { t.push(rng.int(0, 4), rng.int(1, 4), rng.int(1, 5)); while (t.length < len) t.push(t[t.length - 1] + t[t.length - 2] + t[t.length - 3]); rule = 'Each term is the sum of the three before it.'; break; }
    case 'interleave': { const a = rng.int(1, 20), d = rng.pick([-1, 1]) * rng.int(1, 5 * big), b = rng.int(1, 40), e = rng.pick([-1, 1]) * rng.int(2, 7 * big); for (let i = 0; i < len; i++) t.push(i % 2 ? b + ((i - 1) / 2) * e : a + (i / 2) * d); rule = `Two interleaved sequences: odd positions change by ${d > 0 ? '+' + d : '−' + -d}, even positions by ${e > 0 ? '+' + e : '−' + -e}.`; break; }
    case 'affine': { const a = rng.pick([2, 3, -2]), b = rng.pick([-1, 1]) * rng.int(1, 6); let x = rng.int(1, 6); for (let i = 0; i < len; i++) { t.push(x); x = a * x + b; } rule = `Multiply by ${a}, then ${b >= 0 ? 'add ' + b : 'subtract ' + -b}.`; break; }
    case 'diffgeom': { const r = rng.pick([2, 3]); let x = rng.int(0, 15), dd = rng.int(1, 4); for (let i = 0; i < len; i++) { t.push(x); x += dd; dd *= r; } rule = `The differences multiply by ${r} each step.`; break; }
    case 'squares': { const k = rng.int(1, 6), c = rng.int(-5, 5); for (let i = 0; i < len; i++) t.push((i + k) ** 2 + c); rule = `Consecutive square numbers${c ? (c > 0 ? ' plus ' + c : ' minus ' + -c) : ''} (${k}², ${k + 1}², …).`; break; }
    case 'cubes': { const k = rng.int(1, 4), c = rng.int(-3, 3); for (let i = 0; i < len; i++) t.push((i + k) ** 3 + c); rule = `Consecutive cubes${c ? (c > 0 ? ' plus ' + c : ' minus ' + -c) : ''}.`; break; }
    case 'poly3': { const c3 = rng.pick([1, 2]), c2 = rng.int(-2, 2), c1 = rng.int(-3, 3), c0 = rng.int(0, 9); for (let i = 0; i < len; i++) t.push(c3 * i ** 3 + c2 * i * i + c1 * i + c0); rule = 'The third differences are constant (a cubic pattern).'; break; }
    case 'altop': { const p = rng.int(1, 6), q = rng.pick([2, 3]); let x = rng.int(1, 5); const st = rng.int(0, 1); for (let i = 0; i < len; i++) { t.push(x); x = i % 2 === st ? x + p : x * q; } rule = `Operations alternate: ${st === 0 ? `+${p}, ×${q}` : `×${q}, +${p}`}, repeating.`; break; }
    case 'mulidx': { const k = rng.int(0, 2); let x = rng.int(1, 3); for (let i = 0; i < len; i++) { t.push(x); x *= i + 1 + k; } rule = `Multiply by ${1 + k}, then ${2 + k}, then ${3 + k}, … (the multiplier grows by one).`; break; }
    case 'primes': { const k = rng.int(0, 5), c = rng.int(-2, 8); for (let i = 0; i < len; i++) t.push(PR[i + k] + c); rule = `Consecutive prime numbers${c ? (c > 0 ? ' plus ' + c : ' minus ' + -c) : ''} (${PR.slice(k, k + 3).join(', ')}, …).`; break; }
    case 'altsign': { const a = rng.int(1, 6), d = rng.int(2, 6); for (let i = 0; i < len; i++) t.push((a + i * d) * (i % 2 ? -1 : 1)); rule = `Absolute values increase by ${d} while the sign alternates.`; break; }
  }
  return { terms: t, rule, family: fam, complexity: cx };
}

/** True if some model fits the first n−1 terms and predicts the last one. */
const seqConsistent = (seq: number[]) => fits(seq.slice(0, -1)).some((f) => f.value === seq[seq.length - 1]);
export function genNumberSeries(rng: RNG, level: number): NumericItem {
  if (level >= 35 && rng.child('gap').bool(0.3)) return retry(rng, (r) => missingTermSeries(r, level));
  return retry(rng, (r) => {
    const shown = level < 20 ? 5 : r.int(5, 6);
    const spec = makeSeries(r, level, shown + 1);
    const vis = spec.terms.slice(0, shown), ans = spec.terms[shown];
    assert(spec.terms.every((x) => Math.abs(x) < 100000), 'too large');
    assert(unambiguous(vis, ans), 'ambiguous series');
    assert(new Set(vis).size > 2, 'degenerate');
    return {
      kind: 'numeric', key: 'ns:' + vis.join(','), family: 'series-' + spec.family, level,
      prompt: 'What number comes next?',
      stimulus: `<div class="seq">${vis.map((x) => `<span>${x < 0 ? '−' + -x : x}</span>`).join('')}<span class="blank">?</span></div>`,
      answer: ans, estSeconds: 15 + spec.complexity * 10,
      explain: {
        steps: ['Write down the differences between consecutive terms; if they are not constant, look at ratios, differences of differences, or alternate positions.', spec.rule, `So the next term is ${ans}.`],
        principle: 'Test the simplest hypotheses first (constant difference, constant ratio), then move to second-order structure. A good answer is one that a single, simple rule explains completely.',
      },
    };
  });
}

function missingTermSeries(r: RNG, level: number): NumericItem {
  const n = 7;
  const spec = makeSeries(r, level, n);
  assert(spec.terms.every((x) => Math.abs(x) < 50000) && new Set(spec.terms).size > 3, 'range');
  const k = r.int(2, n - 3);
  const ans = spec.terms[k];
  // every candidate value that makes the whole sequence consistent with some rule; require exactly one
  const lo = Math.min(...spec.terms), hi = Math.max(...spec.terms); const pad = Math.max(20, hi - lo);
  const ok: number[] = [];
  for (let v = lo - pad; v <= hi + pad && ok.length < 2; v++) { const t = spec.terms.slice(); t[k] = v; if (seqConsistent(t)) ok.push(v); }
  assert(ok.length === 1 && ok[0] === ans, 'missing term not unique');
  const shown = spec.terms.map((x, i) => (i === k ? null : x));
  return {
    kind: 'numeric', key: 'nsg:' + spec.terms.join(',') + k, family: 'series-gap-' + spec.family, level,
    prompt: 'Which number is missing?',
    stimulus: `<div class="seq">${shown.map((x) => (x === null ? '<span class="blank">?</span>' : `<span>${x < 0 ? '−' + -x : x}</span>`)).join('')}</div>`,
    answer: ans, estSeconds: 25 + spec.complexity * 12,
    explain: { steps: ['Use the terms on both sides of the gap: a rule has to explain every visible term.', spec.rule, `The missing term is ${ans}; no other value lets a single rule fit the whole sequence.`], principle: 'Interpolation is harder than extrapolation because the rule must be inferred from a broken pattern; check candidate rules against every term.' },
  };
}

/* ───────────────────────────── Letter series ───────────────────────────── */
export function genLetterSeries(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const len = level < 15 ? 5 : 6;
    const fam = r.pick(level < 10 ? ['arith'] : level < 25 ? ['arith', 'interleave', 'poly2'] : ['interleave', 'poly2', 'arith2', 'groups']);
    let pos: number[] = []; let rule = '';
    if (fam === 'arith' || fam === 'arith2') {
      const d = fam === 'arith' ? r.pick([1, 2, 3, -1, -2]) : r.pick([4, 5, -3, -4]);
      const a = d > 0 ? r.int(0, 25 - d * len) : r.int(-d * len, 25);
      for (let i = 0; i <= len; i++) pos.push(a + d * i); rule = `Each letter moves ${Math.abs(d)} place${Math.abs(d) > 1 ? 's' : ''} ${d > 0 ? 'forward' : 'backward'} in the alphabet.`;
    } else if (fam === 'interleave') {
      const a = r.int(0, 8), b = r.int(14, 25), d = r.int(1, 3), e = -r.int(1, 3);
      for (let i = 0; i <= len; i++) pos.push(i % 2 ? b + e * ((i - 1) / 2) : a + d * (i / 2)); rule = `Two interleaved series: one moves forward by ${d}, the other backward by ${-e}.`;
    } else if (fam === 'poly2') {
      let x = r.int(0, 3), dd = r.int(1, 2); for (let i = 0; i <= len; i++) { pos.push(x); x += dd; dd += 1; } rule = 'The gap between letters grows by one each time (skip 0, 1, 2, … letters, increasing).';
    } else {
      // groups: pairs like AB CD EF (positions as pair starts)
      const d = r.int(2, 4); let x = r.int(0, 4);
      for (let i = 0; i <= len; i++) { pos.push(x); x += i % 2 === 0 ? 1 : d - 1; }
      rule = `Letters come in consecutive pairs, and each pair starts ${d} letters after the previous pair's start.`;
    }
    assert(pos.every((p) => p >= 0 && p < 26), 'out of alphabet');
    const vis = pos.slice(0, len), ans = pos[len];
    if (fam !== 'groups') assert(unambiguous(vis, ans), 'ambiguous');
    else { const f = fits(vis); assert(f.every((x) => x.value === ans), 'ambiguous groups'); }
    const dists = [ans + 1, ans - 1, ans + 2, ans - 2, ans + 3, vis[len - 1], ans + 4].filter((p) => p >= 0 && p < 26);
    const { choices, answer } = choiceSet(r, ans, dists, 5);
    return {
      kind: 'choice', layout: 'row', key: 'ls:' + vis.join(','), family: 'letters-' + fam, level,
      prompt: 'Which letter comes next?',
      stimulus: `<div class="seq letters">${vis.map((p) => `<span>${LETTERS[p]}</span>`).join('')}<span class="blank">?</span></div>`,
      choices: choices.map((p) => `<span class="big">${LETTERS[p]}</span>`), answer, estSeconds: 25,
      explain: { steps: ['Convert letters to alphabet positions: ' + vis.map((p) => `${LETTERS[p]}=${p + 1}`).join(', ') + '.', rule, `The next letter is ${LETTERS[ans]} (position ${ans + 1}).`], principle: 'Turning symbols into numbers exposes their structure; the same tools used for number series then apply.' },
    };
  });
}

/* ───────────────────────────── Figural sequences ───────────────────────────── */
interface Fig { kind: number; count: number; fill: number; rot: number; size: number }
export function genFigureSeries(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const n = level < 20 ? 4 : 5;
    const kinds: ShapeKind[] = ['triangle', 'square', 'pentagon', 'hexagon'];
    const nRules = level < 8 ? 1 : level < 30 ? 2 : 3;
    const attrs = r.sample(['kind', 'count', 'fill', 'rot'] as (keyof Fig)[], nRules);
    const seqs: Record<string, number[]> = {}; const desc: string[] = [];
    for (const a of ['kind', 'count', 'fill', 'rot', 'size'] as (keyof Fig)[]) {
      const L = n + 1;
      if (!attrs.includes(a)) { const c = a === 'kind' ? r.int(0, 3) : a === 'count' ? r.int(1, 3) : a === 'fill' ? r.int(0, 2) : a === 'size' ? 2 : 0; seqs[a] = Array(L).fill(c); continue; }
      if (a === 'kind') { const st = r.int(0, 3 - Math.min(3, L - 1 > 3 ? 0 : 0)); const cyc = r.bool(0.5) || L > 4; seqs[a] = Array.from({ length: L }, (_, i) => cyc ? (st + i) % 4 : st + i); desc.push(cyc ? 'The number of sides increases by one each step, cycling back from hexagon to triangle.' : 'The number of sides increases by one each step.'); }
      if (a === 'count') { const up = r.bool(); const st = up ? 1 : L; seqs[a] = Array.from({ length: L }, (_, i) => (up ? st + i : st - i)); desc.push(`The number of shapes ${up ? 'increases' : 'decreases'} by one each step.`); }
      if (a === 'fill') { const per = r.pick([2, 3]); const st = r.int(0, 2); seqs[a] = Array.from({ length: L }, (_, i) => per === 2 ? (i % 2 ? (st + 1) % 3 : st) : (st + i) % 3); desc.push(per === 2 ? 'The shading alternates between two styles.' : 'The shading cycles outlined → shaded → solid.'); }
      if (a === 'rot') { const k = r.pick([45, 90, -45]); seqs[a] = Array.from({ length: L }, (_, i) => (((i * k) % 360) + 360) % 360); desc.push(`Each figure rotates ${Math.abs(k)}° ${k > 0 ? 'clockwise' : 'anticlockwise'}.`); }
    }
    assert(seqs.count.every((c) => c >= 1 && c <= 6), 'count range');
    const figs: Fig[] = Array.from({ length: n + 1 }, (_, i) => ({ kind: seqs.kind[i], count: seqs.count[i], fill: seqs.fill[i], rot: seqs.rot[i], size: 2 }));
    const useArrow = attrs.includes('rot');
    const draw = (f: Fig) => {
      const pos = layout(f.count), rad = radiusFor(f.count, 2) * 0.95;
      const kind: ShapeKind = useArrow ? 'arrow' : kinds[f.kind];
      return svgWrap(pos.map(([x, y]) => shape(kind, x, y, rad, FILLS[f.fill], f.rot)).join(''), 100, 100, 'fig opt');
    };
    if (useArrow) { seqs.kind = seqs.kind.map(() => 0); figs.forEach((f) => (f.kind = 0)); assert(!attrs.includes('kind'), 'rot+kind'); }
    const ans = figs[n];
    const key = (f: Fig) => `${f.kind},${f.count},${f.fill},${f.rot}`;
    const cands: Fig[] = [];
    if (attrs.includes('kind')) cands.push({ ...ans, kind: (ans.kind + 1) % 4 }, { ...ans, kind: (ans.kind + 3) % 4 });
    if (attrs.includes('count') || true) cands.push({ ...ans, count: Math.max(1, ans.count + 1) }, { ...ans, count: Math.max(1, ans.count - 1) });
    cands.push({ ...ans, fill: (ans.fill + 1) % 3 }, { ...ans, fill: (ans.fill + 2) % 3 });
    if (useArrow) cands.push({ ...ans, rot: (ans.rot + 45) % 360 }, { ...ans, rot: (ans.rot + 180) % 360 }, { ...ans, rot: (ans.rot + 315) % 360 });
    cands.push(figs[n - 1]);
    const { choices, answer } = choiceSet(r, ans, r.shuffle(cands).filter((c) => c.count <= 6), level < 15 ? 4 : 5, key);
    return {
      kind: 'choice', layout: 'row', key: 'fs:' + figs.map(key).join('|'), family: 'figseq-' + attrs.sort().join('+'), level,
      prompt: 'Which figure continues the sequence?',
      stimulus: `<div class="figrow">${figs.slice(0, n).map(draw).join('<span class="arrowsep">›</span>')}<span class="arrowsep">›</span><div class="qbox">?</div></div>`,
      choices: choices.map(draw), answer, estSeconds: 20 + 10 * nRules,
      explain: { steps: ['Track each attribute separately across the sequence.', ...desc, 'The correct option continues every changing attribute and keeps the constant ones.'], principle: 'Sequences of figures, like number series, are solved by isolating each changing dimension and extrapolating it.' },
    };
  });
}

/* ───────────────────────────── Figural analogies ───────────────────────────── */
interface Obj { outer: number; inner: number; fill: number; rot: number; count: number }
const OUTERS: ShapeKind[] = ['circle', 'square', 'triangle', 'hexagon', 'diamond', 'pentagon'];
type TF = { name: string; text: string; f: (o: Obj) => Obj | null };
const TFS: TF[] = [
  { name: 'swap', text: 'the inner and outer shapes swap places', f: (o) => (o.inner < 0 || o.inner === o.outer ? null : { ...o, outer: o.inner, inner: o.outer }) },
  { name: 'fill+', text: 'the shading advances one step (outlined → shaded → solid → outlined)', f: (o) => ({ ...o, fill: (o.fill + 1) % 3 }) },
  { name: 'fill-', text: 'the shading goes back one step (solid → shaded → outlined → solid)', f: (o) => ({ ...o, fill: (o.fill + 2) % 3 }) },
  { name: 'rot90', text: 'the figure rotates 90° clockwise', f: (o) => ({ ...o, rot: (o.rot + 90) % 360 }) },
  { name: 'rot45', text: 'the figure rotates 45° clockwise', f: (o) => ({ ...o, rot: (o.rot + 45) % 360 }) },
  { name: 'count+', text: 'one more copy of the inner shape appears', f: (o) => (o.inner < 0 || o.count >= 4 ? null : { ...o, count: o.count + 1 }) },
  { name: 'count-', text: 'one copy of the inner shape is removed', f: (o) => (o.inner < 0 || o.count <= 1 ? null : { ...o, count: o.count - 1 }) },
  { name: 'drop', text: 'the inner shape disappears', f: (o) => (o.inner < 0 ? null : { ...o, inner: -1, count: 1 }) },
  { name: 'sides+', text: 'the outer shape gains one side', f: (o) => { const m: Record<number, number> = { 2: 1, 1: 5, 5: 3 }; return m[o.outer] === undefined ? null : { ...o, outer: m[o.outer] }; } },
];
function drawObj(o: Obj) {
  const k = OUTERS[o.outer];
  let s = shape(k, 50, 52, 38, o.inner >= 0 ? 'none' : FILLS[o.fill]);
  if (o.inner >= 0) {
    const pos = o.count === 1 ? [[50, 52]] : o.count === 2 ? [[38, 52], [62, 52]] : o.count === 3 ? [[50, 40], [39, 60], [61, 60]] : [[40, 42], [60, 42], [40, 62], [60, 62]];
    const rr = o.count === 1 ? 14 : 8;
    for (const [x, y] of pos) s += shape(OUTERS[o.inner], x, y, rr, FILLS[o.fill]);
  }
  return svgWrap(`<g transform="rotate(${o.rot} 50 52)">${s}</g>`, 100, 100, 'fig opt');
}
const objKey = (o: Obj) => `${o.outer},${o.inner},${o.fill},${o.rot % (OUTERS[o.outer] === 'circle' && (o.inner < 0 || OUTERS[o.inner] === 'circle') ? 1 : 360)},${o.count}`;
function composeAll(level: number): TF[] {
  const singles = TFS;
  if (level < 30) return singles;
  const out = singles.slice();
  for (const a of singles) for (const b of singles) if (a.name < b.name && a.name.slice(0, 3) !== b.name.slice(0, 3)) out.push({ name: a.name + '&' + b.name, text: a.text + ', and ' + b.text, f: (o) => { const x = a.f(o); return x && b.f(x); } });
  return out;
}
function randObj(r: RNG): Obj {
  const outer = r.int(0, 5); const hasInner = r.bool(0.7);
  let inner = hasInner ? r.int(0, 5) : -1; if (inner === outer) inner = (inner + 1) % 6;
  return { outer, inner, fill: r.int(0, 2), rot: 0, count: hasInner ? r.int(1, 3) : 1 };
}
export function genFigAnalogy(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const lib = composeAll(level);
    const pool = level < 30 ? lib : lib.filter((t) => t.name.includes('&') || r.bool(0.25));
    const tf = r.pick(pool);
    const A = randObj(r), C = randObj(r);
    const B = tf.f(A), D = tf.f(C);
    assert(B && D, 'inapplicable');
    assert(objKey(A) !== objKey(B) && objKey(C) !== objKey(D), 'identity');
    assert(objKey(A) !== objKey(C), 'same');
    // ambiguity: any library transformation mapping A→B must give D on C
    for (const t of lib) { const b = t.f(A); if (b && objKey(b) === objKey(B!)) { const d = t.f(C); assert(!d || objKey(d) === objKey(D!), 'ambiguous'); } }
    const cands = lib.map((t) => t.f(C)).filter((x): x is Obj => !!x && objKey(x) !== objKey(D!));
    cands.push(C);
    const { choices, answer } = choiceSet(r, D!, r.shuffle(cands), level < 15 ? 4 : 5, objKey);
    return {
      kind: 'choice', layout: 'row', key: 'fa:' + [A, C].map(objKey).join('|') + tf.name, family: 'figanalogy-' + (tf.name.includes('&') ? 'double' : 'single'), level,
      prompt: 'A is to B as C is to …?',
      stimulus: `<div class="analogy">${drawObj(A)}<span class="op">:</span>${drawObj(B!)}<span class="op">::</span>${drawObj(C)}<span class="op">:</span><div class="qbox">?</div></div>`,
      choices: choices.map(drawObj), answer, estSeconds: tf.name.includes('&') ? 45 : 25,
      explain: { steps: ['Describe exactly what changes from A to B.', `From A to B, ${tf.text}.`, 'Apply the same change to C.'], principle: 'Analogical reasoning: abstract the relation between the first pair, then map it onto a new object. Describe the relation in words before looking at the options.' },
    };
  });
}

/* ───────────────────────────── Symbol (string) analogies ───────────────────────────── */
const GLYPHS = ['◆', '●', '▲', '■', '★', '✚', '◐', '▼', '♦', '○'];
type SOp = { name: string; text: string; f: (s: string[]) => string[] | null };
const SOPS: SOp[] = [
  { name: 'rev', text: 'reverse the order', f: (s) => s.slice().reverse() },
  { name: 'rotl', text: 'move the first symbol to the end', f: (s) => [...s.slice(1), s[0]] },
  { name: 'rotr', text: 'move the last symbol to the front', f: (s) => [s[s.length - 1], ...s.slice(0, -1)] },
  { name: 'swapends', text: 'swap the first and last symbols', f: (s) => [s[s.length - 1], ...s.slice(1, -1), s[0]] },
  { name: 'pairs', text: 'swap each adjacent pair', f: (s) => (s.length % 2 ? null : s.map((_, i) => s[i % 2 ? i - 1 : i + 1])) },
  { name: 'duplast', text: 'repeat the last symbol', f: (s) => [...s, s[s.length - 1]] },
  { name: 'dropfirst', text: 'delete the first symbol', f: (s) => (s.length < 3 ? null : s.slice(1)) },
  { name: 'dupfirst', text: 'add a copy of the first symbol at the end', f: (s) => [...s, s[0]] },
  { name: 'mirror', text: 'append the sequence in reverse (mirror it)', f: (s) => (s.length > 4 ? null : [...s, ...s.slice().reverse()]) },
  { name: 'swap12', text: 'swap the first two symbols', f: (s) => [s[1], s[0], ...s.slice(2)] },
];
export function genSymbolAnalogy(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const two = level >= 25;
    const lib: SOp[] = two ? [...SOPS, ...SOPS.flatMap((a) => SOPS.filter((b) => b.name !== a.name).map((b) => ({ name: a.name + '>' + b.name, text: `${a.text}, then ${b.text}`, f: (s: string[]) => { const x = a.f(s); return x && b.f(x); } })))] : SOPS;
    const op = two && r.bool(0.75) ? r.pick(lib.filter((o) => o.name.includes('>'))) : r.pick(SOPS);
    const L = level < 12 ? 4 : r.int(4, 6);
    const glyphs = r.sample(GLYPHS, Math.min(GLYPHS.length, 2 * L));
    const A = glyphs.slice(0, L), C = r.sample(glyphs, L);
    assert(new Set(A).size === L && A.join('') !== C.join(''), 'dupe');
    const B = op.f(A), D = op.f(C);
    assert(B && D && B.join('') !== A.join('') && D.join('') !== C.join(''), 'trivial');
    for (const o of lib) { const b = o.f(A); if (b && b.join('') === B!.join('')) { const d = o.f(C); assert(!d || d.join('') === D!.join(''), 'ambiguous'); } }
    const cands = lib.map((o) => o.f(C)).filter((x): x is string[] => !!x && x.join('') !== D!.join(''));
    const { choices, answer } = choiceSet(r, D!, r.shuffle(cands), 5, (x) => x.join(''));
    const fmt = (s: string[]) => `<span class="glyphs">${s.join('')}</span>`;
    return {
      kind: 'choice', key: 'sa:' + A.join('') + C.join('') + op.name, family: 'symanalogy-' + (op.name.includes('>') ? 'double' : 'single'), level,
      prompt: 'Complete the analogy.',
      stimulus: `<div class="analogy text">${fmt(A)}<span class="op">→</span>${fmt(B!)}<br/>${fmt(C)}<span class="op">→</span><span class="qbox sm">?</span></div>`,
      choices: choices.map(fmt), answer, estSeconds: op.name.includes('>') ? 50 : 25,
      explain: { steps: ['Track where each symbol of the first string ends up in the second.', `The rule is: ${op.text}.`, `Applied to the new string: ${D!.join('')}.`], principle: 'Track positions, not appearances: map each element of the source to its position in the result, then apply the same mapping.' },
    };
  });
}

/* ───────────────────────────── Odd one out (figural) ───────────────────────────── */
interface OItem { kind: number; count: number; fill: number; inner: number }
const OKINDS: ShapeKind[] = ['circle', 'square', 'triangle', 'pentagon', 'hexagon', 'star'];
export function genOddOneOut(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const n = 5;
    const relational = level >= 25 && r.bool(0.5);
    const items: OItem[] = Array.from({ length: n }, () => ({ kind: r.int(0, 5), count: r.int(1, 4), fill: r.int(0, 2), inner: -1 }));
    const odd = r.int(0, n - 1);
    let ruleText = '';
    type Prop = { name: string; val: (o: OItem) => string | number; text: (v: string | number) => string };
    const props: Prop[] = [
      { name: 'kind', val: (o) => o.kind, text: (v) => `each is a ${SHAPE_NAME[OKINDS[+v]]}` },
      { name: 'count', val: (o) => o.count, text: (v) => `each has ${v} object${+v > 1 ? 's' : ''}` },
      { name: 'fill', val: (o) => o.fill, text: (v) => `each is ${FILL_NAME[FILLS[+v]]}` },
      { name: 'countsides', val: (o) => (OKINDS[o.kind] !== 'circle' && OKINDS[o.kind] !== 'star' && SIDES[OKINDS[o.kind]] === o.count ? 'y' : 'n'), text: () => 'the number of objects equals the number of sides of the shape' },
      { name: 'innermatch', val: (o) => (o.inner >= 0 ? (o.inner === o.kind ? 'same' : 'diff') : 'none'), text: (v) => (v === 'same' ? 'the inner shape matches the outer shape' : 'the inner shape differs from the outer shape') },
      { name: 'parity', val: (o) => o.count % 2, text: (v) => `each has an ${+v ? 'odd' : 'even'} number of objects` },
    ];
    if (!relational) {
      const p = r.pick(level < 10 ? props.slice(0, 3) : [props[0], props[1], props[2], props[5]]);
      const vals = items.map((o) => p.val(o));
      const shared = p.name === 'parity' ? r.int(0, 1) : vals[r.int(0, n - 1)];
      for (let i = 0; i < n; i++) {
        let guard = 0;
        while ((i === odd ? p.val(items[i]) == shared : p.val(items[i]) != shared) && guard++ < 50) items[i] = { kind: r.int(0, 5), count: r.int(1, 4), fill: r.int(0, 2), inner: -1 };
      }
      ruleText = p.text(p.val(items[(odd + 1) % n]));
    } else {
      const p = r.pick([props[3], props[4]]);
      for (let i = 0; i < n; i++) {
        if (p.name === 'countsides') { const k = r.int(1, 4); const sides = [3, 4, 5, 6][r.int(0, 3)]; items[i].kind = [2, 1, 3, 4][[3, 4, 5, 6].indexOf(sides)]; items[i].count = i === odd ? (sides === 3 ? 4 : sides - 1 - (k % 2)) : sides; }
        else { items[i].count = 1; items[i].inner = i === odd ? (items[i].kind + 1 + r.int(0, 3)) % 6 : items[i].kind; }
      }
      ruleText = p.text(p.val(items[(odd + 1) % n]));
    }
    // ambiguity: no property may single out a different item
    for (const p of props) {
      const vals = items.map((o) => String(p.val(o)));
      const counts = new Map<string, number>(); vals.forEach((v) => counts.set(v, (counts.get(v) || 0) + 1));
      if (counts.size === 2) { const lone = [...counts.entries()].find(([, c]) => c === 1); if (lone) assert(vals.indexOf(lone[0]) === odd, 'second odd ' + p.name); }
    }
    const isOdd = (i: number) => props.some((p) => { const vals = items.map((o) => String(p.val(o))); return vals.filter((v) => v === vals[i]).length === 1 && new Set(vals).size === 2; });
    assert(isOdd(odd), 'not odd');
    const keyStr = items.map((o) => `${o.kind}${o.count}${o.fill}${o.inner}`);
    assert(new Set(keyStr).size === n, 'duplicate items');
    const draw = (o: OItem) => {
      if (o.inner >= 0) return svgWrap(shape(OKINDS[o.kind], 50, 52, 38, 'none') + shape(OKINDS[o.inner], 50, 52, 15, FILLS[o.fill]), 100, 100, 'fig opt');
      const pos = layout(o.count); const rad = radiusFor(o.count, 2);
      return svgWrap(pos.map(([x, y]) => shape(OKINDS[o.kind], x, y, rad, FILLS[o.fill])).join(''), 100, 100, 'fig opt');
    };
    return {
      kind: 'choice', layout: 'row', key: 'oo:' + keyStr.join('|'), family: 'oddone-' + (relational ? 'relational' : 'attribute'), level,
      prompt: 'Which figure does not belong with the others?',
      choices: items.map(draw), answer: odd, estSeconds: relational ? 40 : 20,
      explain: { steps: ['Look for a property shared by four figures.', `In four figures, ${ruleText}.`, `Figure ${odd + 1} is the only one that breaks this.`], principle: 'Classification requires finding the property that partitions the set; relational properties (between parts of a figure) are harder to notice than surface ones such as colour.' },
    };
  });
}

/* ───────────────────────────── Symmetry pattern completion ───────────────────────────── */
type Grid = number[][];
const symOps: Record<string, (g: Grid, r: number, c: number) => [number, number]> = {
  H: (g, r, c) => [r, g[0].length - 1 - c],
  V: (g, r, c) => [g.length - 1 - r, c],
  R180: (g, r, c) => [g.length - 1 - r, g[0].length - 1 - c],
  R90: (g, r, c) => [c, g.length - 1 - r],
  D: (g, r, c) => [c, r],
};
const SYM_TEXT: Record<string, string> = { H: 'mirror symmetry about the vertical axis (left ↔ right)', V: 'mirror symmetry about the horizontal axis (top ↔ bottom)', R180: '180° rotational symmetry', R90: '90° rotational symmetry (four-fold)', D: 'mirror symmetry about the main diagonal' };
export function genSymmetry(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const N = level < 15 ? 6 : 8, B = level < 40 ? 2 : 3;
    const groups: string[][] = level < 10 ? [['H'], ['V']] : level < 30 ? [['H'], ['V'], ['R180'], ['H', 'V']] : [['R90'], ['D'], ['H', 'V'], ['R180'], ['H', 'D']];
    const gens = r.pick(groups);
    const g: Grid = Array.from({ length: N }, () => Array(N).fill(-1));
    // orbit fill
    const orbit = (r0: number, c0: number) => {
      const seen = new Set<string>([r0 + ',' + c0]); const st: [number, number][] = [[r0, c0]];
      while (st.length) { const [a, b] = st.pop()!; for (const s of gens) { const [x, y] = symOps[s](g, a, b); const k = x + ',' + y; if (!seen.has(k)) { seen.add(k); st.push([x, y]); } } }
      return [...seen].map((k) => k.split(',').map(Number) as [number, number]);
    };
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (g[i][j] < 0) { const v = r.bool(0.45) ? 1 : 0; for (const [a, b] of orbit(i, j)) g[a][b] = v; }
    const br = r.int(0, N - B), bc = r.int(0, N - B);
    const hidden = (i: number, j: number) => i >= br && i < br + B && j >= bc && j < bc + B;
    // each hidden cell needs a visible orbit member
    for (let i = br; i < br + B; i++) for (let j = bc; j < bc + B; j++) assert(orbit(i, j).some(([a, b]) => !hidden(a, b)), 'undetermined');
    // ambiguity: which candidate symmetry groups are consistent with visible cells, and do they predict the same block?
    const block = (gg: Grid) => Array.from({ length: B }, (_, i) => Array.from({ length: B }, (_, j) => gg[br + i][bc + j]));
    const truth = block(g);
    const allGroups = [['H'], ['V'], ['R180'], ['R90'], ['D'], ['H', 'V'], ['H', 'D']];
    for (const grp of allGroups) {
      let ok = true; const pred: Grid = g.map((row) => row.slice());
      for (let i = 0; i < N && ok; i++) for (let j = 0; j < N && ok; j++) {
        if (hidden(i, j)) continue;
        for (const s of grp) { const [a, b] = symOps[s](g, i, j); if (!hidden(a, b) && g[a][b] !== g[i][j]) ok = false; }
      }
      if (!ok) continue;
      for (let i = br; i < br + B; i++) for (let j = bc; j < bc + B; j++) {
        let v: number | null = null;
        for (const s of grp) { const [a, b] = symOps[s](g, i, j); if (!hidden(a, b)) v = g[a][b]; }
        if (v !== null) assert(v === g[i][j], 'ambiguous symmetry');
      }
    }
    const flip = (bl: Grid, i: number, j: number) => bl.map((row, a) => row.map((x, b) => (a === i && b === j ? 1 - x : x)));
    const cands: Grid[] = [truth.map((row) => row.slice().reverse()), truth.slice().reverse(), truth.map((row) => row.map((x) => 1 - x))];
    for (let k = 0; k < 6; k++) cands.push(flip(truth, r.int(0, B - 1), r.int(0, B - 1)));
    const key = (bl: Grid) => bl.flat().join('');
    const { choices, answer } = choiceSet(r, truth, r.shuffle(cands), level < 15 ? 4 : 5, key);
    return {
      kind: 'choice', layout: 'row', key: 'sy:' + g.flat().join('') + br + bc, family: 'symmetry-' + gens.join(''), level,
      prompt: 'Which block fills the empty region?',
      stimulus: cellGrid(g, { size: 22, hidden }),
      choices: choices.map((bl) => cellGrid(bl, { size: 22 })), answer, estSeconds: 30 + B * 10,
      explain: { steps: [`The pattern has ${gens.map((s) => SYM_TEXT[s]).join(' and ')}.`, 'Each missing cell equals its symmetric partner in the visible part of the grid.'], principle: 'Identify the global structure (symmetry) first; local details then follow from it.' },
    };
  });
}

/* ───────────────────────────── Transformation inference ───────────────────────────── */
type G3 = number[][];
const T3: Record<string, { text: string; f: (g: G3) => G3 }> = {
  rot90: { text: 'rotate 90° clockwise', f: (g) => g[0].map((_, c) => g.map((row) => row[c]).reverse()) },
  rot180: { text: 'rotate 180°', f: (g) => g.slice().reverse().map((row) => row.slice().reverse()) },
  flipH: { text: 'mirror left–right', f: (g) => g.map((row) => row.slice().reverse()) },
  flipV: { text: 'mirror top–bottom', f: (g) => g.slice().reverse() },
  invert: { text: 'invert every cell', f: (g) => g.map((row) => row.map((x) => 1 - x)) },
  shiftR: { text: 'shift every column one place right (wrapping around)', f: (g) => g.map((row) => [row[row.length - 1], ...row.slice(0, -1)]) },
  shiftD: { text: 'shift every row one place down (wrapping around)', f: (g) => [g[g.length - 1], ...g.slice(0, -1)] },
  transpose: { text: 'reflect across the main diagonal', f: (g) => g[0].map((_, c) => g.map((row) => row[c])) },
};
export function genTransformInference(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const N = level < 20 ? 3 : 4;
    const depth = level < 18 ? 1 : level < 50 ? 2 : 3;
    const names = Object.keys(T3);
    const seq: string[] = Array.from({ length: depth }, () => r.pick(names));
    const apply = (g: G3, s: string[]) => s.reduce((x, n) => T3[n].f(x), g);
    const rand = () => Array.from({ length: N }, () => Array.from({ length: N }, () => (r.bool(0.42) ? 1 : 0)));
    const exs = [rand(), rand()]; const test = rand();
    const k = (g: G3) => g.flat().join('');
    assert(exs.every((e) => k(apply(e, seq)) !== k(e)), 'identity');
    // enumerate all sequences up to depth; all consistent must agree on test
    const all: string[][] = [[]];
    for (let d = 0; d < depth; d++) for (const s of all.slice()) if (s.length === d) for (const n of names) all.push([...s, n]);
    const outs = new Set<string>();
    for (const s of all) if (s.length && exs.every((e) => k(apply(e, s)) === k(apply(e, seq)))) outs.add(k(apply(test, s)));
    assert(outs.size === 1, 'ambiguous transform');
    const ans = apply(test, seq);
    const cands = all.filter((s) => s.length).map((s) => apply(test, s)).filter((g) => k(g) !== k(ans));
    const { choices, answer } = choiceSet(r, ans, r.shuffle(cands), 5, k);
    const pic = (g: G3) => cellGrid(g, { size: 16 });
    return {
      kind: 'choice', layout: 'row', key: 'tf:' + exs.map(k).join('|') + k(test), family: 'transform-' + depth, level,
      prompt: 'The same hidden transformation turns each left grid into its right grid. Apply it to the last grid.',
      stimulus: `<div class="pairs">${exs.map((e) => `<div class="pair">${pic(e)}<span class="op">→</span>${pic(apply(e, seq))}</div>`).join('')}<div class="pair">${pic(test)}<span class="op">→</span><div class="qbox sm">?</div></div></div>`,
      choices: choices.map(pic), answer, estSeconds: 30 + depth * 20,
      explain: { steps: ['Compare corresponding cells between input and output to see which ones moved or changed.', `The transformation is: ${seq.map((s) => T3[s].text).join(', then ')}.`, 'Both examples are consistent with this rule, and every other rule that fits the examples gives the same result here.'], principle: 'Rule induction: generate a hypothesis from the first example, test it on the second, and only then apply it.' },
    };
  });
}

/* ───────────────────────────── Relational reasoning (relational frames) ───────────────────────────── */
const SYL = ['KEP', 'ZID', 'MOV', 'TAF', 'RUL', 'BIX', 'GOS', 'PEN', 'DAV', 'LUK', 'WEF', 'NAR', 'SOJ', 'FIM', 'HUB', 'YOT'];
export function genRelational(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => (r.bool(0.5) || level < 6 ? relSameOpp(r, level) : relCompare(r, level)));
}
function relSameOpp(r: RNG, level: number): ChoiceItem {
  const n = Math.min(8, 3 + Math.floor(level / 12));
  const terms = r.sample(SYL, n);
  // chain/tree: each term i>0 related to an earlier term
  const sign = [1]; const prem: string[] = [];
  for (let i = 1; i < n; i++) {
    const j = level < 20 ? i - 1 : r.int(0, i - 1);
    const rel = r.bool() ? 1 : -1; sign[i] = sign[j] * rel;
    prem.push(r.bool() ? `${terms[j]} is ${rel > 0 ? 'the same as' : 'opposite to'} ${terms[i]}` : `${terms[i]} is ${rel > 0 ? 'the same as' : 'opposite to'} ${terms[j]}`);
  }
  const [a, b] = r.sample(Array.from({ length: n }, (_, i) => i), 2).sort((x, y) => y - x > 0 ? 1 : -1);
  const same = sign[a] * sign[b] > 0;
  return {
    kind: 'choice', key: 'rf:' + prem.join(';') + a + b, family: 'relframe-sameopp', level,
    prompt: `Is ${terms[a]} the same as or opposite to ${terms[b]}?`,
    stimulus: `<ul class="premises">${r.shuffle(prem).map((p) => `<li>${p}.</li>`).join('')}</ul>`,
    choices: ['Same', 'Opposite'], answer: same ? 0 : 1, estSeconds: 10 + n * 6,
    explain: { steps: ['Pick one term as a reference and label every other term “+” (same) or “−” (opposite) relative to it.', 'Two opposites make a same; a same and an opposite make an opposite.', `${terms[a]} and ${terms[b]} ${same ? 'carry the same label' : 'carry different labels'}, so they are ${same ? 'the same' : 'opposite'}.`], principle: 'Derived relational responding: relations combine like signs in multiplication. Relational-frame training targets exactly this kind of derivation.' },
  };
}
function relCompare(r: RNG, level: number): ChoiceItem {
  const n = Math.min(7, 3 + Math.floor(level / 15));
  const terms = r.sample(SYL, n);
  const order = r.shuffle(Array.from({ length: n }, (_, i) => i)); // order[k] = rank of term k (higher = more)
  const rank = order;
  const edges: [number, number][] = [];
  const nEdges = n - 1 + (level > 40 ? r.int(0, 1) : 0);
  // random spanning-ish edges; allow indeterminacy
  for (let i = 1; i < n; i++) edges.push([i, r.int(0, i - 1)]);
  while (edges.length < nEdges) { const x = r.int(0, n - 1), y = r.int(0, n - 1); if (x !== y) edges.push([x, y]); }
  const prem = edges.map(([x, y]) => (rank[x] > rank[y] ? (r.bool() ? `${terms[x]} is more than ${terms[y]}` : `${terms[y]} is less than ${terms[x]}`) : r.bool() ? `${terms[x]} is less than ${terms[y]}` : `${terms[y]} is more than ${terms[x]}`));
  const [a, b] = r.sample(Array.from({ length: n }, (_, i) => i), 2);
  let gt = 0, lt = 0;
  for (const p of permutations(Array.from({ length: n }, (_, i) => i))) {
    if (edges.every(([x, y]) => (p[x] > p[y]) === (rank[x] > rank[y]))) { if (p[a] > p[b]) gt++; else lt++; }
  }
  const ans = gt && !lt ? 0 : lt && !gt ? 1 : 2;
  assert(level >= 10 || ans !== 2, 'indeterminate too early');
  return {
    kind: 'choice', key: 'rc:' + prem.join(';') + a + b, family: 'relframe-compare', level,
    prompt: `Is ${terms[a]} more than ${terms[b]}?`,
    stimulus: `<ul class="premises">${r.shuffle(prem).map((p) => `<li>${p}.</li>`).join('')}</ul>`,
    choices: ['Yes', 'No', 'Cannot be determined'], answer: ans, estSeconds: 15 + n * 7,
    explain: { steps: ['Arrange the terms on a line from least to most, adding one premise at a time.', ans === 2 ? `The premises do not connect ${terms[a]} and ${terms[b]} by a single chain in one direction, so both orders remain possible.` : `There is a chain of relations running from ${terms[ans === 0 ? b : a]} up to ${terms[ans === 0 ? a : b]}.`], principle: 'Transitive inference: “more than” chains combine, but a mixed chain (more, then less) gives no conclusion. Recognising indeterminacy is as important as drawing conclusions.' },
  };
}

/* ───────────────────────────── Symbol equations (novel problem solving) ───────────────────────────── */
const SYM = ['▲', '●', '■', '◆', '★'];
export function genSymbolEquations(rng: RNG, level: number): NumericItem {
  return retry(rng, (r) => {
    const k = level < 10 ? 2 : level < 30 ? 3 : 4;
    const syms = r.sample(SYM, k);
    const max = level < 20 ? 12 : 20;
    const vals = syms.map(() => r.int(1, max));
    type Eq = { coef: number[]; op: '+' | '×'; rhs: number; text: string };
    const mk = (): Eq => {
      const useMul = level >= 20 && r.bool(0.3);
      const terms = r.sample(Array.from({ length: k }, (_, i) => i), r.int(1, Math.min(3, k)));
      const coef = Array(k).fill(0);
      if (useMul && terms.length >= 2) {
        const [x, y] = terms; coef[x] = 1; coef[y] = 1;
        return { coef, op: '×', rhs: vals[x] * vals[y], text: `${syms[x]} × ${syms[y]} = ${vals[x] * vals[y]}` };
      }
      const parts: string[] = []; let rhs = 0;
      for (const t of terms) { const c = r.int(1, level < 15 ? 2 : 3); coef[t] = c; rhs += c * vals[t]; parts.push(Array(c).fill(syms[t]).join(' + ')); }
      return { coef, op: '+', rhs, text: `${parts.join(' + ')} = ${rhs}` };
    };
    const eqs: Eq[] = []; let solutions: number[][] = [];
    const check = (vs: number[]) => eqs.every((e) => (e.op === '+' ? e.coef.reduce((s, c, i) => s + c * vs[i], 0) : e.coef.reduce((p, c, i) => (c ? p * vs[i] : p), 1)) === e.rhs);
    const enumerate = () => {
      const out: number[][] = []; const cur = Array(k).fill(0);
      const rec = (i: number) => { if (out.length > 1) return; if (i === k) { if (check(cur)) out.push(cur.slice()); return; } for (let x = 1; x <= max; x++) { cur[i] = x; rec(i + 1); } };
      rec(0); return out;
    };
    for (let tries = 0; tries < 8; tries++) { eqs.push(mk()); solutions = enumerate(); if (solutions.length === 1) break; }
    assert(solutions.length === 1, 'not unique');
    const target = r.sample(Array.from({ length: k }, (_, i) => i), Math.min(2, k));
    const ans = target.reduce((s, i) => s + vals[i], 0);
    return {
      kind: 'numeric', key: 'se:' + eqs.map((e) => e.text).join(';'), family: 'symeq-' + k, level,
      prompt: `Each symbol stands for a whole number from 1 to ${max}. What is ${target.map((i) => syms[i]).join(' + ')}?`,
      stimulus: `<ul class="equations">${eqs.map((e) => `<li>${e.text}</li>`).join('')}</ul>`,
      answer: ans, estSeconds: 30 + eqs.length * 15,
      explain: { steps: ['Start with the equation involving the fewest unknown symbols.', `The unique solution is ${syms.map((s, i) => `${s} = ${vals[i]}`).join(', ')}.`, `So ${target.map((i) => syms[i]).join(' + ')} = ${ans}.`], principle: 'Unfamiliar notation hides a familiar structure (simultaneous equations). Translating a novel format into a known one is a core transferable problem-solving move.' },
    };
  });
}

export const fluidHelpers = { drawObj, objKey, esc, cap, listAnd };
export type { Item };
