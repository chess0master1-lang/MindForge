import { useState } from 'preact/hooks';
import type { CustomItem } from '../../core/types';
import type { ViewProps } from './standard';
import { Stim } from './standard';
import { haptic } from '../fx';

type P = ViewProps<CustomItem>;

export function TruthTableView({ item, onAnswer, answered }: P) {
  const d = item.data as { vars: string[]; rows: boolean[][]; formula: string; answer: boolean[] };
  const [vals, setVals] = useState<(boolean | null)[]>(d.rows.map(() => null));
  const tog = (i: number) => { if (answered) return; const v = vals.slice(); v[i] = v[i] === null ? true : !v[i]; setVals(v); haptic('light'); };
  return (
    <div>
      <div class="tablewrap"><table class="ttable"><thead><tr>{d.vars.map((v) => <th>{v}</th>)}<th style={{ fontStyle: 'normal', fontFamily: 'var(--font-display)' }}>{d.formula}</th></tr></thead>
        <tbody>{d.rows.map((r, i) => <tr>{r.map((x) => <td>{x ? 'T' : 'F'}</td>)}<td><button class={(vals[i] === null ? '' : vals[i] ? 'T' : 'F') + (answered && vals[i] !== d.answer[i] ? ' wrong' : '')} onClick={() => tog(i)} aria-label={`Row ${i + 1} value`}>{answered ? (d.answer[i] ? 'T' : 'F') : vals[i] === null ? '?' : vals[i] ? 'T' : 'F'}</button></td></tr>)}</tbody></table></div>
      {!answered && <div class="answerbar"><button class="btn primary block" disabled={vals.some((v) => v === null)} onClick={() => { const right = vals.filter((v, i) => v === d.answer[i]).length; onAnswer({ correct: right === d.rows.length, score: right === d.rows.length ? 1 : Math.max(0, (right / d.rows.length - 0.5) * 1.2), response: vals }); }}>Check table</button></div>}
    </div>
  );
}

export function AssignView({ item, onAnswer, answered }: P) {
  const d = item.data as { rows: { label: string; options: string[] }[]; answer: number[] };
  const [sel, setSel] = useState<(number | null)[]>(d.rows.map(() => null));
  return (
    <div>
      <Stim item={item} />
      <div class="assign">{d.rows.map((r, i) => (
        <div class="ar"><b>{r.label}</b><div class="opts">{r.options.map((o, j) => {
          const cls = answered ? (d.answer[i] === j ? 'right' : sel[i] === j ? 'wrong' : '') : '';
          return <button aria-pressed={sel[i] === j} class={cls} disabled={answered} onClick={() => { const s = sel.slice(); s[i] = j; setSel(s); haptic('light'); }}>{o}</button>;
        })}</div></div>
      ))}</div>
      {!answered && <div class="answerbar"><button class="btn primary block" disabled={sel.some((x) => x === null)} onClick={() => onAnswer({ correct: sel.every((x, i) => x === d.answer[i]), response: sel })}>Check</button></div>}
    </div>
  );
}

