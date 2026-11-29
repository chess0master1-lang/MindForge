import { useEffect, useMemo, useState } from 'preact/hooks';
import { useProfile, catStyle, EvBadge, levelText, tierName, Sheet, EV_LABEL } from '../ui/common';
import { Icon, CatIcon } from '../ui/icons';
import { Preview } from '../ui/previews';
import { EXERCISES, EX } from '../exercises/registry';
import { CATEGORIES, CAT } from '../exercises/categories';
import { getProfile, levelOf, mutate } from '../core/profile';
import { PracticeDriver } from '../core/drivers';
import { startSession } from '../ui/session-store';
import type { CategoryId, Evidence } from '../core/types';
import type { Mode } from '../core/session';
import { SRC } from '../research/sources';
import { dueMistakes } from '../core/session';

let openFn: ((id: string) => void) | null = null;
let pending: string | null = null;
export const openExercise = (id: string) => { if (openFn) openFn(id); else { pending = id; location.hash = 'library'; } };

export function ExCard({ id, onOpen }: { id: string; onOpen: () => void }) {
  const p = getProfile(); const e = EX[id]; const st = p.ex[id];
  const fav = (p.fav[id] || 0) > 0;
  return (
    <div class="cat" style={{ ...catStyle(e.category), position: 'relative' }}>
      <button class="excard" onClick={onOpen} aria-label={`${e.name}: ${e.description}`}>
        <div class="pv"><span class="cic">{CatIcon[e.category]({ size: 15 })}</span><Preview kind={e.preview || e.category} /></div>
        <h4>{e.name}</h4>
        <p class="d">{e.description}</p>
        <div class="foot"><span>{st ? <span class="lvl">Lv {levelText(levelOf(p, id, e.scoring))}</span> : 'New'}</span><EvBadge e={e.evidence.target} /></div>
      </button>
      <button class="star" aria-pressed={fav} aria-label={fav ? 'Remove from favourites' : 'Add to favourites'} onClick={() => mutate((x) => { x.fav[id] = fav ? -Date.now() : Date.now(); })}>{fav ? Icon.starFill() : Icon.star()}</button>
    </div>
  );
}

const MODES: [Mode, string, string][] = [
  ['adaptive', 'Adaptive', 'Difficulty follows your performance'],
  ['fixed', 'Fixed level', 'Practise at a level you choose'],
  ['timed', 'Timed challenge', 'Beat the clock on every item'],
  ['untimed', 'Deep reasoning', 'No clock — think it through'],
  ['review', 'Review mistakes', 'Similar problems to past errors'],
];
function Detail({ id, onClose }: { id: string; onClose: () => void }) {
  const p = useProfile(); const e = EX[id]; const st = p.ex[id];
  const lv = st ? levelOf(p, id, e.scoring) : 1;
  const [mode, setMode] = useState<Mode>('adaptive'); const [fixed, setFixed] = useState(Math.max(1, Math.round(lv)));
  const mistakes = dueMistakes(p, id).length + Object.values(p.mistakes).filter((m) => m.e === id && !m.mastered).length;
  const start = () => { onClose(); startSession(new PracticeDriver(id, mode, mode === 'fixed' ? fixed : undefined)); };
  const fav = (p.fav[id] || 0) > 0;
  return (
    <Sheet onClose={onClose} label={e.name}>
      <div class="cat" style={catStyle(e.category)}>
        <div class="pvbig"><Preview kind={e.preview || e.category} /></div>
        <div class="row spread"><span class="cat pill" style={catStyle(e.category)}>{CatIcon[e.category]({ size: 14 })}{CAT[e.category].name}</span><button class="btn sm ghost" onClick={() => mutate((x) => { x.fav[id] = fav ? -Date.now() : Date.now(); })}>{fav ? Icon.starFill({ size: 18 }) : Icon.star({ size: 18 })}{fav ? 'Favourite' : 'Add favourite'}</button></div>
        <h2 class="display" style={{ fontSize: '28px', margin: '10px 0 6px' }}>{e.name}</h2>
        <p class="muted">{e.description}</p>
        <dl class="kv" style={{ marginTop: '16px' }}>
          <dt>Primary benefit</dt><dd>{e.primary}</dd>
          {e.secondary.length > 0 && <><dt>Also trains</dt><dd>{e.secondary.join(', ')}</dd></>}
          <dt>Your level</dt><dd>{st ? `${levelText(lv)} · ${tierName(lv)}` : 'Not started'}{st?.best ? ` · best ${levelText(st.best)}` : ''}{st ? ` · ${st.n} items` : ''}</dd>
          <dt>Evidence</dt><dd class="row wrap" style={{ gap: '6px' }}><EvBadge e={e.evidence.target} prefix="Skill" /><EvBadge e={e.evidence.transfer} prefix="Transfer" /></dd>
        </dl>
        <p class="note" style={{ fontSize: '13.5px', marginTop: '10px' }}>{e.evidence.note} {(e.evidence.refs || []).slice(0, 3).map((r) => SRC[r] && <a href={'https://doi.org/' + SRC[r].doi} target="_blank" rel="noopener">[{SRC[r].cite.split(',')[0]} {SRC[r].cite.match(/\((\d{4})\)/)?.[1]}]</a>)}</p>
        <h3 style={{ fontSize: '15px', margin: '18px 0 8px' }}>Practice mode</h3>
        <div class="modes">{MODES.filter(([m]) => m !== 'review' || mistakes > 0).filter(([m]) => !(m === 'timed' && e.scoring === 'speed')).map(([m, t, d]) => <button class="mode" aria-pressed={mode === m} onClick={() => setMode(m)}><b>{t}</b>{d}</button>)}</div>
        {mode === 'fixed' && <div class="row" style={{ marginTop: '12px' }}><span class="faint">Level</span><input type="range" min={1} max={150} value={fixed} onInput={(ev) => setFixed(+(ev.target as HTMLInputElement).value)} style={{ flex: 1, accentColor: 'var(--accent)' }} aria-label="Fixed level" /><b class="num" style={{ width: '40px', textAlign: 'right' }}>{fixed}</b></div>}
        <button class="btn primary block" style={{ marginTop: '18px', minHeight: '54px' }} onClick={start}>{Icon.play()}Start {e.scoring === 'open' ? '' : '— unlimited'}</button>
        {e.scoring === 'open' && <p class="note" style={{ textAlign: 'center' }}>Open-ended and self-assessed; excluded from objective scores.</p>}
      </div>
    </Sheet>
  );
}

