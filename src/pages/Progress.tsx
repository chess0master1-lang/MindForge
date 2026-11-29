import { useState } from 'preact/hooks';
import { useProfile, catStyle, levelText, fmtMin, tierName, Sheet } from '../ui/common';
import { CatIcon, Icon } from '../ui/icons';
import { CATEGORIES, CAT } from '../exercises/categories';
import { EX, EXERCISES } from '../exercises/registry';
import { cpi, totals, heatmap, weeklyTrend, strengths, improvement, novelPerformance, mistakeStats, exerciseHistory, levelsFor, SCORED, benchmarkDue } from '../core/analytics';
import { categoryLevels } from '../core/routine';
import { startSession } from '../ui/session-store';
import { AssessmentDriver, ReviewDriver } from '../core/drivers';
import { openExercise } from './Library';
import type { CategoryId } from '../core/types';

function Radar({ values, base }: { values: Partial<Record<CategoryId, number>>; base?: Partial<Record<CategoryId, number>> }) {
  const cats = SCORED; const N = cats.length; const R = 92, cx = 130, cy = 120;
  const max = Math.max(10, ...Object.values(values).map((v) => v || 0), ...Object.values(base || {}).map((v) => v || 0)) * 1.1;
  const pt = (i: number, v: number) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / N; return [cx + (R * v * Math.cos(a)) / max, cy + (R * v * Math.sin(a)) / max]; };
  const poly = (vals: Partial<Record<CategoryId, number>>) => cats.map((c, i) => pt(i, vals[c] || 0).map((x) => x.toFixed(1)).join(',')).join(' ');
  return (
    <svg class="radar" viewBox="-34 -4 328 252" role="img" aria-label="Domain profile radar chart">
      <defs><radialGradient id="radarGrad" cx=".5" cy=".5" r=".6"><stop offset="0" stop-color="#22d3ee" stop-opacity=".28" /><stop offset="1" stop-color="#8b5cf6" stop-opacity=".38" /></radialGradient></defs>
      {[0.25, 0.5, 0.75, 1].map((f) => <polygon class="web" points={cats.map((_, i) => pt(i, max * f).join(',')).join(' ')} />)}
      {cats.map((_, i) => { const [x, y] = pt(i, max); return <line class="web" x1={cx} y1={cy} x2={x} y2={y} />; })}
      {base && cats.map((c, i) => { const n = cats[(i + 1) % N]; if (base[c] === undefined || base[n] === undefined) return null; const [x1, y1] = pt(i, base[c]!), [x2, y2] = pt((i + 1) % N, base[n]!); return <line class="base" x1={x1} y1={y1} x2={x2} y2={y2} />; })}
      <polygon class="area" points={poly(values)} />
      {cats.map((c, i) => values[c] ? (() => { const [x, y] = pt(i, values[c]!); return <circle class="pt" cx={x} cy={y} r="3" />; })() : null)}
      {cats.map((c, i) => { const [x, y] = pt(i, max * 1.17); return <text x={x} y={y + 4} text-anchor={Math.abs(x - cx) < 10 ? 'middle' : x > cx ? 'start' : 'end'}>{CAT[c].short}</text>; })}
    </svg>
  );
}
function LineChart({ series, labels, fmt, height = 150, two, min, max }: { series: (number | null)[]; labels: string[]; fmt: (v: number) => string; height?: number; two?: (number | null)[]; min?: number; max?: number }) {
  const W = 320, H = height, pad = 26;
  const vals = [...series, ...(two || [])].filter((v): v is number => v !== null);
  if (vals.length < 2) return <p class="empty">Not enough data yet — keep training.</p>;
  const lo = Math.min(min ?? Infinity, ...vals), hi = Math.max(max ?? -Infinity, ...vals); const span = hi - lo || 1;
  const x = (i: number) => pad + (i * (W - pad - 8)) / Math.max(1, series.length - 1);
  const y = (v: number) => H - 20 - ((v - lo) / span) * (H - 40);
  const path = (s: (number | null)[]) => { let d = ''; s.forEach((v, i) => { if (v === null) return; d += (d ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(v).toFixed(1); }); return d; };
  const area = (() => { const pts = series.map((v, i) => (v === null ? null : [x(i), y(v)])).filter(Boolean) as number[][]; if (pts.length < 2) return ''; return `M${pts[0][0]},${H - 20}L${pts.map((p) => p.join(',')).join('L')}L${pts[pts.length - 1][0]},${H - 20}Z`; })();
  return (
    <svg class="linechart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Trend chart">
      <defs><linearGradient id="lg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".25" /><stop offset="1" stop-color="var(--accent)" stop-opacity="0" /></linearGradient></defs>
      <g class="grid">{[0, 0.5, 1].map((f) => <line x1={pad} x2={W - 8} y1={y(lo + f * span)} y2={y(lo + f * span)} />)}</g>
      {[0, 1].map((f) => <text x={pad - 4} y={y(lo + f * span) + 3} text-anchor="end">{fmt(lo + f * span)}</text>)}
      <path class="ar" d={area} />
      {two && <path class="ln2" d={path(two)} />}
      <path class="ln" d={path(series)} />
      {series.map((v, i) => (v === null ? null : <circle class="dt" cx={x(i)} cy={y(v)} r="2.6" />))}
      {labels.map((l, i) => (i % Math.ceil(labels.length / 6) === 0 || i === labels.length - 1 ? <text x={x(i)} y={H - 4} text-anchor="middle">{l}</text> : null))}
    </svg>
  );
}

export function Progress() {
  const p = useProfile();
  const c = cpi(p); const t = totals(p); const st = strengths(p); const imp = improvement(p); const nov = novelPerformance(p); const ms = mistakeStats(p);
  const lv = categoryLevels(p); const nDom = SCORED.filter((k) => lv[k] !== undefined).length; const base = p.assessments.find((a) => a.kind === 'baseline');
  const baseLv: Partial<Record<CategoryId, number>> = {}; if (base) for (const [k, v] of Object.entries(base.cats)) baseLv[k as CategoryId] = v!.level;
  const [cat, setCat] = useState<CategoryId | 'all'>('all');
  const tr = weeklyTrend(p, 12, cat === 'all' ? undefined : cat);
  const labels = tr.map((w) => (w.w === 0 ? 'now' : `-${w.w}w`));
  const heat = heatmap(p, 26);
  const [ex, setEx] = useState<string | null>(null);
  const [info, setInfo] = useState(false);
  const [allLv, setAllLv] = useState(false);
  const levels = levelsFor(p).filter((x) => x.n > 0).sort((a, b) => (b.l || 0) - (a.l || 0));
  const benches = p.assessments.slice().sort((a, b) => a.t - b.t);
  const due = benchmarkDue(p);
  const pct = (x: number | null) => (x === null ? '—' : (x >= 0 ? '+' : '') + Math.round(x * 100) + '%');
  return (
    <div class="page">
      <header class="topbar"><div><div class="sub">Cognitive performance</div><h1 class="display">Progress</h1></div></header>
      <div class="grid g2">
        <div class="card">
          <div class="hd"><h3>Cognitive Performance Index</h3><button class="iconbtn" style={{ width: '32px', height: '32px' }} aria-label="How the index is calculated" onClick={() => setInfo(true)}>{Icon.info({ size: 16 })}</button></div>
          {c ? <div class="cpi"><span class="val">{c.value}</span><div class="muted" style={{ fontSize: '14px' }}>Internal index across {c.covered} of 12 domains.<br /><span class="faint">Not an IQ score. Tap ⓘ for the method.</span></div></div> : (
            <div class="emptyx">
              <div class="segs" aria-hidden="true">{[0, 1, 2].map((i) => <i class={i < nDom ? 'on' : ''} />)}</div>
              <b>{Math.min(3, nDom)} of 3 domains practised</b>
              <span>Your index appears once you have trained three domains — or take the optional baseline to set every domain at once.</span>
              {!p.assessments.length && <button class="btn sm" onClick={() => startSession(new AssessmentDriver('baseline'))}>{Icon.target({ size: 16 })}Take the baseline</button>}
            </div>
          )}
          <div class="kpis" style={{ marginTop: '16px' }}>
            <div class="kpi"><b>{fmtMin(t.minutes * 60000)}</b><span>total training</span></div>
            <div class="kpi"><b>{t.items.toLocaleString()}</b><span>items solved</span></div>
            <div class="kpi"><b>{t.streak}</b><span>day streak</span></div>
            <div class="kpi"><b>{pct(imp.month)}</b><span>level change (30 d)</span></div>
          </div>
        </div>
        <div class="card">
          <div class="hd"><h3>Domain profile</h3>{base && <span class="faint" style={{ fontSize: '12px' }}>dashed = baseline</span>}</div>
          {Object.keys(lv).length >= 3 || base ? <Radar values={Object.keys(lv).length ? { ...baseLv, ...lv } : baseLv} base={base ? baseLv : undefined} /> : <div class="ghost"><Radar values={{}} /><p>Your profile fills in as you train — {nDom} of {SCORED.length} domains so far.</p></div>}
        </div>
      </div>

      <div class="card section">
        <div class="hd"><h3>Training consistency</h3><span class="faint" style={{ fontSize: '13px' }}>last 26 weeks · {t.active} active days</span></div>
        <div class="heat" aria-label="Daily training heatmap">{heat.map((h) => <i data-l={h.future ? undefined : h.l} style={h.future ? { opacity: 0.25 } : undefined} title={`${h.k}: ${Math.round(h.m)} min`} />)}</div>
        <div class="row" style={{ gap: '6px', fontSize: '12px', color: 'var(--ink-3)', marginTop: '8px', justifyContent: 'flex-end' }}>less {[0, 1, 2, 3, 4].map((l) => <i class="heat" style={{ display: 'inline-block' }}><i data-l={l} style={{ display: 'block', width: '11px', height: '11px', borderRadius: '3px' }} /></i>)} more</div>
      </div>

      <div class="section"><h2>Domains</h2>
        <div class="card">{CATEGORIES.filter((x) => x.scored).map((cc) => { const v = lv[cc.id]; const b = baseLv[cc.id]; const mx = Math.max(20, ...Object.values(lv).map((x) => x || 0)); return <div class="catbar cat" style={catStyle(cc.id)}><span class="ic">{CatIcon[cc.id]({ size: 17 })}</span><div><div class="nm"><span>{cc.name}</span><span class="v">{v ? `Lv ${levelText(v)}` : '—'}{b && v ? <span class="faint" style={{ fontWeight: 500 }}> · baseline {levelText(b)}</span> : null}</span></div><div class="tr"><i style={{ width: `${v ? Math.min(100, (v / mx) * 100) : 0}%` }} /></div></div><span /></div>; })}</div>
      </div>

      <div class="section"><h2>Trends</h2>
        <div class="chips" style={{ marginBottom: '8px' }}><button class="fchip" aria-pressed={cat === 'all'} onClick={() => setCat('all')}>All domains</button>{CATEGORIES.filter((x) => x.scored).map((cc) => <button class="fchip cat" style={catStyle(cc.id)} aria-pressed={cat === cc.id} onClick={() => setCat(cc.id)}>{cc.short}</button>)}</div>
        <div class="grid g3">
          <div class="card"><div class="hd"><h3>Difficulty of solved items</h3></div><LineChart series={tr.map((w) => w.lvl)} labels={labels} fmt={(v) => v.toFixed(0)} min={0} /><p class="note">Average level of correctly solved items per week. Rising = demonstrated competence at harder problems.</p></div>
          <div class="card"><div class="hd"><h3>Accuracy</h3></div><LineChart series={tr.map((w) => (w.acc === null ? null : w.acc * 100))} labels={labels} fmt={(v) => v.toFixed(0) + '%'} min={50} max={100} /><p class="note">Adaptive difficulty targets ≈80%; steady accuracy while levels rise is the goal.</p></div>
          <div class="card"><div class="hd"><h3>Response time</h3></div><LineChart series={tr.map((w) => w.rt)} labels={labels} fmt={(v) => v.toFixed(0) + 's'} min={0} /><p class="note">Median time on correct reasoning items. Harder items take longer, so read alongside difficulty.</p></div>
        </div>
      </div>

      <div class="grid g2 section">
        <div class="card">
          <div class="hd"><h3>Strengths & weaknesses</h3></div>
          {st.all.length < 2 ? <p class="empty">More data needed.</p> : <>
            <p class="muted" style={{ fontSize: '14px' }}><b>Strongest:</b> {st.strong.map((x) => CAT[x.c].name).join(', ')}.</p>
            <p class="muted" style={{ fontSize: '14px', marginTop: '6px' }}><b>Most room to grow:</b> {st.weak.map((x) => CAT[x.c].name).join(', ')}. Your daily routine automatically gives these more time.</p>
          </>}
          <div class="kpis" style={{ marginTop: '14px', gridTemplateColumns: '1fr 1fr' }}><div class="kpi"><b>{pct(imp.week)}</b><span>vs last week</span></div><div class="kpi"><b>{pct(imp.month)}</b><span>vs previous month</span></div></div>
        </div>
        <div class="card">
          <div class="hd"><h3>Unfamiliar-format performance</h3></div>
          {nov ? <>
            <div class="cpi"><span class="val" style={{ fontSize: '40px' }}>{Math.round(nov.acc * 100)}%</span><div class="muted" style={{ fontSize: '14px' }}>correct on first exposures<br /><span class="faint">{nov.n} items · avg level {levelText(nov.level)}</span></div></div>
            <p class="note">Accuracy on the first five items of each exercise type. Because these formats were new to you, this is a better signal of transferable reasoning than gains on practised formats (which partly reflect practice effects).</p>
          </> : <p class="empty">Try new exercise types to build this measure.</p>}
        </div>
      </div>

      <div class="grid g2 section">
        <div class="card">
          <div class="hd"><h3>Mistake database</h3>{ms.due > 0 && <button class="btn sm" onClick={() => startSession(new ReviewDriver())}>Review {ms.due}</button>}</div>
          <div class="kpis" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}><div class="kpi"><b>{ms.open}</b><span>open</span></div><div class="kpi"><b>{ms.due}</b><span>due now</span></div><div class="kpi"><b>{ms.mastered}</b><span>mastered</span></div></div>
          {ms.top.length > 0 && <div style={{ marginTop: '10px' }}>{ms.top.map(([id, n]) => <div class="listrow cat" style={catStyle(EX[id].category)}><span class="ic">{CatIcon[EX[id].category]({ size: 18 })}</span><div class="t"><b>{EX[id].name}</b><span>{n} recurring error{n > 1 ? 's' : ''}</span></div></div>)}</div>}
          <p class="note">A weakness is mastered after three correct answers on new, similar problems spaced over 1, 3 and 7 days.</p>
        </div>
        <div class="card">
          <div class="hd"><h3>Benchmarks</h3>{due && <button class="btn sm" onClick={() => startSession(new AssessmentDriver(due === 'baseline' ? 'baseline' : 'benchmark'))}>{due === 'baseline' ? 'Take baseline' : 'Take benchmark'}</button>}</div>
          {benches.length ? benches.map((b, i) => { const prev = benches[i - 1]; return <div class="listrow"><div class="t"><b>{b.kind === 'baseline' ? 'Baseline' : `Benchmark ${i}`} · {new Date(b.t).toLocaleDateString()}</b><span>{Object.entries(b.cats).map(([k, v]) => `${CAT[k as CategoryId].short} ${levelText(v!.level)}${prev?.cats[k as CategoryId] ? ` (${v!.level - prev.cats[k as CategoryId]!.level >= 0 ? '+' : ''}${Math.round(v!.level - prev.cats[k as CategoryId]!.level)})` : ''}`).join(' · ')}</span></div></div>; }) : <p class="empty">No assessments yet.</p>}
          <p class="note">Benchmarks every 30 days use alternate forms favouring your least-practised formats, to reduce practice effects.</p>
        </div>
      </div>

      <div class="section"><h2>Exercise levels</h2>
        <div class="card">{levels.length ? levels.slice(0, allLv ? levels.length : 8).map((x) => { const e = EX[x.id]; return <button class="listrow cat" style={{ ...catStyle(e.category), width: '100%', textAlign: 'left' }} onClick={() => setEx(x.id)}><span class="ic">{CatIcon[e.category]({ size: 18 })}</span><div class="t"><b>{e.name}</b><span>{tierName(x.l || 1)} · {x.n} items · best {levelText(x.best || x.l || 1)}</span></div><b class="num" style={{ color: 'var(--c-ink)' }}>Lv {levelText(x.l || 1)}</b>{Icon.chev({ size: 16 })}</button>; }) : <p class="empty">No exercises practised yet.</p>}
          {levels.length > 8 && <button class="btn ghost sm block" style={{ marginTop: '8px' }} onClick={() => setAllLv(!allLv)}>{allLv ? 'Show fewer' : `Show all ${levels.length} exercises`}</button>}</div>
      </div>
      {ex && <Sheet onClose={() => setEx(null)} label={EX[ex].name}><h2 class="display" style={{ fontSize: '24px' }}>{EX[ex].name}</h2><p class="muted" style={{ margin: '6px 0 12px' }}>Difficulty progression (rolling level of solved items)</p>{(() => { const h = exerciseHistory(p, ex); return <LineChart series={h.map((x) => x.l)} labels={h.map((x) => new Date(x.t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }))} fmt={(v) => v.toFixed(0)} height={180} />; })()}<button class="btn primary block" style={{ marginTop: '16px' }} onClick={() => { setEx(null); openExercise(ex); }}>Practise</button></Sheet>}
      {info && <Sheet onClose={() => setInfo(false)} label="About the index"><h2 class="display" style={{ fontSize: '24px', marginBottom: '10px' }}>How the index works</h2><div class="prose"><p>For each exercise, MindForge estimates the difficulty level at which you succeed about 78–80% of the time (your <b>working level</b>), using a logistic ability model updated after every item.</p><p>A domain’s level is the average working level of the exercises you have practised in it. <b>CPI = 10 × the average domain level</b> across the 12 objectively scored domains (creativity is excluded). Domains you have not practised use your baseline estimate.</p><p>The CPI is relative to MindForge’s own difficulty scale. It is <b>not normed against any population, not an IQ score and not a percentile</b>. Part of any increase reflects practice with these specific formats; use the unfamiliar-format measure and the 30-day benchmarks to judge more transferable change.</p></div></Sheet>}
      <div style={{ display: 'none' }}>{EXERCISES.length}</div>
    </div>
  );
}
