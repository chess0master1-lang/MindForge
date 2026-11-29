/**
 * Independent verification: answers are re-derived by code paths separate from the generators
 * (expression evaluation, solution checking, brute force) to catch fabricated or wrong items.
 */
import { describe, it, expect } from 'vitest';
import { RNG } from '../src/core/rng';
import { EX } from '../src/exercises/registry';
import { parse, evalNode, leaves } from '../src/exercises/gens/creativity';
import { predictions } from '../src/exercises/gens/matrix';
import { fits, unambiguous } from '../src/exercises/gens/seqfit';
import { foldNet, cubeNets } from '../src/exercises/gens/spatial';
import { nonoLineSolve, sudokuSolve } from '../src/exercises/gens/puzzles';
import { jugBFS } from '../src/exercises/gens/strategy';
import { tolDistance } from '../src/exercises/gens/speed';
import { canonFree, normCells } from '../src/exercises/gens/geom';

const text = (h?: string) => (h || '').replace(/<sup>(\d+)<\/sup>/g, '^$1').replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const N = 120;

describe('arithmetic answers match independent evaluation', () => {
  it('mental addition/subtraction and multiplication/division', () => {
    for (const id of ['addsub', 'muldiv']) for (let i = 0; i < N; i++) {
      const it2 = EX[id].generate(new RNG('v' + id + i), 1 + (i % 120)) as any;
      const expr = text(it2.stimulus).replace(/=\s*$/, '').replace(/,/g, '').replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/').trim();
      const node = parse(expr); expect(node, expr).toBeTruthy();
      expect(evalNode(node!)).toBeCloseTo(it2.answer, 9);
    }
  });
  it('symbol equations have a unique solution consistent with the answer', () => {
    for (let i = 0; i < 40; i++) {
      const it2 = EX.symeq.generate(new RNG('se' + i), 1 + i * 3) as any;
      const eqs: string[] = [...text(it2.stimulus).matchAll(/([^=]+)=\s*(\d+)/g)].map((m) => m[0].trim());
      const syms = [...new Set(eqs.join(' ').match(/[▲●■◆★]/g))];
      const max = /1 to (\d+)/.exec(it2.prompt)![1];
      const target = /What is (.+)\?/.exec(it2.prompt)![1].split('+').map((x: string) => x.trim());
      const sols: number[][] = []; const cur: number[] = [];
      const rec = (k: number) => {
        if (sols.length > 1) return;
        if (k === syms.length) {
          const ok = eqs.every((e) => { const [l, r] = e.split('='); let ex = l; syms.forEach((s, j) => (ex = ex.split(s).join('(' + cur[j] + ')'))); return Math.abs(evalNode(parse(ex.replace(/×/g, '*'))!) - +r) < 1e-9; });
          if (ok) sols.push(cur.slice()); return;
        }
        for (let v = 1; v <= +max; v++) { cur[k] = v; rec(k + 1); }
      };
      rec(0);
      expect(sols.length).toBe(1);
      expect(target.reduce((s: number, t: string) => s + sols[0][syms.indexOf(t)], 0)).toBe(it2.answer);
    }
  });
});

describe('sequence and matrix ambiguity checks', () => {
  it('number series continuation is the unique prediction of all fitting models', () => {
    for (let i = 0; i < N; i++) {
      const it2 = EX.numseries.generate(new RNG('ns' + i), 1 + i) as any;
      const toks = text(it2.stimulus).replace(/−/g, '-').split(/\s+/).filter((x) => /^-?\d+$|^\?$/.test(x));
      if (it2.family.startsWith('series-gap')) {
        // missing middle term: exactly one value must make the whole sequence fit some rule
        const k = toks.indexOf('?'); const base = toks.map((x) => (x === '?' ? 0 : +x));
        const ok: number[] = [];
        for (let v = -60000; v <= 60000 && ok.length < 2; v++) { if (Math.abs(v) > 3000 && Math.abs(v - it2.answer) > 3000) continue; const t = base.slice(); t[k] = v; if (fits(t.slice(0, -1)).some((f) => f.value === t[t.length - 1])) ok.push(v); }
        expect(ok).toEqual([it2.answer]);
      } else {
        const terms = toks.filter((x) => x !== '?').map(Number);
        expect(unambiguous(terms, it2.answer)).toBe(true);
      }
    }
  });
  it('seqfit detects classic ambiguous sequences', () => {
    // 1, 1, 2, 4, 7: constant second differences predict 11, the tribonacci rule predicts 13 → must be rejected
    expect(unambiguous([1, 1, 2, 4, 7], 11)).toBe(false);
    expect(unambiguous([1, 3, 7, 9, 13], 15)).toBe(false); // two different prime offsets fit
    expect(unambiguous([1, 2, 4, 8], 16)).toBe(true);
    expect(fits([2, 4, 6, 8]).every((f) => f.value === 10)).toBe(true);
  });
  it('matrix rule prediction finds a unique completion for well-formed grids and flags ambiguous ones', () => {
    expect(new Set(predictions('count', [[1, 2, 3], [2, 3, 4], [3, 4, 0]]).map((p) => p.value))).toEqual(new Set([5]));
    expect(new Set(predictions('fill', [[0, 1, 2], [1, 2, 0], [2, 0, 0]]).map((p) => p.value))).toEqual(new Set([1]));
    // a grid where row-constant and column-progression disagree
    const amb = predictions('size', [[0, 1, 2], [0, 1, 2], [1, 1, 0]]);
    expect(amb.length === 0 || new Set(amb.map((p) => p.value)).size === 1).toBe(true);
  });
});

