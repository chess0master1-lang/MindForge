import type { RNG } from '../../core/rng';
import type { ChoiceItem } from '../../core/types';
import { assert, choiceSet, retry, range } from '../../core/util';
import { svgWrap, cellGrid, shape } from '../svg';
import { type Cell, type V3, normCells, cellKey, rotN, mirror, canonRot, canonFree, isChiral, randomPolyomino, polySvg, ROTATIONS, apply, canon3, mirror3, randomPolycube, isoCubes, cross, dot, norm3, proj } from './geom';

/* ───────────── 2D mental rotation ───────────── */
export function genRotation2D(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const n = level < 10 ? 5 : level < 35 ? 6 : level < 60 ? 7 : 8;
    const P = randomPolyomino(r, n);
    assert(isChiral(P), 'achiral');
    const step = level < 15 ? 90 : level < 40 ? 45 : 30;
    const nOpt = level < 20 ? 4 : 5;
    const angles = r.sample(range(Math.floor(360 / step) - 1, 1).map((k) => k * step), nOpt);
    const angle = () => angles.pop()!;
    const mode = r.bool(0.75) ? 'same' : 'mirror';
    const correctIdx = r.int(0, nOpt - 1);
    const opts = range(nOpt).map((i) => {
      const isTarget = i === correctIdx;
      const base = (mode === 'same') === isTarget ? P : mirror(P);
      return polySvg(base, { s: 16, rot: angle() });
    });
    return {
      kind: 'choice', layout: 'row', key: 'r2:' + cellKey(P) + mode + correctIdx, family: 'rot2d-' + step, level,
      prompt: mode === 'same' ? 'Which option is the target shape rotated (not mirrored)?' : 'Which option is a mirror image of the target shape?',
      stimulus: `<div class="target">${polySvg(P, { s: 18, cls: 'tgt' })}</div>`,
      choices: opts, answer: correctIdx, estSeconds: 8 + n * 1.8, timeLimit: 30,
      explain: { steps: ['Pick a distinctive feature (an asymmetric corner or protrusion) and track it as you rotate the shape mentally.', mode === 'same' ? `Option ${correctIdx + 1} can be rotated into the target; the others are mirror images.` : `Option ${correctIdx + 1} is the only mirror image; the rest are rotations.`], principle: 'Rotation preserves handedness; reflection reverses it. Mental rotation time increases with the angle — practising improves both speed and accuracy, and transfers to other spatial tasks.' },
    };
  });
}

/* ───────────── 3D mental rotation ───────────── */
export function genRotation3D(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const arms = level < 15 ? 3 : level < 45 ? 4 : 5;
    const P = randomPolycube(r, arms, 2, level < 30 ? 3 : 4);
    const mirrorP = mirror3(P);
    assert(canon3(P) !== canon3(mirrorP), 'achiral');
    const nOpt = level < 25 ? 4 : 5;
    const ci = r.int(0, nOpt - 1);
    const rots = r.shuffle(ROTATIONS.slice(1));
    const rot = () => rots.pop()!;
    // distractors: mirror images, and (at higher levels) a near-identical shape with one arm changed
    const near = () => { const Q = P.slice(); const last = Q[Q.length - 1]; const alt: V3 = [last[0], last[1] + 1, last[2] + 1]; Q[Q.length - 1] = alt; return norm3(Q); };
    const opts: string[] = []; const shapes: V3[][] = [];
    for (let i = 0; i < nOpt; i++) {
      let shp: V3[];
      if (i === ci) shp = P;
      else if (level >= 40 && i === (ci + 1) % nOpt) { const N = near(); if (canon3(N) === canon3(P) || canon3(N) === canon3(mirrorP)) shp = mirrorP; else shp = N; }
      else shp = mirrorP;
      const m = rot();
      shapes.push(shp.map((c) => apply(m, c)));
      opts.push(isoCubes(shapes[i], { s: 14 }));
    }
    const tgtRot = level < 10 ? ROTATIONS[0] : rot();
    return {
      kind: 'choice', layout: 'row', key: 'r3:' + canon3(P) + ci, family: 'rot3d-' + arms, level,
      prompt: 'Which option is the same object as the target, only rotated?',
      stimulus: `<div class="target">${isoCubes(P.map((c) => apply(tgtRot, c)), { s: 16, cls: 'tgt' })}</div>`,
      choices: opts, answer: ci, estSeconds: 15 + arms * 6, timeLimit: 60,
      extra: { cubes3d: [{ label: 'Target', cubes: P.map((c) => apply(tgtRot, c)) }, ...shapes.map((sh, i) => ({ label: `Option ${'ABCDE'[i]}${i === ci ? ' (same object)' : canon3(sh) === canon3(mirrorP) ? ' (mirror image)' : ' (different object)'}`, cubes: sh }))] },
      explain: { steps: ['Identify the end arms and the direction each bend turns.', 'Rotate the target mentally so one arm matches, then check whether the remaining bends turn the same way.', 'The other options are mirror images (or a structurally different object): no rotation can make them match.'], principle: 'This is the Shepard–Metzler paradigm. Spatial skills are malleable: training improves them, and gains transfer to untrained spatial tasks.' },
    };
  });
}

