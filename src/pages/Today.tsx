import { useEffect, useMemo, useState } from 'preact/hooks';
import { useProfile, Ring, go, catStyle, CatBadge, levelText, fmtMin, toast } from '../ui/common';
import { Icon, CatIcon, Brand } from '../ui/icons';
import { mutate, today, type Profile } from '../core/profile';
import { buildRoutine, routineProgress } from '../core/routine';
import { RoutineDriver, ReviewDriver, AssessmentDriver } from '../core/drivers';
import { startSession } from '../ui/session-store';
import { CAT } from '../exercises/categories';
import { EX } from '../exercises/registry';
import { totals, last, dayMinutes, strengths, recentExercises, recommended, benchmarkDue, mistakeStats } from '../core/analytics';
import { ExCard, openExercise } from './Library';
import { Crystal } from '../ui/crystal';
import { canPrompt, promptInstall, isStandalone, isIOS, installDismissed, dismissInstall, onInstallChange } from '../ui/install';
import type { CategoryId } from '../core/types';

const fmtHalf = (m: number) => (Number.isInteger(m) ? String(m) : Math.floor(m) + '½');
function useRoutine(p: Profile) {
  const d = today(); const existing = p.routines[d];
  const needs = !existing || (existing.minutes !== p.settings.minutes && !existing.startedAt);
  const fresh = useMemo(() => (needs ? buildRoutine(p, p.settings.minutes, d) : null), [needs, p.settings.minutes, d, p.onboarded]);
  useEffect(() => { if (needs && fresh) mutate((x) => { if (!x.routines[d] || !x.routines[d].startedAt) x.routines[d] = fresh; }); }, [needs, fresh]);
  return needs && fresh ? fresh : existing!;
}

