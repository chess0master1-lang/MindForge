import { useEffect, useRef, useState } from 'preact/hooks';
import type { CustomItem } from '../../core/types';
import type { ViewProps } from './standard';
import { haptic, tone } from '../fx';
import { tolMoves } from '../../exercises/gens/speed';
import { parse, evalNode, leaves, canon } from '../../exercises/gens/creativity';

type P = ViewProps<CustomItem>;

/* ───────── shared number-entry board (Sudoku, cage arithmetic) ───────── */
function NumberBoard({ n, givens, solution, boxR, boxC, cageTags, cageBorders, onSolved, answered, onGiveUp }: { n: number; givens: number[]; solution: number[]; boxR?: number; boxC?: number; cageTags?: Record<number, string>; cageBorders?: (i: number) => { r: boolean; b: boolean }; onSolved: (errors: number) => void; answered: boolean; onGiveUp: () => void }) {
  const [vals, setVals] = useState<number[]>(givens.slice()); const [notes, setNotes] = useState<Record<number, number[]>>({}); const [sel, setSel] = useState<number>(givens.findIndex((x) => !x)); const [noteMode, setNoteMode] = useState(false); const [errors, setErrors] = useState(0); const [check, setCheck] = useState(false);
  const hist = useRef<{ vals: number[]; notes: Record<number, number[]> }[]>([]);
  const put = (v: number) => {
    if (answered || sel < 0 || givens[sel]) return;
    hist.current.push({ vals: vals.slice(), notes: { ...notes } });
    if (noteMode && v) { const cur = notes[sel] || []; setNotes({ ...notes, [sel]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v].sort() }); return; }
    const nv = vals.slice(); nv[sel] = v; setVals(nv); haptic('light');
    if (v && v !== solution[sel]) setErrors((e) => e + 1);
    if (nv.every((x, i) => x === solution[i])) { tone('done'); onSolved(errors + (v && v !== solution[sel] ? 1 : 0)); }
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const d = parseInt(e.key, 10); if (d >= 1 && d <= n) { e.preventDefault(); put(d); return; }
      if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') { put(0); return; }
      const mv: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -n, ArrowDown: n };
      if (mv[e.key] !== undefined) { e.preventDefault(); setSel((s) => Math.max(0, Math.min(n * n - 1, s + mv[e.key]))); }
      if (e.key.toLowerCase() === 'n') setNoteMode((x) => !x);
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  });
  const r = Math.floor(sel / n), c = sel % n;
  return (
    <div>
      <div class={'board' + (cageTags ? ' cages' : '')} style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}>
        {vals.map((v, i) => {
          const ri = Math.floor(i / n), ci = i % n;
          const peer = sel >= 0 && (ri === r || ci === c || (boxR && Math.floor(ri / boxR) === Math.floor(r / boxR) && Math.floor(ci / boxC!) === Math.floor(c / boxC!)));
          const br = boxC ? (ci + 1) % boxC === 0 && ci < n - 1 : cageBorders?.(i).r; const bb = boxR ? (ri + 1) % boxR === 0 && ri < n - 1 : cageBorders?.(i).b;
          const err = (check || answered) && v && v !== solution[i];
          return <div class={`c ${givens[i] ? 'given' : 'user'} ${i === sel ? 'sel' : peer ? 'peer' : ''} ${br ? 'br' : ''} ${bb ? 'bb' : ''} ${err ? 'err' : ''}`} onClick={() => setSel(i)} role="button" aria-label={`Row ${ri + 1} column ${ci + 1}${v ? ' value ' + v : ''}`}>
            {cageTags?.[i] && <span class="tag">{cageTags[i]}</span>}
            {answered && !v ? <span style={{ color: 'var(--ink-3)' }}>{solution[i]}</span> : v || ''}
            {!v && notes[i]?.length ? <span class="notes">{Array.from({ length: Math.min(9, n) }, (_, k2) => <span>{notes[i].includes(k2 + 1) ? k2 + 1 : ''}</span>)}</span> : null}
          </div>;
        })}
      </div>
      {!answered && <>
        <div class="keypad" style={{ marginTop: '12px', gridTemplateColumns: `repeat(${Math.min(n, 9)}, 1fr)` }}>{Array.from({ length: n }, (_, i) => <button onClick={() => put(i + 1)}>{i + 1}</button>)}</div>
        <div class="toolrow"><button class="btn sm" onClick={() => put(0)}>Erase</button><button class="btn sm" aria-pressed={noteMode} style={noteMode ? { background: 'var(--accent-soft)', color: 'var(--accent)' } : undefined} onClick={() => setNoteMode(!noteMode)}>Notes {noteMode ? 'on' : 'off'}</button><button class="btn sm" onClick={() => { const h = hist.current.pop(); if (h) { setVals(h.vals); setNotes(h.notes); } }}>Undo</button><button class="btn sm" onClick={() => setCheck(!check)}>{check ? 'Hide errors' : 'Check'}</button><button class="btn sm ghost" onClick={onGiveUp}>Reveal</button></div>
      </>}
    </div>
  );
}
export function SudokuView({ item, onAnswer, answered }: P) {
  const d = item.data as { n: number; br: number; bc: number; puzzle: number[]; solution: number[] };
  return <NumberBoard n={d.n} givens={d.puzzle} solution={d.solution} boxR={d.br} boxC={d.bc} answered={answered} onSolved={(e) => onAnswer({ correct: true, score: e === 0 ? 1 : Math.max(0.6, 1 - e * 0.08), detail: { errors: e } })} onGiveUp={() => onAnswer({ correct: false, score: 0 })} />;
}
export function CagesView({ item, onAnswer, answered }: P) {
  const d = item.data as { n: number; cages: { cells: number[]; op: string; target: number }[]; solution: number[] };
  const owner: number[] = []; d.cages.forEach((c, k) => c.cells.forEach((i) => (owner[i] = k)));
  const tags: Record<number, string> = {}; d.cages.forEach((c) => { tags[Math.min(...c.cells)] = c.target + c.op; });
  const borders = (i: number) => ({ r: i % d.n < d.n - 1 && owner[i] !== owner[i + 1], b: i + d.n < d.n * d.n && owner[i] !== owner[i + d.n] });
  return <NumberBoard n={d.n} givens={Array(d.n * d.n).fill(0)} solution={d.solution} cageTags={tags} cageBorders={borders} answered={answered} onSolved={(e) => onAnswer({ correct: true, score: e === 0 ? 1 : Math.max(0.6, 1 - e * 0.08), detail: { errors: e } })} onGiveUp={() => onAnswer({ correct: false, score: 0 })} />;
}

