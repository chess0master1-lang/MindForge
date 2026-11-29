import { useEffect, useRef, useState } from 'preact/hooks';
import type { CustomItem } from '../../core/types';
import type { ViewProps } from './standard';
import type { SpeedData } from '../../exercises/gens/speed';
import { speedScore } from '../../core/adaptive';
import { deviceClass, getProfile, mutate } from '../../core/profile';
import { haptic } from '../fx';

type P = ViewProps<CustomItem>;
const now = () => performance.now();

/**
 * Simple-RT calibration (once per device/input class). The measured baseline captures touchscreen,
 * keyboard and display latency plus motor time, and is used to adjust speed targets so results
 * compare fairly across devices.
 */
function Calibrate({ onDone }: { onDone: (ms: number) => void }) {
  const [n, setN] = useState(0); const [show, setShow] = useState(false); const t0 = useRef(0); const rts = useRef<number[]>([]); const timer = useRef<any>();
  const arm = () => { setShow(false); timer.current = setTimeout(() => { t0.current = now(); setShow(true); }, 700 + Math.random() * 1300); };
  useEffect(() => { arm(); return () => clearTimeout(timer.current); }, []);
  const hit = () => {
    if (!show) { clearTimeout(timer.current); arm(); return; } // too early → re-arm
    rts.current.push(now() - t0.current); const k = n + 1; setN(k); haptic('light');
    if (k >= 8) { const s = rts.current.slice(2).sort((a, b) => a - b); onDone(s[Math.floor(s.length / 2)]); } else arm();
  };
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); hit(); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  return (
    <div class="howto">
      <h3>Quick device calibration</h3>
      <p>Tap (or press Space) as soon as the circle appears. This measures your device’s touch/keyboard and display latency so speed scores are fair across your iPhone and computer. {n}/8</p>
      <button class="trialstage" style={{ width: '100%', minHeight: '220px', borderRadius: '24px', background: 'var(--surface)', border: '1px solid var(--line)' }} onPointerDown={(e) => { e.preventDefault(); hit(); }} aria-label="Tap target">{show ? <span class="dot go" /> : <span class="faint">wait…</span>}</button>
    </div>
  );
}

