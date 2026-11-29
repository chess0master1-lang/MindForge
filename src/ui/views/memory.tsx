import { useEffect, useRef, useState } from 'preact/hooks';
import type { CustomItem } from '../../core/types';
import type { ViewProps } from './standard';
import { haptic, speak, canSpeak, tone } from '../fx';
import { getProfile } from '../../core/profile';
import { RNG } from '../../core/rng';

type P = ViewProps<CustomItem>;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
function useAlive() { const a = useRef(true); useEffect(() => () => { a.current = false; }, []); return a; }
function Ready({ text, onGo, label = 'Start' }: { text: string; onGo: () => void; label?: string }) {
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onGo(); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  return <div class="howto"><p>{text}</p><button class="btn primary" onClick={onGo}>{label}</button></div>;
}
const COLORS: Record<string, string> = { red: 'var(--c-red)', blue: 'var(--c-blue)', green: 'var(--c-green)', gold: 'var(--c-yellow)' };
const tokenHtml = (t: string) => { if (t.includes('|')) { const [s, c] = t.split('|'); return `<span style="color:${COLORS[c]}">${s}</span>`; } return t; };

/* ───────── N-back ───────── */
export function NBackView({ item, onAnswer, answered }: P) {
  const d = item.data as { n: number; mods: string[]; seq: Record<string, number[]>; letters: string[]; colors: string[]; ms: number; trials: number };
  const [phase, setPhase] = useState<'ready' | 'run' | 'done'>('ready'); const [i, setI] = useState(-1); const [lit, setLit] = useState(false);
  const resp = useRef<Record<string, Set<number>>>({}); const alive = useAlive(); const [flash, setFlash] = useState<string | null>(null);
  const audio = d.mods.includes('audio'); const useSpeech = audio && getProfile().settings.speech && canSpeak();
  const keyFor: Record<string, string> = { pos: 'a', audio: 'l', color: 'j' };
  const label: Record<string, string> = { pos: 'Position', audio: audio && useSpeech ? 'Sound' : 'Letter', color: 'Colour' };
  const press = (m: string) => { if (phase !== 'run' || i < d.n) return; (resp.current[m] ||= new Set()).add(i); setFlash(m); haptic('light'); setTimeout(() => setFlash(null), 150); };
  useEffect(() => { const k = (e: KeyboardEvent) => { const m = Object.keys(keyFor).find((x) => keyFor[x] === e.key.toLowerCase() && d.mods.includes(x)); if (m) { e.preventDefault(); press(m); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  const run = async () => {
    setPhase('run');
    for (let t = 0; t < d.trials; t++) {
      if (!alive.current) return;
      setI(t); setLit(true);
      if (audio && useSpeech) speak(d.letters[d.seq.audio[t]], 1.1);
      await sleep(Math.min(700, d.ms * 0.35)); if (!alive.current) return; setLit(false);
      await sleep(d.ms - Math.min(700, d.ms * 0.35));
    }
    finish();
  };
  const finish = () => {
    setPhase('done');
    let sum = 0; const det: Record<string, number> = {};
    for (const m of d.mods) {
      const s = d.seq[m]; let hits = 0, fa = 0, targets = 0;
      for (let t = d.n; t < d.trials; t++) { const isT = s[t] === s[t - d.n]; const r = resp.current[m]?.has(t); if (isT) { targets++; if (r) hits++; } else if (r) fa++; }
      const sc = targets ? Math.max(0, (hits - fa) / targets) : 1; sum += sc; det[m + 'Hits'] = hits; det[m + 'FA'] = fa; det[m + 'Targets'] = targets;
    }
    const score = Math.min(1, sum / d.mods.length);
    onAnswer({ correct: score >= 0.6, score, detail: det });
  };
  if (phase === 'ready') return <Ready text={`Each turn, press the button if the stimulus matches the one ${d.n} step${d.n > 1 ? 's' : ''} back. ${d.mods.length > 1 ? 'Watch each channel separately.' : ''} Keys: ${d.mods.map((m) => `${label[m]} = ${keyFor[m].toUpperCase()}`).join(', ')}.`} onGo={run} label={`Start ${d.n}-back`} />;
  const pos = d.seq.pos?.[i] ?? 4; const col = d.mods.includes('color') ? d.colors[d.seq.color[i]] : undefined;
  return (
    <div>
      <div class="row spread" style={{ marginBottom: '8px' }}><span class="faint num">Trial {Math.max(0, i + 1)} / {d.trials}</span><span class="pill">{d.n}-back</span></div>
      <div class="nbgrid">{Array.from({ length: 9 }, (_, k) => (k === 4 && !d.mods.includes('pos') ? <i style={{ background: lit ? col || 'var(--accent)' : undefined }} /> : <i class={lit && k === (d.mods.includes('pos') ? (pos >= 4 ? pos + 1 : pos) % 9 : -1) ? 'on' : ''} style={lit && col && k === (pos >= 4 ? pos + 1 : pos) % 9 ? { background: col } : undefined} />))}</div>
      <div class="nbletter">{audio && !useSpeech && lit ? d.letters[d.seq.audio[i]] : audio && useSpeech ? '🔊' : ''}</div>
      {phase === 'run' && <div class="respbar">{d.mods.map((m) => <button class="btn" style={flash === m ? { background: 'var(--accent-soft)', borderColor: 'var(--accent)' } : undefined} onPointerDown={(e) => { e.preventDefault(); press(m); }}>{label[m]}<kbd>{keyFor[m].toUpperCase()}</kbd></button>)}</div>}
      {answered && <p class="note" style={{ textAlign: 'center' }}>Done.</p>}
    </div>
  );
}

/* ───────── Span (digits, letters, words, symbols, running, chunked) ───────── */
export function SpanView({ item, onAnswer, answered }: P) {
  const d = item.data as { seq: string[]; answer: string[]; pool: string[]; ms: number; audio?: boolean; backward?: boolean; running?: number; mode?: string; chunk?: number; shufflePool?: boolean };
  const [phase, setPhase] = useState<'ready' | 'show' | 'input' | 'done'>('ready'); const [cur, setCur] = useState<string>(''); const [entry, setEntry] = useState<string[]>([]);
  const alive = useAlive();
  const pool = useRef(d.shufflePool || d.mode === 'symbols' ? new RNG(item.key).shuffle(d.pool) : d.pool).current;
  const useSpeech = d.audio && getProfile().settings.speech && canSpeak();
  const run = async () => {
    setPhase('show'); await sleep(500);
    const units = d.chunk ? Array.from({ length: Math.ceil(d.seq.length / d.chunk) }, (_, i) => d.seq.slice(i * d.chunk!, (i + 1) * d.chunk!).join('')) : d.seq;
    for (const u of units) {
      if (!alive.current) return;
      if (useSpeech) { setCur('🔊'); speak(u.split('').join(' '), 1); } else setCur(u);
      await sleep(d.chunk ? d.ms * d.chunk : d.ms); if (!alive.current) return; setCur(''); await sleep(d.mode === 'words' ? 250 : 180);
    }
    setPhase('input');
  };
  useEffect(() => {
    if (phase !== 'input') return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Backspace') { setEntry((x) => x.slice(0, -1)); return; } if (e.key === 'Enter') { submit(); return; } const t = pool.find((p) => p.toLowerCase() === e.key.toLowerCase()); if (t && d.mode !== 'words') add(t); };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  });
  const add = (t: string) => { setEntry((x) => (x.length < d.answer.length + 2 ? [...x, t] : x)); haptic('light'); };
  const submit = () => {
    if (phase !== 'input') return; setPhase('done');
    const right = d.answer.filter((a, i) => entry[i] === a).length;
    const exact = right === d.answer.length && entry.length === d.answer.length;
    onAnswer({ correct: exact, score: exact ? 1 : Math.max(0, (right / d.answer.length - 0.5) * 1.4), response: entry, detail: { right, len: d.answer.length } });
  };
  const instr = d.mode === 'lns' ? 'Recall the numbers in ascending order, then the letters alphabetically.' : d.running ? `The list stops without warning — recall only the LAST ${d.running} items, in order.` : d.backward ? 'Recall the items in REVERSE order.' : d.mode === 'words' ? item.prompt : 'Recall the items in the order shown.';
  if (phase === 'ready') return <Ready text={`${d.seq.length} item${d.seq.length > 1 ? 's' : ''}${d.audio ? ', spoken aloud' : ''}. ${instr}`} onGo={run} />;
  if (phase === 'show') return <div class="spanshow" aria-live="off"><span class={d.chunk ? 'chunked' : ''} style={d.mode === 'words' ? { fontSize: '40px' } : undefined} dangerouslySetInnerHTML={{ __html: tokenHtml(cur) }} /></div>;
  return (
    <div>
      <p class="muted" style={{ textAlign: 'center' }}>{instr}</p>
      <div class="entry">{(phase === 'done' ? d.answer : entry).map((t, i) => <span class={phase === 'done' ? (entry[i] === t ? 'good' : 'bad') : ''} dangerouslySetInnerHTML={{ __html: tokenHtml(t) }} />)}{phase === 'input' && Array.from({ length: Math.max(0, d.answer.length - entry.length) }, () => <span style={{ opacity: 0.35 }}>·</span>)}</div>
      {phase === 'done' && entry.join() !== d.answer.join() && <p class="note" style={{ textAlign: 'center' }}>Your answer: {entry.map((t) => t.replace(/\|.*/, '')).join(' ') || '—'}</p>}
      {phase === 'input' && !answered && (
        <>
          <div class="keypad" style={d.mode === 'words' ? { gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))' } : undefined}>{pool.map((t) => <button onClick={() => add(t)} style={d.mode === 'words' ? { fontSize: '16px' } : undefined} dangerouslySetInnerHTML={{ __html: tokenHtml(t) }} />)}</div>
          <div class="toolrow"><button class="btn" onClick={() => setEntry((x) => x.slice(0, -1))}>Delete</button><button class="btn primary" disabled={!entry.length} onClick={submit}>Check</button></div>
        </>
      )}
    </div>
  );
}

/* ───────── Corsi blocks ───────── */
export function CorsiView({ item, onAnswer }: P) {
  const d = item.data as { pos: [number, number][]; seq: number[]; answer: number[]; ms: number; backward: boolean };
  const [phase, setPhase] = useState<'ready' | 'show' | 'input' | 'done'>('ready'); const [lit, setLit] = useState(-1); const [taps, setTaps] = useState<number[]>([]); const alive = useAlive();
  const run = async () => { setPhase('show'); await sleep(600); for (const b of d.seq) { if (!alive.current) return; setLit(b); tone('tick'); await sleep(d.ms); setLit(-1); await sleep(250); } setPhase('input'); };
  const tap = (b: number) => { if (phase !== 'input') return; const t = [...taps, b]; setTaps(t); setLit(b); haptic('light'); setTimeout(() => setLit(-1), 180); if (t.length === d.answer.length) { setPhase('done'); const right = d.answer.filter((x, i) => t[i] === x).length; const ok = right === d.answer.length; onAnswer({ correct: ok, score: ok ? 1 : Math.max(0, (right / d.answer.length - 0.5) * 1.4), response: t }); } };
  if (phase === 'ready') return <Ready text={`Watch ${d.seq.length} blocks light up, then tap them in the ${d.backward ? 'REVERSE ' : 'same '}order.`} onGo={run} />;
  return (
    <div>
      <p class="muted" style={{ textAlign: 'center', minHeight: '24px' }}>{phase === 'show' ? 'Watch…' : phase === 'input' ? `Tap ${d.answer.length - taps.length} more` : ''}</p>
      <div class="corsi">{d.pos.map(([x, y], b) => <button style={{ left: x * 0.84 + '%', top: y * 0.84 + '%' }} class={lit === b ? 'on' : phase === 'done' && d.answer.includes(b) ? 'tapped' : ''} aria-label={`Block ${b + 1}`} onClick={() => tap(b)} />)}</div>
    </div>
  );
}

/* ───────── Operation span ───────── */
export function OSpanView({ item, onAnswer }: P) {
  const d = item.data as { letters: string[]; eqs: { text: string; correct: boolean }[]; ms: number };
  const [phase, setPhase] = useState<'ready' | 'eq' | 'letter' | 'recall' | 'done'>('ready'); const [k, setK] = useState(0); const [mathOk, setMathOk] = useState(0); const [entry, setEntry] = useState<string[]>([]);
  const pool = useRef(new RNG(item.key).shuffle([...new Set([...d.letters, ...'FHJKLNPQRSTY'.split('')])]).slice(0, 12)).current;
  const answerEq = (v: boolean) => { if (v === d.eqs[k].correct) setMathOk((x) => x + 1); setPhase('letter'); haptic('light'); setTimeout(() => { if (k + 1 < d.letters.length) { setK(k + 1); setPhase('eq'); } else setPhase('recall'); }, d.ms); };
  const submit = () => { setPhase('done'); const right = d.letters.filter((l, i) => entry[i] === l).length; const mathAcc = mathOk / d.eqs.length; const ok = right === d.letters.length && mathAcc >= 0.8; onAnswer({ correct: ok, score: Math.max(0, (right / d.letters.length) * (mathAcc >= 0.8 ? 1 : 0.6) - (ok ? 0 : 0.15)), detail: { right, mathAcc: Math.round(mathAcc * 100) } }); };
  if (phase === 'ready') return <Ready text={`Decide whether each equation is correct, then remember the letter shown after it. At the end, recall all ${d.letters.length} letters in order. Keep equation accuracy above 80%.`} onGo={() => setPhase('eq')} />;
  if (phase === 'eq') return <div class="trialstage"><div><div class="big num" style={{ fontSize: '40px' }}>{d.eqs[k].text}</div><div class="respbar" style={{ maxWidth: '340px', margin: '24px auto 0' }}><button class="btn" onClick={() => answerEq(true)}>True</button><button class="btn" onClick={() => answerEq(false)}>False</button></div></div></div>;
  if (phase === 'letter') return <div class="trialstage"><div class="big" style={{ fontSize: '72px', color: 'var(--accent)' }}>{d.letters[k]}</div></div>;
  return (
    <div>
      <p class="muted" style={{ textAlign: 'center' }}>Recall the letters in order.</p>
      <div class="entry">{(phase === 'done' ? d.letters : entry).map((t, i) => <span class={phase === 'done' ? (entry[i] === t ? 'good' : 'bad') : ''}>{t}</span>)}</div>
      {phase === 'recall' && <><div class="keypad">{pool.map((t) => <button onClick={() => setEntry((x) => (x.length < d.letters.length ? [...x, t] : x))}>{t}</button>)}</div><div class="toolrow"><button class="btn" onClick={() => setEntry((x) => x.slice(0, -1))}>Delete</button><button class="btn primary" disabled={entry.length !== d.letters.length} onClick={submit}>Check</button></div></>}
      {phase === 'done' && <p class="note" style={{ textAlign: 'center' }}>Equation accuracy: {Math.round((mathOk / d.eqs.length) * 100)}%</p>}
    </div>
  );
}

/* ───────── Memory updating ───────── */
export function UpdatingView({ item, onAnswer }: P) {
  const d = item.data as { init: number[]; ops: { box: number; d: number }[]; answer: number[]; ms: number };
  const [phase, setPhase] = useState<'ready' | 'init' | 'ops' | 'input' | 'done'>('ready'); const [op, setOp] = useState(-1); const [vals, setVals] = useState<string[]>(d.init.map(() => '')); const alive = useAlive();
  const run = async () => { setPhase('init'); await sleep(1800 + d.init.length * 500); setPhase('ops'); for (let i = 0; i < d.ops.length; i++) { if (!alive.current) return; setOp(i); await sleep(d.ms); setOp(-1); await sleep(200); } setPhase('input'); };
  const submit = () => { setPhase('done'); const right = d.answer.filter((a, i) => +vals[i] === a).length; onAnswer({ correct: right === d.answer.length, score: right / d.answer.length >= 1 ? 1 : Math.max(0, (right / d.answer.length) - 0.3), response: vals }); };
  if (phase === 'ready') return <Ready text={`Remember the starting value of each box, then apply each change shown. Report the final values.`} onGo={run} />;
  return (
    <div>
      <div class="boxes">{d.init.map((v, i) => <div class={phase === 'ops' && op >= 0 && d.ops[op].box === i ? 'hl' : ''}>{phase === 'init' ? v : phase === 'ops' ? (op >= 0 && d.ops[op].box === i ? (d.ops[op].d > 0 ? '+' : '−') + Math.abs(d.ops[op].d) : '') : phase === 'done' ? <span style={{ color: +vals[i] === d.answer[i] ? 'var(--good)' : 'var(--bad)' }}>{d.answer[i]}</span> : <input inputMode="numeric" aria-label={`Box ${i + 1}`} value={vals[i]} onInput={(e) => { const x = vals.slice(); x[i] = (e.target as HTMLInputElement).value; setVals(x); }} />}</div>)}</div>
      {phase === 'input' && <div class="toolrow" style={{ marginTop: '20px' }}><button class="btn primary" disabled={vals.some((v) => v.trim() === '')} onClick={submit}>Check</button></div>}
    </div>
  );
}

/* ───────── Grid recall (spatial WM / visual recall) ───────── */
export function GridRecallView({ item, onAnswer }: P) {
  const d = item.data as { size: number; cells: number[]; ms: number; delayMs?: number };
  const [phase, setPhase] = useState<'ready' | 'show' | 'wait' | 'input' | 'done'>('ready'); const [sel, setSel] = useState<Set<number>>(new Set()); const alive = useAlive();
  const run = async () => { setPhase('show'); await sleep(d.ms); if (!alive.current) return; if (d.delayMs) { setPhase('wait'); await sleep(d.delayMs); } setPhase('input'); };
  const submit = () => { setPhase('done'); const hits = d.cells.filter((c) => sel.has(c)).length, fa = [...sel].filter((c) => !d.cells.includes(c)).length; const sc = Math.max(0, (hits - fa) / d.cells.length); onAnswer({ correct: hits === d.cells.length && fa === 0, score: sc >= 1 ? 1 : Math.max(0, sc - 0.25), detail: { hits, fa } }); };
  if (phase === 'ready') return <Ready text={`Memorise the ${d.cells.length} highlighted squares${d.delayMs ? ', then wait for a short delay' : ''}, and reproduce the pattern.`} onGo={run} />;
  return (
    <div>
      <p class="muted" style={{ textAlign: 'center', minHeight: '24px' }}>{phase === 'show' ? 'Memorise…' : phase === 'wait' ? 'Hold it in mind…' : phase === 'input' ? `Select ${d.cells.length} squares (${sel.size} chosen)` : ''}</p>
      <div class="memgrid" style={{ gridTemplateColumns: `repeat(${d.size}, 1fr)` }}>{Array.from({ length: d.size * d.size }, (_, i) => {
        const on = phase === 'show' && d.cells.includes(i);
        const cls = phase === 'done' ? (d.cells.includes(i) ? (sel.has(i) ? 'hit' : 'miss') : sel.has(i) ? 'on' : '') : on || (phase === 'input' && sel.has(i)) ? 'on' : '';
        return <button class={cls} style={phase === 'wait' ? { opacity: 0.4 } : undefined} aria-label={`Square ${i + 1}`} onClick={() => { if (phase !== 'input') return; const s = new Set(sel); s.has(i) ? s.delete(i) : s.add(i); setSel(s); haptic('light'); }} />;
      })}</div>
      {phase === 'input' && <div class="toolrow"><button class="btn primary" disabled={!sel.size} onClick={submit}>Check</button></div>}
    </div>
  );
}

/* ───────── Chain calculation ───────── */
export function ChainView({ item, onAnswer }: P) {
  const d = item.data as { start: number; ops: string[]; answer: number; ms: number };
  const [phase, setPhase] = useState<'ready' | 'show' | 'input' | 'done'>('ready'); const [cur, setCur] = useState(''); const [v, setV] = useState(''); const alive = useAlive();
  const run = async () => { setPhase('show'); setCur(String(d.start)); await sleep(d.ms); for (const o of d.ops) { if (!alive.current) return; setCur(''); await sleep(150); setCur(o); await sleep(d.ms); } setPhase('input'); };
  if (phase === 'ready') return <Ready text={`Start with the first number and apply each operation in your head (${d.ops.length} steps).`} onGo={run} />;
  if (phase === 'show') return <div class="spanshow num">{cur}</div>;
  return (
    <form class="stack" onSubmit={(e) => { e.preventDefault(); if (phase === 'input' && v.trim()) { setPhase('done'); onAnswer({ correct: +v === d.answer, response: +v }); } }}>
      <p class="muted" style={{ textAlign: 'center' }}>What is the final result?</p>
      <input class="input num" style={{ fontSize: '24px', textAlign: 'center' }} inputMode="numeric" autoFocus value={v} disabled={phase === 'done'} onInput={(e) => setV((e.target as HTMLInputElement).value)} aria-label="Final result" />
      {phase === 'input' && <button class="btn primary block" type="submit">Check</button>}
      {phase === 'done' && <p class="note" style={{ textAlign: 'center' }}>Correct result: <b>{d.answer}</b></p>}
    </form>
  );
}

/* ───────── Study then quiz (learning new information) ───────── */
export function StudyQuizView({ item, onAnswer }: P) {
  const d = item.data as { text: string; qs: { q: string; o: string[]; a: number }[]; studySeconds: number; delay?: boolean };
  const [phase, setPhase] = useState<'study' | 'delay' | 'quiz' | 'done'>('study'); const [left, setLeft] = useState(Math.round(d.studySeconds)); const [qi, setQi] = useState(0); const [right, setRight] = useState(0); const [pick, setPick] = useState<number | null>(null);
  const [mathQ] = useState(() => { const r = new RNG(item.key + 'd'); return Array.from({ length: 6 }, () => { const a = r.int(12, 49), b = r.int(3, 9); return { t: `${a} + ${b}`, v: a + b }; }); }); const [mi, setMi] = useState(0); const [mv, setMv] = useState('');
  useEffect(() => { if (phase !== 'study') return; const t = setInterval(() => setLeft((x) => { if (x <= 1) { clearInterval(t); setPhase(d.delay ? 'delay' : 'quiz'); return 0; } return x - 1; }), 1000); return () => clearInterval(t); }, [phase]);
  if (phase === 'study') return <div class="stack"><article class="passage"><p>{d.text}</p></article><div class="row spread"><span class="timerbig">{left}s</span><button class="btn primary" onClick={() => setPhase(d.delay ? 'delay' : 'quiz')}>I’m ready</button></div></div>;
  if (phase === 'delay') return <form class="stack" onSubmit={(e) => { e.preventDefault(); setMv(''); if (mi + 1 >= mathQ.length) setPhase('quiz'); else setMi(mi + 1); }}><p class="muted" style={{ textAlign: 'center' }}>Quick distraction: solve these sums ({mi + 1}/{mathQ.length}).</p><div class="mathbig">{mathQ[mi].t} =</div><input class="input num" inputMode="numeric" autoFocus value={mv} onInput={(e) => setMv((e.target as HTMLInputElement).value)} aria-label="Sum" /><button class="btn block" type="submit">Next</button></form>;
  const q = d.qs[qi];
  return (
    <div>
      <p class="faint">Question {qi + 1} of {d.qs.length}</p>
      <div class="prompt" style={{ fontSize: '18px' }}>{q.q}</div>
      <div class="choices list">{q.o.map((o, i) => <button class={'choice ' + (pick !== null ? (i === q.a ? 'right' : i === pick ? 'wrong' : 'dim') : '')} disabled={pick !== null} onClick={() => { setPick(i); const r2 = right + (i === q.a ? 1 : 0); setRight(r2); setTimeout(() => { setPick(null); if (qi + 1 < d.qs.length) setQi(qi + 1); else { setPhase('done'); const sc = r2 / d.qs.length; onAnswer({ correct: sc >= 0.75, score: sc, detail: { right: r2, n: d.qs.length } }); } }, 700); }}><span class="k">{'ABCD'[i]}</span>{o}</button>)}</div>
    </div>
  );
}

/* ───────── Paired associates ───────── */
export function PairsView({ item, onAnswer }: P) {
  const d = item.data as { cues: string[]; targets: string[]; studyMs: number; delaySeconds: number };
  const [phase, setPhase] = useState<'ready' | 'study' | 'delay' | 'test' | 'done'>('ready'); const [k, setK] = useState(0); const [right, setRight] = useState(0); const [pick, setPick] = useState<string | null>(null); const alive = useAlive();
  const order = useRef(new RNG(item.key).shuffle(d.cues.map((_, i) => i))).current;
  const run = async () => { setPhase('study'); for (let i = 0; i < d.cues.length; i++) { if (!alive.current) return; setK(i); await sleep(d.studyMs); } if (d.delaySeconds) { setPhase('delay'); await sleep(d.delaySeconds * 1000); } setK(0); setPhase('test'); };
  if (phase === 'ready') return <Ready text={`${d.cues.length} pairs will appear. Build a vivid image linking each pair.`} onGo={run} />;
  if (phase === 'study') return <div class="trialstage"><div><div class="faint num">{k + 1} / {d.cues.length}</div><div class="big" style={{ fontSize: '36px', marginTop: '10px' }}>{d.cues[k]} <span class="faint">—</span> {d.targets[k]}</div></div></div>;
  if (phase === 'delay') return <div class="trialstage"><div><p class="muted">Short delay…</p><div class="breakcard"><div class="breath" /></div></div></div>;
  const qi = order[k]; const opts = new RNG(item.key + k).shuffle([d.targets[qi], ...new RNG(item.key + 'x' + k).sample(d.targets.filter((t) => t !== d.targets[qi]), Math.min(5, d.targets.length - 1))]);
  return (
    <div>
      <p class="faint">{k + 1} / {d.cues.length}</p>
      <div class="prompt">What was paired with <b>{d.cues[qi]}</b>?</div>
      <div class="wordgrid">{opts.map((o) => <button class={pick ? (o === d.targets[qi] ? 'right' : o === pick ? 'fa' : '') : ''} disabled={!!pick} onClick={() => { setPick(o); const r2 = right + (o === d.targets[qi] ? 1 : 0); setRight(r2); haptic('light'); setTimeout(() => { setPick(null); if (k + 1 < d.cues.length) setK(k + 1); else { setPhase('done'); const sc = r2 / d.cues.length; onAnswer({ correct: sc >= 0.8, score: sc, detail: { right: r2, n: d.cues.length } }); } }, 550); }}>{o}</button>)}</div>
    </div>
  );
}

/* ───────── Word list recognition (with optional filled delay) ───────── */
export function WordListView({ item, onAnswer }: P) {
  const d = item.data as { words: string[]; lures: string[]; studyMs: number; distract: number };
  const [phase, setPhase] = useState<'ready' | 'study' | 'distract' | 'test' | 'done'>('ready'); const [k, setK] = useState(0); const [sel, setSel] = useState<Set<string>>(new Set()); const alive = useAlive();
  const [left, setLeft] = useState(d.distract); const [mq, setMq] = useState(() => mkq(item.key, 0)); const [mv, setMv] = useState(''); const [mn, setMn] = useState(0);
  const all = useRef(new RNG(item.key).shuffle([...d.words, ...d.lures])).current;
  const run = async () => { setPhase('study'); for (let i = 0; i < d.words.length; i++) { if (!alive.current) return; setK(i); await sleep(d.studyMs); } if (d.distract) setPhase('distract'); else setPhase('test'); };
  useEffect(() => { if (phase !== 'distract') return; const t = setInterval(() => setLeft((x) => { if (x <= 1) { clearInterval(t); setPhase('test'); return 0; } return x - 1; }), 1000); return () => clearInterval(t); }, [phase]);
  if (phase === 'ready') return <Ready text={`Study ${d.words.length} words${d.distract ? `, then solve sums for ${d.distract} seconds` : ''}, then pick out the studied words.`} onGo={run} />;
  if (phase === 'study') return <div class="trialstage"><div><div class="faint num">{k + 1} / {d.words.length}</div><div class="big" style={{ fontSize: '42px', marginTop: '10px' }}>{d.words[k]}</div></div></div>;
  if (phase === 'distract') return <form class="stack" onSubmit={(e) => { e.preventDefault(); setMv(''); setMn(mn + 1); setMq(mkq(item.key, mn + 1)); }}><p class="muted" style={{ textAlign: 'center' }}>Solve sums · {left}s</p><div class="mathbig">{mq.t} =</div><input class="input num" inputMode="numeric" autoFocus value={mv} onInput={(e) => setMv((e.target as HTMLInputElement).value)} aria-label="Sum" /><button class="btn block" type="submit">Next</button></form>;
  const submit = () => { setPhase('done'); const hits = d.words.filter((w) => sel.has(w)).length, fa = [...sel].filter((w) => !d.words.includes(w)).length; const sc = Math.max(0, (hits - fa) / d.words.length); onAnswer({ correct: sc >= 0.8, score: sc, detail: { hits, fa, n: d.words.length } }); };
  return (
    <div>
      <p class="muted">Select every word you studied ({sel.size} selected).</p>
      <div class="wordgrid">{all.map((w) => <button aria-pressed={phase !== 'done' && sel.has(w)} class={phase === 'done' ? (d.words.includes(w) ? (sel.has(w) ? 'right' : 'miss') : sel.has(w) ? 'fa' : '') : ''} disabled={phase === 'done'} onClick={() => { const s = new Set(sel); s.has(w) ? s.delete(w) : s.add(w); setSel(s); haptic('light'); }}>{w}</button>)}</div>
      {phase === 'test' && <div class="answerbar"><button class="btn primary block" onClick={submit}>Check</button></div>}
    </div>
  );
}
function mkq(seed: string, i: number) { const r = new RNG(seed + 'q' + i); const a = r.int(11, 79), b = r.int(3, 19); return { t: `${a} + ${b}`, v: a + b }; }

/* ───────── Memory palace / peg method ───────── */
export function PalaceView({ item, onAnswer }: P) {
  const d = item.data as { loci: string[]; items: string[]; studyMs: number; peg?: boolean };
  const [phase, setPhase] = useState<'ready' | 'study' | 'test' | 'done'>('ready'); const [k, setK] = useState(0); const [ans, setAns] = useState<string[]>([]); const alive = useAlive();
  const pool = useRef(new RNG(item.key).shuffle(d.items)).current;
  const run = async () => { setPhase('study'); for (let i = 0; i < d.items.length; i++) { if (!alive.current) return; setK(i); await sleep(d.studyMs); } setK(0); setPhase('test'); };
  if (phase === 'ready') return <Ready text={d.peg ? 'Each item will be paired with a number peg. Imagine the item and the peg interacting.' : 'Walk through a house: at each location, place the item in a vivid scene.'} onGo={run} />;
  if (phase === 'study') return <div class="trialstage"><div><div class="faint">{d.peg ? 'Peg' : 'Location'} {k + 1} / {d.items.length}</div><div class="muted" style={{ fontSize: '20px', marginTop: '10px' }}>{d.loci[k]}</div><div class="big" style={{ fontSize: '40px', marginTop: '6px', color: 'var(--accent)' }}>{d.items[k]}</div></div></div>;
  return (
    <div>
      <p class="muted">What did you place at: <b>{d.loci[Math.min(k, d.loci.length - 1)]}</b>?</p>
      <div class="entry">{ans.map((a, i) => <span class={phase === 'done' ? (a === d.items[i] ? 'good' : 'bad') : ''} style={{ fontSize: '14px' }}>{a}</span>)}</div>
      {phase === 'test' && <div class="wordgrid">{pool.map((w) => <button disabled={ans.includes(w)} onClick={() => { const a = [...ans, w]; setAns(a); setK(a.length); haptic('light'); if (a.length === d.items.length) { setPhase('done'); const right = a.filter((x, i) => x === d.items[i]).length; onAnswer({ correct: right === d.items.length, score: right / d.items.length >= 1 ? 1 : Math.max(0, right / d.items.length - 0.2), detail: { right } }); } }}>{w}</button>)}</div>}
      {phase === 'test' && ans.length > 0 && <div class="toolrow"><button class="btn" onClick={() => { setAns(ans.slice(0, -1)); setK(ans.length - 1); }}>Undo</button></div>}
    </div>
  );
}

/* ───────── Name–face association ───────── */
export function FacesView({ item, onAnswer }: P) {
  const d = item.data as { names: string[]; jobs: string[]; faces: string[]; studyMs: number };
  const [phase, setPhase] = useState<'ready' | 'study' | 'test' | 'done'>('ready'); const [k, setK] = useState(0); const alive = useAlive();
  const order = useRef(new RNG(item.key).shuffle(d.names.map((_, i) => i))).current;
  const [sel, setSel] = useState<string[]>(d.names.map(() => '')); const [jsel, setJsel] = useState<string[]>(d.names.map(() => ''));
  const run = async () => { setPhase('study'); for (let i = 0; i < d.names.length; i++) { if (!alive.current) return; setK(i); await sleep(d.studyMs); } setPhase('test'); };
  if (phase === 'ready') return <Ready text={`Meet ${d.names.length} people. Link each name${d.jobs.length ? ' and job' : ''} to a facial feature.`} onGo={run} />;
  if (phase === 'study') return <div class="trialstage"><div><div style={{ width: '170px', margin: '0 auto' }} dangerouslySetInnerHTML={{ __html: d.faces[k] }} /><div class="big" style={{ fontSize: '32px' }}>{d.names[k]}</div>{d.jobs.length > 0 && <div class="muted" style={{ fontSize: '18px' }}>{d.jobs[k]}</div>}</div></div>;
  const submit = () => { setPhase('done'); let right = 0, tot = 0; order.forEach((fi, pos) => { tot++; if (sel[pos] === d.names[fi]) right++; if (d.jobs.length) { tot++; if (jsel[pos] === d.jobs[fi]) right++; } }); const sc = right / tot; onAnswer({ correct: sc >= 0.8, score: sc, detail: { right, tot } }); };
  return (
    <div>
      <div class="facegrid">{order.map((fi, pos) => (
        <div class="fc"><div dangerouslySetInnerHTML={{ __html: d.faces[fi] }} />
          <select value={sel[pos]} disabled={phase === 'done'} style={phase === 'done' ? { borderColor: sel[pos] === d.names[fi] ? 'var(--good)' : 'var(--bad)' } : undefined} onChange={(e) => { const s = sel.slice(); s[pos] = (e.target as HTMLSelectElement).value; setSel(s); }} aria-label="Name"><option value="">Name…</option>{d.names.map((n) => <option>{n}</option>)}</select>
          {d.jobs.length > 0 && <select value={jsel[pos]} disabled={phase === 'done'} style={phase === 'done' ? { borderColor: jsel[pos] === d.jobs[fi] ? 'var(--good)' : 'var(--bad)' } : undefined} onChange={(e) => { const s = jsel.slice(); s[pos] = (e.target as HTMLSelectElement).value; setJsel(s); }} aria-label="Job"><option value="">Job…</option>{d.jobs.map((n) => <option>{n}</option>)}</select>}
          {phase === 'done' && <div class="note">{d.names[fi]}{d.jobs.length ? ' · ' + d.jobs[fi] : ''}</div>}
        </div>
      ))}</div>
      {phase === 'test' && <div class="answerbar"><button class="btn primary block" disabled={sel.some((s) => !s)} onClick={submit}>Check</button></div>}
    </div>
  );
}