/** Interactive deduction grid with answer entry. */
export function LogicGridView({ item, onAnswer, answered }: P) {
  const d = item.data as { people: string[]; cats: { name: string; vals: string[] }[]; clues: string[]; answer: number[][] };
  const n = d.people.length;
  const [marks, setMarks] = useState<Record<string, number>>({});
  const [sel, setSel] = useState<(number | null)[][]>(d.cats.map(() => d.people.map(() => null)));
  const [done, setDone] = useState<Set<number>>(new Set());
  const cyc = (k: string) => { if (answered) return; const m = { ...marks }; m[k] = ((m[k] || 0) + 1) % 3; setMarks(m); haptic('light'); };
  // propagate ● marks into answer selections
  const setFromMark = (ci: number, p: number, v: number) => { const s = sel.map((r) => r.slice()); s[ci][p] = v; setSel(s); };
  return (
    <div>
      <ol class="premises" style={{ listStyle: 'none' }}>{d.clues.map((c, i) => <li style={{ opacity: done.has(i) ? 0.45 : 1, cursor: 'pointer', display: 'flex', gap: '10px' }} onClick={() => { const s = new Set(done); s.has(i) ? s.delete(i) : s.add(i); setDone(s); }}><b class="faint">{i + 1}</b><span>{c}</span></li>)}</ol>
      <p class="note">Tap a clue to dim it once used.</p>
      <div class="lgwrap" style={{ marginTop: '12px' }}>
        <table class="lgrid">
          <thead><tr><th /><th />{d.cats.map((c, ci) => c.vals.map((v, vi) => <th class={'v' + (vi === n - 1 && ci < d.cats.length - 1 ? ' sep' : '')}>{c.name === 'Age' ? v : v}</th>))}</tr></thead>
          <tbody>{d.people.map((p, pi) => (
            <tr class={pi === n - 1 ? '' : ''}><th style={{ textAlign: 'right' }}>{p}</th><th />
              {d.cats.map((c, ci) => c.vals.map((_, vi) => { const k = `${pi}-${ci}-${vi}`; const m = marks[k] || 0; return <td class={(m === 1 ? 'x' : m === 2 ? 'o' : '') + (vi === n - 1 && ci < d.cats.length - 1 ? ' sep' : '')} onClick={() => { cyc(k); if (((marks[k] || 0) + 1) % 3 === 2) setFromMark(ci, pi, vi); }} aria-label={`${p} – ${c.vals[vi]}`}>{m === 1 ? '✕' : m === 2 ? '●' : ''}</td>; }))}
            </tr>
          ))}
          {/* attribute × attribute sub-grids (classic staircase layout) */}
          {d.cats.slice(0, -1).map((rc, ri) => rc.vals.map((rv, rvi) => (
            <tr class={rvi === 0 ? 'subtop' : ''}><th style={{ textAlign: 'right' }}>{rv}</th><th />
              {d.cats.map((c, ci) => c.vals.map((_, vi) => {
                const sep = vi === n - 1 && ci < d.cats.length - 1 ? ' sep' : '';
                if (ci <= ri) return <td class={'void' + sep} />;
                const k = `a${ri}.${rvi}-${ci}.${vi}`; const m = marks[k] || 0;
                return <td class={(m === 1 ? 'x' : m === 2 ? 'o' : '') + sep} onClick={() => cyc(k)} aria-label={`${rv} – ${c.vals[vi]}`}>{m === 1 ? '✕' : m === 2 ? '●' : ''}</td>;
              }))}
            </tr>
          )))}
          </tbody>
        </table>
      </div>
      <div class="card" style={{ marginTop: '14px' }}>
        <h3 style={{ marginBottom: '10px' }}>Your solution</h3>
        <div class="tablewrap"><table class="ct"><thead><tr><th />{d.cats.map((c) => <th>{c.name}</th>)}</tr></thead>
          <tbody>{d.people.map((p, pi) => <tr><th>{p}</th>{d.cats.map((c, ci) => <td><select class="input" style={{ minHeight: '40px', padding: '6px', fontSize: '15px', borderColor: answered ? (sel[ci][pi] === d.answer[ci][pi] ? 'var(--good)' : 'var(--bad)') : undefined }} value={sel[ci][pi] ?? ''} disabled={answered} onChange={(e) => { const s = sel.map((r) => r.slice()); const v = (e.target as HTMLSelectElement).value; s[ci][pi] = v === '' ? null : +v; setSel(s); }} aria-label={`${p} ${c.name}`}><option value="">—</option>{c.vals.map((v, vi) => <option value={vi}>{v}</option>)}</select></td>)}</tr>)}</tbody></table></div>
      </div>
      {!answered && <div class="answerbar"><button class="btn primary block" disabled={sel.some((r) => r.some((x) => x === null))} onClick={() => onAnswer({ correct: sel.every((r, ci) => r.every((x, pi) => x === d.answer[ci][pi])), response: sel })}>Check solution</button></div>}
    </div>
  );
}

/** 2-4-6 rule discovery: user tests triples against the hidden rule. */
const RULES: ((t: number[]) => boolean)[] = [
  ([a, b, c]) => a < b && b < c, ([a, b, c]) => b === a + 2 && c === b + 2, (t) => t.every((x) => x % 2 === 0), ([a, b, c]) => b - a === c - b && b > a,
  ([a, b, c]) => c === a + b, ([a, b, c]) => b > a && b > c, (t) => (t[0] + t[1] + t[2]) % 2 === 0, ([a, b, c]) => a !== b && b !== c && a !== c,
  ([a, b, c]) => a < b && a < c, (t) => t.some((x) => x % 3 === 0), ([a, b, c]) => b === 2 * a && c === 2 * b, ([a, b, c]) => c > a + b,
  (t) => t[0] + t[1] + t[2] > 10, ([a, b, c]) => a % 2 !== b % 2 && b % 2 !== c % 2,
];
export function RuleTestView({ item, onAnswer, answered }: P) {
  const d = item.data as { example: number[]; options: string[]; answer: number; ruleIndex: number; optionIdx: number[]; minTests: number };
  const [t, setT] = useState(['', '', '']); const [tests, setTests] = useState<{ t: number[]; ok: boolean }[]>([]); const [pick, setPick] = useState<number | null>(null);
  const run = () => { const tri = t.map((x) => parseInt(x, 10)); if (tri.some((x) => !Number.isFinite(x))) return; setTests([...tests, { t: tri, ok: RULES[d.ruleIndex](tri) }]); setT(['', '', '']); haptic('light'); };
  const informative = tests.filter((x) => { const preds = d.optionIdx.map((oi) => RULES[oi](x.t)); return new Set(preds).size > 1; }).length;
  return (
    <div>
      <div class="seq"><span>{d.example[0]}</span><span>{d.example[1]}</span><span>{d.example[2]}</span><span style={{ color: 'var(--good)', fontSize: '18px' }}>✓ fits</span></div>
      {!answered && <form class="row" style={{ marginTop: '14px', justifyContent: 'center' }} onSubmit={(e) => { e.preventDefault(); run(); }}>
        {[0, 1, 2].map((i) => <input class="input num" style={{ width: '76px', textAlign: 'center' }} inputMode="numeric" value={t[i]} aria-label={`Number ${i + 1}`} onInput={(e) => { const x = t.slice(); x[i] = (e.target as HTMLInputElement).value; setT(x); }} />)}
        <button class="btn" type="submit">Test</button>
      </form>}
      <div class="ideas" style={{ marginTop: '12px' }}>{tests.map((x) => <div><span class="num">{x.t.join(', ')}</span><b style={{ color: x.ok ? 'var(--good)' : 'var(--bad)' }}>{x.ok ? 'fits' : 'does not fit'}</b></div>)}</div>
      <p class="note">{tests.length} test{tests.length === 1 ? '' : 's'} · {informative} could tell the candidate rules apart.</p>
      <h3 style={{ margin: '16px 0 8px', fontSize: '16px' }}>Which rule is it?</h3>
      <div class="choices list">{d.options.map((o, i) => <button class={'choice ' + (answered ? (i === d.answer ? 'right' : i === pick ? 'wrong' : 'dim') : pick === i ? 'sel' : '')} disabled={answered || tests.length < d.minTests} onClick={() => { setPick(i); onAnswer({ correct: i === d.answer, response: { pick: i, tests: tests.length, informative }, detail: { tests: tests.length, informative } }); }}><span class="k">{'ABCDE'[i]}</span>{o}</button>)}</div>
      {tests.length < d.minTests && !answered && <p class="note">Run at least {d.minTests} tests before choosing.</p>}
    </div>
  );
}

