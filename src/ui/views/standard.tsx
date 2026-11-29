import { useEffect, useRef, useState } from 'preact/hooks';
import type { ChoiceItem, MultiItem, NumericItem, TextItem, OrderItem, OpenItem, Item } from '../../core/types';
import { Icon } from '../icons';
import { haptic } from '../fx';

export interface Answer { correct: boolean; score?: number; response?: unknown; detail?: Record<string, number | string>; rtMs?: number }
export interface ViewProps<T extends Item = Item> { item: T; onAnswer: (a: Answer) => void; answered: boolean; timed: boolean }
const KEYS = 'ABCDEFGH';
const H = ({ html, class: c }: { html: string; class?: string }) => <div class={c} dangerouslySetInnerHTML={{ __html: html }} />;
export const Stim = ({ item }: { item: Item }) => (item.stimulus ? <H class="stim" html={item.stimulus} /> : null);

export function ChoiceView({ item, onAnswer, answered }: ViewProps<ChoiceItem>) {
  const [sel, setSel] = useState<number | null>(null);
  const choose = (i: number) => { if (answered) return; setSel(i); haptic('light'); onAnswer({ correct: i === item.answer, response: i }); };
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (answered || e.metaKey || e.ctrlKey) return; const n = parseInt(e.key, 10); const L = KEYS.indexOf(e.key.toUpperCase()); const i = n >= 1 && n <= item.choices.length ? n - 1 : L >= 0 && L < item.choices.length && !/^[0-9]$/.test(e.key) ? L : -1; if (i >= 0) { e.preventDefault(); choose(i); } };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [answered, item]);
  const lay = item.layout === 'grid' ? 'grid' : item.layout === 'row' ? 'row' : 'list';
  return (
    <div>
      <Stim item={item} />
      <div class={'choices ' + lay} role="group" aria-label="Answer options">
        {item.choices.map((c, i) => {
          const cls = answered ? (i === item.answer ? 'right' : i === sel ? 'wrong' : 'dim') : sel === i ? 'sel' : '';
          return <button class={'choice ' + cls} disabled={answered} onClick={() => choose(i)} aria-label={`Option ${KEYS[i]}`}><span class="k">{KEYS[i]}</span><span class="cv" dangerouslySetInnerHTML={{ __html: c }} /></button>;
        })}
      </div>
    </div>
  );
}

export function MultiView({ item, onAnswer, answered }: ViewProps<MultiItem>) {
  const [sel, setSel] = useState<Set<number>>(new Set());
  const toggle = (i: number) => { if (answered) return; const s = new Set(sel); s.has(i) ? s.delete(i) : s.add(i); setSel(s); haptic('light'); };
  const submit = () => { const ok = sel.size === item.answers.length && item.answers.every((a) => sel.has(a)); onAnswer({ correct: ok, response: [...sel] }); };
  return (
    <div>
      <Stim item={item} />
      <p class="note" style={{ marginBottom: '8px' }}>Select all that apply.</p>
      <div class="choices list">
        {item.choices.map((c, i) => {
          const isAns = item.answers.includes(i);
          const cls = answered ? (isAns ? 'right' : sel.has(i) ? 'wrong' : 'dim') : sel.has(i) ? 'sel' : '';
          return <button class={'choice ' + cls} disabled={answered} aria-pressed={sel.has(i)} onClick={() => toggle(i)}><span class="k">{sel.has(i) ? '✓' : ''}</span><span dangerouslySetInnerHTML={{ __html: c }} /></button>;
        })}
      </div>
      {!answered && <div class="answerbar"><button class="btn primary block" disabled={!sel.size} onClick={submit}>Check answer</button></div>}
    </div>
  );
}