/* ───────────── Paper folding (hole punching) ───────────── */
export function genPaperFold(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const N = 4;
    const nFolds = level < 10 ? 1 : level < 35 ? 2 : 3;
    // region: map from "r,c" → list of original cells stacked there
    let region = new Map<string, Cell[]>();
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) region.set(i + ',' + j, [[i, j]]);
    const states: { cells: Cell[]; fold: string }[] = [];
    const folds: string[] = [];
    for (let f = 0; f < nFolds; f++) {
      const cells = [...region.keys()].map((k) => k.split(',').map(Number) as Cell);
      const minR = Math.min(...cells.map((c) => c[0])), maxR = Math.max(...cells.map((c) => c[0])), minC = Math.min(...cells.map((c) => c[1])), maxC = Math.max(...cells.map((c) => c[1]));
      const h = maxR - minR + 1, w = maxC - minC + 1;
      const square = h === w && region.size === h * w;
      const opts: string[] = [];
      if (w >= 2 && w % 2 === 0) opts.push('L', 'R');
      if (h >= 2 && h % 2 === 0) opts.push('T', 'B');
      if (square && level >= 25 && h >= 2) opts.push('D1', 'D2');
      assert(opts.length, 'no fold');
      const fd = r.pick(opts); folds.push(fd);
      states.push({ cells, fold: fd });
      const next = new Map<string, Cell[]>();
      for (const [k, stack] of region) {
        const [i, j] = k.split(',').map(Number);
        let ti = i, tj = j, moving = false;
        if (fd === 'L') { moving = j <= minC + w / 2 - 1; tj = minC + maxC - j; }
        if (fd === 'R') { moving = j >= minC + w / 2; tj = minC + maxC - j; }
        if (fd === 'T') { moving = i <= minR + h / 2 - 1; ti = minR + maxR - i; }
        if (fd === 'B') { moving = i >= minR + h / 2; ti = minR + maxR - i; }
        if (fd === 'D1') { const ri = i - minR, rj = j - minC; moving = rj > ri; ti = minR + rj; tj = minC + ri; }
        if (fd === 'D2') { const ri = i - minR, rj = j - minC; moving = ri + rj > h - 1; ti = minR + (h - 1 - rj); tj = minC + (h - 1 - ri); }
        const dest = moving ? ti + ',' + tj : k;
        next.set(dest, [...(next.get(dest) || []), ...stack]);
      }
      region = next;
    }
    const finalCells = [...region.keys()];
    const punchN = level >= 50 ? 2 : 1;
    const punched = r.sample(finalCells, Math.min(punchN, finalCells.length));
    const holes = new Set<string>(); punched.forEach((k) => region.get(k)!.forEach((c) => holes.add(c.join(','))));
    const toGrid = (hs: Set<string>) => range(N).map((i) => range(N).map((j) => (hs.has(i + ',' + j) ? 1 : 0)));
    const ans = toGrid(holes);
    // distractors
    const cands: number[][][] = [];
    const flip = (g: number[][], kind: string) => kind === 'h' ? g.map((row) => row.slice().reverse()) : kind === 'v' ? g.slice().reverse() : g[0].map((_, c) => g.map((row) => row[c]));
    cands.push(flip(ans, 'h'), flip(ans, 'v'), flip(ans, 't'));
    const pk = [...holes];
    if (pk.length > 1) { const g = ans.map((x) => x.slice()); const [a, b] = pk[0].split(',').map(Number); g[a][b] = 0; cands.push(g); }
    { const g = ans.map((x) => x.slice()); const empties = range(N * N).filter((x) => !g[Math.floor(x / N)][x % N]); if (empties.length) { const e = r.pick(empties); g[Math.floor(e / N)][e % N] = 1; cands.push(g); } }
    { const only = new Set<string>(); punched.forEach((k) => only.add(k)); cands.push(toGrid(only)); }
    const key = (g: number[][]) => g.flat().join('');
    const { choices, answer } = choiceSet(r, ans, r.shuffle(cands), level < 15 ? 4 : 5, key);
    // drawing of fold steps
    const cellS = 16;
    const draw = (cells: Cell[], fold?: string, hole?: string[]) => {
      let g = `<rect x="0" y="0" width="${N * cellS}" height="${N * cellS}" class="ghost"/>`;
      for (const [i, j] of cells) g += `<rect x="${j * cellS}" y="${i * cellS}" width="${cellS}" height="${cellS}" class="paper"/>`;
      if (fold) {
        const minR = Math.min(...cells.map((c) => c[0])), maxR = Math.max(...cells.map((c) => c[0])) + 1, minC = Math.min(...cells.map((c) => c[1])), maxC = Math.max(...cells.map((c) => c[1])) + 1;
        const mx = ((minC + maxC) / 2) * cellS, my = ((minR + maxR) / 2) * cellS;
        if (fold === 'L' || fold === 'R') g += `<line x1="${mx}" y1="${minR * cellS}" x2="${mx}" y2="${maxR * cellS}" class="foldline"/><path d="M${fold === 'L' ? minC * cellS + 6 : maxC * cellS - 6},${my} Q${mx},${my - 16} ${fold === 'L' ? maxC * cellS - 8 : minC * cellS + 8},${my}" class="foldarrow" marker-end="url(#ah)"/>`;
        if (fold === 'T' || fold === 'B') g += `<line x1="${minC * cellS}" y1="${my}" x2="${maxC * cellS}" y2="${my}" class="foldline"/><path d="M${mx},${fold === 'T' ? minR * cellS + 6 : maxR * cellS - 6} Q${mx + 16},${my} ${mx},${fold === 'T' ? maxR * cellS - 8 : minR * cellS + 8}" class="foldarrow" marker-end="url(#ah)"/>`;
        if (fold === 'D1') g += `<line x1="${minC * cellS}" y1="${minR * cellS}" x2="${maxC * cellS}" y2="${maxR * cellS}" class="foldline"/><path d="M${maxC * cellS - 8},${minR * cellS + 8} Q${mx + 10},${my - 10} ${minC * cellS + 10},${maxR * cellS - 6}" class="foldarrow" marker-end="url(#ah)"/>`;
        if (fold === 'D2') g += `<line x1="${maxC * cellS}" y1="${minR * cellS}" x2="${minC * cellS}" y2="${maxR * cellS}" class="foldline"/><path d="M${maxC * cellS - 8},${maxR * cellS - 8} Q${mx + 10},${my + 10} ${minC * cellS + 8},${minR * cellS + 8}" class="foldarrow" marker-end="url(#ah)"/>`;
      }
      if (hole) for (const k of hole) { const [i, j] = k.split(',').map(Number); g += `<circle cx="${j * cellS + cellS / 2}" cy="${i * cellS + cellS / 2}" r="4.5" class="hole"/>`; }
      return `<svg class="fig fold" viewBox="-4 -4 ${N * cellS + 8} ${N * cellS + 8}" aria-hidden="true"><defs><marker id="ah" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" class="ahead"/></marker></defs>${g}</svg>`;
    };
    const finalDraw = draw(finalCells.map((k) => k.split(',').map(Number) as Cell), undefined, punched);
    const unfold = (g: number[][]) => {
      let s = `<rect x="0" y="0" width="${N * cellS}" height="${N * cellS}" class="paper"/>`;
      g.forEach((row, i) => row.forEach((v, j) => { if (v) s += `<circle cx="${j * cellS + cellS / 2}" cy="${i * cellS + cellS / 2}" r="4.5" class="hole"/>`; }));
      return `<svg class="fig fold opt" viewBox="-4 -4 ${N * cellS + 8} ${N * cellS + 8}" aria-hidden="true">${s}</svg>`;
    };
    return {
      kind: 'choice', layout: 'row', key: 'pf:' + folds.join('') + punched.join('|'), family: 'paperfold-' + nFolds, level,
      prompt: 'The paper is folded as shown, then a hole is punched through all layers. What does it look like unfolded?',
      stimulus: `<div class="figrow">${states.map((s) => draw(s.cells, s.fold)).join('<span class="arrowsep">›</span>')}<span class="arrowsep">›</span>${finalDraw}</div>`,
      choices: choices.map(unfold), answer, estSeconds: 20 + nFolds * 15,
      explain: { steps: ['Unfold one step at a time, in reverse order.', 'Each unfold reflects every existing hole across that fold line, doubling the hole count.', `After unfolding all ${nFolds} fold${nFolds > 1 ? 's' : ''} there are ${holes.size} hole${holes.size > 1 ? 's' : ''}.`], principle: 'Paper folding requires sequential spatial transformations held in working memory; working backwards through reflections makes it tractable.' },
    };
  });
}

