/** Classic logic puzzles with uniqueness-verified generators: Sudoku, nonograms, Kakuro, cage arithmetic, lights-out. */
import type { RNG } from '../../core/rng';
import type { CustomItem } from '../../core/types';
import { assert, retry, range, permutations } from '../../core/util';

/* ───────── Sudoku (n = 6 with 2×3 boxes, or 9 with 3×3 boxes) ───────── */
export function sudokuSolve(grid: number[], n: number, br: number, bc: number, limit = 2): { count: number; sol: number[] | null } {
  const g = grid.slice(); let count = 0; let sol: number[] | null = null;
  const full = (1 << (n + 1)) - 2;
  const rows = Array(n).fill(0), cols = Array(n).fill(0), boxes = Array(n).fill(0);
  const bi = (r: number, c: number) => Math.floor(r / br) * (n / bc) + Math.floor(c / bc);
  for (let i = 0; i < n * n; i++) if (g[i]) { const r = Math.floor(i / n), c = i % n, b = 1 << g[i]; if (rows[r] & b || cols[c] & b || boxes[bi(r, c)] & b) return { count: 0, sol: null }; rows[r] |= b; cols[c] |= b; boxes[bi(r, c)] |= b; }
  const rec = (): void => {
    if (count >= limit) return;
    let best = -1, bestMask = 0, bestCnt = 99;
    for (let i = 0; i < n * n; i++) if (!g[i]) {
      const r = Math.floor(i / n), c = i % n; const m = full & ~(rows[r] | cols[c] | boxes[bi(r, c)]);
      let k = 0; for (let x = m; x; x &= x - 1) k++;
      if (k < bestCnt) { best = i; bestMask = m; bestCnt = k; if (k <= 1) break; }
    }
    if (best < 0) { count++; if (!sol) sol = g.slice(); return; }
    if (!bestCnt) return;
    const r = Math.floor(best / n), c = best % n, b0 = bi(r, c);
    for (let v = 1; v <= n; v++) if (bestMask & (1 << v)) {
      const b = 1 << v; g[best] = v; rows[r] |= b; cols[c] |= b; boxes[b0] |= b;
      rec();
      g[best] = 0; rows[r] &= ~b; cols[c] &= ~b; boxes[b0] &= ~b;
      if (count >= limit) return;
    }
  };
  rec();
  return { count, sol };
}
export function genSudoku(rng: RNG, level: number): CustomItem {
  return retry(rng, (r) => {
    const n = level < 12 ? 6 : 9; const br = n === 6 ? 2 : 3, bc = 3;
    // random full solution: solve empty grid with randomised value order via shuffled seeding
    const seed = Array(n * n).fill(0);
    const first = r.shuffle(range(n, 1)); for (let c = 0; c < n; c++) seed[c] = first[c];
    const { sol } = sudokuSolveRandom(seed, n, br, bc, r);
    assert(sol, 'no solution');
    const target = n === 6 ? Math.max(12, 22 - Math.floor(level / 2)) : Math.max(24, 44 - Math.floor((level - 12) / 3));
    const puzzle = sol!.slice();
    for (const i of r.shuffle(range(n * n))) {
      if (puzzle.filter((x) => x).length <= target) break;
      const v = puzzle[i]; puzzle[i] = 0;
      if (sudokuSolve(puzzle, n, br, bc).count !== 1) puzzle[i] = v;
    }
    return { kind: 'custom', view: 'sudoku', key: 'sd:' + puzzle.join(''), family: `sudoku-${n}`, level, prompt: `Fill the grid so every row, column and box contains 1–${n} exactly once.`, data: { n, br, bc, puzzle, solution: sol }, estSeconds: n === 6 ? 180 : 420 + (44 - target) * 15, timeLimit: 3600,
      explain: { steps: ['Scan for cells with only one candidate (naked singles) and digits with only one possible place in a unit (hidden singles).', 'Pencil-mark candidates when progress stalls; look for pairs that lock two cells.'], principle: 'Sudoku is constraint propagation with no arithmetic; it trains systematic elimination. Benefits are mainly task-specific.' } };
  });
}
function sudokuSolveRandom(grid: number[], n: number, br: number, bc: number, r: RNG): { sol: number[] | null } {
  const g = grid.slice();
  const ok = (i: number, v: number) => { const R = Math.floor(i / n), C = i % n; for (let k = 0; k < n; k++) { if (g[R * n + k] === v || g[k * n + C] === v) return false; } const r0 = Math.floor(R / br) * br, c0 = Math.floor(C / bc) * bc; for (let a = 0; a < br; a++) for (let b = 0; b < bc; b++) if (g[(r0 + a) * n + c0 + b] === v) return false; return true; };
  const rec = (i: number): boolean => { if (i === n * n) return true; if (g[i]) return rec(i + 1); for (const v of r.shuffle(range(n, 1))) if (ok(i, v)) { g[i] = v; if (rec(i + 1)) return true; g[i] = 0; } return false; };
  return { sol: rec(0) ? g : null };
}