export function parseNum(s: string): number | null {
  const t = s.trim().replace(/−/g, '-').replace(/,/g, '').replace(/\s+/g, '').replace(/%$/, '');
  if (!t) return null;
  const fr = /^(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)$/.exec(t); if (fr) { const d = +fr[2]; return d ? +fr[1] / d : null; }
  const mixed = /^(-?\d+)\s*(\d+)\/(\d+)$/.exec(s.trim()); if (mixed) return +mixed[1] + Math.sign(+mixed[1] || 1) * (+mixed[2] / +mixed[3]);
  const n = Number(t); return Number.isFinite(n) ? n : null;
}
export function NumericView({ item, onAnswer, answered }: ViewProps<NumericItem>) {
  const [v, setV] = useState(''); const [given, setGiven] = useState<number | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { setTimeout(() => ref.current?.focus({ preventScroll: true }), 60); }, [item]);
  const submit = () => { const n = parseNum(v); if (n === null) return; setGiven(n); const tol = item.tolerance ?? 1e-9; onAnswer({ correct: Math.abs(n - item.answer) <= tol + 1e-9, response: n }); };
  const fmt = (x: number) => (Number.isInteger(x) ? x.toLocaleString('en-US') : String(+x.toFixed(4))).replace(/^-/, '−');
  return (
    <div>
      <Stim item={item} />
      <form class="row" style={{ gap: '10px' }} onSubmit={(e) => { e.preventDefault(); if (!answered) submit(); }}>
        <input ref={ref} class="input num" style={{ fontSize: '22px', textAlign: 'center', fontWeight: 650 }} inputMode={item.allowFraction ? 'text' : 'decimal'} enterKeyHint="done" autoComplete="off" autoCorrect="off" spellcheck={false} aria-label="Your answer" placeholder={item.allowFraction ? 'e.g. 3/4' : 'Answer'} value={v} disabled={answered} onInput={(e) => setV((e.target as HTMLInputElement).value)} />
        {item.unit && <span class="faint" style={{ fontWeight: 600 }}>{item.unit}</span>}
        {!answered && <button class="btn primary" type="submit" disabled={parseNum(v) === null}>Check</button>}
      </form>
      {answered && given !== null && Math.abs(given - item.answer) > (item.tolerance ?? 1e-9) && <p class="note" style={{ fontSize: '15px' }}>You answered <b>{fmt(given)}</b>; correct answer <b>{fmt(item.answer)}</b>{item.unit ? ' ' + item.unit : ''}.</p>}
    </div>
  );
}
const norm = (s: string) => s.trim().toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9'+\- ]/g, '').replace(/\s+/g, ' ');
export function TextView({ item, onAnswer, answered }: ViewProps<TextItem>) {
  const [v, setV] = useState(''); const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { setTimeout(() => ref.current?.focus({ preventScroll: true }), 60); }, [item]);
  const submit = () => { const a = norm(v); const ok = item.accept.some((x) => { const t = norm(x); return a === t || (t.length > 4 && levenshtein(a, t) <= 1) || a.replace(/^the |^a |^an /, '') === t; }); onAnswer({ correct: ok, response: v }); };
  return (
    <div>
      <Stim item={item} />
      <form class="row" onSubmit={(e) => { e.preventDefault(); if (!answered && v.trim()) submit(); }}>
        <input ref={ref} class="input" placeholder={item.placeholder || 'Answer'} value={v} disabled={answered} onInput={(e) => setV((e.target as HTMLInputElement).value)} autoCapitalize="off" autoComplete="off" enterKeyHint="done" aria-label="Your answer" />
        {!answered && <button class="btn primary" type="submit" disabled={!v.trim()}>Check</button>}
      </form>
      {answered && <p class="note" style={{ fontSize: '15px' }}>Accepted answer: <b>{item.accept[0]}</b></p>}
    </div>
  );
}
function levenshtein(a: string, b: string) { const m = a.length, n = b.length; const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]); for (let j = 1; j <= n; j++) d[0][j] = j; for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n]; }

export function OrderView({ item, onAnswer, answered }: ViewProps<OrderItem>) {
  const [ord, setOrd] = useState<number[]>(item.entries.map((_, i) => i));
  useEffect(() => setOrd(item.entries.map((_, i) => i)), [item]);
  const move = (pos: number, d: number) => { const j = pos + d; if (j < 0 || j >= ord.length) return; const o = ord.slice(); [o[pos], o[j]] = [o[j], o[pos]]; setOrd(o); haptic('light'); };
  // drag to reorder (pointer events: works with touch and mouse)
  const drag = useRef<{ from: number; y: number; h: number } | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  const onDown = (e: PointerEvent, pos: number) => { if (answered || (e.target as HTMLElement).closest('button')) return; const el = e.currentTarget as HTMLElement; el.setPointerCapture(e.pointerId); drag.current = { from: pos, y: e.clientY, h: el.getBoundingClientRect().height + 8 }; setDragging(pos); };
  const onMove = (e: PointerEvent) => { const d = drag.current; if (!d) return; const steps = Math.round((e.clientY - d.y) / d.h); if (steps) { const to = Math.max(0, Math.min(ord.length - 1, d.from + steps)); if (to !== d.from) { const o = ord.slice(); const [x] = o.splice(d.from, 1); o.splice(to, 0, x); setOrd(o); d.y += (to - d.from) * d.h; d.from = to; setDragging(to); haptic('light'); } } };
  const onUp = () => { drag.current = null; setDragging(null); };
  return (
    <div>
      <Stim item={item} />
      <div class="orderlist" role="list">
        {ord.map((ei, pos) => {
          const cls = answered ? (item.answer[pos] === ei ? 'right' : 'wrong') : '';
          return (
            <div role="listitem" class={'oi ' + cls} style={dragging === pos ? { boxShadow: 'var(--shadow-2)', transform: 'scale(1.02)' } : undefined} onPointerDown={(e) => onDown(e as any, pos)} onPointerMove={(e) => onMove(e as any)} onPointerUp={onUp} onPointerCancel={onUp}>
              <span class="n">{pos + 1}</span><span dangerouslySetInnerHTML={{ __html: item.entries[ei] }} />
              {!answered && <span class="mv"><button aria-label="Move up" onClick={() => move(pos, -1)}>{Icon.up()}</button><button aria-label="Move down" onClick={() => move(pos, 1)}>{Icon.down()}</button></span>}
            </div>
          );
        })}
      </div>
      {!answered && <div class="answerbar"><button class="btn primary block" onClick={() => onAnswer({ correct: ord.every((x, i) => x === item.answer[i]), response: ord })}>Check order</button></div>}
      {answered && <div class="note" style={{ fontSize: '14px' }}>Correct order: {item.answer.map((i) => item.entries[i].replace(/<[^>]+>/g, '')).join(' → ')}</div>}
    </div>
  );
}