/* ───────── Nonogram (tap/drag to fill; mode toggle for ✕) ───────── */
export function NonogramView({ item, onAnswer, answered }: P) {
  const d = item.data as { n: number; rows: number[][]; cols: number[][]; solution: number[][] };
  const [g, setG] = useState<number[][]>(d.solution.map((r) => r.map(() => 0))); const [mode, setMode] = useState<1 | 2>(1);
  const paint = useRef<number | null>(null);
  const clue = (line: number[]) => { const o: number[] = []; let k = 0; for (const v of line) { if (v === 1) k++; else if (k) { o.push(k); k = 0; } } if (k) o.push(k); return o.length ? o : [0]; };
  const set = (r: number, c: number, v: number) => { if (answered) return; setG((old) => { if (old[r][c] === v) return old; const n = old.map((x) => x.slice()); n[r][c] = v; if (n.every((row, i) => row.every((x, j) => (x === 1) === (d.solution[i][j] === 1)))) setTimeout(() => { tone('done'); onAnswer({ correct: true, score: 1 }); }, 50); return n; }); };
  const down = (r: number, c: number) => { const v = g[r][c] === mode ? 0 : mode; paint.current = v; set(r, c, v); haptic('light'); };
  const cell = Math.max(18, Math.min(34, Math.floor((Math.min(window.innerWidth, 560) - 90) / d.n)));
  const maxR = Math.max(...d.rows.map((r) => r.length)), maxC = Math.max(...d.cols.map((c) => c.length));
  return (
    <div>
      <div class="nono" style={{ gridTemplateColumns: `${maxR * 14 + 12}px repeat(${d.n}, ${cell}px)`, gridTemplateRows: `${maxC * 13 + 8}px repeat(${d.n}, ${cell}px)` }}
        onPointerUp={() => (paint.current = null)} onPointerLeave={() => (paint.current = null)}
        onPointerMove={(e) => { if (paint.current === null) return; const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null; const rc = el?.dataset?.rc; if (rc) { const [r, c] = rc.split(',').map(Number); set(r, c, paint.current); } }}>
        <div />
        {d.cols.map((c, j) => <div class={'cl col' + (clue(g.map((r) => r[j])).join() === c.join() ? ' done' : '')}>{c.map((x) => <span>{x}</span>)}</div>)}
        {d.rows.map((rc, i) => [
          <div class={'cl r' + (clue(g[i]).join() === rc.join() ? ' done' : '')}>{rc.join(' ')}</div>,
          ...g[i].map((v, j) => <div data-rc={`${i},${j}`} class={`x ${v === 1 || (answered && d.solution[i][j]) ? 'f' : v === 2 ? 'm' : ''} ${(j + 1) % 5 === 0 && j < d.n - 1 ? 'b5r' : ''} ${(i + 1) % 5 === 0 && i < d.n - 1 ? 'b5b' : ''}`} onPointerDown={(e) => { e.preventDefault(); (e.target as HTMLElement).releasePointerCapture?.((e as PointerEvent).pointerId); down(i, j); }} />),
        ])}
      </div>
      {!answered && <div class="toolrow"><div class="seg"><button aria-pressed={mode === 1} onClick={() => setMode(1)}>Fill ■</button><button aria-pressed={mode === 2} onClick={() => setMode(2)}>Mark ✕</button></div><button class="btn sm ghost" onClick={() => onAnswer({ correct: false, score: 0 })}>Reveal</button></div>}
    </div>
  );
}