/* ───────── Nonograms (line-solvable ⇒ unique) ───────── */
const clue = (line: number[]) => { const out: number[] = []; let k = 0; for (const v of line) { if (v) k++; else if (k) { out.push(k); k = 0; } } if (k) out.push(k); return out.length ? out : [0]; };
function linePlacements(len: number, cl: number[]): number[][] {
  if (cl.length === 1 && cl[0] === 0) return [Array(len).fill(0)];
  const out: number[][] = [];
  const rec = (pos: number, k: number, cur: number[]) => {
    if (k === cl.length) { out.push([...cur, ...Array(len - cur.length).fill(0)]); return; }
    const rest = cl.slice(k + 1).reduce((a, b) => a + b + 1, 0);
    for (let s = pos; s + cl[k] + rest <= len; s++) {
      const next = [...cur, ...Array(s - cur.length).fill(0), ...Array(cl[k]).fill(1)];
      if (k < cl.length - 1) next.push(0);
      rec(next.length, k + 1, next);
    }
  };
  rec(0, 0, []);
  return out.filter((p) => p.length === len);
}
export function nonoLineSolve(R: number[][], C: number[][], h: number, w: number): number[][] | null {
  const g = range(h).map(() => Array(w).fill(-1));
  const rowP = R.map((c) => linePlacements(w, c)), colP = C.map((c) => linePlacements(h, c));
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < h; i++) {
      rowP[i] = rowP[i].filter((p) => p.every((v, j) => g[i][j] < 0 || g[i][j] === v));
      if (!rowP[i].length) return null;
      for (let j = 0; j < w; j++) if (g[i][j] < 0) { const v = rowP[i][0][j]; if (rowP[i].every((p) => p[j] === v)) { g[i][j] = v; changed = true; } }
    }
    for (let j = 0; j < w; j++) {
      colP[j] = colP[j].filter((p) => p.every((v, i) => g[i][j] < 0 || g[i][j] === v));
      if (!colP[j].length) return null;
      for (let i = 0; i < h; i++) if (g[i][j] < 0) { const v = colP[j][0][i]; if (colP[j].every((p) => p[i] === v)) { g[i][j] = v; changed = true; } }
    }
  }
  return g.every((row) => row.every((v) => v >= 0)) ? g : null;
}
export function genNonogram(rng: RNG, level: number): CustomItem {
  return retry(rng, (r) => {
    const n = level < 10 ? 5 : level < 30 ? 7 : level < 60 ? 10 : 12;
    const dens = 0.55 + r.float(-0.05, 0.1);
    const g = range(n).map(() => range(n).map(() => (r.bool(dens) ? 1 : 0)));
    const R = g.map(clue), C = range(n).map((j) => clue(g.map((row) => row[j])));
    const solved = nonoLineSolve(R, C, n, n);
    assert(solved && solved.every((row, i) => row.every((v, j) => v === g[i][j])), 'not line-solvable');
    return { kind: 'custom', view: 'nonogram', key: 'nn:' + g.flat().join(''), family: 'nonogram-' + n, level, prompt: 'Fill cells so each row and column matches its clue (lengths of consecutive filled runs, in order).', data: { n, rows: R, cols: C, solution: g }, estSeconds: n * n * 3, timeLimit: 3600,
      explain: { steps: ['Start with lines whose clues nearly fill them: overlapping placements force cells.', 'Mark cells that cannot be filled (✕) — empties are as informative as fills.'], principle: 'Nonograms train systematic case analysis on interacting constraints. Every generated puzzle is solvable by pure line logic, so it has a unique solution and never requires guessing.' } };
  });
}

