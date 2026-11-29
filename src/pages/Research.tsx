import { useState } from 'preact/hooks';
import { catStyle, EvBadge } from '../ui/common';
import { CatIcon, Icon } from '../ui/icons';
import { Crystal } from '../ui/crystal';
import { pSuccess, offsetFor, S as SCALE } from '../core/adaptive';
import { SOURCES, SRC } from '../research/sources';
import { CATEGORIES, CAT } from '../exercises/categories';
import { EXERCISES } from '../exercises/registry';
import { BASE_WEIGHTS } from '../core/routine';
import type { CategoryId, Evidence } from '../core/types';

const Cite = ({ id }: { id: string }) => { const s = SRC[id]; if (!s) return null; return <a href={'https://doi.org/' + s.doi} target="_blank" rel="noopener">{s.cite.split(',')[0].replace(/\s*&.*/, '')}{s.cite.includes('&') || s.cite.includes('et al') ? ' et al.' : ''} {s.cite.match(/\((\d{4})\)/)?.[1]}</a>; };
const DOMAIN_NOTES: Partial<Record<CategoryId, [string, string[]]>> = {
  fluid: ['Practice improves performance on matrix-, series- and analogy-type problems. Evidence that this raises general intelligence is weak; explicit inductive-reasoning training shows the best transfer, mainly in children.', ['klauer2008', 'stephenson2013', 'sala2019']],
  deductive: ['Formal logic improves with instruction and feedback. Transfer to everyday reasoning improves when the structure of arguments is made explicit.', ['halpern1998', 'abrami2015']],
  inductive: ['Hypothesis testing, control of variables and covariation assessment are teachable scientific-reasoning skills.', ['klauer2008', 'abrami2015']],
  wm: ['Robust gains on trained and closely related tasks; little reliable far transfer to intelligence. Included in small doses for variety and as a measure.', ['melby2016', 'soveri2017', 'redick2013', 'au2015']],
  math: ['Spaced, interleaved retrieval builds durable mathematical skill — genuinely useful, education-like learning.', ['rohrer2007', 'dunlosky2013']],
  spatial: ['Among the clearest cases of malleable abilities: training effects are moderate, durable and transfer to untrained spatial tasks; spatial skill predicts STEM attainment.', ['uttal2013', 'wai2009']],
  speed: ['Speed training improves trained tasks; transfer to everyday functioning is limited.', ['ball2002', 'lampit2014']],
  exec: ['Near transfer is common; far transfer has not been reliably demonstrated.', ['kassai2019', 'karbach2014', 'diamond2011']],
  verbal: ['Vocabulary and knowledge are part of crystallised intelligence and grow with retrieval and spacing — the gains are real and cumulative.', ['ritchie2018', 'dunlosky2013', 'nisbett2012']],
  critical: ['Explicit critical-thinking instruction yields moderate gains; Bayesian reasoning with natural frequencies improves dramatically with brief training.', ['abrami2015', 'sedlmeier2001', 'morewedge2015']],
  ltm: ['Retrieval practice and spacing are among the best-supported learning techniques; mnemonics like the method of loci give large, material-specific benefits.', ['roediger2006', 'pan2018', 'twomey2021', 'bisra2018']],
  strategy: ['Decision analysis and optimisation are directly useful methods; puzzle skill itself is largely task-specific.', ['sala2019b', 'halpern1998']],
  creativity: ['Creativity training improves divergent-thinking measures. Tasks are self-assessed and kept out of objective scores.', ['scott2004']],
};

/** [name, how often it happens, filled dots out of 3, description without final period] */
const LADDER: [string, string, number, string][] = [
  ['Trained task', 'Almost always', 3, 'Getting better at exactly what you practise (e.g. 3-back)'],
  ['Near transfer', 'Common', 2, 'Improvement on similar, untrained tasks (e.g. a different n-back variant, other spatial-rotation tests)'],
  ['Far transfer', 'Rare and contested', 1, 'Improvement in different abilities or real life (e.g. n-back → school grades or IQ); claims should be treated sceptically'],
];

