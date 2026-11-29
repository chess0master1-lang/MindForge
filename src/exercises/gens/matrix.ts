import type { RNG } from '../../core/rng';
import type { ChoiceItem } from '../../core/types';
import { assert, choiceSet, retry, cap } from '../../core/util';
import { SHAPES, shape, svgWrap, layout, radiusFor, FILLS, FILL_NAME, SHAPE_NAME, type ShapeKind } from '../svg';

/**
 * Matrix reasoning (Raven-style, original procedurally generated items).
 * Each panel is described by attributes; each attribute follows one rule across the 3×3 grid.
 * Validation: for each attribute we fit every rule family to the 8 visible panels and require
 * that all fitting rules predict the same value for the missing panel (no ambiguity).
 */
export type Attr = 'type' | 'count' | 'size' | 'fill' | 'rot' | 'frame';
type RuleKind = 'const' | 'row' | 'prog' | 'dist' | 'arith' | 'col';
interface Rule { kind: RuleKind; step?: number; sub?: boolean }
export type Panel = Record<Attr, number>;

const DOMAIN: Record<Attr, [number, number]> = { type: [0, 2], count: [1, 6], size: [0, 2], fill: [0, 2], rot: [0, 7], frame: [0, 2] };
const CYCLIC: Record<Attr, boolean> = { type: false, count: false, size: false, fill: false, rot: true, frame: false };
const inDom = (a: Attr, x: number) => x >= DOMAIN[a][0] && x <= DOMAIN[a][1];
const norm = (a: Attr, x: number) => (CYCLIC[a] ? ((x % 8) + 8) % 8 : x);
const NAME: Record<Attr, string> = { type: 'shape', count: 'number', size: 'size', fill: 'shading', rot: 'orientation', frame: 'frame' };

function fillAttr(rng: RNG, a: Attr, rule: Rule): number[][] {
  const [lo, hi] = DOMAIN[a];
  const g: number[][] = [[], [], []];
  const vals = () => rng.sample(Array.from({ length: hi - lo + 1 }, (_, i) => lo + i), 3);
  switch (rule.kind) {
    case 'const': { const v = rng.int(lo, hi); for (let r = 0; r < 3; r++) g[r] = [v, v, v]; break; }
    case 'row': { const vs = vals(); for (let r = 0; r < 3; r++) g[r] = [vs[r], vs[r], vs[r]]; break; }
    case 'col': { const vs = vals(); for (let r = 0; r < 3; r++) g[r] = [vs[0], vs[1], vs[2]]; break; }
    case 'prog': {
      const k = rule.step!;
      for (let r = 0; r < 3; r++) {
        const opts: number[] = [];
        for (let b = lo; b <= hi; b++) if (CYCLIC[a] || (inDom(a, b + k) && inDom(a, b + 2 * k))) opts.push(b);
        assert(opts.length, 'no base');
        const b = rng.pick(opts);
        g[r] = [b, norm(a, b + k), norm(a, b + 2 * k)];
      }
      break;
    }
    case 'dist': {
      const vs = vals(); const shift = rng.pick([1, 2]);
      for (let r = 0; r < 3; r++) g[r] = [0, 1, 2].map((c) => vs[(c + r * shift) % 3]);
      break;
    }
    case 'arith': {
      for (let r = 0; r < 3; r++) {
        if (rule.sub) { const b = rng.int(1, 3); const c = rng.int(b + 1, 6); g[r] = [c, b, c - b]; }
        else { const x = rng.int(1, 3); const y = rng.int(1, 6 - x); g[r] = [x, y, x + y]; }
      }
      break;
    }
  }
  return g;
}