/* ───────── Kakuro (with givens added until unique) ───────── */
const comboMask = (() => {
  // comboMask[len][sum] = union of digits used in any set of `len` distinct digits 1–9 summing to `sum`
  const m: number[][] = range(10).map(() => Array(46).fill(0));
  for (let set = 1; set < 1 << 9; set++) { let len = 0, sum = 0; for (let d = 0; d < 9; d++) if (set & (1 << d)) { len++; sum += d + 1; } m[len][sum] |= set << 1; }
  return m;
})();
export function genKakuro(rng: RNG, level: number): CustomItem {
  return retry(rng, (r) => {
    const H = level < 20 ? 4 : level < 50 ? 5 : 6, W = H;
    const white = range(H).map(() => range(W).map(() => !r.bool(0.18)));
    // prune orphans until stable: every white cell needs horizontal and vertical neighbours
    for (let it = 0; it < 10; it++) {
      let ch = false;
      for (let i = 0; i < H; i++) for (let j = 0; j < W; j++) if (white[i][j]) {
        const hN = (j > 0 && white[i][j - 1]) || (j < W - 1 && white[i][j + 1]); const vN = (i > 0 && white[i - 1][j]) || (i < H - 1 && white[i + 1][j]);
        if (!hN || !vN) { white[i][j] = false; ch = true; }
      }
      if (!ch) break;
    }
    const runs: { cells: [number, number][]; dir: 'h' | 'v' }[] = [];
    for (let i = 0; i < H; i++) { let cur: [number, number][] = []; for (let j = 0; j <= W; j++) { if (j < W && white[i][j]) cur.push([i, j]); else { if (cur.length >= 2) runs.push({ cells: cur, dir: 'h' }); cur = []; } } }
    for (let j = 0; j < W; j++) { let cur: [number, number][] = []; for (let i = 0; i <= H; i++) { if (i < H && white[i][j]) cur.push([i, j]); else { if (cur.length >= 2) runs.push({ cells: cur, dir: 'v' }); cur = []; } } }
    const cells: [number, number][] = []; for (let i = 0; i < H; i++) for (let j = 0; j < W; j++) if (white[i][j]) cells.push([i, j]);
    assert(cells.length >= 6, 'tiny');
    const idx = new Map(cells.map((c, k) => [c[0] * W + c[1], k]));
    const cellRuns = cells.map(([i, j]) => runs.map((rn, ri) => (rn.cells.some(([a, b]) => a === i && b === j) ? ri : -1)).filter((x) => x >= 0));
    assert(cellRuns.every((x) => x.length === 2), 'orphan');
    const runCells = runs.map((rn) => rn.cells.map(([a, b]) => idx.get(a * W + b)!));
    // fill digits
    const val = Array(cells.length).fill(0);
    const fill = (k: number): boolean => { if (k === cells.length) return true; for (const v of r.shuffle(range(9, 1))) { if (cellRuns[k].every((ri) => runCells[ri].every((c) => val[c] !== v))) { val[k] = v; if (fill(k + 1)) return true; val[k] = 0; } } return false; };
    assert(fill(0), 'fill');
    const sums = runCells.map((cs) => cs.reduce((s, c) => s + val[c], 0));
    const givens = new Map<number, number>();
    const count = (limit = 2) => {
      const cur = Array(cells.length).fill(0); for (const [k, v] of givens) cur[k] = v;
      const sols: number[][] = [];
      const cand = (k: number) => {
        let m = 0x3fe;
        for (const ri of cellRuns[k]) {
          const cs = runCells[ri]; let used = 0, s = 0, empty = 0;
          for (const c of cs) { if (cur[c]) { used |= 1 << cur[c]; s += cur[c]; } else empty++; }
          const left = sums[ri] - s;
          if (empty === 1) { m &= left >= 1 && left <= 9 ? 1 << left : 0; } else { m &= left > 0 && left < 46 ? comboMask[empty][left] : 0; }
          m &= ~used;
        }
        return m;
      };
      const rec = () => {
        if (sols.length >= limit) return;
        let best = -1, bm = 0, bc = 99;
        for (let k = 0; k < cells.length; k++) if (!cur[k]) { const m = cand(k); let c = 0; for (let x = m; x; x &= x - 1) c++; if (c < bc) { bc = c; best = k; bm = m; if (c === 0) return; } }
        if (best < 0) { sols.push(cur.slice()); return; }
        for (let v = 1; v <= 9; v++) if (bm & (1 << v)) { cur[best] = v; rec(); cur[best] = 0; if (sols.length >= limit) return; }
      };
      rec();
      let diff = -1; if (sols.length > 1) diff = sols[0].findIndex((v, k) => v !== sols[1][k]);
      return { c: sols.length, diff };
    };
    for (let t = 0; t < 14; t++) { const { c, diff } = count(); if (c === 1) break; assert(diff >= 0, 'no diff'); givens.set(diff, val[diff]); }
    assert(count().c === 1, 'not unique');
    assert(givens.size <= Math.ceil(cells.length / 4), 'too many givens');
    return { kind: 'custom', view: 'kakuro', key: 'kk:' + val.join('') + white.flat().map(Number).join(''), family: 'kakuro-' + H, level, prompt: 'Fill each white cell with 1–9 so each run adds up to its clue, with no digit repeated within a run.',
      data: { H, W, white, runs: runs.map((rn, i) => ({ cells: rn.cells, dir: rn.dir, sum: sums[i] })), givens: [...givens.entries()].map(([k, v]) => [cells[k][0] + ',' + cells[k][1], v]), solution: cells.map((c, k) => [c[0] + ',' + c[1], val[k]]) }, estSeconds: cells.length * 20, timeLimit: 3600,
      explain: { steps: ['Use unique sums: a 2-cell run summing to 3 must be {1,2}; to 17 must be {8,9}.', 'Intersect the possible digit sets of crossing runs.'], principle: 'Kakuro combines arithmetic partitions with logical elimination.' } };
  }, 120);
}