const QUALITY: [string, string, string][] = [
  ['check', 'Exactly one solution', 'Logic grids, Sudoku, Kakuro, cage puzzles and knights-and-knaves are solved by exhaustive or constraint-propagating solvers.'],
  ['x', 'No second defensible answer', 'Series are tested against a library of alternative rules; any with two defensible continuations is rejected.'],
  ['search', 'Unambiguous matrices', 'Matrix puzzles are checked attribute by attribute so only one option satisfies every rule.'],
  ['library', 'Logic-solvable nonograms', 'A nonogram is accepted only if line logic alone solves it — no guessing.'],
  ['refresh', 'Fresh every time', 'Items come from a seed with unlimited variety; recently seen instances are avoided.'],
  ['pen', 'Original question banks', 'Verbal, critical-thinking and science items are written for MindForge.'],
];

/** The adaptive model itself: P(success) against item level relative to your working level. */
function DifficultyCurve() {
  const W = 320, H = 150, L = 34, R = 10, T = 12, B = 30, X0 = -16, X1 = 16;
  const off = offsetFor(0.78);
  const P = (x: number) => pSuccess(off, x); // working level is theta - offset, so x = item level - working level
  const sx = (x: number) => L + ((x - X0) / (X1 - X0)) * (W - L - R);
  const sy = (p: number) => T + (1 - p) * (H - T - B);
  const pts = Array.from({ length: 65 }, (_, i) => { const x = X0 + (i / 64) * (X1 - X0); return `${sx(x).toFixed(1)},${sy(P(x)).toFixed(1)}`; });
  const lo = off - SCALE * Math.log(0.85 / 0.15), hi = off - SCALE * Math.log(0.75 / 0.25); // x where P = 85% and 75%
  return (
    <figure class="curve">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Chance of success falls as items get harder than your level; items are served where you succeed about 75 to 85 percent of the time.">
        <defs><linearGradient id="curveGrad" x1="0" x2="1"><stop offset="0" style={{ stopColor: 'var(--accent-3)' }} /><stop offset="1" style={{ stopColor: 'var(--accent)' }} /></linearGradient></defs>
        <rect x={sx(lo)} y={T} width={sx(hi) - sx(lo)} height={H - T - B} rx="4" class="band" />
        {[0, 0.5, 1].map((p) => <g><line x1={L} x2={W - R} y1={sy(p)} y2={sy(p)} class="grid" /><text x={L - 6} y={sy(p) + 3.5} text-anchor="end" class="tick">{p * 100}%</text></g>)}
        {[-15, -10, -5, 0, 5, 10, 15].map((x) => <text x={sx(x)} y={H - B + 14} text-anchor="middle" class="tick">{x > 0 ? '+' + x : x === 0 ? '0' : '−' + -x}</text>)}
        <line x1={sx(0)} x2={sx(0)} y1={sy(P(0))} y2={H - B} class="lead" />
        <polyline points={pts.join(' ')} class="line" />
        <circle cx={sx(0)} cy={sy(P(0))} r="4.5" class="dot" />
        <text x={sx(0) - 8} y={sy(0.56)} text-anchor="end" class="lbl">≈78% success</text>
        <text x={sx(0) - 8} y={sy(0.56) + 12} text-anchor="end" class="lbl2">at your level</text>
        <text x={sx(-15)} y={sy(0.1)} class="zone">too easy</text>
        <text x={sx(15)} y={sy(0.92)} text-anchor="end" class="zone">too hard</text>
      </svg>
      <figcaption>Chance of success vs. item level relative to your level (logistic model, scale {SCALE} levels). Shaded: 75–85% success.</figcaption>
    </figure>
  );
}