/* ───────────── Cube nets ───────────── */
/** The 11 cube nets, derived (not hand-listed): enumerate all hexominoes and keep those that fold onto six distinct faces. */
let NETS_CACHE: Cell[][] | null = null;
export function cubeNets(): Cell[][] {
  if (NETS_CACHE) return NETS_CACHE;
  let level = new Map<string, Cell[]>([['0,0', [[0, 0]]]]);
  for (let size = 1; size < 6; size++) {
    const next = new Map<string, Cell[]>();
    for (const cells of level.values()) for (const [r, c] of cells) for (const [dr, dc] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
      if (cells.some((x) => x[0] === r + dr && x[1] === c + dc)) continue;
      const n = normCells([...cells, [r + dr, c + dc]]); next.set(cellKey(n), n);
    }
    level = next;
  }
  const out = new Map<string, Cell[]>();
  for (const cells of level.values()) if (foldNet(cells)) { const k = canonFree(cells); if (!out.has(k)) out.set(k, cells); }
  return (NETS_CACHE = [...out.values()]);
}
/** Fold a net by rolling a cube; returns the cube-local outward normal for each net cell, or null if faces collide. */
export function foldNet(cells: Cell[]): V3[] | null {
  const idx = new Map(cells.map((c, i) => [c.join(','), i]));
  const normals: (V3 | null)[] = cells.map(() => null);
  // orientation: map world→local via rotation matrix stack; we track local normals of world directions
  type Ori = { down: V3; north: V3; east: V3 }; // local vectors pointing world-down, world-north(-r), world-east(+c)
  const start: Ori = { down: [0, 0, -1], north: [0, 1, 0], east: [1, 0, 0] };
  const neg = (v: V3): V3 => [-v[0], -v[1], -v[2]];
  const up = (o: Ori) => neg(o.down);
  const q: [number, Ori][] = [[0, start]]; normals[0] = start.down;
  while (q.length) {
    const [i, o] = q.shift()!; const [r, c] = cells[i];
    const moves: [number, number, (o: Ori) => Ori][] = [
      [0, 1, (o) => ({ down: o.east, east: up(o), north: o.north })],
      [0, -1, (o) => ({ down: neg(o.east), east: o.down, north: o.north })],
      [-1, 0, (o) => ({ down: o.north, north: up(o), east: o.east })],
      [1, 0, (o) => ({ down: neg(o.north), north: o.down, east: o.east })],
    ];
    for (const [dr, dc, f] of moves) {
      const j = idx.get(r + dr + ',' + (c + dc));
      if (j === undefined || normals[j]) continue;
      const no = f(o); normals[j] = no.down; q.push([j, no]);
    }
  }
  const keys = normals.map((n) => n!.join(','));
  return new Set(keys).size === 6 ? (normals as V3[]) : null;
}
const FACE_SYMS = ['●', '○', '■', '✚', '◆', '◉'];
function faceSymbol(k: number, cx: number, cy: number, s: number) {
  const r = s * 0.28;
  switch (k) {
    case 0: return `<circle cx="${cx}" cy="${cy}" r="${r}" class="sym s0"/>`;
    case 1: return `<circle cx="${cx}" cy="${cy}" r="${r}" class="sym s1"/>`;
    case 2: return `<rect x="${cx - r}" y="${cy - r}" width="${2 * r}" height="${2 * r}" class="sym s2"/>`;
    case 3: return `<path d="M${cx - r},${cy}h${2 * r}M${cx},${cy - r}v${2 * r}" class="sym s3"/>`;
    case 4: return `<path d="M${cx},${cy - r * 1.2}L${cx + r * 1.2},${cy}L${cx},${cy + r * 1.2}L${cx - r * 1.2},${cy}Z" class="sym s4"/>`;
    default: return `<circle cx="${cx}" cy="${cy}" r="${r}" class="sym s1"/><circle cx="${cx}" cy="${cy}" r="${r * 0.4}" class="sym s0"/>`;
  }
}
function netSvg(cells: Cell[], syms: number[] | null, cls = 'tgt') {
  const s = 26; const n = normCells(cells);
  const R = Math.max(...n.map((c) => c[0])) + 1, C = Math.max(...n.map((c) => c[1])) + 1;
  let g = '';
  n.forEach(([r, c], i) => { g += `<rect x="${c * s}" y="${r * s}" width="${s}" height="${s}" class="pcell net"/>`; if (syms) g += faceSymbol(syms[cells.findIndex((x) => x[0] - Math.min(...cells.map((y) => y[0])) === r && x[1] - Math.min(...cells.map((y) => y[1])) === c)], c * s + s / 2, r * s + s / 2, s); });
  return `<svg class="fig ${cls}" viewBox="-3 -3 ${C * s + 6} ${R * s + 6}" aria-hidden="true">${g}</svg>`;
}
function cubeView(top: number, left: number, right: number) {
  const s = 46; const P = (v: V3) => proj(v, s);
  const facePts: Record<string, V3[]> = { t: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], l: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], r: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] };
  let g = '';
  const cls: Record<string, string> = { t: 'ft', l: 'fl', r: 'fr' };
  for (const [f, sym] of [['t', top], ['l', left], ['r', right]] as [string, number][]) {
    const pts = facePts[f].map(P);
    g += `<polygon points="${pts.map((p) => p.map((x) => x.toFixed(1)).join(',')).join(' ')}" class="${cls[f]}"/>`;
    // symbol drawn in a unit square mapped affinely onto the face
    const [o, a, , b] = pts; const ax = [a[0] - o[0], a[1] - o[1]], bx = [b[0] - o[0], b[1] - o[1]];
    g += `<g transform="matrix(${(ax[0] / s).toFixed(4)} ${(ax[1] / s).toFixed(4)} ${(bx[0] / s).toFixed(4)} ${(bx[1] / s).toFixed(4)} ${o[0].toFixed(2)} ${o[1].toFixed(2)})">${faceSymbol(sym, s / 2, s / 2, s)}</g>`;
  }
  return `<svg class="fig opt cube" viewBox="-36 -100 76 110" aria-hidden="true">${g}</svg>`;
}
export function genCubeFold(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    let net = r.pick(cubeNets());
    net = normCells(rotN(r.bool() ? mirror(net) : net, r.int(0, 3)));
    const normals = foldNet(net); assert(normals, 'bad net');
    const syms = r.shuffle(range(6));
    const nOf = (sym: number) => normals![syms.indexOf(sym)];
    // valid view check: nR × (−nL) · nT = 1
    const valid = (t: number, l: number, rr: number) => { const nT = nOf(t), nL = nOf(l), nR = nOf(rr); return dot(cross(nR, [-nL[0], -nL[1], -nL[2]]), nT) === 1; };
    const triples: [number, number, number][] = [];
    for (const t of range(6)) for (const l of range(6)) for (const rr of range(6)) if (t !== l && l !== rr && t !== rr) triples.push([t, l, rr]);
    const goods = triples.filter((x) => valid(...x)), bads = triples.filter((x) => !valid(...x));
    const ans = r.pick(goods);
    // tempting distractors: mirror of the answer (swap left/right), and views with an opposite pair
    const mirrorD: [number, number, number] = [ans[0], ans[2], ans[1]];
    const ds = [mirrorD, ...r.shuffle(bads)];
    const { choices, answer } = choiceSet(r, ans, ds, level < 20 ? 4 : 5, (x) => x.join());
    return {
      kind: 'choice', layout: 'row', key: 'cf:' + net.map((c) => c.join()).join(';') + syms.join(''), family: 'cubefold', level,
      prompt: 'Fold the net into a cube. Which cube could it make?',
      stimulus: `<div class="target">${netSvg(net, syms)}</div>`,
      choices: choices.map((t) => cubeView(...t)), answer, estSeconds: 35, timeLimit: 90,
      explain: { steps: ['First rule out cubes showing two faces that are opposite on the net (faces separated by one square in a straight line are opposite).', 'For the remaining cubes, check the cyclic order of the three faces around their shared corner — a mirror arrangement is impossible.', `The correct cube shows ${FACE_SYMS[ans[0]]} on top, ${FACE_SYMS[ans[1]]} on the left and ${FACE_SYMS[ans[2]]} on the right.`], principle: 'Use invariants (which faces are opposite, the clockwise order around a corner) rather than imagining the whole folding at once.' },
    };
  });
}
export function genNetIdentify(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const good = normCells(rotN(r.bool() ? mirror(r.pick(cubeNets())) : r.pick(cubeNets()), r.int(0, 3)));
    const bads: Cell[][] = [];
    for (let i = 0; i < 200 && bads.length < 6; i++) {
      const p = randomPolyomino(r, 6);
      if (!foldNet(p) && !bads.some((b) => canonRot(b) === canonRot(p))) {
        const R = Math.max(...p.map((c) => c[0])), C = Math.max(...p.map((c) => c[1]));
        if (level >= 20 || (R < 4 && C < 4)) bads.push(p);
      }
    }
    assert(bads.length >= 3, 'no bads');
    const askValid = level < 30 || r.bool(0.6);
    if (askValid) {
      const { choices, answer } = choiceSet(r, good, bads, 4, cellKey);
      return { kind: 'choice', layout: 'row', key: 'ni:' + cellKey(good) + bads.map(cellKey).join(), family: 'netid-valid', level, prompt: 'Which of these shapes can be folded into a cube?', choices: choices.map((c) => netSvg(c, null, 'opt')), answer, estSeconds: 25,
        explain: { steps: ['A cube net has exactly 6 squares, no 2×2 block, and no row of 5 or more.', 'Fold mentally around a central square: each square must land on a different face.', 'Invalid shapes have two squares landing on the same face.'], principle: 'Every valid net is one of exactly 11 hexominoes; recognising their structure (a central strip of 4 or 3 with flaps) speeds identification.' } };
    }
    const goods = r.shuffle(cubeNets()).slice(0, 3).map((n) => normCells(rotN(n, r.int(0, 3))));
    const bad = bads[0];
    const { choices, answer } = choiceSet(r, bad, goods, 4, cellKey);
    return { kind: 'choice', layout: 'row', key: 'nb:' + cellKey(bad), family: 'netid-invalid', level, prompt: 'Which shape can NOT be folded into a cube?', choices: choices.map((c) => netSvg(c, null, 'opt')), answer, estSeconds: 25,
      explain: { steps: ['Fold each candidate around a base square and check whether two squares collide on the same face.'], principle: 'Recognising impossibility is as useful as recognising possibility.' } };
  });
}