export function SpeedView({ item, onAnswer, answered }: P) {
  const d = item.data as SpeedData;
  const dev = deviceClass(); const base = getProfile().rtBase[dev];
  const [phase, setPhase] = useState<'cal' | 'ready' | 'count' | 'run' | 'count?' | 'done'>(base ? 'ready' : 'cal');
  const [ti, setTi] = useState(0); const [cd, setCd] = useState(3); const [fb, setFb] = useState<'' | 'good' | 'bad'>(''); const [left, setLeft] = useState(d.seconds);
  const res = useRef<{ c: boolean; rt: number; cond?: string }[]>([]); const shownAt = useRef(0); const endAt = useRef(0); const lock = useRef(false); const winTimer = useRef<any>(); const [cnt, setCnt] = useState(''); const tiRef = useRef(0); const doneRef = useRef(false);
  const gng = d.mode === 'gonogo';
  const start = () => { setPhase('count'); let c = 3; setCd(3); const t = setInterval(() => { c--; if (c <= 0) { clearInterval(t); setPhase('run'); endAt.current = now() + d.seconds * 1000; show(0); } else setCd(c); }, 650); };
  const show = (i: number) => {
    if (i >= d.trials.length || now() >= endAt.current) { end(); return; }
    setTi(i); tiRef.current = i; shownAt.current = now(); lock.current = false;
    if (gng) { clearTimeout(winTimer.current); winTimer.current = setTimeout(() => respond(-1), d.window || 800); }
  };
  const respond = (choice: number) => {
    if (lock.current || doneRef.current) return; lock.current = true; clearTimeout(winTimer.current);
    const t = d.trials[tiRef.current]; const rt = now() - shownAt.current;
    const correct = gng ? (choice === -1 ? t.a === -1 : t.a !== -1) : choice === t.a;
    res.current.push({ c: correct, rt: gng && choice === -1 ? 0 : rt, cond: t.c });
    if (choice !== -1 || gng) { setFb(correct ? 'good' : 'bad'); if (!correct) haptic('error'); }
    setTimeout(() => setFb(''), 140);
    setTimeout(() => { if (!doneRef.current) show(tiRef.current + 1); }, (d.isi ?? 250) + (gng ? 100 : 0));
  };
  const end = () => { clearTimeout(winTimer.current); doneRef.current = true; if (d.countQuestion) setPhase('count?'); else finish(); };
  const finish = (countOk = true) => {
    setPhase('done');
    const r = res.current; const n = r.length || 1;
    const acc = r.filter((x) => x.c).length / n;
    const rts = r.filter((x) => x.c && x.rt > 0).map((x) => x.rt).sort((a, b) => a - b);
    const med = rts.length ? rts[Math.floor(rts.length / 2)] : 9999;
    const latencyAdj = Math.max(-60, Math.min(250, (getProfile().rtBase[dev] || 300) - 300));
    const target = d.targetRt + latencyAdj;
    let score = speedScore(acc, med, target, d.chance || 0.5);
    if (gng) { const go = r.filter((x) => x.cond === 'go'), ng = r.filter((x) => x.cond === 'nogo'); const hit = go.length ? go.filter((x) => x.c).length / go.length : 1, cr = ng.length ? ng.filter((x) => x.c).length / ng.length : 1; score = speedScore((hit + cr) / 2, med, target, 0.5); }
    if (!countOk) score *= 0.6;
    // interference cost for conflict tasks
    const cond = (c: string) => { const xs = r.filter((x) => x.cond === c && x.c && x.rt > 0).map((x) => x.rt).sort((a, b) => a - b); return xs.length ? xs[Math.floor(xs.length / 2)] : null; };
    const inc = cond('incongruent') ?? cond('anti') ?? cond('letter'); const con = cond('congruent') ?? cond('pro') ?? cond('number');
    onAnswer({ correct: score >= 0.55, score, rtMs: r.reduce((s, x) => s + x.rt, 0), detail: { trials: r.length, acc: Math.round(acc * 100), medianRt: Math.round(med), ...(inc && con ? { cost: Math.round(inc - con) } : {}), latencyAdj: Math.round(latencyAdj) } });
  };
  useEffect(() => { if (phase !== 'run') return; const t = setInterval(() => setLeft(Math.max(0, Math.ceil((endAt.current - now()) / 1000))), 250); return () => clearInterval(t); }, [phase]);
  useEffect(() => {
    if (phase !== 'run') return;
    const k = (e: KeyboardEvent) => { if (e.repeat) return; const i = d.keys.findIndex((x) => x.toLowerCase() === e.key.toLowerCase()); if (i >= 0) { e.preventDefault(); respond(gng ? 0 : i); } };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  });
  useEffect(() => () => { clearTimeout(winTimer.current); doneRef.current = true; }, []);
  if (phase === 'cal') return <Calibrate onDone={(ms) => { mutate((p) => { p.rtBase[dev] = Math.round(ms); }); setPhase('ready'); }} />;
  if (phase === 'ready') return <div class="howto"><p>{item.prompt}</p><p class="faint" style={{ marginTop: '-10px' }}>{d.seconds} seconds · be fast <b>and</b> accurate — guessing lowers your score.{d.keys[0] !== ' ' ? ` Keys: ${d.keys.map((k, i) => `${d.options[i]} = ${k.replace('Arrow', '')}`).join(', ')}` : ' Key: Space'}</p><button class="btn primary" onClick={start}>Start</button></div>;
  if (phase === 'count') return <div class="trialstage"><div class="countdown num">{cd}</div></div>;
  if (phase === 'count?') return <form class="stack howto" onSubmit={(e) => { e.preventDefault(); const truth = d.trials.slice(0, res.current.length).filter((t) => t.s.includes('★')).length; finish(+cnt === truth); }}><p>{d.countQuestion!.text}</p><input class="input num" inputMode="numeric" autoFocus value={cnt} onInput={(e) => setCnt((e.target as HTMLInputElement).value)} aria-label="Count" /><button class="btn primary block" type="submit">Submit</button></form>;
  if (phase === 'done' || answered) { const r = res.current; const acc = r.length ? r.filter((x) => x.c).length / r.length : 0; const rts = r.filter((x) => x.c && x.rt > 0).map((x) => x.rt).sort((a, b) => a - b); return <div class="stat3"><div><b>{r.length}</b><span>trials</span></div><div><b>{Math.round(acc * 100)}%</b><span>accuracy</span></div><div><b>{rts.length ? Math.round(rts[Math.floor(rts.length / 2)]) : '—'}</b><span>median ms</span></div></div>; }
  const t = d.trials[ti];
  return (
    <div>
      <div class="row spread"><span class="faint num">{left}s</span><span class="faint num">{res.current.length} done</span></div>
      {d.key && <div dangerouslySetInnerHTML={{ __html: d.key }} />}
      <div class={'trialstage ' + (fb === 'good' ? 'flash-good' : fb === 'bad' ? 'flash-bad' : '')} style={{ borderRadius: '24px' }} onPointerDown={gng ? (e) => { e.preventDefault(); respond(0); } : undefined} dangerouslySetInnerHTML={{ __html: t?.s || '' }} />
      {gng ? <div class="respbar"><button class="btn" onPointerDown={(e) => { e.preventDefault(); respond(0); }}>Tap</button></div> : (
        <div class={'respbar' + (d.layout === 'pad' ? ' pad' : '')}>{d.options.map((o, i) => <button class="btn" onPointerDown={(e) => { e.preventDefault(); respond(i); }}>{o}{d.keys[i] && d.keys[i].length === 1 && <kbd>{d.keys[i].toUpperCase()}</kbd>}</button>)}</div>
      )}
    </div>
  );
}