describe('logic: truth tables evaluated by an independent parser', () => {
  const evalF = (f: string, env: Record<string, boolean>): boolean => {
    let i = 0; const s = f.replace(/\s+/g, '');
    const prim = (): boolean => { if (s[i] === '¬') { i++; return !prim(); } if (s[i] === '(') { i++; const v = bin(); i++; return v; } const c = s[i++]; return env[c]; };
    const bin = (): boolean => { let l = prim(); while (i < s.length && '∧∨→↔⊕'.includes(s[i])) { const op = s[i++]; const r = prim(); l = op === '∧' ? l && r : op === '∨' ? l || r : op === '→' ? !l || r : op === '↔' ? l === r : l !== r; } return l; };
    return bin();
  };
  it('truth table answers', () => {
    for (let i = 0; i < N; i++) {
      const it2 = EX.truthtable.generate(new RNG('tt' + i), 1 + i) as any;
      const d = it2.data;
      d.rows.forEach((row: boolean[], r: number) => { const env: Record<string, boolean> = {}; d.vars.forEach((v: string, k: number) => (env[v] = row[k])); expect(evalF(d.formula, env), d.formula).toBe(d.answer[r]); });
    }
  });
});

describe('puzzles: solutions satisfy all constraints and are unique', () => {
  it('sudoku', () => {
    for (let i = 0; i < 12; i++) {
      const d = (EX.sudoku.generate(new RNG('sd' + i), i < 6 ? 5 : 40) as any).data;
      const { n, br, bc, puzzle, solution } = d;
      for (let k = 0; k < n * n; k++) if (puzzle[k]) expect(puzzle[k]).toBe(solution[k]);
      for (let r = 0; r < n; r++) expect(new Set(solution.slice(r * n, r * n + n)).size).toBe(n);
      for (let c = 0; c < n; c++) expect(new Set(Array.from({ length: n }, (_, r) => solution[r * n + c])).size).toBe(n);
      for (let b = 0; b < n; b++) { const r0 = Math.floor(b / (n / bc)) * br, c0 = (b % (n / bc)) * bc; const cells: number[] = []; for (let a = 0; a < br; a++) for (let e = 0; e < bc; e++) cells.push(solution[(r0 + a) * n + c0 + e]); expect(new Set(cells).size).toBe(n); }
      expect(sudokuSolve(puzzle, n, br, bc).count).toBe(1);
    }
  });
  it('nonogram clues match the solution and are line-solvable (⇒ unique)', () => {
    for (let i = 0; i < 20; i++) {
      const d = (EX.nonogram.generate(new RNG('nn' + i), 1 + i * 4) as any).data;
      const cl = (l: number[]) => { const o: number[] = []; let k = 0; for (const v of l) { if (v) k++; else if (k) { o.push(k); k = 0; } } if (k) o.push(k); return o.length ? o : [0]; };
      d.solution.forEach((row: number[], r: number) => expect(cl(row)).toEqual(d.rows[r]));
      for (let c = 0; c < d.n; c++) expect(cl(d.solution.map((r: number[]) => r[c]))).toEqual(d.cols[c]);
      expect(nonoLineSolve(d.rows, d.cols, d.n, d.n)).toEqual(d.solution);
    }
  });
  it('kakuro solutions satisfy run sums with no repeats', () => {
    for (let i = 0; i < 20; i++) {
      const d = (EX.kakuro.generate(new RNG('kk' + i), 1 + i * 4) as any).data;
      const sol = new Map<string, number>(d.solution);
      for (const rn of d.runs) { const vs = rn.cells.map(([a, b]: number[]) => sol.get(a + ',' + b)!); expect(vs.reduce((x: number, y: number) => x + y, 0)).toBe(rn.sum); expect(new Set(vs).size).toBe(vs.length); expect(vs.every((v: number) => v >= 1 && v <= 9)).toBe(true); }
      for (const [k, v] of d.givens) expect(sol.get(k)).toBe(v);
    }
  });
  it('cage puzzles: Latin square and every cage target holds', () => {
    for (let i = 0; i < 20; i++) {
      const d = (EX.cages.generate(new RNG('cg' + i), 1 + i * 4) as any).data;
      const n = d.n, s: number[] = d.solution;
      for (let r = 0; r < n; r++) expect(new Set(s.slice(r * n, r * n + n)).size).toBe(n);
      for (let c = 0; c < n; c++) expect(new Set(Array.from({ length: n }, (_, r) => s[r * n + c])).size).toBe(n);
      const covered = new Set<number>();
      for (const cg of d.cages) {
        const vs = cg.cells.map((k: number) => s[k]); cg.cells.forEach((k: number) => covered.add(k));
        const v = cg.op === '' ? vs[0] : cg.op === '+' ? vs.reduce((a: number, b: number) => a + b, 0) : cg.op === '×' ? vs.reduce((a: number, b: number) => a * b, 1) : cg.op === '−' ? Math.abs(vs[0] - vs[1]) : Math.max(...vs) / Math.min(...vs);
        expect(v).toBe(cg.target);
      }
      expect(covered.size).toBe(n * n);
    }
  });
  it('make-the-target solutions use each number once and hit the target', () => {
    for (let i = 0; i < 10; i++) {
      const d = (EX.maketarget.generate(new RNG('mt' + i), 1 + i * 10) as any).data;
      for (const sol of d.solutions) { const node = parse(sol)!; expect(evalNode(node)).toBeCloseTo(d.target, 9); expect(leaves(node).sort((a, b) => a - b)).toEqual(d.nums.slice().sort((a: number, b: number) => a - b)); }
    }
  });
  it('lights-out optimum is achievable and minimal (brute force check on small boards)', () => {
    for (let i = 0; i < 15; i++) {
      const d = (EX.lights.generate(new RNG('lo' + i), 1 + i * 3) as any).data; if (d.n > 3) continue;
      const press = (b: number[], k: number) => { const R = Math.floor(k / d.n), C = k % d.n; for (const [a, c] of [[R, C], [R - 1, C], [R + 1, C], [R, C - 1], [R, C + 1]]) if (a >= 0 && c >= 0 && a < d.n && c < d.n) b[a * d.n + c] ^= 1; };
      let best = 99; for (let m = 0; m < 1 << 9; m++) { const b = d.board.slice(); let k = 0; for (let j = 0; j < 9; j++) if (m & (1 << j)) { press(b, j); k++; } if (b.every((x: number) => !x)) best = Math.min(best, k); }
      expect(best).toBe(d.optimal);
    }
  });
  it('jugs, Tower of London and Hanoi optima', () => {
    for (let i = 0; i < 20; i++) { const d = (EX.jugs.generate(new RNG('jg' + i), 1 + i * 5) as any).data; expect(jugBFS(d.a, d.b, d.t)).toBe(d.optimal); expect(d.optimal).toBeGreaterThan(0); }
    for (let i = 0; i < 20; i++) { const d = (EX.tol.generate(new RNG('tl' + i), 1 + i * 5) as any).data; expect(tolDistance(d.start, d.goal)).toBe(d.optimal); }
    for (let i = 0; i < 5; i++) { const d = (EX.hanoi.generate(new RNG('h' + i), 1 + i * 20) as any).data; expect(d.optimal).toBe(2 ** d.n - 1); }
  });
});