/* ───────── Kakuro ───────── */
export function KakuroView({ item, onAnswer, answered }: P) {
  const d = item.data as { H: number; W: number; white: boolean[][]; runs: { cells: [number, number][]; dir: 'h' | 'v'; sum: number }[]; givens: [string, number][]; solution: [string, number][] };
  const sol = new Map(d.solution); const giv = new Map(d.givens);
  const [vals, setVals] = useState<Map<string, number>>(new Map(d.givens)); const [sel, setSel] = useState<string | null>([...sol.keys()].find((k) => !giv.has(k)) || null); const [errs, setErrs] = useState(0);
  // clue cells: a black cell at (i, j-1) holds the across sum; (i-1, j) the down sum
  const across = new Map<string, number>(), down = new Map<string, number>();
  for (const rn of d.runs) { const [i, j] = rn.cells[0]; if (rn.dir === 'h') across.set(`${i},${j - 1}`, rn.sum); else down.set(`${i - 1},${j}`, rn.sum); }
  const put = (v: number) => { if (answered || !sel || giv.has(sel)) return; const m = new Map(vals); if (v) m.set(sel, v); else m.delete(sel); setVals(m); haptic('light'); if (v && v !== sol.get(sel)) setErrs((e) => e + 1); if ([...sol].every(([k, x]) => m.get(k) === x)) { tone('done'); onAnswer({ correct: true, score: errs === 0 ? 1 : Math.max(0.6, 1 - errs * 0.08) }); } };
  useEffect(() => { const k = (e: KeyboardEvent) => { const n = parseInt(e.key, 10); if (n >= 1 && n <= 9) put(n); if (e.key === 'Backspace') put(0); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  // render with one extra row/column for clues on the top/left edges
  const cells = [];
  for (let i = -1; i < d.H; i++) for (let j = -1; j < d.W; j++) {
    const k = `${i},${j}`;
    if (i >= 0 && j >= 0 && d.white[i][j]) { const v = vals.get(k); const err = answered && v !== sol.get(k); cells.push(<div class={`wh ${sel === k ? 'sel' : ''} ${giv.has(k) ? 'given' : 'user'} ${err ? 'err' : ''}`} onClick={() => setSel(k)} role="button" aria-label={`Cell ${i + 1},${j + 1}`}>{answered ? sol.get(k) : v || ''}</div>); }
    else { const a = across.get(k), dn = down.get(k); cells.push(<div class="blk">{(a || dn) && <svg viewBox="0 0 10 10" preserveAspectRatio="none"><line x1="0" y1="0" x2="10" y2="10" stroke="currentColor" stroke-opacity=".35" stroke-width=".3" /></svg>}{a ? <span class="a">{a}</span> : null}{dn ? <span class="d">{dn}</span> : null}</div>); }
  }
  return (
    <div>
      <div class="kak" style={{ gridTemplateColumns: `repeat(${d.W + 1}, 1fr)` }}>{cells}</div>
      <p class="note" style={{ textAlign: 'center' }}>Numbers above a diagonal give the across sum (to the right); below, the down sum.</p>
      {!answered && <><div class="keypad" style={{ marginTop: '10px', gridTemplateColumns: 'repeat(9, 1fr)' }}>{Array.from({ length: 9 }, (_, i) => <button onClick={() => put(i + 1)}>{i + 1}</button>)}</div><div class="toolrow"><button class="btn sm" onClick={() => put(0)}>Erase</button><button class="btn sm ghost" onClick={() => onAnswer({ correct: false, score: 0 })}>Reveal</button></div></>}
    </div>
  );
}

/* ───────── Lights out ───────── */
export function LightsView({ item, onAnswer, answered }: P) {
  const d = item.data as { n: number; board: number[]; optimal: number };
  const [b, setB] = useState(d.board.slice()); const [moves, setMoves] = useState(0);
  const press = (i: number) => { if (answered) return; const nb = b.slice(); const R = Math.floor(i / d.n), C = i % d.n; for (const [a, c] of [[R, C], [R - 1, C], [R + 1, C], [R, C - 1], [R, C + 1]]) if (a >= 0 && c >= 0 && a < d.n && c < d.n) nb[a * d.n + c] ^= 1; setB(nb); setMoves(moves + 1); haptic('light'); if (nb.every((x) => !x)) { tone('done'); const m = moves + 1; onAnswer({ correct: true, score: m <= d.optimal ? 1 : Math.max(0.55, 1 - (m - d.optimal) * 0.08), detail: { moves: m, optimal: d.optimal } }); } };
  return (
    <div>
      <div class="row spread" style={{ maxWidth: '340px', margin: '0 auto 10px' }}><span class="faint">Presses: <b class="num">{moves}</b></span><span class="faint">Best possible: <b class="num">{d.optimal}</b></span></div>
      <div class="lights" style={{ gridTemplateColumns: `repeat(${d.n}, 1fr)` }}>{b.map((v, i) => <button class={v ? 'on' : ''} aria-label={`Light ${i + 1} ${v ? 'on' : 'off'}`} onClick={() => press(i)} />)}</div>
      {!answered && <div class="toolrow"><button class="btn sm" onClick={() => { setB(d.board.slice()); setMoves(0); }}>Restart</button><button class="btn sm ghost" onClick={() => onAnswer({ correct: false, score: 0 })}>Give up</button></div>}
    </div>
  );
}

/* ───────── Tower of Hanoi ───────── */
export function HanoiView({ item, onAnswer, answered }: P) {
  const d = item.data as { n: number; target: number; optimal: number };
  const [pegs, setPegs] = useState<number[][]>([Array.from({ length: d.n }, (_, i) => d.n - i), [], []]); const [sel, setSel] = useState<number | null>(null); const [moves, setMoves] = useState(0);
  const click = (p: number) => {
    if (answered) return;
    if (sel === null) { if (pegs[p].length) { setSel(p); haptic('light'); } return; }
    if (sel === p) { setSel(null); return; }
    const from = pegs[sel], to = pegs[p]; const disc = from[from.length - 1];
    if (to.length && to[to.length - 1] < disc) { haptic('error'); setSel(null); return; }
    const np = pegs.map((x) => x.slice()); np[p].push(np[sel].pop()!); setPegs(np); setSel(null); const m = moves + 1; setMoves(m); haptic('light');
    if (np[d.target].length === d.n) { tone('done'); onAnswer({ correct: true, score: m <= d.optimal ? 1 : Math.max(0.5, 1 - (m - d.optimal) / d.optimal), detail: { moves: m, optimal: d.optimal } }); }
  };
  useEffect(() => { const k = (e: KeyboardEvent) => { const i = ['1', '2', '3'].indexOf(e.key); if (i >= 0) click(i); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  return (
    <div>
      <div class="row spread" style={{ maxWidth: '520px', margin: '0 auto 10px' }}><span class="faint">Moves: <b class="num">{moves}</b> (minimum {d.optimal})</span><span class="faint">Goal: peg {'ABC'[d.target]}</span></div>
      <div class="towers">{pegs.map((pg, p) => <button class={'peg' + (sel === p ? ' sel' : '')} onClick={() => click(p)} aria-label={`Peg ${'ABC'[p]}`}>{pg.map((disc, k) => <div class={'disc' + (sel === p && k === pg.length - 1 ? ' lift' : '')} style={{ width: `${22 + (disc / d.n) * 70}%`, background: `oklch(0.7 0.13 ${200 + disc * 22})` }} />)}</button>)}</div>
      <div class="row" style={{ justifyContent: 'space-around', maxWidth: '520px', margin: '6px auto 0', fontWeight: 700, color: 'var(--ink-3)' }}><span>A</span><span>B</span><span>C</span></div>
      {!answered && <div class="toolrow"><button class="btn sm" onClick={() => { setPegs([Array.from({ length: d.n }, (_, i) => d.n - i), [], []]); setMoves(0); }}>Restart</button><button class="btn sm ghost" onClick={() => onAnswer({ correct: false, score: 0 })}>Give up</button></div>}
    </div>
  );
}

/* ───────── Tower of London ───────── */
const BALL = ['var(--c-red)', 'var(--c-blue)', 'var(--c-green)'];
export function TolView({ item, onAnswer, answered }: P) {
  const d = item.data as { start: number[][]; goal: number[][]; optimal: number };
  const caps = [3, 2, 1];
  const [s, setS] = useState(d.start.map((x) => x.slice())); const [sel, setSel] = useState<number | null>(null); const [moves, setMoves] = useState(0);
  const key = (x: number[][]) => x.map((p) => p.join('')).join('|');
  const click = (p: number) => {
    if (answered) return;
    if (sel === null) { if (s[p].length) setSel(p); return; }
    if (sel === p) { setSel(null); return; }
    if (s[p].length >= caps[p]) { haptic('error'); setSel(null); return; }
    const n = s.map((x) => x.slice()); n[p].push(n[sel].pop()!); setS(n); setSel(null); const m = moves + 1; setMoves(m); haptic('light');
    if (key(n) === key(d.goal)) { tone('done'); onAnswer({ correct: m === d.optimal, score: m === d.optimal ? 1 : Math.max(0.4, 1 - (m - d.optimal) * 0.2), detail: { moves: m, optimal: d.optimal } }); }
  };
  void tolMoves;
  return (
    <div>
      <div class="row spread" style={{ maxWidth: '520px', margin: '0 auto 10px', flexWrap: 'wrap' }}>
        <span class="faint">Moves: <b class="num">{moves}</b> / target {d.optimal}</span>
        <span class="row" style={{ gap: '8px' }}><span class="faint">Goal</span><span class="goalmini">{d.goal.map((pg) => <div>{pg.map((b) => <i style={{ background: BALL[b] }} />)}</div>)}</span></span>
      </div>
      <div class="towers" style={{ height: '200px' }}>{s.map((pg, p) => <button class={'peg' + (sel === p ? ' sel' : '')} style={{ height: `${40 + caps[p] * 50}px`, alignSelf: 'end' }} onClick={() => click(p)} aria-label={`Peg ${p + 1}, holds ${caps[p]}`}>{pg.map((b, k) => <div class={'ball' + (sel === p && k === pg.length - 1 ? ' lift' : '')} style={{ background: BALL[b] }} />)}</button>)}</div>
      {!answered && <div class="toolrow"><button class="btn sm" onClick={() => { setS(d.start.map((x) => x.slice())); setMoves(0); }}>Restart</button><button class="btn sm ghost" onClick={() => onAnswer({ correct: false, score: 0 })}>Give up</button></div>}
    </div>
  );
}

/* ───────── Water jugs ───────── */
export function JugsView({ item, onAnswer, answered }: P) {
  const d = item.data as { a: number; b: number; t: number; optimal: number };
  const [x, setX] = useState(0); const [y, setY] = useState(0); const [steps, setSteps] = useState(0); const [log, setLog] = useState<string[]>([]);
  const act = (nx: number, ny: number, txt: string) => { if (answered) return; setX(nx); setY(ny); const s = steps + 1; setSteps(s); setLog([...log, txt]); haptic('light'); if (nx === d.t || ny === d.t) { tone('done'); onAnswer({ correct: true, score: s <= d.optimal ? 1 : Math.max(0.5, 1 - (s - d.optimal) * 0.08), detail: { steps: s, optimal: d.optimal } }); } };
  const H = 150; const jug = (v: number, cap: number, name: string) => <div style={{ textAlign: 'center' }}><div class="jug" style={{ height: `${(cap / d.b) * H + 20}px` }}><div class="w" style={{ height: `${(v / cap) * 100}%` }} /><b>{v}</b></div><div class="faint" style={{ marginTop: '6px', fontWeight: 650 }}>{name} · {cap} L</div></div>;
  const pAB = Math.min(x, d.b - y), pBA = Math.min(y, d.a - x);
  return (
    <div>
      <div class="jugs">{jug(x, d.a, 'A')}{jug(y, d.b, 'B')}</div>
      <p class="faint" style={{ textAlign: 'center', margin: '10px 0' }}>Steps: <b class="num">{steps}</b> · shortest possible: {d.optimal}</p>
      {!answered && <div class="grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px' }}>
        <button class="btn sm" onClick={() => act(d.a, y, 'Fill A')}>Fill A</button><button class="btn sm" onClick={() => act(x, d.b, 'Fill B')}>Fill B</button>
        <button class="btn sm" onClick={() => act(0, y, 'Empty A')}>Empty A</button><button class="btn sm" onClick={() => act(x, 0, 'Empty B')}>Empty B</button>
        <button class="btn sm" disabled={!pAB} onClick={() => act(x - pAB, y + pAB, 'Pour A → B')}>Pour A → B</button><button class="btn sm" disabled={!pBA} onClick={() => act(x + pBA, y - pBA, 'Pour B → A')}>Pour B → A</button>
      </div>}
      {!answered && <div class="toolrow"><button class="btn sm" onClick={() => { setX(0); setY(0); setSteps(0); setLog([]); }}>Restart</button><button class="btn sm ghost" onClick={() => onAnswer({ correct: false, score: 0 })}>Give up</button></div>}
      {log.length > 0 && <p class="note" style={{ textAlign: 'center' }}>{log.join(' · ')}</p>}
    </div>
  );
}

/* ───────── Nim vs perfect opponent ───────── */
function nimMove(h: number[], misere: boolean): [number, number] {
  const x = h.reduce((a, b) => a ^ b, 0);
  const big = h.filter((v) => v > 1).length;
  if (misere && big <= 1) {
    // leave an odd number of 1-heaps
    const i = h.findIndex((v) => v > 1); const ones = h.filter((v) => v === 1).length;
    if (i >= 0) return [i, ones % 2 === 0 ? h[i] - 1 : h[i]];
  }
  if (x) for (let i = 0; i < h.length; i++) { const t = h[i] ^ x; if (t < h[i]) return [i, h[i] - t]; }
  const i = h.findIndex((v) => v > 0); return [i, 1];
}
export function NimView({ item, onAnswer, answered }: P) {
  const d = item.data as { heaps: number[]; misere: boolean };
  const [h, setH] = useState(d.heaps.slice()); const [pick, setPick] = useState<{ i: number; k: number } | null>(null); const [msg, setMsg] = useState('Your move.'); const [busy, setBusy] = useState(false);
  const end = (h2: number[], lastByYou: boolean) => { if (h2.every((v) => !v)) { const youWin = d.misere ? !lastByYou : lastByYou; setMsg(youWin ? 'You win!' : 'The opponent wins.'); onAnswer({ correct: youWin, score: youWin ? 1 : 0 }); return true; } return false; };
  const confirm = () => {
    if (!pick || answered || busy) return;
    const n = h.slice(); n[pick.i] -= pick.k; setH(n); setPick(null); haptic('light');
    if (end(n, true)) return;
    setBusy(true); setMsg('Opponent is thinking…');
    setTimeout(() => { const [i, k] = nimMove(n, d.misere); const m = n.slice(); m[i] -= k; setH(m); setBusy(false); setMsg(`Opponent took ${k} from heap ${i + 1}. Your move.`); end(m, false); }, 700);
  };
  return (
    <div>
      <p class="muted" style={{ textAlign: 'center', minHeight: '24px' }}>{msg}</p>
      {h.map((v, i) => <div class="nimrow"><span class="lab">Heap {i + 1}</span>{Array.from({ length: v }, (_, k) => <button class={'stone' + (pick && pick.i === i && k >= v - pick.k ? ' pick' : '')} aria-label={`Take ${v - k} from heap ${i + 1}`} disabled={answered || busy} onClick={() => setPick({ i, k: v - k })} />)}</div>)}
      {!answered && <div class="answerbar"><button class="btn primary block" disabled={!pick || busy} onClick={confirm}>{pick ? `Take ${pick.k} from heap ${pick.i + 1}` : 'Select stones to take'}</button></div>}
    </div>
  );
}

/* ───────── Multiple solutions: make the target ───────── */
export function MakeTargetView({ item, onAnswer, answered }: P) {
  const d = item.data as { nums: number[]; target: number; solutions: string[] };
  const [v, setV] = useState(''); const [found, setFound] = useState<string[]>([]); const [err, setErr] = useState(''); const [left, setLeft] = useState(item.timeLimit || 300);
  const all = new Set(d.solutions);
  useEffect(() => { const t = setInterval(() => setLeft((x) => (x > 0 ? x - 1 : 0)), 1000); return () => clearInterval(t); }, []);
  const add = () => {
    const node = parse(v); if (!node) { setErr('Could not read that expression.'); return; }
    const ls = leaves(node).sort((a, b) => a - b).join(); if (ls !== d.nums.slice().sort((a, b) => a - b).join()) { setErr('Use each given number exactly once.'); return; }
    if (Math.abs(evalNode(node) - d.target) > 1e-9) { setErr(`That makes ${+evalNode(node).toFixed(4)}, not ${d.target}.`); return; }
    const c = canon(v); if (found.includes(c)) { setErr('You already found that one (or an equivalent rearrangement).'); return; }
    setFound([...found, c]); setV(''); setErr(''); haptic('success'); tone('good');
  };
  const finish = () => { const k = found.filter((f) => all.has(f)).length || found.length; onAnswer({ correct: found.length >= 1, score: Math.min(1, found.length / Math.min(4, all.size)), detail: { found: found.length, total: all.size } }); };
  return (
    <div class="stack">
      <div class="seq">{d.nums.map((n) => <span>{n}</span>)}<span style={{ color: 'var(--accent)' }}>→ {d.target}</span></div>
      {!answered && <form class="row" onSubmit={(e) => { e.preventDefault(); add(); }}><input class="input num" value={v} placeholder="e.g. (8 − 2) × 4" onInput={(e) => setV((e.target as HTMLInputElement).value)} aria-label="Expression" autoCapitalize="off" autoComplete="off" /><button class="btn" type="submit">Add</button></form>}
      {err && <p class="note" style={{ color: 'var(--bad)' }}>{err}</p>}
      <div class="row spread"><span class="timerbig">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span><span class="faint">{found.length} found · {all.size} exist</span></div>
      <div class="ideas">{found.map((f) => <div><span class="num">{f.replace(/^\(|\)$/g, '')}</span><span style={{ color: 'var(--good)' }}>✓</span></div>)}</div>
      {answered && <details class="card"><summary style={{ cursor: 'pointer', fontWeight: 600 }}>All {all.size} solutions</summary><div class="ideas" style={{ marginTop: '8px' }}>{d.solutions.map((s) => <div class="num">{s.replace(/^\(|\)$/g, '')}</div>)}</div></details>}
      {!answered && <button class="btn primary block" onClick={finish}>Finish</button>}
    </div>
  );
}