/* ───────────── Perspective: orthographic views of a block building ───────────── */
export function genPerspective(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const N = level < 15 ? 3 : 4, H = level < 30 ? 3 : 4;
    const hm = range(N).map(() => range(N).map(() => r.int(0, H)));
    assert(hm.flat().filter((x) => x > 0).length >= N + 1, 'sparse');
    const cubes: V3[] = [];
    // grid row i = depth (y), col j = x
    hm.forEach((row, i) => row.forEach((h, j) => { for (let z = 0; z < h; z++) cubes.push([j, N - 1 - i, z]); }));
    // front view (looking along +y from y = -∞): columns j, height = max over rows
    const front = range(N).map((j) => Math.max(...range(N).map((i) => hm[i][j])));
    const back = front.slice().reverse();
    const right = range(N).map((k) => Math.max(...range(N).map((j) => hm[N - 1 - k][j]))); // left→right = front→back
    const left = right.slice().reverse();
    const which = r.pick(['front', 'right']);
    const ans = which === 'front' ? front : right;
    const altered = ans.map((x, i) => (i === r.int(0, N - 1) ? Math.max(0, Math.min(H, x + r.pick([-1, 1]))) : x));
    const cands = [which === 'front' ? right : front, back, left, altered, ans.map((x) => Math.max(0, x - 1)).map((x, i) => (i === 0 ? x + 1 : x))];
    const key = (v: number[]) => v.join(',');
    const { choices, answer } = choiceSet(r, ans, r.shuffle(cands), 4, key);
    const sil = (v: number[]) => cellGrid(range(H).map((z) => v.map((h) => (h >= H - z ? 1 : 0))), { size: 14, gap: 1 });
    const plan = `<table class="plan">${hm.map((row) => `<tr>${row.map((h) => `<td>${h || ''}</td>`).join('')}</tr>`).join('')}</table>`;
    return {
      kind: 'choice', layout: 'row', key: 'pv:' + hm.flat().join('') + which, family: 'perspective-' + which, level,
      prompt: `The plan shows how many cubes are stacked on each square (front edge at the bottom). Which silhouette is seen from the ${which === 'front' ? 'front' : 'right side'}?`,
      stimulus: `<div class="figrow">${isoCubes(cubes, { s: 13, cls: 'tgt' })}${plan}</div>`,
      choices: choices.map(sil), answer, estSeconds: 35,
      explain: { steps: [which === 'front' ? 'Looking from the front, each column of the plan collapses to its tallest stack.' : 'Looking from the right, each row of the plan collapses to its tallest stack; the back row appears on the right.', `Heights seen: ${ans.join(', ')}.`], principle: 'Orthographic projection: a view keeps only the maximum along the line of sight. Converting between 3D models and 2D views is central to engineering and design thinking.' },
    };
  });
}