/* ───────── Cage arithmetic (Latin square with arithmetic cages) ───────── */
export function genCages(rng: RNG, level: number): CustomItem {
  return retry(rng, (r) => {
    const n = level < 15 ? 4 : level < 45 ? 5 : 6;
    // Latin square by shuffling a cyclic square
    const base = range(n).map((i) => range(n).map((j) => ((i + j) % n) + 1));
    const rp = r.shuffle(range(n)), cp = r.shuffle(range(n)), sp = r.shuffle(range(n, 1));
    const sol = rp.map((i) => cp.map((j) => sp[base[i][j] - 1]));
    // cages by random merging
    const owner = range(n * n).map((i) => i);
    const find = (x: number): number => (owner[x] === x ? x : (owner[x] = find(owner[x])));
    const size = (root: number) => range(n * n).filter((i) => find(i) === root).length;
    for (const i of r.shuffle(range(n * n))) {
      const nb = [i - n, i + n, i % n ? i - 1 : -1, (i + 1) % n ? i + 1 : -1].filter((x) => x >= 0 && x < n * n);
      const j = r.pick(nb); const a = find(i), b = find(j);
      if (a !== b && size(a) + size(b) <= (level < 30 ? 3 : 4) && r.bool(0.7)) owner[a] = b;
    }
    const cages = new Map<number, number[]>(); for (let i = 0; i < n * n; i++) { const k = find(i); cages.set(k, [...(cages.get(k) || []), i]); }
    const cageList = [...cages.values()].map((cells) => {
      const vals = cells.map((i) => sol[Math.floor(i / n)][i % n]);
      let op = '+', target = vals.reduce((a, b) => a + b, 0);
      if (cells.length === 1) op = '';
      else if (cells.length === 2 && r.bool(0.4)) { const [x, y] = vals; if (Math.max(x, y) % Math.min(x, y) === 0 && r.bool()) { op = '÷'; target = Math.max(x, y) / Math.min(x, y); } else { op = '−'; target = Math.abs(x - y); } }
      else if (r.bool(0.35) && level > 10) { op = '×'; target = vals.reduce((a, b) => a * b, 1); }
      return { cells, op, target };
    });
    // solver (returns up to two solutions); repair non-uniqueness by splitting off a differing cell as a single-cell cage
    type Cage = (typeof cageList)[0];
    const val = (i: number) => sol[Math.floor(i / n)][i % n];
    const retarget = (c: Cage) => { const vs = c.cells.map(val); if (c.cells.length === 1) { c.op = ''; c.target = vs[0]; } else if (c.op === '+' || (c.cells.length > 2 && (c.op === '−' || c.op === '÷'))) { c.op = '+'; c.target = vs.reduce((x, y) => x + y, 0); } else if (c.op === '×') c.target = vs.reduce((x, y) => x * y, 1); else if (c.op === '−') c.target = Math.abs(vs[0] - vs[1]); else if (c.op === '÷') { if (Math.max(...vs) % Math.min(...vs)) { c.op = '+'; c.target = vs[0] + vs[1]; } else c.target = Math.max(...vs) / Math.min(...vs); } };
    const solve = () => {
      const grid = Array(n * n).fill(0); const sols: number[][] = [];
      const cageOf = new Map<number, Cage>(); cageList.forEach((c) => c.cells.forEach((i) => cageOf.set(i, c)));
      const cageOk = (c: Cage) => {
        const vs = c.cells.map((i) => grid[i]); if (vs.some((v) => !v)) { if (c.op === '+') return vs.reduce((x, y) => x + y, 0) < c.target + 1; if (c.op === '×') return c.target % vs.filter(Boolean).reduce((x, y) => x * y, 1) === 0; return true; }
        if (c.op === '') return vs[0] === c.target; if (c.op === '+') return vs.reduce((x, y) => x + y, 0) === c.target; if (c.op === '×') return vs.reduce((x, y) => x * y, 1) === c.target;
        if (c.op === '−') return Math.abs(vs[0] - vs[1]) === c.target; return Math.max(vs[0], vs[1]) / Math.min(vs[0], vs[1]) === c.target;
      };
      const rec = (k: number) => {
        if (sols.length > 1) return; if (k === n * n) { sols.push(grid.slice()); return; }
        const R = Math.floor(k / n), C = k % n;
        for (let v = 1; v <= n; v++) {
          let ok = true; for (let t = 0; t < n; t++) if (grid[R * n + t] === v || grid[t * n + C] === v) { ok = false; break; }
          if (!ok) continue; grid[k] = v; if (cageOk(cageOf.get(k)!)) rec(k + 1); grid[k] = 0; if (sols.length > 1) return;
        }
      };
      rec(0); return sols;
    };
    for (let t = 0; t < 5; t++) {
      const sols = solve(); if (sols.length === 1) break;
      assert(sols.length > 1, 'no solution');
      const d = sols[0].findIndex((v, i) => v !== sols[1][i]);
      const cg = cageList.find((c) => c.cells.includes(d))!;
      if (cg.cells.length === 1) break;
      cg.cells = cg.cells.filter((i) => i !== d);
      { const seen = new Set([cg.cells[0]]); const st = [cg.cells[0]]; while (st.length) { const x = st.pop()!; for (const y of cg.cells) if (!seen.has(y) && ((Math.abs(x - y) === n) || (Math.abs(x - y) === 1 && Math.floor(x / n) === Math.floor(y / n)))) { seen.add(y); st.push(y); } } assert(seen.size === cg.cells.length, 'split cage disconnected'); }
      retarget(cg);
      cageList.push({ cells: [d], op: '', target: val(d) });
    }
    assert(solve().length === 1, 'not unique');
    assert(cageList.filter((c) => c.op === '').length <= Math.ceil(n / 2), 'too many singletons');
    return { kind: 'custom', view: 'cages', key: 'cg:' + sol.flat().join('') + cageList.map((c) => c.op + c.target).join(), family: 'cages-' + n, level, prompt: `Fill the grid with 1–${n} (no repeats in any row or column) so each outlined cage produces its target with the given operation.`, data: { n, cages: cageList, solution: sol.flat() }, estSeconds: n * n * 12, timeLimit: 3600,
      explain: { steps: ['Start with single-cell cages and cages with very few possible combinations.', 'Combine cage arithmetic with the row/column uniqueness rule.'], principle: 'Combining arithmetic reasoning with logical elimination exercises both number sense and constraint reasoning.' } };
  }, 150);
}