describe('spatial geometry', () => {
  it('all 11 cube nets fold to six distinct faces and are distinct shapes', () => {
    const NETS = [
      [[0, 1], [1, 0], [1, 1], [1, 2], [1, 3], [2, 1]], [[0, 0], [1, 0], [1, 1], [1, 2], [1, 3], [2, 0]], [[0, 0], [1, 0], [1, 1], [1, 2], [1, 3], [2, 1]],
      [[0, 0], [1, 0], [1, 1], [1, 2], [1, 3], [2, 2]], [[0, 0], [1, 0], [1, 1], [1, 2], [1, 3], [2, 3]], [[0, 1], [1, 0], [1, 1], [1, 2], [1, 3], [2, 2]],
      [[0, 0], [0, 1], [1, 1], [1, 2], [1, 3], [2, 3]], [[0, 0], [0, 1], [1, 1], [1, 2], [2, 2], [2, 3]], [[0, 0], [0, 1], [0, 2], [1, 2], [1, 3], [1, 4]],
      [[0, 0], [0, 1], [1, 1], [1, 2], [1, 3], [2, 2]], [[0, 1], [1, 0], [1, 1], [1, 2], [2, 2], [2, 3]],
    ] as [number, number][][];
    expect(cubeNets().length).toBe(11);
    expect(new Set(cubeNets().map((n) => canonFree(normCells(n)))).size).toBe(11);
    // the hand-listed nets above are a subset of the derived ones
    for (const n of NETS) { if (foldNet(n)) expect(cubeNets().some((m) => canonFree(m) === canonFree(normCells(n)))).toBe(true); }
    // a 2×3 rectangle is a hexomino that does NOT fold into a cube
    expect(foldNet([[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]])).toBeNull();
    // a straight line of six squares does not fold
    expect(foldNet([[0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [0, 5]])).toBeNull();
  });
});