/* ───────────── Count the cubes (3D visualisation) ───────────── */
export function genCubeCount(rng: RNG, level: number): import('../../core/types').NumericItem {
  return retry(rng, (r) => {
    const N = level < 15 ? 3 : 4;
    // heights non-increasing toward the viewer so every stack is visible
    const hm = range(N).map(() => range(N).map(() => 0));
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const lim = Math.min(i > 0 ? hm[i - 1][j] : 4 + Math.floor(level / 30), j > 0 ? hm[i][j - 1] : 9);
      hm[i][j] = r.int(Math.max(0, lim - 2), lim);
    }
    const total = hm.flat().reduce((a, b) => a + b, 0);
    assert(total >= 5, 'small');
    const cubes: V3[] = [];
    hm.forEach((row, i) => row.forEach((h, j) => { for (let z = 0; z < h; z++) cubes.push([j, N - 1 - i, z]); }));
    // i increases toward the front, j toward the right — heights fall toward the front-right, so nothing is hidden
    return {
      kind: 'numeric', key: 'cc:' + hm.flat().join(''), family: 'cubecount', level, prompt: 'How many cubes are in the structure? Every cube rests on the floor or on another cube.',
      stimulus: `<div class="target">${isoCubes(cubes, { s: 18, cls: 'tgt' })}</div>`, answer: total, estSeconds: 30,
      explain: { steps: ['Count stack by stack: look at each column’s top face and how high it sits.', `Stacks: ${hm.map((row) => row.filter((h) => h).join('+')).filter(Boolean).join(' + ')} = ${total}.`], principle: 'Decomposing a 3D structure into columns turns a perception problem into systematic counting, including hidden supporting cubes.' },
    };
  });
}