/* ───────── Lights-out toggle puzzle ───────── */
export function genLights(rng: RNG, level: number): CustomItem {
  return retry(rng, (r) => {
    const n = level < 20 ? 3 : level < 50 ? 4 : 5;
    const presses = r.sample(range(n * n), Math.min(n * n - 1, 2 + Math.floor(level / 8)));
    const board = Array(n * n).fill(0);
    const press = (b: number[], i: number) => { const R = Math.floor(i / n), C = i % n; for (const [a, c] of [[R, C], [R - 1, C], [R + 1, C], [R, C - 1], [R, C + 1]]) if (a >= 0 && c >= 0 && a < n && c < n) b[a * n + c] ^= 1; };
    presses.forEach((i) => press(board, i));
    assert(board.some((x) => x), 'empty');
    // optimal number of presses (brute force for n ≤ 4; for 5 use first-row chasing)
    let best = Infinity;
    if (n <= 4) { for (let m = 0; m < 1 << (n * n); m++) { const b = board.slice(); let k = 0; for (let i = 0; i < n * n; i++) if (m & (1 << i)) { press(b, i); k++; } if (k < best && b.every((x) => !x)) best = k; } }
    else { for (let m = 0; m < 1 << n; m++) { const b = board.slice(); let k = 0; for (let j = 0; j < n; j++) if (m & (1 << j)) { press(b, j); k++; } for (let i = 1; i < n; i++) for (let j = 0; j < n; j++) if (b[(i - 1) * n + j]) { press(b, i * n + j); k++; } if (b.every((x) => !x)) best = Math.min(best, k); } }
    assert(Number.isFinite(best), 'unsolvable');
    return { kind: 'custom', view: 'lights', key: 'lo:' + board.join(''), family: 'lights-' + n, level, prompt: 'Turn all the lights off. Pressing a cell toggles it and its four neighbours.', data: { n, board, optimal: best }, estSeconds: 30 + best * 10,
      explain: { steps: [`The minimum is ${best} presses.`, 'Order doesn’t matter, and pressing a cell twice cancels out — so each cell is either pressed once or not at all.', '“Light chasing”: clear each row by pressing the cells directly below lit cells, then fix the last row by choosing first-row presses.'], principle: 'Recognising invariants (order-independence, self-cancellation) turns trial-and-error into systematic search.' } };
  });
}

export { permutations };