/** All rule families that fit the 8 visible cells, with their prediction for cell (2,2). */
export function predictions(a: Attr, g: number[][]): { rule: string; value: number }[] {
  const out: { rule: string; value: number }[] = [];
  const cells: [number, number][] = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) if (!(r === 2 && c === 2)) cells.push([r, c]);
  const T = (rows: boolean) => (r: number, c: number) => (rows ? g[r][c] : g[c][r]);
  if (cells.every(([r, c]) => g[r][c] === g[0][0])) out.push({ rule: 'const', value: g[0][0] });
  for (const rows of [true, false]) {
    const at = T(rows); const tag = rows ? 'row' : 'col';
    if ([0, 1].every((i) => at(i, 0) === at(i, 1) && at(i, 1) === at(i, 2)) && at(2, 0) === at(2, 1)) out.push({ rule: tag + '-const', value: at(2, 0) });
    for (const k of [-2, -1, 1, 2]) {
      const okLine = (i: number) => norm(a, at(i, 0) + k) === at(i, 1) && norm(a, at(i, 1) + k) === at(i, 2);
      if (okLine(0) && okLine(1) && norm(a, at(2, 0) + k) === at(2, 1)) {
        const p = norm(a, at(2, 1) + k);
        if (CYCLIC[a] || inDom(a, p)) out.push({ rule: tag + '-prog' + k, value: p });
      }
    }
    const set0 = [at(0, 0), at(0, 1), at(0, 2)];
    const s0 = new Set(set0);
    const row1 = [at(1, 0), at(1, 1), at(1, 2)];
    if (s0.size === 3 && row1.every((x) => s0.has(x)) && new Set(row1).size === 3
      && s0.has(at(2, 0)) && s0.has(at(2, 1)) && at(2, 0) !== at(2, 1)) {
      const rest = set0.filter((x) => x !== at(2, 0) && x !== at(2, 1));
      out.push({ rule: tag + '-dist', value: rest[0] });
    }
    if (a === 'count') {
      if ([0, 1].every((i) => at(i, 0) + at(i, 1) === at(i, 2))) { const p = at(2, 0) + at(2, 1); if (inDom(a, p)) out.push({ rule: tag + '-add', value: p }); }
      if ([0, 1].every((i) => at(i, 0) - at(i, 1) === at(i, 2))) { const p = at(2, 0) - at(2, 1); if (inDom(a, p)) out.push({ rule: tag + '-sub', value: p }); }
    }
  }
  return out;
}

const ROT_DEG = 45;
function describe(a: Attr, rule: Rule, palette: ShapeKind[], frames: ShapeKind[]): string {
  const what: Record<Attr, string> = { type: 'shape', count: 'number of objects', size: 'size', fill: 'shading', rot: 'orientation', frame: 'outer frame' };
  const w = what[a];
  switch (rule.kind) {
    case 'const': return `The ${w} is the same in every panel.`;
    case 'row': return `The ${w} is constant within each row but differs between rows.`;
    case 'col': return `The ${w} is constant within each column but differs between columns.`;
    case 'prog':
      if (a === 'rot') return `Each step to the right rotates the arrows ${Math.abs(rule.step!) * ROT_DEG}° ${rule.step! > 0 ? 'clockwise' : 'anticlockwise'}.`;
      if (a === 'count') return `The number of objects ${rule.step! > 0 ? 'increases' : 'decreases'} by ${Math.abs(rule.step!)} from left to right.`;
      return `The ${w} ${rule.step! > 0 ? 'increases' : 'decreases'} one step from left to right (${a === 'fill' ? 'outlined → shaded → solid' : 'small → medium → large'}${rule.step! > 0 ? '' : ', in reverse'}).`;
    case 'dist': {
      const names = a === 'type' ? palette.map((s) => SHAPE_NAME[s] + 's') : a === 'fill' ? FILLS.map((x) => FILL_NAME[x]) : a === 'frame' ? frames.map((s) => SHAPE_NAME[s]) : a === 'size' ? ['small', 'medium', 'large'] : null;
      return `Each row contains each of three ${w} values exactly once${names ? ` (${names.join(', ')})` : ''}.`;
    }
    case 'arith': return rule.sub ? `In each row, the third panel's count equals the first minus the second.` : `In each row, the third panel's count equals the first plus the second.`;
    default: return '';
  }
}