/* ───────────── Spatial orientation (perspective taking) ───────────── */
const LANDMARKS = [{ n: 'tree', s: '🌲' }, { n: 'house', s: '🏠' }, { n: 'well', s: '⛲' }, { n: 'tower', s: '🗼' }, { n: 'tent', s: '⛺' }, { n: 'boat', s: '⛵' }, { n: 'car', s: '🚗' }, { n: 'flag', s: '🚩' }];
export function genOrientation(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const n = level < 20 ? 5 : 7;
    const L = r.sample(LANDMARKS, n);
    const spots = r.sample(range(25), n);
    const pts = spots.map((k) => [1 + (k % 5) * 2, 1 + Math.floor(k / 5) * 2] as [number, number]);
    const [a, b, c] = r.sample(range(n), 3);
    const ang = (p: number[], q: number[]) => Math.atan2(q[0] - p[0], -(q[1] - p[1])) * 180 / Math.PI; // 0 = up, clockwise positive
    let rel = ang(pts[a], pts[c]) - ang(pts[a], pts[b]);
    rel = ((rel % 360) + 360) % 360;
    const step = level < 30 ? 90 : 45;
    const k = Math.round(rel / step) % (360 / step);
    assert(Math.abs(rel - Math.round(rel / step) * step) < (step === 90 ? 14 : 9), 'not near grid direction');
    const dirs = step === 90 ? ['ahead', 'to the right', 'behind', 'to the left'] : ['ahead', 'ahead-right', 'to the right', 'behind-right', 'behind', 'behind-left', 'to the left', 'ahead-left'];
    let map = ''; pts.forEach(([x, y], i) => { map += `<text x="${x * 20}" y="${y * 20 + 6}" font-size="18" text-anchor="middle">${L[i].s}</text><text x="${x * 20}" y="${y * 20 + 20}" font-size="7" text-anchor="middle" class="lbl">${L[i].n}</text>`; });
    const arrow = (deg: number) => `<svg class="fig opt" viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="26" class="dial"/><g transform="rotate(${deg} 30 30)"><path d="M30 10 L37 24 L32 24 L32 46 L28 46 L28 24 L23 24 Z" class="needle"/></g></svg>`;
    const choicesIdx = range(360 / step);
    const { choices, answer } = choiceSet(r, k, r.shuffle(choicesIdx), Math.min(choicesIdx.length, level < 30 ? 4 : 6));
    return {
      kind: 'choice', layout: 'row', key: 'so:' + pts.flat().join() + a + b + c, family: 'orientation-' + step, level,
      prompt: `Imagine standing at the ${L[a].n}, facing the ${L[b].n}. In which direction is the ${L[c].n}? (Arrows: up = straight ahead.)`,
      stimulus: svgWrap(map, 200, 210, 'fig map'),
      choices: choices.map((d) => arrow(d * step)), answer, estSeconds: 30, timeLimit: 60,
      explain: { steps: [`Rotate the map mentally so the line from the ${L[a].n} to the ${L[b].n} points up.`, `The ${L[c].n} then lies ${dirs[k]}.`], principle: 'Perspective taking requires imagining a viewpoint different from your own — a distinct spatial skill from object rotation.' },
    };
  });
}

/* ───────────── Shape completion (which piece fills the gap) ───────────── */
export function genShapeFit(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const N = level < 20 ? 4 : 5;
    const k = level < 20 ? 4 : 5;
    // partition the square into k regions by random growth
    const owner = range(N).map(() => range(N).map(() => -1));
    const seeds = r.sample(range(N * N), k);
    seeds.forEach((s, i) => (owner[Math.floor(s / N)][s % N] = i));
    let changed = true;
    while (changed) {
      changed = false;
      for (const idx of r.shuffle(range(N * N))) {
        const i = Math.floor(idx / N), j = idx % N; if (owner[i][j] >= 0) continue;
        const nb = [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < N && b < N && owner[a][b] >= 0);
        if (nb.length) { const [a, b] = r.pick(nb); owner[i][j] = owner[a][b]; changed = true; }
      }
    }
    const piece = r.int(0, k - 1);
    const cells: Cell[] = []; owner.forEach((row, i) => row.forEach((o, j) => { if (o === piece) cells.push([i, j]); }));
    assert(cells.length >= 3 && cells.length <= 7, 'piece size');
    const flipAllowed = level < 35;
    const sameAs = (p: Cell[]) => (flipAllowed ? canonRot(p) === canonRot(cells) || canonRot(mirror(p)) === canonRot(cells) : canonRot(p) === canonRot(cells));
    const ds: Cell[][] = [];
    if (!flipAllowed && isChiral(cells)) ds.push(mirror(cells));
    for (let t = 0; t < 300 && ds.length < 6; t++) { const p = randomPolyomino(r, cells.length + (r.bool(0.2) ? r.pick([-1, 1]) : 0)); if (!sameAs(p) && !ds.some((d) => canonRot(d) === canonRot(p))) ds.push(p); }
    const ans = rotN(cells, r.int(0, 3));
    const { choices, answer } = choiceSet(r, ans, ds.map((d) => rotN(d, r.int(0, 3))), 4, (c) => canonRot(c) + '|' + cellKey(c));
    const board = cellGrid(owner.map((row) => row.map((o) => (o === piece ? 0 : 1 + (o % 2)))), { size: 20, hidden: (i, j) => owner[i][j] === piece });
    return {
      kind: 'choice', layout: 'row', key: 'sf:' + owner.flat().join('') + piece, family: 'shapefit-' + (flipAllowed ? 'flip' : 'rot'), level,
      prompt: `Which piece exactly fills the empty region? Pieces may be rotated${flipAllowed ? ' or flipped' : ' but not flipped'}.`,
      stimulus: `<div class="target">${board}</div>`, choices: choices.map((c) => polySvg(c, { s: 16 })), answer, estSeconds: 25,
      explain: { steps: ['Count the squares in the gap first — this eliminates pieces of the wrong size.', 'Match the most distinctive part of the gap (a protrusion or notch) to each candidate.', flipAllowed ? '' : 'A mirrored piece cannot be used: flipping is not allowed.'].filter(Boolean), principle: 'Shape reconstruction combines mental rotation with part–whole analysis.' },
    };
  });
}