/** Open-ended, self-assessed (creativity, explanations). Never counted in objective scores. */
export function OpenView({ item, onAnswer, answered }: ViewProps<OpenItem>) {
  const multi = (item.minResponses || 1) > 1;
  const [ideas, setIdeas] = useState<string[]>([]); const [cur, setCur] = useState(''); const [text, setText] = useState('');
  const [left, setLeft] = useState(item.seconds || 180); const [phase, setPhase] = useState<'write' | 'rate'>('write');
  const [checks, setChecks] = useState<boolean[]>(item.rubric.map(() => false));
  useEffect(() => { if (phase !== 'write') return; const t = setInterval(() => setLeft((x) => { if (x <= 1) { clearInterval(t); setPhase('rate'); return 0; } return x - 1; }), 1000); return () => clearInterval(t); }, [phase]);
  const add = () => { const v = cur.trim(); if (v) { setIdeas([...ideas, v]); setCur(''); haptic('light'); } };
  if (answered) return <div>{item.sample?.length ? <div class="card"><b>Example responses</b><ul>{item.sample.map((s) => <li>{s}</li>)}</ul></div> : null}</div>;
  return (
    <div>
      <Stim item={item} />
      {phase === 'write' ? (
        <div class="stack">
          <div class="row spread"><span class="timerbig">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>{multi && <span class="faint">{ideas.length} idea{ideas.length === 1 ? '' : 's'}</span>}</div>
          {multi ? (
            <>
              <form class="row" onSubmit={(e) => { e.preventDefault(); add(); }}><input class="input" value={cur} onInput={(e) => setCur((e.target as HTMLInputElement).value)} placeholder="Type an idea and press Enter" enterKeyHint="send" aria-label="New idea" /><button class="btn" type="submit">Add</button></form>
              <div class="ideas">{ideas.map((x, i) => <div><span>{i + 1}. {x}</span><button class="faint" aria-label="Remove" onClick={() => setIdeas(ideas.filter((_, j) => j !== i))}>✕</button></div>)}</div>
            </>
          ) : <textarea class="input" value={text} onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} placeholder="Write your answer…" aria-label="Your answer" />}
          <button class="btn primary block" onClick={() => setPhase('rate')}>Done — assess my response</button>
        </div>
      ) : (
        <div class="stack">
          <p class="muted">Self-assess honestly against the rubric. Creativity and explanation tasks are kept separate from your objective scores.</p>
          <div class="rubric">{item.rubric.map((r, i) => <label><input type="checkbox" checked={checks[i]} onChange={() => setChecks(checks.map((c, j) => (j === i ? !c : c)))} />{r}</label>)}</div>
          {item.sample?.length ? <details class="card"><summary style={{ cursor: 'pointer', fontWeight: 600 }}>Show a possible answer</summary><ul>{item.sample.map((s) => <li>{s}</li>)}</ul></details> : null}
          <button class="btn primary block" onClick={() => { const sc = checks.filter(Boolean).length / Math.max(1, checks.length); onAnswer({ correct: sc >= 0.6, score: sc, response: multi ? ideas : text, detail: { ideas: ideas.length, rubric: checks.filter(Boolean).length } }); }}>Save</button>
        </div>
      )}
    </div>
  );
}