export function drawPanel(p: Panel, palette: ShapeKind[], frames: ShapeKind[] | null, useRot: boolean, ox = 0, oy = 0) {
  let s = '';
  const inset = frames ? 0.68 : 1;
  if (frames) s += shape(frames[p.frame], 50, 50, 44, 'none', 0, ' stroke-opacity="0.5"');
  const pos = layout(p.count);
  const r = radiusFor(p.count, p.size) * inset;
  const kind: ShapeKind = useRot ? 'arrow' : palette[p.type];
  for (const [x, y] of pos) s += shape(kind, 50 + (x - 50) * inset, 50 + (y - 50) * inset, r, FILLS[p.fill], useRot ? p.rot * ROT_DEG : 0);
  return `<g transform="translate(${ox} ${oy})">${s}</g>`;
}

export function genMatrix(rng: RNG, level: number): ChoiceItem {
  if (level >= 30 && rng.child('fam').bool(0.35)) return retry(rng, (r) => buildLineMatrix(r, level), 200);
  return retry(rng, (r) => buildMatrix(r, level), 200);
}

/* ───────── Line-logic matrices: panel 3 = f(panel 1, panel 2) on sets of strokes ───────── */
const STROKES: [number, number, number, number][] = [
  [20, 20, 80, 20], [80, 20, 80, 80], [80, 80, 20, 80], [20, 80, 20, 20], // square edges
  [20, 20, 80, 80], [80, 20, 20, 80], // diagonals
  [50, 14, 50, 86], [14, 50, 86, 50], // mid lines
];
type LOp = { id: string; f: (a: number, b: number) => number; text: string };
const LOPS: LOp[] = [
  { id: 'or', f: (a, b) => a | b, text: 'the third panel contains every line that appears in either of the first two (overlay)' },
  { id: 'xor', f: (a, b) => a ^ b, text: 'the third panel contains the lines that appear in exactly one of the first two (lines appearing in both cancel out)' },
  { id: 'and', f: (a, b) => a & b, text: 'the third panel keeps only the lines common to both of the first two' },
  { id: 'sub', f: (a, b) => a & ~b & 255, text: 'the third panel is the first minus any lines present in the second' },
];
const linePanel = (m: number, ox = 0, oy = 0) => `<g transform="translate(${ox} ${oy})">${STROKES.map((s, i) => (m >> i) & 1 ? `<line x1="${s[0]}" y1="${s[1]}" x2="${s[2]}" y2="${s[3]}" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>` : '').join('')}<circle cx="50" cy="50" r="3" fill="currentColor" fill-opacity=".35"/></g>`;
function buildLineMatrix(rng: RNG, level: number): ChoiceItem {
  const pool = level < 50 ? LOPS.slice(0, 2) : LOPS;
  const op = rng.pick(pool);
  const byCol = level >= 45 && rng.bool(0.4);
  const g: number[][] = [[], [], []];
  for (let r = 0; r < 3; r++) { const a = rng.int(1, 254), b = rng.int(1, 254); g[r] = [a, b, op.f(a, b)]; }
  const cell = (r: number, c: number) => (byCol ? g[c][r] : g[r][c]);
  // all cells non-empty and distinct enough
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) assert(cell(r, c) !== 0, 'empty');
  assert(new Set([0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => cell(r, c)))).size >= 8, 'repeats');
  // ambiguity: every op (in either direction) consistent with the two complete lines must predict the same answer
  const preds = new Set<number>();
  for (const dir of [false, true]) {
    const at = (r: number, c: number) => (dir ? cell(c, r) : cell(r, c));
    for (const o of LOPS) if ([0, 1].every((i) => o.f(at(i, 0), at(i, 1)) === at(i, 2))) preds.add(o.f(at(2, 0), at(2, 1)));
  }
  const ans = cell(2, 2);
  assert(preds.size === 1 && preds.has(ans), 'ambiguous line matrix');
  const flip = (m: number, k: number) => m ^ (1 << k);
  const cands: number[] = LOPS.filter((o) => o !== op).map((o) => o.f(cell(2, 0), cell(2, 1)));
  for (let k = 0; k < 8; k++) cands.push(flip(ans, k));
  const { choices, answer } = choiceSet(rng, ans, rng.shuffle(cands.filter((x) => x !== 0)), level < 40 ? 6 : 8, String);
  let gsvg = '';
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    const x = c * 106, y = r * 106;
    gsvg += `<rect x="${x + 1}" y="${y + 1}" width="102" height="102" rx="12" class="cellbg"/>`;
    gsvg += r === 2 && c === 2 ? `<text x="${x + 52}" y="${y + 66}" text-anchor="middle" font-size="40" class="qmark">?</text>` : linePanel(cell(r, c), x + 2, y + 2);
  }
  return {
    kind: 'choice', layout: 'grid', key: 'lm:' + op.id + byCol + [0, 1, 2].map((r) => g[r].join('.')).join('|'), family: 'matrix-lines-' + op.id, level,
    prompt: 'Which panel completes the matrix?', stimulus: svgWrap(gsvg, 318, 318, 'fig matrix'),
    choices: choices.map((m) => svgWrap(linePanel(m), 100, 100, 'fig opt')), answer, estSeconds: 70,
    explain: { steps: [`Compare the panels line by line ${byCol ? 'down each column' : 'across each row'}.`, `In each ${byCol ? 'column' : 'row'}, ${op.text}.`, 'Apply the same operation to the first two panels of the last ' + (byCol ? 'column' : 'row') + '.'], principle: 'Treat each figure as a set of parts and test set operations (union, exclusive-or, intersection, difference). Working element by element prevents being misled by overall appearance.' },
  };
}