export function Library() {
  const p = useProfile();
  const [q, setQ] = useState(''); const [cat, setCat] = useState<CategoryId | 'all' | 'fav' | 'recent'>('all'); const [ev, setEv] = useState<Evidence | 'any'>('any'); const [diff, setDiff] = useState<'any' | 'new' | 'low' | 'high'>('any');
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { openFn = setOpen; const h = location.hash.match(/ex=([\w-]+)/); const id = pending || (h && h[1]); pending = null; if (id && EX[id]) setOpen(id); return () => { openFn = null; }; }, []);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return EXERCISES.filter((e) => {
      if (cat === 'fav' && !((p.fav[e.id] || 0) > 0)) return false;
      if (cat === 'recent' && !p.recent[e.id]) return false;
      if (cat !== 'all' && cat !== 'fav' && cat !== 'recent' && e.category !== cat) return false;
      if (ev !== 'any' && e.evidence.target !== ev && e.evidence.transfer !== ev) return false;
      if (diff !== 'any') { const st = p.ex[e.id]; const l = st ? levelOf(p, e.id, e.scoring) : 0; if (diff === 'new' && st) return false; if (diff === 'low' && (!st || l > 15)) return false; if (diff === 'high' && (!st || l <= 15)) return false; }
      if (!s) return true;
      return (e.name + ' ' + e.description + ' ' + e.primary + ' ' + e.secondary.join(' ') + ' ' + CAT[e.category].name).toLowerCase().includes(s);
    }).sort((a, b) => (cat === 'recent' ? (p.recent[b.id] || 0) - (p.recent[a.id] || 0) : 0));
  }, [q, cat, ev, diff, p]);
  const grouped = cat === 'all' && !q && ev === 'any' && diff === 'any';
  return (
    <div class="page">
      <header class="topbar"><div><div class="sub">{EXERCISES.length} exercises · unlimited</div><h1 class="display">Exercise Library</h1></div></header>
      <div class="search"><Icon.search /><input class="input" type="search" placeholder="Search exercises, skills or domains" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} aria-label="Search exercises" /></div>
      <div class="chips" style={{ marginTop: '12px' }} role="group" aria-label="Category filter">
        <button class="fchip" aria-pressed={cat === 'all'} onClick={() => setCat('all')}>All</button>
        <button class="fchip" aria-pressed={cat === 'fav'} onClick={() => setCat('fav')}>{Icon.star()}Favourites</button>
        <button class="fchip" aria-pressed={cat === 'recent'} onClick={() => setCat('recent')}>{Icon.clock()}Recent</button>
        {CATEGORIES.map((c) => <button class="fchip cat" style={catStyle(c.id)} aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>{CatIcon[c.id]({ size: 16 })}{c.short}</button>)}
      </div>
      <div class="row wrap" style={{ marginTop: '8px', gap: '8px' }}>
        <select class="fchip" value={ev} onChange={(e) => setEv((e.target as HTMLSelectElement).value as any)} aria-label="Evidence filter"><option value="any">Any evidence</option>{(['strong', 'moderate', 'mixed', 'specific'] as Evidence[]).map((x) => <option value={x}>{EV_LABEL[x]} evidence</option>)}</select>
        <select class="fchip" value={diff} onChange={(e) => setDiff((e.target as HTMLSelectElement).value as any)} aria-label="Difficulty filter"><option value="any">Any level</option><option value="new">Not started</option><option value="low">Levels 1–15</option><option value="high">Level 16+</option></select>
        <span class="faint" style={{ fontSize: '13px', marginLeft: 'auto' }}>{list.length} shown</span>
      </div>
      {grouped ? CATEGORIES.map((c) => (
        <section class="cat" style={catStyle(c.id)} key={c.id}>
          <div class="catheader"><span class="ic">{CatIcon[c.id]({ size: 22 })}</span><div><h3>{c.name}</h3><p>{c.blurb}</p></div></div>
          <div class="exgrid">{list.filter((e) => e.category === c.id).map((e) => <ExCard id={e.id} onOpen={() => setOpen(e.id)} />)}</div>
        </section>
      )) : <div class="exgrid" style={{ marginTop: '16px' }}>{list.map((e) => <ExCard id={e.id} onOpen={() => setOpen(e.id)} />)}{!list.length && <p class="empty" style={{ gridColumn: '1/-1' }}>No exercises match.</p>}</div>}
      {open && <Detail id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