/* ───────────── Shape composition (overlaying transparent cards) ───────────── */
export function genOverlay(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const N = level < 20 ? 3 : 4;
    const A = range(N).map(() => range(N).map(() => (r.bool(0.35) ? 1 : 0)));
    const B = range(N).map(() => range(N).map(() => (r.bool(0.35) ? 1 : 0)));
    const op = level < 25 ? 'union' : r.pick(['union', 'xor']);
    const rotB = level >= 40 && r.bool(0.5);
    const rot = (g: number[][]) => g[0].map((_, c) => g.map((row) => row[c]).reverse());
    const B2 = rotB ? rot(B) : B;
    const res = A.map((row, i) => row.map((x, j) => (op === 'union' ? x | B2[i][j] : x ^ B2[i][j])));
    const k = (g: number[][]) => g.flat().join('');
    assert(res.flat().some((x) => x) && k(res) !== k(A) && k(res) !== k(B2), 'trivial');
    const other = A.map((row, i) => row.map((x, j) => (op === 'union' ? x ^ B2[i][j] : x | B2[i][j])));
    const noRot = A.map((row, i) => row.map((x, j) => (op === 'union' ? x | B[i][j] : x ^ B[i][j])));
    const flip1 = res.map((row) => row.slice()); const fi = r.int(0, N * N - 1); flip1[Math.floor(fi / N)][fi % N] ^= 1;
    const mir = res.map((row) => row.slice().reverse());
    const { choices, answer } = choiceSet(r, res, r.shuffle([other, noRot, flip1, mir]), 4, k);
    const pic = (g: number[][]) => cellGrid(g, { size: 18 });
    return {
      kind: 'choice', layout: 'row', key: 'ov:' + k(A) + k(B) + op + rotB, family: 'overlay-' + op + (rotB ? '-rot' : ''), level,
      prompt: op === 'union' ? `Card 2 is${rotB ? ' rotated 90° clockwise and' : ''} placed on top of card 1. What do you see? (Dark squares are opaque.)` : `Card 2 is${rotB ? ' rotated 90° clockwise and' : ''} placed on card 1. Where both are dark the squares cancel out. What is the result?`,
      stimulus: `<div class="figrow">${pic(A)}<span class="op">+</span>${pic(B)}<span class="op">=</span><div class="qbox sm">?</div></div>`,
      choices: choices.map(pic), answer, estSeconds: 25 + (rotB ? 20 : 0),
      explain: { steps: [rotB ? 'First rotate card 2 by 90° clockwise: its top row becomes its right column.' : 'Align the two cards square by square.', op === 'union' ? 'A square is dark if it is dark on either card.' : 'A square is dark if it is dark on exactly one card.'], principle: 'Composing figures requires holding two images and combining them under a rule — a visuospatial working-memory task.' },
    };
  });
}

/* ───────────── Hidden figures (embedded shapes) ───────────── */
type Seg = string; // "x1,y1-x2,y2" normalized
const segKey = (a: [number, number], b: [number, number]) => { const [p, q] = [a, b].sort((u, v) => u[0] - v[0] || u[1] - v[1]); return `${p[0]},${p[1]}-${q[0]},${q[1]}`; };
function lattSegs(): [number, number][][] { return []; }
export function genHiddenFigure(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const G = level < 20 ? 4 : 5; // lattice points 0..G
    const allSegs: [[number, number], [number, number]][] = [];
    for (let x = 0; x <= G; x++) for (let y = 0; y <= G; y++) {
      if (x < G) allSegs.push([[x, y], [x + 1, y]]); if (y < G) allSegs.push([[x, y], [x, y + 1]]);
      if (level >= 30 && x < G && y < G) { allSegs.push([[x, y], [x + 1, y + 1]]); allSegs.push([[x + 1, y], [x, y + 1]]); }
    }
    // target: connected path of 4–6 segments in a 2×2 / 3×3 box
    const T = level < 30 ? 2 : 3;
    const tSegs = new Set<Seg>();
    let cur: [number, number] = [r.int(0, T), r.int(0, T)];
    const tLen = level < 15 ? 4 : level < 40 ? 5 : 6;
    for (let i = 0; i < 40 && tSegs.size < tLen; i++) {
      const moves = [[1, 0], [-1, 0], [0, 1], [0, -1], ...(level >= 30 ? [[1, 1], [-1, -1], [1, -1], [-1, 1]] : [])];
      const [dx, dy] = r.pick(moves); const nx: [number, number] = [cur[0] + dx, cur[1] + dy];
      if (nx[0] < 0 || nx[1] < 0 || nx[0] > T || nx[1] > T) continue;
      tSegs.add(segKey(cur, nx)); cur = nx;
    }
    assert(tSegs.size === tLen, 'short target');
    const tList = [...tSegs].map((s) => s.split('-').map((p) => p.split(',').map(Number)) as number[][]);
    const tw = Math.max(...tList.flat().map((p) => p[0])), th = Math.max(...tList.flat().map((p) => p[1]));
    const contains = (fig: Set<Seg>) => {
      for (let ox = 0; ox + tw <= G; ox++) for (let oy = 0; oy + th <= G; oy++) if (tList.every(([a, b]) => fig.has(segKey([a[0] + ox, a[1] + oy], [b[0] + ox, b[1] + oy])))) return true;
      return false;
    };
    const extra = level < 20 ? 7 : level < 45 ? 10 : 14;
    const make = (withTarget: boolean) => {
      for (let t = 0; t < 80; t++) {
        const fig = new Set<Seg>();
        if (withTarget) { const ox = r.int(0, G - tw), oy = r.int(0, G - th); tList.forEach(([a, b]) => fig.add(segKey([a[0] + ox, a[1] + oy], [b[0] + ox, b[1] + oy]))); }
        else { // near-miss: target with one segment altered
          const ox = r.int(0, G - tw), oy = r.int(0, G - th); const skip = r.int(0, tList.length - 1); tList.forEach(([a, b], i) => { if (i !== skip) fig.add(segKey([a[0] + ox, a[1] + oy], [b[0] + ox, b[1] + oy])); });
        }
        while (fig.size < tLen + extra) { const s = r.pick(allSegs); fig.add(segKey(s[0], s[1])); }
        if (contains(fig) === withTarget) return fig;
      }
      throw new Error('x');
    };
    let good: Set<Seg>, bads: Set<Seg>[];
    try { good = make(true); bads = [make(false), make(false), make(false)]; } catch { assert(false, 'make'); return null as never; }
    const draw = (fig: Set<Seg>, sc = 14, cls = 'opt') => `<svg class="fig hf ${cls}" viewBox="-3 -3 ${G * sc + 6} ${G * sc + 6}" aria-hidden="true">${[...fig].map((s) => { const [[x1, y1], [x2, y2]] = s.split('-').map((p) => p.split(',').map(Number)); return `<line x1="${x1 * sc}" y1="${y1 * sc}" x2="${x2 * sc}" y2="${y2 * sc}"/>`; }).join('')}</svg>`;
    const tgt = `<svg class="fig hf tgt" viewBox="-3 -3 ${tw * 18 + 6} ${th * 18 + 6}" style="max-width:${tw * 30}px" aria-hidden="true">${tList.map(([[x1, y1], [x2, y2]]) => `<line x1="${x1 * 18}" y1="${y1 * 18}" x2="${x2 * 18}" y2="${y2 * 18}"/>`).join('')}</svg>`;
    const { choices, answer } = choiceSet(r, good!, bads!, 4, (f) => [...f].sort().join('|'));
    void lattSegs;
    return {
      kind: 'choice', layout: 'row', key: 'hf:' + [...tSegs].join('|') + [...good!].sort().join(), family: 'hidden-' + tLen, level,
      prompt: 'Which figure contains the target shape exactly (same size and orientation)?',
      stimulus: `<div class="target">${tgt}</div>`, choices: choices.map((f) => draw(f)), answer, estSeconds: 35, timeLimit: 90,
      explain: { steps: ['Pick the most distinctive part of the target (a corner or diagonal) and look for it in each figure.', 'Then check that every other line of the target is present in the same relative position.', 'The other figures contain a near copy with one line missing or moved.'], principle: 'Disembedding (field independence) — separating a figure from a distracting background — draws on selective attention and spatial analysis.' },
    };
  });
}