function buildMatrix(rng: RNG, level: number): ChoiceItem {
  const nRules = level < 6 ? 1 : level < 18 ? 2 : level < 38 ? 3 : 4;
  const useFrame = level >= 55;
  const useRot = level >= 28 && rng.bool(0.3);
  const kinds: RuleKind[] = ['row', 'prog'];
  if (level >= 8) kinds.push('dist', 'dist');
  if (level >= 22) kinds.push('col');
  const attrs: Attr[] = ['type', 'count', 'size', 'fill'];
  if (useRot) attrs[0] = 'rot';
  if (useFrame) attrs.push('frame');
  const active = rng.sample(attrs, Math.min(attrs.length, nRules + (useFrame ? 1 : 0)));
  const rules = {} as Record<Attr, Rule>;
  for (const a of attrs) {
    if (!active.includes(a)) { rules[a] = { kind: 'const' }; continue; }
    let options = kinds.slice();
    if (a === 'type' || a === 'frame') options = options.filter((k) => k !== 'prog');
    if (a === 'count' && level >= 32) options.push('arith');
    const kind = rng.pick(options);
    const rule: Rule = { kind };
    if (kind === 'prog') rule.step = (a === 'count' || a === 'rot') && level >= 45 && rng.bool(0.4) ? rng.sign() * 2 : rng.sign();
    if (kind === 'arith') rule.sub = rng.bool(0.4);
    rules[a] = rule;
  }
  if (!useRot) rules.rot = { kind: 'const' };
  if (!useFrame) rules.frame = { kind: 'const' };
  if (useRot) rules.type = { kind: 'const' };
  const zero = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const grids = {} as Record<Attr, number[][]>;
  for (const a of ['type', 'count', 'size', 'fill', 'rot', 'frame'] as Attr[]) grids[a] = fillAttr(rng.child(a), a, rules[a]);
  if (!useRot) grids.rot = zero;
  if (useRot) grids.type = zero;
  if (!useFrame) grids.frame = zero;
  const panel = (r: number, c: number): Panel => ({ type: grids.type[r][c], count: grids.count[r][c], size: grids.size[r][c], fill: grids.fill[r][c], rot: grids.rot[r][c], frame: grids.frame[r][c] });
  const usedAttrs: Attr[] = [...(useRot ? ['rot' as Attr] : ['type' as Attr]), 'count', 'size', 'fill', ...(useFrame ? ['frame' as Attr] : [])];
  for (const a of usedAttrs) {
    const preds = predictions(a, grids[a]);
    const vals = new Set(preds.map((p) => p.value));
    assert(vals.size === 1 && vals.has(grids[a][2][2]), 'ambiguous ' + a);
  }
  const answer = panel(2, 2);
  const palette = rng.sample(SHAPES.filter((s) => s !== 'cross' || level > 15), 3) as ShapeKind[];
  const frames = useFrame ? (rng.sample(['circle', 'square', 'hexagon', 'diamond'] as ShapeKind[], 3)) : null;
  const cands: Panel[] = [];
  const alt = (a: Attr) => {
    const [lo, hi] = DOMAIN[a]; const out: number[] = [];
    for (let x = lo; x <= hi; x++) if (x !== answer[a]) out.push(x);
    return rng.shuffle(out).sort((x, y) => Math.abs(x - answer[a]) - Math.abs(y - answer[a]));
  };
  const order = rng.shuffle(usedAttrs).sort((x, y) => (rules[x].kind === 'const' ? 1 : 0) - (rules[y].kind === 'const' ? 1 : 0));
  for (let round = 0; round < 3; round++) for (const a of order) { const vs = alt(a); if (vs[round] !== undefined) cands.push({ ...answer, [a]: vs[round] }); }
  if (level < 15) for (let i = 0; i < 6; i++) { const [a, b] = rng.sample(usedAttrs, 2); cands.push({ ...answer, [a]: alt(a)[0], [b]: alt(b)[0] }); }
  const pickCands = level < 15 ? rng.shuffle(cands) : cands;
  const nOpt = level < 10 ? 4 : level < 25 ? 6 : 8;
  const key = (p: Panel) => usedAttrs.map((a) => p[a]).join(',');
  const { choices, answer: ai } = choiceSet(rng, answer, pickCands, nOpt, key);
  let g = '';
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    const x = c * 106, y = r * 106;
    g += `<rect x="${x + 1}" y="${y + 1}" width="102" height="102" rx="12" class="cellbg"/>`;
    if (r === 2 && c === 2) g += `<text x="${x + 52}" y="${y + 66}" text-anchor="middle" font-size="40" class="qmark">?</text>`;
    else g += drawPanel(panel(r, c), palette, frames, useRot, x + 2, y + 2);
  }
  const stim = svgWrap(g, 318, 318, 'fig matrix');
  const ruleText = usedAttrs.filter((a) => rules[a].kind !== 'const').map((a) => describe(a, rules[a], palette, frames || []));
  const constText = usedAttrs.filter((a) => rules[a].kind === 'const').map((a) => cap(NAME[a]));
  const whyWrong: Record<number, string> = {};
  choices.forEach((ch, i) => {
    if (i === ai) return;
    const diff = usedAttrs.filter((a) => ch[a] !== answer[a]);
    whyWrong[i] = `Violates the rule for ${diff.map((a) => NAME[a]).join(' and ')}.`;
  });
  return {
    kind: 'choice', layout: 'grid',
    key: 'mx:' + usedAttrs.map((a) => a + rules[a].kind + (rules[a].step ?? '') + grids[a].flat().join('')).join('|') + palette.join(''),
    family: 'matrix-' + nRules + (useFrame ? 'f' : '') + (useRot ? 'r' : ''),
    level,
    prompt: 'Which panel completes the matrix?',
    stimulus: stim,
    choices: choices.map((p) => svgWrap(drawPanel(p, palette, frames, useRot), 100, 100, 'fig opt')),
    answer: ai,
    estSeconds: 20 + nRules * 18,
    explain: {
      steps: [
        'Examine one attribute at a time across the rows, then confirm with the columns.',
        ...ruleText,
        constText.length ? `Unchanging attributes: ${constText.join(', ')}.` : '',
        'Only one option satisfies every rule simultaneously.',
      ].filter(Boolean),
      principle: 'Decompose the figure into independent attributes, find the rule governing each, then combine the predictions. Attractive distractors usually satisfy every rule but one, so verify each attribute separately.',
      whyWrong,
    },
  };
}
