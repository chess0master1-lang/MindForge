/** Geometry helpers: polyominoes, polycubes, rotations and isometric rendering. */
import type { RNG } from '../../core/rng';

export type Cell = [number, number];
export const normCells = (cs: Cell[]): Cell[] => {
  const mr = Math.min(...cs.map((c) => c[0])), mc = Math.min(...cs.map((c) => c[1]));
  return cs.map(([r, c]) => [r - mr, c - mc] as Cell).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
};
export const cellKey = (cs: Cell[]) => normCells(cs).map((c) => c.join(',')).join(';');
export const rot90 = (cs: Cell[]): Cell[] => cs.map(([r, c]) => [c, -r] as Cell);
export const mirror = (cs: Cell[]): Cell[] => cs.map(([r, c]) => [r, -c] as Cell);
export const rotN = (cs: Cell[], n: number) => { let x = cs; for (let i = 0; i < ((n % 4) + 4) % 4; i++) x = rot90(x); return x; };
export const rotKeys = (cs: Cell[]) => [0, 1, 2, 3].map((k) => cellKey(rotN(cs, k)));
export const canonRot = (cs: Cell[]) => rotKeys(cs).sort()[0];
export const canonFree = (cs: Cell[]) => [canonRot(cs), canonRot(mirror(cs))].sort()[0];
export const isChiral = (cs: Cell[]) => canonRot(cs) !== canonRot(mirror(cs));

export function randomPolyomino(rng: RNG, n: number): Cell[] {
  const cells: Cell[] = [[0, 0]]; const has = (r: number, c: number) => cells.some((x) => x[0] === r && x[1] === c);
  while (cells.length < n) {
    const [r, c] = rng.pick(cells); const [dr, dc] = rng.pick([[0, 1], [1, 0], [0, -1], [-1, 0]]);
    if (!has(r + dr, c + dc)) cells.push([r + dr, c + dc]);
  }
  return normCells(cells);
}
export function polySvg(cs: Cell[], opts: { s?: number; rot?: number; cls?: string; pad?: number; fill?: string } = {}) {
  const s = opts.s ?? 18, pad = opts.pad ?? 6; const n = normCells(cs);
  const R = Math.max(...n.map((c) => c[0])) + 1, C = Math.max(...n.map((c) => c[1])) + 1;
  const W = C * s, H = R * s, D = Math.ceil(Math.hypot(W, H)) + pad * 2;
  const ox = (D - W) / 2, oy = (D - H) / 2;
  const rects = n.map(([r, c]) => `<rect x="${ox + c * s}" y="${oy + r * s}" width="${s}" height="${s}" class="pcell"${opts.fill ? ` style="fill:${opts.fill}"` : ''}/>`).join('');
  return `<svg class="fig ${opts.cls || 'opt'}" viewBox="0 0 ${D} ${D}" aria-hidden="true"><g transform="rotate(${opts.rot || 0} ${D / 2} ${D / 2})">${rects}</g></svg>`;
}

/* ── 3D ── */
export type V3 = [number, number, number];
export type M3 = number[][];
const mul = (A: M3, B: M3): M3 => A.map((row) => [0, 1, 2].map((j) => row.reduce((s, a, k) => s + a * B[k][j], 0)));
const RX: M3 = [[1, 0, 0], [0, 0, -1], [0, 1, 0]], RY: M3 = [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], RZ: M3 = [[0, -1, 0], [1, 0, 0], [0, 0, 1]];
export const ROTATIONS: M3[] = (() => {
  const out: M3[] = []; const seen = new Set<string>(); const I: M3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const q: M3[] = [I];
  while (q.length) { const m = q.pop()!; const k = m.flat().join(); if (seen.has(k)) continue; seen.add(k); out.push(m); for (const g of [RX, RY, RZ]) q.push(mul(g, m)); }
  return out;
})();
export const apply = (m: M3, v: V3): V3 => [0, 1, 2].map((i) => m[i][0] * v[0] + m[i][1] * v[1] + m[i][2] * v[2]) as V3;
export const norm3 = (cs: V3[]): V3[] => { const mn = [0, 1, 2].map((i) => Math.min(...cs.map((c) => c[i]))); return cs.map((c) => c.map((x, i) => x - mn[i]) as V3).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]); };
export const key3 = (cs: V3[]) => norm3(cs).map((c) => c.join(',')).join(';');
export const canon3 = (cs: V3[]) => ROTATIONS.map((m) => key3(cs.map((c) => apply(m, c)))).sort()[0];
export const mirror3 = (cs: V3[]): V3[] => cs.map(([x, y, z]) => [-x, y, z]);
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Shepard–Metzler-style object: arms of cubes along changing axes. */
export function randomPolycube(rng: RNG, arms: number, lenMin = 2, lenMax = 4): V3[] {
  const cubes: V3[] = [[0, 0, 0]]; let cur: V3 = [0, 0, 0]; let lastAxis = -1;
  const has = (p: V3) => cubes.some((c) => c[0] === p[0] && c[1] === p[1] && c[2] === p[2]);
  for (let a = 0; a < arms; a++) {
    const axis = rng.pick([0, 1, 2].filter((x) => x !== lastAxis)); lastAxis = axis;
    const dir = rng.sign(); const len = rng.int(lenMin, lenMax);
    for (let i = 0; i < len; i++) { const n = cur.slice() as V3; n[axis] += dir; if (has(n)) return randomPolycube(rng.child('r'), arms, lenMin, lenMax); cubes.push(n); cur = n; }
  }
  return norm3(cubes);
}

// isometric projection, viewer direction (1,-1,1): visible faces +x (right), -y (left), +z (top)
const RIGHT: V3 = [1 / Math.SQRT2, 1 / Math.SQRT2, 0];
const UP: V3 = [-1 / Math.sqrt(6), 1 / Math.sqrt(6), 2 / Math.sqrt(6)];
const VIEW: V3 = [1, -1, 1];
export const proj = (p: V3, s: number) => [dot(p, RIGHT) * s, -dot(p, UP) * s] as [number, number];

export function isoCubes(cubes: V3[], opts: { s?: number; cls?: string; labels?: Map<string, string> } = {}) {
  const s = opts.s ?? 16;
  const sorted = cubes.slice().sort((a, b) => dot(a, VIEW) - dot(b, VIEW));
  const polys: string[] = [];
  const pts: [number, number][] = [];
  const face = (corners: V3[], cls: string) => {
    const P = corners.map((c) => proj(c, s)); pts.push(...P);
    polys.push(`<polygon points="${P.map((p) => p.map((x) => x.toFixed(1)).join(',')).join(' ')}" class="${cls}"/>`);
  };
  for (const [x, y, z] of sorted) {
    face([[x, y, z + 1], [x + 1, y, z + 1], [x + 1, y + 1, z + 1], [x, y + 1, z + 1]], 'ft');
    face([[x, y, z], [x + 1, y, z], [x + 1, y, z + 1], [x, y, z + 1]], 'fl');
    face([[x + 1, y, z], [x + 1, y + 1, z], [x + 1, y + 1, z + 1], [x + 1, y, z + 1]], 'fr');
  }
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs) - 4, minY = Math.min(...ys) - 4, W = Math.max(...xs) - minX + 4, H = Math.max(...ys) - minY + 4;
  const D = Math.max(W, H);
  return `<svg class="fig iso ${opts.cls || 'opt'}" viewBox="${(minX - (D - W) / 2).toFixed(1)} ${(minY - (D - H) / 2).toFixed(1)} ${D.toFixed(1)} ${D.toFixed(1)}" aria-hidden="true">${polys.join('')}</svg>`;
}