/* ───────────── Mental transformations (explicit instructions) ───────────── */
export function genMentalTransform(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const N = 3 + (level >= 30 ? 1 : 0);
    const g: number[][] = range(N).map(() => range(N).map(() => (r.bool(0.4) ? 1 : 0)));
    const ops: Record<string, [string, (x: number[][]) => number[][]]> = {
      cw: ['rotate 90° clockwise', (x) => x[0].map((_, c) => x.map((row) => row[c]).reverse())],
      ccw: ['rotate 90° anticlockwise', (x) => x[0].map((_, c) => x.map((row) => row[row.length - 1 - c]))],
      h: ['flip left–right', (x) => x.map((row) => row.slice().reverse())],
      v: ['flip upside down', (x) => x.slice().reverse()],
      r180: ['rotate 180°', (x) => x.slice().reverse().map((row) => row.slice().reverse())],
    };
    const nOps = level < 10 ? 1 : level < 40 ? 2 : 3;
    const seq = range(nOps).map(() => r.pick(Object.keys(ops)));
    const res = seq.reduce((x, o) => ops[o][1](x), g);
    const k = (x: number[][]) => x.flat().join('');
    assert(k(res) !== k(g), 'identity');
    const cands = Object.keys(ops).flatMap((a) => Object.keys(ops).map((b) => ops[b][1](ops[a][1](g))));
    cands.push(...Object.keys(ops).map((a) => ops[a][1](g)));
    const { choices, answer } = choiceSet(r, res, r.shuffle(cands.filter((c) => k(c) !== k(res))), 5, k);
    return {
      kind: 'choice', layout: 'row', key: 'mt:' + k(g) + seq.join(), family: 'mtransform-' + nOps, level,
      prompt: `Transform the pattern: ${seq.map((s) => ops[s][0]).join(', then ')}.`,
      stimulus: `<div class="target">${cellGrid(g, { size: 22 })}</div>`, choices: choices.map((c) => cellGrid(c, { size: 16 })), answer, estSeconds: 15 + nOps * 12,
      explain: { steps: ['Track a single distinctive cell (e.g. the top-left dark square) through each step.', ...seq.map((s, i) => `Step ${i + 1}: ${ops[s][0]}.`)], principle: 'Chaining transformations taxes both spatial manipulation and working memory; tracking a landmark reduces the load.' },
    };
  });
}

/* ───────────── Visual analogies (dihedral transformations of asymmetric shapes) ───────────── */
export function genVisualAnalogy(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const n = level < 25 ? 5 : 6;
    const A = randomPolyomino(r, n), C = randomPolyomino(r, n);
    assert(isChiral(A) && isChiral(C) && canonRot(A) !== canonRot(C), 'shapes');
    const T: Record<string, [string, (p: Cell[]) => Cell[]]> = {
      r90: ['rotated 90° clockwise', (p) => rotN(p, 1)], r180: ['rotated 180°', (p) => rotN(p, 2)], r270: ['rotated 90° anticlockwise', (p) => rotN(p, 3)],
      m: ['mirrored left–right', (p) => mirror(p)], mr90: ['mirrored, then rotated 90° clockwise', (p) => rotN(mirror(p), 1)], mv: ['flipped upside down', (p) => rotN(mirror(p), 2)],
    };
    const names = level < 15 ? ['r90', 'r180', 'm'] : Object.keys(T);
    const t = r.pick(names);
    const B = T[t][1](A), D = T[t][1](C);
    for (const o of Object.keys(T)) if (cellKey(T[o][1](A)) === cellKey(B)) assert(cellKey(T[o][1](C)) === cellKey(D), 'ambiguous');
    const cands = Object.keys(T).map((o) => T[o][1](C)).concat([C]);
    const { choices, answer } = choiceSet(r, D, r.shuffle(cands), 4, cellKey);
    const pic = (p: Cell[]) => polySvg(p, { s: 14 });
    return {
      kind: 'choice', layout: 'row', key: 'va:' + cellKey(A) + cellKey(C) + t, family: 'visanalogy-' + t, level,
      prompt: 'A is to B as C is to …?',
      stimulus: `<div class="analogy">${pic(A)}<span class="op">:</span>${pic(B)}<span class="op">::</span>${pic(C)}<span class="op">:</span><div class="qbox">?</div></div>`,
      choices: choices.map(pic), answer, estSeconds: 25,
      explain: { steps: [`B is A ${T[t][0]}.`, 'Apply exactly the same transformation to C.'], principle: 'Visual analogies combine relational reasoning with spatial transformation.' },
    };
  });
}

export { FACE_SYMS, shape };