export function Today() {
  const p = useProfile();
  const r = useRoutine(p);
  const prog = routineProgress(r);
  const t = totals(p); const st = strengths(p); const ms = mistakeStats(p);
  const due = benchmarkDue(p);
  const [custom, setCustom] = useState(false);
  const [, setInst] = useState(0); useEffect(() => onInstallChange(() => setInst((x) => x + 1)), []);
  const [hideInstall, setHideInstall] = useState(installDismissed());
  const showInstall = !isStandalone() && !hideInstall && (canPrompt() || isIOS());
  const hour = new Date().getHours();
  const greet = hour < 5 ? 'Good night' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const dm = dayMinutes(p); const week = last(7);
  const maxW = Math.max(20, ...week.map((k) => dm[k] || 0));
  const setMinutes = (m: number) => {
    if (r.startedAt && !r.finishedAt) { toast('Today’s routine is in progress — the new duration applies tomorrow.'); mutate((x) => { x.settings.minutes = m; x.settings.updatedAt = Date.now(); }); return; }
    mutate((x) => { x.settings.minutes = m; x.settings.updatedAt = Date.now(); delete x.routines[today()]; });
  };
  const start = () => startSession(new RoutineDriver(structuredClone(r)));
  const done = !!r.finishedAt || prog >= 0.999;
  const cats = r.blocks.map((b) => b.cat);
  const favs = Object.entries(p.fav).filter(([id, v]) => v > 0 && EX[id]).sort((a, b) => b[1] - a[1]).map(([id]) => id);
  const recent = recentExercises(p, 8); const recs = recommended(p, 8);
  const dateStr = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  return (
    <div class="page">
      <header class="topbar">
        <div><div class="sub">{dateStr}</div><h1 class="display">{greet}</h1></div>
        <button class="iconbtn" aria-label="Settings" onClick={() => go('prefs')}>{Icon.settings()}</button>
      </header>

      {!p.onboarded && !p.assessments.length && (
        <div class="banner">
          <Brand size={36} />
          <div class="t"><b>Calibrate your starting level</b>An optional ~20-minute baseline across 10 domains sets your difficulty. You can also start training right away.</div>
          <button class="btn sm primary" onClick={() => startSession(new AssessmentDriver('baseline'))}>Begin</button>
        </div>
      )}
      {p.onboarded > 0 && due === 'benchmark' && (
        <div class="banner"><div class="t"><b>30-day benchmark available</b>Measure progress on alternate, less-practised formats to separate real gains from practice effects.</div><button class="btn sm" onClick={() => startSession(new AssessmentDriver('benchmark'))}>Start</button></div>
      )}

      {showInstall && p.onboarded > 0 && (
        <div class="banner">
          <div class="t"><b>Install MindForge</b>{isIOS() ? <>Tap <b style={{ display: 'inline' }}>Share</b> → <b style={{ display: 'inline' }}>Add to Home Screen</b> for a full-screen app that works offline.</> : 'Add it to your device for a full-screen app that works offline.'}</div>
          {canPrompt() && <button class="btn sm primary" onClick={() => void promptInstall()}>Install</button>}
          <button class="iconbtn" style={{ width: '32px', height: '32px' }} aria-label="Dismiss" onClick={() => { dismissInstall(); setHideInstall(true); }}>{Icon.close({ size: 16 })}</button>
        </div>
      )}

      <section class="hero" aria-label="Today’s training">
        <Crystal class="crystal" size={300} sparkle={false} />
        <div class="ringwrap"><Ring value={prog} size={74} stroke={5} label="" /><Crystal class="ringgem" size={50} halo={false} /></div>
        <div class="eyebrow">Today’s training</div>
        <h2>{done ? 'Routine complete' : prog > 0 ? 'Pick up where you left off' : 'Your daily cognitive workout'}</h2>
        <div class="meta"><span class="row" style={{ gap: '6px' }}>{Icon.clock({ size: 16 })}{r.minutes} min</span><span class="num">{done ? 'Complete' : Math.round(prog * 100) + '% done'}</span><span>{r.blocks.length} blocks</span>{t.streak > 1 && <span class="row" style={{ gap: '6px' }}>{Icon.flame({ size: 16 })}{t.streak}-day streak</span>}</div>
        <div class="chips">{r.blocks.map((b) => <span class={'chip cat' + (b.done ? ' done' : '')} style={b.cat === 'review' ? { '--h': '45' } as any : catStyle(b.cat as CategoryId)}><i />{b.cat === 'review' ? 'Review' : CAT[b.cat].short} · {fmtHalf(b.minutes)}′</span>)}</div>
        <div class="cta">
          <button class="btn start" onClick={start}>{Icon.play()}{done ? 'Train again' : prog > 0 ? 'Resume training' : 'Start training'}</button>
          <div class="dur" role="group" aria-label="Duration">{[30, 45, 60].map((m) => <button aria-pressed={r.minutes === m && !custom} onClick={() => { setCustom(false); setMinutes(m); }}>{m}</button>)}<button aria-pressed={custom || ![30, 45, 60].includes(r.minutes)} onClick={() => setCustom(!custom)}>···</button></div>
        </div>
        {custom && <div class="row" style={{ marginTop: '12px' }}><input class="input num" style={{ maxWidth: '120px', background: 'rgba(255,255,255,.95)', color: '#111' }} type="number" inputMode="numeric" min={10} max={180} defaultValue={String(r.minutes)} aria-label="Custom minutes" onChange={(e) => { const v = Math.max(10, Math.min(180, +(e.target as HTMLInputElement).value || 45)); setMinutes(v); }} /><span style={{ opacity: 0.85, fontSize: '14px' }}>minutes per day</span></div>}
      </section>

      <div class="grid g2 section" style={{ marginTop: '18px' }}>
        <div class="card">
          <div class="hd"><h3>This week</h3><span class="faint num" style={{ fontSize: '13px' }}>{fmtMin(t.week * 60000)} · {t.active} active day{t.active === 1 ? '' : 's'} total</span></div>
          <div class="bars7">{week.map((k) => { const m = dm[k] || 0; const d = new Date(k + 'T12:00'); return <div class={k === today() ? 'today' : ''} title={`${Math.round(m)} min`}><div class="b" style={{ height: '100%' }}><i style={{ height: `${Math.min(100, (m / maxW) * 100)}%` }} /></div><span>{d.toLocaleDateString(undefined, { weekday: 'narrow' })}</span></div>; })}</div>
        </div>
        <div class="card">
          <div class="hd"><h3>Strengths & focus areas</h3><a class="link" href="#progress">Progress</a></div>
          {st.all.length < 2 ? <p class="empty">Train in a few domains to see your profile.</p> : (
            <div>
              {st.strong.slice(0, 2).map((x) => <div class="catbar cat" style={catStyle(x.c)}><span class="ic">{CatIcon[x.c]({ size: 17 })}</span><div><div class="nm"><span>{CAT[x.c].name}</span><span class="v">Lv {levelText(x.v)}</span></div><div class="tr"><i style={{ width: `${Math.min(100, (x.v / Math.max(...st.all.map((a) => a.v))) * 100)}%` }} /></div></div><span class="faint" style={{ fontSize: '11px' }}>strength</span></div>)}
              {st.weak.slice(0, 2).filter((w) => !st.strong.slice(0, 2).some((s2) => s2.c === w.c)).map((x) => <div class="catbar cat" style={catStyle(x.c)}><span class="ic">{CatIcon[x.c]({ size: 17 })}</span><div><div class="nm"><span>{CAT[x.c].name}</span><span class="v">Lv {levelText(x.v)}</span></div><div class="tr"><i style={{ width: `${Math.min(100, (x.v / Math.max(...st.all.map((a) => a.v))) * 100)}%` }} /></div></div><span class="faint" style={{ fontSize: '11px' }}>focus</span></div>)}
            </div>
          )}
        </div>
      </div>

      {ms.due > 0 && (
        <div class="card section row" style={{ gap: '14px' }}>
          <div class="listrow" style={{ border: 0, flex: 1, padding: 0 }}><span class="ic cat" style={catStyle('ltm')}>{Icon.refresh({ size: 19 })}</span><div class="t"><b>{ms.due} weakness{ms.due === 1 ? '' : 'es'} due for review</b><span>New, structurally similar problems — spaced until mastered.</span></div></div>
          <button class="btn sm" onClick={() => startSession(new ReviewDriver())}>Review</button>
        </div>
      )}

      {favs.length > 0 && <div class="section"><h2>Favourites</h2><div class="hscroll">{favs.map((id) => <ExCard id={id} onOpen={() => openExercise(id)} />)}</div></div>}
      {recent.length > 0 && <div class="section"><h2>Recently practised</h2><div class="hscroll">{recent.map((id) => <ExCard id={id} onOpen={() => openExercise(id)} />)}</div></div>}
      {recs.length > 0 && <div class="section"><h2>Recommended for you</h2><div class="hscroll">{recs.map((id) => <ExCard id={id} onOpen={() => openExercise(id)} />)}</div></div>}
      <p class="note" style={{ textAlign: 'center', margin: '28px 0 8px' }}>Today includes {cats.filter((c) => c !== 'review').map((c) => CAT[c as CategoryId].short.toLowerCase()).join(', ')}{cats.includes('review') ? ', and a review of past mistakes' : ''}. Allocation favours skills with the best evidence and your weakest areas.</p>
      <div style={{ display: 'none' }}><CatBadge c="fluid" /></div>
    </div>
  );
}
