import { useEffect, useRef, useState } from 'preact/hooks';
import type { Item, ItemResult } from '../core/types';
import type { Driver, Summary, AssessmentDriver, RoutineDriver } from '../core/drivers';
import type { Planned } from '../core/session';
import { makeItem, seenSet } from '../core/session';
import { EX } from '../exercises/registry';
import { CAT } from '../exercises/categories';
import { accuracyScore } from '../core/adaptive';
import { addTime, getProfile } from '../core/profile';
import { ItemView, SELF_PROMPT } from './ItemView';
import type { Answer } from './views/standard';
import { Icon, CatIcon } from './icons';
import { catStyle, fmtMin, levelText, tierName, EvBadge, Ring } from './common';
import { Crystal } from './crystal';
import { haptic, tone } from './fx';
import { Rotatable3D } from './Rotatable3D';

type Phase = 'intro' | 'item' | 'feedback' | 'break' | 'summary';
interface Intro { kind: 'block' | 'new'; title: string; sub: string; body: string; benefit?: string; cat: string }

export function Player({ driver, onExit }: { driver: Driver; onExit: () => void }) {
  const [phase, setPhase] = useState<Phase>('item');
  const [pl, setPl] = useState<Planned | null>(null);
  const [item, setItem] = useState<Item | null>(null);
  const [res, setRes] = useState<(ItemResult & { a: Answer }) | null>(null);
  const [paused, setPaused] = useState(false);
  const [hint, setHint] = useState(false);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [tick, setTick] = useState(0);
  const t0 = useRef(performance.now()); const pausedAt = useRef<number | null>(null); const pausedTotal = useRef(0);
  const [nonce, setNonce] = useState(0);
  const [intro, setIntro] = useState<Intro | null>(null);
  const lastBlock = useRef(-1); const introSeen = useRef(new Set<string>());

  const load = (p: Planned) => {
    const def = EX[p.exId];
    const { item: it, seed } = makeItem(def, p.level, p.seed, seenSet(), p.family);
    setPl({ ...p, seed }); setItem(it); setRes(null); setHint(false); setNonce((n) => n + 1);
    // orientation cards: a new routine block, or the first ever item of an exercise type
    let next: Intro | null = null;
    if (driver.kind === 'routine') {
      const rd = driver as RoutineDriver;
      if (rd.bi !== lastBlock.current) {
        lastBlock.current = rd.bi; const b = rd.r.blocks[rd.bi];
        if (b) next = { kind: 'block', cat: b.cat, title: b.cat === 'review' ? 'Review of past mistakes' : CAT[b.cat].name, sub: `Block ${rd.bi + 1} of ${rd.r.blocks.length} · about ${Math.round(b.minutes)} min`, body: b.cat === 'review' ? 'New, structurally similar versions of problems you previously missed. Mastery requires three spaced successes.' : CAT[b.cat].blurb };
      }
    }
    if (!getProfile().ex[p.exId] && !introSeen.current.has(p.exId) && driver.kind !== 'assessment') {
      introSeen.current.add(p.exId);
      next = { kind: 'new', cat: def.category, title: def.name, sub: next ? next.title + ' · new exercise' : 'New exercise', body: def.description, benefit: def.primary };
    }
    setIntro(next); setPhase(next ? 'intro' : 'item');
    t0.current = performance.now(); pausedTotal.current = 0;
    document.querySelector('.pbody')?.scrollTo({ top: 0 });
  };
  const beginItem = () => { if (pendingStart.current) { pendingStart.current = false; advance(); return; } setPhase('item'); t0.current = performance.now(); pausedTotal.current = 0; };
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const advance = () => {
    const n = driver.next();
    if (n === null) { finish(); return; }
    if (n === 'break') { setPhase('break'); return; }
    load(n);
  };
  const finish = () => {
    if (driver.kind === 'assessment') (driver as AssessmentDriver).finish();
    setSummary(driver.summary()); setPhase('summary'); tone('done');
  };
  useEffect(() => {
    if (driver.kind === 'assessment') {
      const base = driver.title.startsWith('Baseline');
      setIntro({ kind: 'block', cat: 'fluid', title: driver.title, sub: base ? 'About 20–25 minutes · 10 domains' : 'About 20–25 minutes · alternate forms', body: base ? 'A short adaptive check across reasoning, memory, spatial, speed, maths, verbal, attention and critical thinking. It sets your starting difficulty in every exercise. It is an internal estimate on MindForge’s own scale, not an IQ test, and gives no IQ score or percentile. Do your best without notes; you can pause at any time.' : 'A re-measurement using formats you have practised least, so practice effects inflate the result less. Compare it with your baseline on the Progress page.' });
      setPhase('intro'); pendingStart.current = true; return;
    }
    advance();
  }, []);
  const pendingStart = useRef(false);

  // keep the screen awake during training (Safari 16.4+, Chromium)
  useEffect(() => {
    let lock: any = null;
    const req = async () => { try { lock = await (navigator as any).wakeLock?.request('screen'); } catch { /* unsupported */ } };
    void req(); const vis = () => { if (document.visibilityState === 'visible') void req(); else setPaused(true); };
    document.addEventListener('visibilitychange', vis);
    return () => { document.removeEventListener('visibilitychange', vis); try { lock?.release(); } catch { /* */ } };
  }, []);
  useEffect(() => {
    if (paused) pausedAt.current = performance.now();
    else if (pausedAt.current !== null) { pausedTotal.current += performance.now() - pausedAt.current; pausedAt.current = null; }
  }, [paused]);
  useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 1000); return () => clearInterval(t); }, []);

  const activeMs = () => performance.now() - t0.current - pausedTotal.current - (pausedAt.current ? performance.now() - pausedAt.current : 0);
  const onAnswer = (a: Answer) => {
    if (!item || !pl || res) return;
    const def = EX[pl.exId];
    const rt = a.rtMs ?? activeMs();
    const score = a.score ?? accuracyScore(a.correct, rt, item.estSeconds, hint, driver.timed);
    const r: ItemResult = { score, correct: a.correct, rtMs: rt, hint, detail: a.detail, response: a.response };
    driver.onResult(pl, item, r, Math.max(rt, activeMs()));
    setRes({ ...r, a }); setPhase('feedback');
    if (def.scoring !== 'open') { haptic(a.correct ? 'success' : 'error'); tone(a.correct ? 'good' : 'bad'); }
    if (driver.timed && a.correct) setTimeout(() => advanceRef.current(), 900);
  };
  const advanceRef = useRef(advance); advanceRef.current = advance;

  // timed challenge countdown for simple item types
  const simple = item && ['choice', 'numeric', 'text', 'multi', 'order'].includes(item.kind);
  const limit = item ? (item.timeLimit && driver.timed ? Math.min(item.timeLimit, (item.estSeconds || 30) * 1.6) : (item.estSeconds || 30) * 1.6) : 0;
  const elapsed = Math.floor(activeMs() / 1000); void tick;
  useEffect(() => { if (driver.timed && simple && phase === 'item' && !paused && elapsed >= limit && !res) onAnswer({ correct: false, response: 'timeout' }); }, [tick]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setPaused((p) => !p); return; }
      if (phase === 'feedback' && (e.key === 'Enter' || (e.key === ' ' && !(e.target as HTMLElement)?.closest('input,textarea')))) { e.preventDefault(); advance(); }
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  });

  const def = pl ? EX[pl.exId] : null;
  const prog = driver.progress();
  const rem = driver.remainingMs?.();
  const similar = () => { if (!pl || !item) return; load({ ...pl, seed: pl.exId + '-sim-' + Date.now().toString(36), family: item.family }); };
  const skip = () => { if (!pl) return; driver.onSkip?.(pl); advance(); };
  const replace = () => { if (!pl || !driver.replace) return; const n = driver.replace(pl); if (n) load(n); };

  if (phase === 'summary' && summary) return <div class="player"><div class="pbody"><SummaryView s={summary} onDone={onExit} /></div></div>;
  return (
    <div class="player" role="dialog" aria-label={driver.title}>
      <div class="ptop">
        <button class="iconbtn" aria-label="Pause" onClick={() => setPaused(true)}>{Icon.pause()}</button>
        <div class="ttl">
          <b>{phase === 'break' ? 'Break' : def ? def.name : driver.title}</b>
          <span>{driver.label(pl)}{rem !== undefined && rem > 0 ? ` · ${Math.ceil(rem / 60000)} min left in block` : ''}</span>
          <div class="pbar" aria-hidden="true"><i style={{ width: `${Math.round(prog * 100)}%` }} /></div>
        </div>
        {driver.timed && simple && phase === 'item' ? <span class="pill num" style={{ color: limit - elapsed < 6 ? 'var(--bad)' : undefined }}>{Icon.clock({ size: 14 })}{Math.max(0, Math.ceil(limit - elapsed))}s</span> : <button class="iconbtn" aria-label="Skip this item" title="Skip" onClick={skip} disabled={phase !== 'item'}>{Icon.skip()}</button>}
      </div>
      <div class="pbody" onTouchStart={(e) => { swipe.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }} onTouchEnd={(e) => { const s0 = swipe.current; swipe.current = null; if (!s0 || phase !== 'feedback') return; const dx = e.changedTouches[0].clientX - s0.x, dy = e.changedTouches[0].clientY - s0.y; if (dx < -80 && Math.abs(dy) < 50) advance(); }}>
        {phase === 'intro' && intro ? <IntroCard intro={intro} onGo={beginItem} /> : phase === 'break' ? <BreakView onDone={() => { const n = driver.next(); if (n === null) finish(); else if (n !== 'break') load(n); }} /> : item && def && (
          <div class="stage cat" style={catStyle(def.category)} key={nonce}>
            <div class="row spread" style={{ marginTop: '4px' }}>
              <span class="cat pill" style={catStyle(def.category)}>{CatIcon[def.category]({ size: 14 })}{CAT[def.category].short}</span>
              <span class="lvltag">Level {levelText(pl!.level)}{pl?.mode === 'review' ? ' · review' : ''}</span>
            </div>
            {!(item.kind === 'custom' && SELF_PROMPT.has(item.view)) && <h2 class="prompt" dangerouslySetInnerHTML={{ __html: item.prompt }} />}
            {item.kind === 'custom' && SELF_PROMPT.has(item.view) && <div style={{ height: '14px' }} />}
            <ItemView item={item} onAnswer={onAnswer} answered={!!res} timed={driver.timed} />
            {phase === 'item' && hint && item.explain.steps[0] && <div class="fb" style={{ marginTop: '14px' }}><div class="verdict" style={{ fontSize: '15px' }}>{Icon.bulb({ size: 18 })} Hint</div><p class="muted" style={{ marginTop: '6px' }} dangerouslySetInnerHTML={{ __html: item.explain.steps[0] }} /></div>}
            {phase === 'item' && (
              <div class="row" style={{ justifyContent: 'center', marginTop: '18px', gap: '6px', flexWrap: 'wrap' }}>
                {!hint && def.scoring === 'accuracy' && item.kind !== 'custom' && item.explain.steps.length > 1 && <button class="btn ghost sm" onClick={() => setHint(true)}>{Icon.bulb()}Hint</button>}
                {driver.replace && <button class="btn ghost sm" onClick={replace}>{Icon.swap()}Different exercise</button>}
              </div>
            )}
            {phase === 'feedback' && res && <Feedback item={item} res={res} scoring={def.scoring} onNext={advance} onSimilar={similar} />}
          </div>
        )}
      </div>
      {paused && (
        <div class="scrim" style={{ alignItems: 'center' }}>
          <div class="sheet" style={{ borderRadius: '28px', maxWidth: '420px', margin: '16px' }}>
            <h2 class="display" style={{ fontSize: '26px', textAlign: 'center', margin: '8px 0 6px' }}>Paused</h2>
            <p class="muted" style={{ textAlign: 'center', marginBottom: '18px' }}>Your progress is saved automatically.</p>
            <div class="stack">
              <button class="btn primary block" onClick={() => setPaused(false)}>{Icon.play()}Resume</button>
              {driver.kind === 'routine' && <button class="btn block" onClick={() => { (driver as RoutineDriver).skipBlock(); setPaused(false); advance(); }}>Skip this block</button>}
              <button class="btn block" onClick={() => { setPaused(false); finish(); }}>End session & see summary</button>
              <button class="btn ghost block" onClick={() => { addTime(0); onExit(); }}>Leave without summary</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Typographic minus signs for negative numbers in generated text. */
export const typeset = (s: string) => s.replace(/(^|[\s(=,:;\[])-(?=\d)/g, '$1−');

function Feedback({ item, res, scoring, onNext, onSimilar }: { item: Item; res: ItemResult & { a: Answer }; scoring: string; onNext: () => void; onSimilar: () => void }) {
  const ok = res.correct; const open = scoring === 'open';
  const ww = item.kind === 'choice' && !ok && typeof res.a.response === 'number' ? item.explain.whyWrong?.[res.a.response as number] : undefined;
  const speedish = scoring === 'speed' || (item.kind === 'custom' && res.detail);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { setTimeout(() => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 80); }, []);
  return (
    <div class={'fb ' + (open ? 'ok' : ok ? 'ok' : 'no')} role="status" ref={ref}>
      <div class="verdict">
        <span class="dot">{open || ok ? Icon.check() : Icon.x()}</span>
        {open ? 'Saved' : ok ? (res.score >= 0.95 ? 'Correct' : 'Correct') : res.a.response === 'timeout' ? 'Time’s up' : 'Not quite'}
        {speedish && !open && <span class="faint num" style={{ marginLeft: 'auto', fontSize: '14px' }}>score {Math.round(res.score * 100)}</span>}
      </div>
      {res.detail && Object.keys(res.detail).length > 0 && scoring === 'speed' && <p class="note">{Object.entries(res.detail).filter(([k]) => ['acc', 'medianRt', 'cost', 'trials'].includes(k) || k.endsWith('Hits') || k.endsWith('FA')).map(([k, v]) => `${({ acc: 'accuracy %', medianRt: 'median RT (ms)', cost: 'interference cost (ms)', trials: 'trials' } as Record<string, string>)[k] || k}: ${v}`).join(' · ')}</p>}
      {ww && <p class="ww"><b>Why your choice fails:</b> {ww}</p>}
      {(!ok || item.kind !== 'custom' || open) && <ol>{item.explain.steps.map((s) => <li dangerouslySetInnerHTML={{ __html: typeset(s) }} />)}</ol>}
      {item.extra?.cubes3d && <div class="explore"><p class="note" style={{ margin: '0 0 6px' }}>Explore: drag each object to rotate it in 3D.</p><div class="explore3d">{item.extra.cubes3d.filter((c, i) => i === 0 || c.label.includes('same') || (typeof res.a.response === 'number' && i === (res.a.response as number) + 1)).map((c) => <Rotatable3D cubes={c.cubes} size={150} label={c.label} />)}</div></div>}
      <div class="principle"><b>Principle</b><span dangerouslySetInnerHTML={{ __html: item.explain.principle }} /></div>
      <div class="acts">
        {!ok && !open && <button class="btn" onClick={onSimilar}>{Icon.refresh()}Similar problem</button>}
        <button class="btn primary" onClick={onNext}>Continue {Icon.chev()}</button>
      </div>
    </div>
  );
}

function IntroCard({ intro, onGo }: { intro: Intro; onGo: () => void }) {
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onGo(); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  const style = intro.cat === 'review' ? ({ '--h': '45' } as any) : catStyle(intro.cat as any);
  return (
    <div class="stage intro cat" style={style}>
      <div class="introic">{intro.cat === 'review' ? Icon.refresh({ size: 30 }) : CatIcon[intro.cat as keyof typeof CatIcon]({ size: 30 })}</div>
      <span class="lvltag">{intro.sub}</span>
      <h2 class="display">{intro.title}</h2>
      <p class="muted">{intro.body}</p>
      {intro.benefit && <p class="faint" style={{ fontSize: '14px', marginTop: '8px' }}>Trains: <b>{intro.benefit}</b></p>}
      <button class="btn primary" style={{ marginTop: '22px', minWidth: '180px' }} onClick={onGo}>{intro.kind === 'block' ? 'Begin' : 'Start'} {Icon.chev()}</button>
    </div>
  );
}

function BreakView({ onDone }: { onDone: () => void }) {
  const [left, setLeft] = useState(120);
  useEffect(() => { const t = setInterval(() => setLeft((x) => { if (x <= 1) { clearInterval(t); return 0; } return x - 1; }), 1000); return () => clearInterval(t); }, []);
  return (
    <div class="stage breakcard">
      <span class="pill">{Icon.coffee({ size: 14 })} Optional break</span>
      <h2 class="display" style={{ fontSize: '28px', marginTop: '12px' }}>Rest your attention</h2>
      <div class="breath" aria-hidden="true" />
      <p class="muted">Breathe in as the circle grows, out as it shrinks. Look at something far away. {left > 0 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : ''}</p>
      <div class="toolrow" style={{ marginTop: '20px' }}><button class="btn primary" onClick={onDone}>{left > 0 ? 'Skip break' : 'Continue training'}</button></div>
    </div>
  );
}

export function SummaryView({ s, onDone }: { s: Summary; onDone: () => void }) {
  const acc = s.items ? Math.round((s.correct / s.items) * 100) : 0;
  return (
    <div class="stage" style={{ maxWidth: '620px' }}>
      <section class="sumhero" aria-label="Session summary">
        <Crystal class="crystal" size={240} sparkle={false} />
        <span class="eyebrow">{s.title}</span>
        <div class="sumring" aria-hidden="true"><Ring value={acc / 100} size={128} stroke={8} label="" /><Crystal class="gem" size={58} halo={false} /></div>
        <h2>{s.items ? (acc >= 85 ? 'Excellent session' : acc >= 65 ? 'Solid work' : 'Challenging session') : 'Session ended'}</h2>
        <p>{s.items ? 'Difficulty adapts so you succeed roughly four times in five — a lower score usually means you are being stretched.' : 'Nothing was recorded this time.'}</p>
        <div class="sumstats"><div><b class="num">{acc}%</b><span>accuracy</span></div><div><b class="num">{s.items}</b><span>items</span></div><div><b class="num">{fmtMin(s.ms)}</b><span>active time</span></div></div>
      </section>
      {s.assessment && (
        <div class="card stack">
          <h3>Starting estimates</h3>
          <p class="note">These internal estimates set your starting difficulty. They are not IQ scores or percentiles.</p>
          {Object.entries(s.assessment.cats).map(([c, v]) => <div class="catbar cat" style={catStyle(c as any)}><span class="ic">{CatIcon[c as keyof typeof CatIcon]({ size: 17 })}</span><div><div class="nm"><span>{CAT[c as keyof typeof CAT].name}</span><span class="v">Level {levelText(v!.level)}</span></div><div class="tr"><i style={{ width: `${Math.min(100, (v!.level / 60) * 100)}%` }} /></div></div><span class="faint num" style={{ fontSize: '12px' }}>{Math.round(v!.acc * 100)}%</span></div>)}
        </div>
      )}
      {Object.keys(s.byCat).length > 0 && !s.assessment && (
        <div class="card">
          <h3 style={{ marginBottom: '8px' }}>By domain</h3>
          {Object.entries(s.byCat).map(([c, [n, k]]) => <div class="catbar cat" style={catStyle(c as any)}><span class="ic">{CatIcon[c as keyof typeof CatIcon]({ size: 17 })}</span><div><div class="nm"><span>{CAT[c as keyof typeof CAT].name}</span><span class="v">{k}/{n}</span></div><div class="tr"><i style={{ width: `${(k / n) * 100}%` }} /></div></div><span /></div>)}
        </div>
      )}
      {s.levelUps.length > 0 && <div class="card" style={{ marginTop: '14px' }}><h3>Demonstrated progress</h3>{s.levelUps.map((l) => <div class="listrow"><div class="t"><b>{EX[l.id].name}</b><span>Level {levelText(l.from)} → {levelText(l.to)} · {tierName(l.to)}</span></div><EvBadge e={EX[l.id].evidence.transfer} prefix="Transfer" /></div>)}</div>}
      {s.mistakes.length > 0 && <p class="note" style={{ marginTop: '14px' }}>{new Set(s.mistakes).size} exercise type{new Set(s.mistakes).size > 1 ? 's' : ''} added to your spaced mistake review — you will see structurally similar, new problems over the coming days until you master them.</p>}
      <div class="toolrow" style={{ marginTop: '20px' }}><button class="btn primary" onClick={onDone}>Done</button></div>
    </div>
  );
}
