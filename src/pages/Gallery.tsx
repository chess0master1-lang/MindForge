import { useState } from 'preact/hooks';
import { EXERCISES, EX } from '../exercises/registry';
import { RNG } from '../core/rng';
import { ItemView } from '../ui/ItemView';
import { catStyle, go } from '../ui/common';
import { demoProfile } from '../dev/demo';
import { replaceProfile } from '../core/profile';

/** Hidden developer page (#/gallery?ex=id&level=n&seed=s) for visual QA of every exercise view. */
export function Gallery() {
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  const [lvl, setLvl] = useState(+(q.get('level') || 20)); const seed = q.get('seed') || 'g';
  const ids = q.get('ex') ? q.get('ex')!.split(',') : q.get('cat') ? EXERCISES.filter((e) => e.category === q.get('cat')).map((e) => e.id) : EXERCISES.map((e) => e.id);
  return (
    <div class="page">
      <h1 class="display">Gallery</h1>
      {q.get('demo') === '1' && <button class="btn" onClick={() => { if (confirm('Replace ALL local progress with a simulated 8-week history? (developer tool)')) { replaceProfile(demoProfile()); go('/progress'); } }}>Load simulated history (replaces local data)</button>}
      <input type="range" min={1} max={150} value={lvl} onInput={(e) => setLvl(+(e.target as HTMLInputElement).value)} /> level {lvl}
      {ids.map((id) => { const e = EX[id]; let it; try { it = e.generate(new RNG(seed + id), lvl); } catch (err: any) { return <div class="card">ERROR {id}: {err.message}</div>; } return (
        <div class="card cat stage" style={{ ...catStyle(e.category), marginTop: '16px' }} key={id + lvl + seed}>
          <b>{e.name}</b> <span class="faint">{id} · {it.family}</span>
          <h2 class="prompt" dangerouslySetInnerHTML={{ __html: it.prompt }} />
          <ItemView item={it} onAnswer={() => {}} answered={false} timed={false} />
        </div>
      ); })}
    </div>
  );
}
