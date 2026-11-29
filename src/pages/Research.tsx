import { useState } from 'preact/hooks';
import { catStyle, EvBadge } from '../ui/common';
import { CatIcon } from '../ui/icons';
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

export function Research() {
  const [topic, setTopic] = useState('all');
  const topics = [...new Set(SOURCES.map((s) => s.topic))];
  const w = Object.entries(BASE_WEIGHTS) as [CategoryId | 'review', number][]; const tot = w.reduce((a, [, x]) => a + x, 0);
  const evCount = (e: Evidence) => EXERCISES.filter((x) => x.evidence.transfer === e).length;
  return (
    <div class="page">
      <header class="topbar"><div><div class="sub">Evidence & methodology</div><h1 class="display">Research</h1></div></header>
      <div class="card prose">
        <h3 style={{ marginTop: 0 }}>What MindForge can and cannot do</h3>
        <p>The honest summary of decades of research: practising a cognitive task reliably makes you better at <b>that task</b> and at closely similar ones. Evidence that “brain training” raises <b>general intelligence</b> is weak once studies use proper control groups (<Cite id="simons2016" />; <Cite id="sala2019" />). The best-established environmental route to broad gains is education — sustained learning of knowledge and skills (<Cite id="ritchie2018" />).</p>
        <p>MindForge is therefore built around <b>learning genuinely useful reasoning skills and knowledge</b> with the most effective learning methods known — retrieval practice, spacing, interleaving, immediate explanatory feedback and adaptive difficulty — rather than around a single “IQ drill”.</p>
      </div>

      <div class="section"><h2>Near and far transfer</h2>
        <div class="transfer">
          <div><b>Trained task</b>Getting better at exactly what you practise (e.g. 3-back). Almost always happens.</div>
          <div><b>Near transfer</b>Improvement on similar, untrained tasks (e.g. a different n-back variant, other spatial-rotation tests). Common.</div>
          <div><b>Far transfer</b>Improvement in different abilities or real life (e.g. n-back → school grades or IQ). Rare and contested; claims should be treated sceptically (<Cite id="barnett2002" />).</div>
        </div>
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
          <p>Each exercise has its own ability estimate on an open-ended level scale, updated after every item with a logistic (Rasch-style) model: the probability of success depends on the gap between your ability and the item’s level. Items are served near the level where you succeed about <b>78–80%</b> of the time — challenging but manageable. The score for each item combines correctness with hint use and, where appropriate, response time; speed tasks use a guessing-corrected speed–accuracy composite so random responding is never rewarded.</p>
          <p>Levels rise only when you succeed on harder items — volume alone never promotes you. Difficulty increases through genuine structure: more simultaneous rules, more reasoning steps, larger memory loads, subtler distractors and, where appropriate, time pressure. Levels continue beyond 100 (extended mastery) and are not IQ equivalents.</p>
          <p>Speed results are adjusted with a one-time simple-reaction-time calibration per device class (touch vs keyboard; iPhone vs desktop), which absorbs touchscreen, keyboard and display latency.</p>
        </div>
      </div>

      <div class="section"><h2>Item quality</h2>
        <div class="card prose">
          <p>Every objectively scored exercise is generated procedurally from a seed, with the answer computed and checked independently: series are validated against a library of alternative rules (rejecting any with two defensible continuations), matrix puzzles are checked attribute-by-attribute for ambiguity, logic grids, Sudoku, Kakuro, cage puzzles and knights-and-knaves are solved by exhaustive or constraint-propagating solvers to guarantee a unique solution, and nonograms are accepted only if solvable by line logic alone. Recently seen instances are avoided. Verbal, critical-thinking and science items come from original question banks written for MindForge.</p>
        </div>
      </div>

      <div class="section"><h2>Evidence by domain</h2>
        <div class="grid g2">{CATEGORIES.map((c) => { const n = DOMAIN_NOTES[c.id]; return n && <div class="card cat" style={catStyle(c.id)}><div class="row" style={{ marginBottom: '8px' }}><span class="ic" style={{ width: '32px', height: '32px', borderRadius: '10px', background: 'var(--c-soft)', color: 'var(--c)', display: 'grid', placeItems: 'center' }}>{CatIcon[c.id]({ size: 18 })}</span><h3>{c.name}</h3></div><p class="muted" style={{ fontSize: '14px' }}>{n[0]}</p><p class="note">{n[1].map((id, i) => <>{i ? '; ' : ''}<Cite id={id} /></>)}</p></div>; })}</div>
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