export function WasonView({ item, onAnswer, answered }: P) {
  const d = item.data as { rule: string; cards: string[]; answer: number[] };
  const [sel, setSel] = useState<Set<number>>(new Set());
  return (
    <div>
      <blockquote style={{ marginBottom: '16px' }}>{d.rule}</blockquote>
      <div class="cards4">{d.cards.map((c, i) => <button class={'wcard ' + (answered ? (d.answer.includes(i) ? 'right' : sel.has(i) ? 'wrong' : '') : '')} aria-pressed={sel.has(i)} disabled={answered} onClick={() => { const s = new Set(sel); s.has(i) ? s.delete(i) : s.add(i); setSel(s); haptic('light'); }}>{c}</button>)}</div>
      {!answered && <div class="answerbar"><button class="btn primary block" disabled={!sel.size} onClick={() => onAnswer({ correct: sel.size === d.answer.length && d.answer.every((a) => sel.has(a)), response: [...sel] })}>Turn these cards</button></div>}
    </div>
  );
}

export function CalibrationView({ item, onAnswer, answered }: P) {
  const d = item.data as { qs: { q: string; v: number; u: string }[]; target: number };
  const [lo, setLo] = useState(d.qs.map(() => '')); const [hi, setHi] = useState(d.qs.map(() => ''));
  const num = (s: string) => { const n = Number(s.replace(/,/g, '').replace(/−/g, '-')); return Number.isFinite(n) && s.trim() !== '' ? n : null; };
  const ready = d.qs.every((_, i) => num(lo[i]) !== null && num(hi[i]) !== null);
  const submit = () => {
    const hits = d.qs.map((q, i) => { const a = Math.min(num(lo[i])!, num(hi[i])!), b = Math.max(num(lo[i])!, num(hi[i])!); return q.v >= a && q.v <= b; });
    const k = hits.filter(Boolean).length, n = d.qs.length;
    // calibrated if hit rate is near 80%: 4/5 ideal, 3 or 5 acceptable
    const score = k === 4 ? 1 : k === 5 || k === 3 ? 0.65 : k === 2 ? 0.3 : 0;
    onAnswer({ correct: k >= 3 && k <= 5 && k !== 5 ? true : k === 5 ? true : false, score, response: hits, detail: { hits: k, n } });
  };
  return (
    <div class="stack">
      {d.qs.map((q, i) => (
        <div class="calrow"><b style={{ fontSize: '15px' }}>{q.q}</b>
          <div class="in"><input class="input num" inputMode="decimal" placeholder="Low" value={lo[i]} disabled={answered} onInput={(e) => { const x = lo.slice(); x[i] = (e.target as HTMLInputElement).value; setLo(x); }} aria-label="Lower bound" /><input class="input num" inputMode="decimal" placeholder="High" value={hi[i]} disabled={answered} onInput={(e) => { const x = hi.slice(); x[i] = (e.target as HTMLInputElement).value; setHi(x); }} aria-label="Upper bound" /></div>
          {answered && <span class="note" style={{ fontSize: '14px' }}>True value: <b>{q.v.toLocaleString('en-US')}</b> {q.u} — {(() => { const a = num(lo[i]), b = num(hi[i]); return a !== null && b !== null && q.v >= Math.min(a, b) && q.v <= Math.max(a, b) ? '✓ inside your range' : '✕ outside your range'; })()}</span>}
        </div>
      ))}
      {!answered && <button class="btn primary block" disabled={!ready} onClick={submit}>Reveal answers</button>}
    </div>
  );
}