export function Research() {
  const [topic, setTopic] = useState('all');
  const topics = [...new Set(SOURCES.map((s) => s.topic))];
  const w = Object.entries(BASE_WEIGHTS) as [CategoryId | 'review', number][]; const tot = w.reduce((a, [, x]) => a + x, 0);
  const evCount = (e: Evidence) => EXERCISES.filter((x) => x.evidence.transfer === e).length;
  return (
    <div class="page">
      <header class="topbar"><div><div class="sub">Evidence & methodology</div><h1 class="display">Research</h1></div></header>
      <section class="rlead" aria-label="What MindForge can and cannot do">
        <Crystal class="crystal" size={220} sparkle={false} />
        <div class="eyebrow">The honest summary</div>
        <p class="pull">Practice makes you better at what you practise. It rarely makes you smarter in general.</p>
        <div class="facts">
          <div><b class="num">{SOURCES.length}</b><span>sources, each with a DOI</span></div>
          <div><b class="num">{EXERCISES.length}</b><span>exercises rated for evidence</span></div>
          <div><b class="num">0</b><span>IQ scores or percentiles</span></div>
        </div>
      </section>
      <div class="card prose">
        <h3 style={{ marginTop: 0 }}>What MindForge can and cannot do</h3>
        <p>What decades of research show: practising a cognitive task reliably makes you better at <b>that task</b> and at closely similar ones. Evidence that “brain training” raises <b>general intelligence</b> is weak once studies use proper control groups (<Cite id="simons2016" />; <Cite id="sala2019" />). The best-established environmental route to broad gains is education — sustained learning of knowledge and skills (<Cite id="ritchie2018" />).</p>
        <p>MindForge is therefore built around <b>learning genuinely useful reasoning skills and knowledge</b> with the most effective learning methods known — retrieval practice, spacing, interleaving, immediate explanatory feedback and adaptive difficulty — rather than around a single “IQ drill”.</p>
      </div>

      <div class="section"><h2>Near and far transfer</h2>
        <ol class="ladder">
          {LADDER.map(([t, how, n, d], i) => (
            <li class={'rung r' + i}>
              <div class="rh"><span class="step" aria-hidden="true">{i + 1}</span><b>{t}</b><span class="lk"><span class="dots" aria-hidden="true">{[0, 1, 2].map((k) => <i class={k < n ? 'on' : ''} />)}</span>{how}</span></div>
              <p>{d}{i === 2 ? <> (<Cite id="barnett2002" />).</> : '.'}</p>
            </li>
          ))}
        </ol>
      </div>

      <div class="section"><h2>Evidence classification</h2>
        <div class="card">
          <p class="muted" style={{ fontSize: '14px', marginBottom: '12px' }}>Every exercise carries two ratings: one for improving the <b>targeted skill</b>, one for <b>broader transfer</b>.</p>
          <div class="legend">
            <div><EvBadge e="strong" /><span>Consistent findings across meta-analyses or multiple well-controlled trials.</span></div>
            <div><EvBadge e="moderate" /><span>Reliable effects of moderate size, or strong evidence with important limits (age groups, specific material).</span></div>
            <div><EvBadge e="mixed" /><span>Preliminary, small-sample or conflicting findings.</span></div>
            <div><EvBadge e="specific" /><span>Improvement is primarily on the trained task; broader benefits not demonstrated.</span></div>
          </div>
          <p class="note" style={{ marginTop: '10px' }}>Transfer ratings across the library: {(['strong', 'moderate', 'mixed', 'specific'] as Evidence[]).map((e) => `${evCount(e)} ${e}`).join(' · ')}.</p>
        </div>
      </div>

      <div class="section"><h2>How your daily time is allocated</h2>
        <div class="card prose">
          <div class="allocbar">{w.map(([c, x]) => <i class="cat" style={{ ...(c === 'review' ? { '--h': '45' } : catStyle(c)), width: `${(x / tot) * 100}%` } as any} title={c} />)}</div>
          <div class="alloclegend">{w.map(([c, x]) => <span class="cat" style={c === 'review' ? { '--h': '45' } as any : catStyle(c)}><i />{c === 'review' ? 'Mistake review' : CAT[c].short} {Math.round((x / tot) * 45)}′</span>)}</div>
          <p style={{ marginTop: '12px' }}>The default 45-minute plan differs from an equal split. Most time goes to <b>reasoning with explicit rules and feedback</b> (fluid, deductive, inductive, critical and probabilistic reasoning), <b>mathematics</b> and <b>spatial</b> training, where practice builds durable, useful skills and spatial gains transfer within the domain (<Cite id="uttal2013" />). <b>Verbal and knowledge</b> work uses retrieval and spacing (<Cite id="dunlosky2013" />). <b>Working memory, speed and attention</b> drills get small doses because their benefits are largely task-specific (<Cite id="melby2016" />; <Cite id="kassai2019" />).</p>
          <p>The plan then adapts: weaker or neglected domains receive up to ~40% more time (bounded so all domains stay balanced), and a review block grows when past mistakes fall due. Blocks are interleaved and mistakes resurface as <b>new, structurally similar problems</b> on a 1-, 3- and 7-day schedule (<Cite id="cepeda2006" />; <Cite id="rohrer2007" />; <Cite id="latimier2021" />). Unfamiliar exercise types are favoured to encourage flexible rather than memorised strategies.</p>
        </div>
      </div>

      <div class="section"><h2>Adaptive difficulty</h2>
        <div class="card prose">
          <DifficultyCurve />
          <p>Each exercise has its own ability estimate on an open-ended level scale, updated after every item with a logistic (Rasch-style) model: the probability of success depends on the gap between your ability and the item’s level. Items are served near the level where you succeed about <b>78–80%</b> of the time — challenging but manageable. The score for each item combines correctness with hint use and, where appropriate, response time; speed tasks use a guessing-corrected speed–accuracy composite so random responding is never rewarded.</p>
          <p>Levels rise only when you succeed on harder items — volume alone never promotes you. Difficulty increases through genuine structure: more simultaneous rules, more reasoning steps, larger memory loads, subtler distractors and, where appropriate, time pressure. Levels continue beyond 100 (extended mastery) and are not IQ equivalents.</p>
          <p>Speed results are adjusted with a one-time simple-reaction-time calibration per device class (touch vs keyboard; iPhone vs desktop), which absorbs touchscreen, keyboard and display latency.</p>
        </div>
      </div>

      <div class="section"><h2>Item quality</h2>
        <p class="muted" style={{ fontSize: '14.5px', margin: '0 4px 12px' }}>Every objectively scored exercise is generated procedurally from a seed, with the answer computed and then checked independently.</p>
        <div class="checks">
          {QUALITY.map(([ic, t, d]) => <div class="chk"><span class="ci">{Icon[ic]({ size: 18 })}</span><div><b>{t}</b><span>{d}</span></div></div>)}
        </div>
        <p class="note" style={{ margin: '10px 4px 0' }}>Each test run generates about 50,000 items across every exercise and level, checks that each is well-formed, and re-solves arithmetic, equations, series, logic and puzzle items with separate code.</p>
      </div>

      <div class="section"><h2>Evidence by domain</h2>
        <div class="grid g2">{CATEGORIES.map((c) => { const n = DOMAIN_NOTES[c.id]; return n && <div class="card cat" style={catStyle(c.id)}><div class="row" style={{ marginBottom: '8px' }}><span class="dic">{CatIcon[c.id]({ size: 18 })}</span><h3>{c.name}</h3></div><p class="muted" style={{ fontSize: '14px' }}>{n[0]}</p><p class="note">{n[1].map((id, i) => <>{i ? '; ' : ''}<Cite id={id} /></>)}</p></div>; })}</div>
      </div>

      <div class="section"><h2>Beyond the app</h2>
        <div class="card prose">
          <p><b>Physical activity</b> has meta-analytic support for improving cognitive function, especially in middle-aged and older adults (<Cite id="northey2018" />; <Cite id="hillman2008" />). Regular aerobic and resistance exercise is a worthwhile complement to anything in this app.</p>
          <p><b>Reading widely, studying difficult subjects and learning new skills</b> resemble the education-based activities most associated with broad cognitive gains (<Cite id="ritchie2018" />). Use the verbal, knowledge and self-explanation exercises as a bridge to real study, not a substitute.</p>
        </div>
      </div>

      <div class="section"><h2>Sources</h2>
        <div class="chips" style={{ marginBottom: '8px' }}><button class="fchip" aria-pressed={topic === 'all'} onClick={() => setTopic('all')}>All ({SOURCES.length})</button>{topics.map((t) => <button class="fchip" aria-pressed={topic === t} onClick={() => setTopic(t)}>{t}</button>)}</div>
        <div class="card">{SOURCES.filter((s) => topic === 'all' || s.topic === topic).map((s) => <div class="src"><div class="ct2">{s.cite}. <b>{s.title}.</b> <i>{s.venue}.</i> <a href={'https://doi.org/' + s.doi} target="_blank" rel="noopener">doi:{s.doi}</a></div><div class="sm"><span class="pill" style={{ fontSize: '11px', padding: '2px 8px', marginRight: '6px' }}>{s.type}</span>{s.summary}</div></div>)}</div>
        <p class="note" style={{ margin: '12px 4px' }}>Summaries are short paraphrases by MindForge; consult the original papers for details and limitations.</p>
      </div>
    </div>
  );
}
