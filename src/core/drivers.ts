/** Session drivers: decide what comes next for routines, practice, review and assessments. */
import type { CategoryId, Item, ItemResult } from './types';
import { RNG } from './rng';
import { EX, EXERCISES } from '../exercises/registry';
import { CAT } from '../exercises/categories';
import { getProfile, mutate, recordResult, today, type Routine, type Assessment } from './profile';
import { planNext, planReview, dueMistakes, type Planned, type Mode } from './session';
import { newState, offsetFor, targetRate } from './adaptive';

export interface Summary { items: number; correct: number; ms: number; byCat: Partial<Record<CategoryId, [number, number]>>; levelUps: { id: string; from: number; to: number }[]; mistakes: string[]; title: string; assessment?: Assessment }
export interface Driver {
  kind: 'routine' | 'practice' | 'review' | 'assessment';
  title: string;
  mode: Mode;
  next(): Planned | 'break' | null;
  onResult(pl: Planned, item: Item, res: ItemResult, activeMs: number): void;
  onSkip?(pl: Planned): void;
  replace?(pl: Planned): Planned | null;
  progress(): number;
  label(pl: Planned | null): string;
  remainingMs?(): number;
  summary(): Summary;
  timed: boolean;
  record: boolean;
}

const baseSummary = (title: string): Summary => ({ items: 0, correct: 0, ms: 0, byCat: {}, levelUps: [], mistakes: [], title });
function tally(s: Summary, exId: string, res: ItemResult, ms: number) {
  s.items++; if (res.correct) s.correct++; s.ms += ms;
  const c = EX[exId].category; const v = s.byCat[c] || [0, 0]; v[0]++; v[1] += res.correct ? 1 : 0; s.byCat[c] = v;
}
function rec(pl: Planned, item: Item, res: ItemResult, mode: string) {
  const def = EX[pl.exId];
  const before = getProfile().ex[pl.exId];
  recordResult({ exId: pl.exId, cat: def.category, scoring: def.scoring, key: item.key, family: item.family, level: pl.level, res, mode, seed: pl.seed, novel: !before || before.n < 5 });
}

/* ───────── Daily routine ───────── */
export class RoutineDriver implements Driver {
  kind = 'routine' as const; mode: Mode = 'routine'; title = 'Daily training'; timed = false; record = true;
  r: Routine; bi = 0; rot = 0; s = baseSummary('Daily training'); breakOffered = false; startLevels: Record<string, number> = {};
  constructor(r: Routine) {
    this.r = r; this.bi = r.blocks.findIndex((b) => !b.done); if (this.bi < 0) this.bi = r.blocks.length;
    const p = getProfile(); for (const b of r.blocks) for (const e of b.exercises) this.startLevels[e] = p.ex[e]?.theta ?? 0;
    if (!r.startedAt) this.save((x) => (x.startedAt = Date.now()));
  }
  save(fn: (r: Routine) => void) { fn(this.r); this.r.updatedAt = Date.now(); const copy = structuredClone(this.r); mutate((p) => { p.routines[copy.date] = copy; }, true); }
  get block() { return this.r.blocks[this.bi]; }
  next(): Planned | 'break' | null {
    while (this.block && (this.block.done || this.block.doneMs >= this.block.minutes * 60000)) { const i = this.bi; this.save((r) => (r.blocks[i].done = true)); this.bi++; }
    const b = this.block; if (!b) { this.save((r) => (r.finishedAt = Date.now())); return null; }
    const elapsed = this.r.blocks.reduce((a, x) => a + Math.min(x.doneMs, x.minutes * 60000), 0);
    if (getProfile().settings.breaks && !this.breakOffered && this.r.minutes >= 40 && elapsed > 25 * 60000 && elapsed < (this.r.minutes - 8) * 60000) { this.breakOffered = true; return 'break'; }
    const p = getProfile();
    if (b.cat === 'review') {
      const rv = planReview(p); if (rv) return rv;
      // nothing to review: practise the weakest recently played exercise instead
      const ids = Object.keys(p.ex).filter((id) => EX[id] && EX[id].scoring !== 'open');
      const id = ids.sort((a, b2) => (p.ex[a].recent.slice(-5).reduce((x, y) => x + y, 0) / Math.max(1, p.ex[a].recent.slice(-5).length)) - (p.ex[b2].recent.slice(-5).reduce((x, y) => x + y, 0) / Math.max(1, p.ex[b2].recent.slice(-5).length)))[0] || 'matrix';
      return planNext(p, id, 'routine');
    }
    // interleave: occasionally insert a due mistake from this category (spaced retrieval of weaknesses)
    const due = dueMistakes(p).filter((m) => EX[m.e].category === b.cat);
    if (due.length && new RNG(String(Date.now())).bool(0.22)) { const m = due[0]; return { exId: m.e, level: m.l, mode: 'review', seed: 'rev-' + m.key + Date.now().toString(36), reviewOf: m.key, family: m.f }; }
    const exs = b.exercises.length ? b.exercises : EXERCISES.filter((e) => e.category === b.cat && e.scoring !== 'open').map((e) => e.id).slice(0, 1);
    const id = exs[this.rot++ % exs.length];
    return planNext(p, id, 'routine');
  }
  onResult(pl: Planned, item: Item, res: ItemResult, ms: number) {
    rec(pl, item, res, pl.mode === 'review' ? 'review' : 'routine'); tally(this.s, pl.exId, res, ms);
    if (!res.correct) this.s.mistakes.push(pl.exId);
    const i = this.bi; this.save((r) => { if (r.blocks[i]) r.blocks[i].doneMs += ms; });
  }
  onSkip(pl: Planned) { void pl; }
  replace(pl: Planned): Planned | null {
    const b = this.block; if (!b || b.cat === 'review') return null;
    const pool = EXERCISES.filter((e) => e.category === b.cat && e.scoring !== 'open' && !e.long && e.id !== pl.exId && !b.exercises.includes(e.id));
    if (!pool.length) return null;
    const nid = new RNG(Date.now()).pick(pool).id; const i = this.bi;
    this.save((r) => { r.blocks[i].exercises = r.blocks[i].exercises.map((x) => (x === pl.exId ? nid : x)); if (!r.blocks[i].exercises.includes(nid)) r.blocks[i].exercises.push(nid); });
    return planNext(getProfile(), nid, 'routine');
  }
  skipBlock() { const i = this.bi; this.save((r) => { r.blocks[i].done = true; r.blocks[i].skipped = true; }); }
  progress() { const tot = this.r.blocks.reduce((a, b) => a + b.minutes * 60000, 0); const d = this.r.blocks.reduce((a, b) => a + (b.done ? b.minutes * 60000 : Math.min(b.doneMs, b.minutes * 60000)), 0); return tot ? d / tot : 0; }
  remainingMs() { const b = this.block; return b ? Math.max(0, b.minutes * 60000 - b.doneMs) : 0; }
  label(pl: Planned | null) { const b = this.block; if (!b) return ''; const nm = b.cat === 'review' ? 'Review of past mistakes' : CAT[b.cat].name; return `${nm}${pl?.mode === 'review' && b.cat !== 'review' ? ' · review' : ''}`; }
  summary() {
    const p = getProfile();
    this.s.levelUps = Object.entries(this.startLevels).map(([id, t]) => ({ id, from: t ? t - offsetFor(targetRate(EX[id].scoring)) : 1, to: p.ex[id] ? p.ex[id].theta - offsetFor(targetRate(EX[id].scoring)) : 1 })).filter((x) => x.to - x.from >= 1);
    return this.s;
  }
}

/* ───────── Unlimited practice ───────── */
export class PracticeDriver implements Driver {
  kind = 'practice' as const; title: string; timed: boolean; record = true; s: Summary; n = 0; start: number;
  constructor(public exId: string, public mode: Mode, public fixed?: number, public limit = 0) {
    this.title = EX[exId].name; this.timed = mode === 'timed'; this.s = baseSummary(this.title); this.start = getProfile().ex[exId]?.theta ?? newState().theta;
  }
  next(): Planned | null {
    if (this.limit && this.n >= this.limit) return null;
    this.n++;
    const p = getProfile();
    if (this.mode === 'review') { const r = planReview(p, this.exId); if (r) return r; }
    return planNext(p, this.exId, this.mode === 'review' ? 'adaptive' : this.mode, this.fixed);
  }
  onResult(pl: Planned, item: Item, res: ItemResult, ms: number) { rec(pl, item, res, this.mode); tally(this.s, pl.exId, res, ms); if (!res.correct) this.s.mistakes.push(pl.exId); }
  progress() { return this.limit ? this.n / this.limit : (this.n % 10) / 10; }
  label() { return ({ adaptive: 'Adaptive', fixed: `Fixed level ${this.fixed}`, timed: 'Timed challenge', untimed: 'Deep reasoning (untimed)', review: 'Review mistakes', routine: '', assessment: '' } as Record<string, string>)[this.mode] || ''; }
  summary() { const p = getProfile(); const t = p.ex[this.exId]?.theta ?? this.start; const off = offsetFor(targetRate(EX[this.exId].scoring)); if (t - this.start >= 1) this.s.levelUps = [{ id: this.exId, from: this.start - off, to: t - off }]; return this.s; }
}

/* ───────── Mistake review across all exercises ───────── */
export class ReviewDriver implements Driver {
  kind = 'review' as const; mode: Mode = 'review'; title = 'Mistake review'; timed = false; record = true; s = baseSummary('Mistake review'); n = 0; total: number;
  constructor() { this.total = Math.min(20, Math.max(1, dueMistakes(getProfile()).length)); }
  next() { if (this.n >= this.total) return null; this.n++; return planReview(getProfile()); }
  onResult(pl: Planned, item: Item, res: ItemResult, ms: number) { rec(pl, item, res, 'review'); tally(this.s, pl.exId, res, ms); }
  progress() { return this.n / this.total; }
  label(pl: Planned | null) { return pl ? 'Similar problem · ' + EX[pl.exId].name : ''; }
  summary() { return this.s; }
}

/* ───────── Baseline / benchmark assessment ───────── */
const ASSESS: { cat: CategoryId; ex: string[]; items: number }[] = [
  { cat: 'fluid', ex: ['matrix', 'numseries', 'figanalogy'], items: 6 },
  { cat: 'deductive', ex: ['syllogism', 'conditional', 'knights'], items: 5 },
  { cat: 'inductive', ex: ['concept', 'fmachine', 'covariation'], items: 4 },
  { cat: 'wm', ex: ['digitb', 'corsi'], items: 3 },
  { cat: 'spatial', ex: ['rot2d', 'paperfold', 'cubefold'], items: 5 },
  { cat: 'speed', ex: ['symdigit'], items: 1 },
  { cat: 'math', ex: ['wordprob', 'fracpct', 'quantcomp'], items: 5 },
  { cat: 'verbal', ex: ['verbanalogy', 'vocab', 'verbded'], items: 5 },
  { cat: 'exec', ex: ['flanker'], items: 1 },
  { cat: 'critical', ex: ['fallacy', 'bayes', 'assumption'], items: 4 },
];
const ALT: Partial<Record<CategoryId, string[]>> = { fluid: ['figseries', 'oddone', 'symanalogy', 'transform'], deductive: ['ordering', 'elimination', 'validity', 'necsuff'], inductive: ['automaton', 'abduction', 'cov'], wm: ['ospan', 'spatialwm'], spatial: ['rot3d', 'netid', 'shapefit', 'mtransform'], speed: ['symsearch', 'rapidcompare'], math: ['algebra', 'probability', 'mathseq'], verbal: ['semodd', 'implied', 'context'], exec: ['stroop', 'taskswitch'], critical: ['stats', 'credibility', 'bias'] };
export class AssessmentDriver implements Driver {
  kind = 'assessment' as const; mode: Mode = 'assessment'; timed = false; record = true; title: string;
  plan: { cat: CategoryId; ex: string; i: number }[] = []; idx = 0; stair: Partial<Record<CategoryId, { lv: number; hist: { l: number; c: boolean; novel: boolean }[] }>> = {}; s: Summary; t0 = Date.now();
  constructor(public kindA: 'baseline' | 'benchmark') {
    this.title = kindA === 'baseline' ? 'Baseline assessment' : '30-day benchmark';
    this.s = baseSummary(this.title);
    const p = getProfile(); const form = kindA === 'baseline' ? 'A' : String.fromCharCode(66 + (p.assessments.length % 5));
    for (const a of ASSESS) {
      // benchmarks use alternate forms: prefer the least-practised exercises (unseen formats) in each domain
      let pool = a.ex;
      if (kindA === 'benchmark') { const cands = [...a.ex, ...(ALT[a.cat] || [])]; pool = cands.sort((x, y) => (p.ex[x]?.n || 0) - (p.ex[y]?.n || 0)).slice(0, a.ex.length); }
      for (let i = 0; i < a.items; i++) this.plan.push({ cat: a.cat, ex: pool[i % pool.length], i });
      const prev = kindA === 'benchmark' ? [...p.assessments].reverse().find((x) => x.cats[a.cat])?.cats[a.cat]?.level : undefined;
      this.stair[a.cat] = { lv: prev ? Math.max(3, prev - 4) : 6, hist: [] };
    }
    void form;
    // interleave domains rather than blocking them
    this.plan = interleave(this.plan);
  }
  next(): Planned | null {
    const st = this.plan[this.idx]; if (!st) return null; this.idx++;
    const lv = this.stair[st.cat]!.lv;
    return { exId: st.ex, level: lv, mode: 'assessment', seed: `assess-${this.kindA}-${Date.now().toString(36)}-${this.idx}` };
  }
  onResult(pl: Planned, item: Item, res: ItemResult, ms: number) {
    const c = EX[pl.exId].category; const st = this.stair[c]!;
    const p = getProfile(); const novel = !p.ex[pl.exId] || p.ex[pl.exId].n < 5;
    st.hist.push({ l: pl.level, c: res.correct, novel });
    // adaptive staircase with shrinking steps (larger first moves, then refinement)
    const k = st.hist.length; const step = Math.max(3, 14 / k);
    st.lv = Math.max(1, st.lv + (res.correct ? step * (res.score >= 0.8 ? 1 : 0.6) : -step * 0.85));
    rec(pl, item, res, 'assessment'); tally(this.s, pl.exId, res, ms);
  }
  progress() { return this.idx / this.plan.length; }
  label(pl: Planned | null) { return pl ? CAT[EX[pl.exId].category].name : ''; }
  finish(): Assessment {
    const cats: Assessment['cats'] = {};
    for (const [c, st] of Object.entries(this.stair)) {
      if (!st || !st.hist.length) continue;
      const acc = st.hist.filter((h) => h.c).length / st.hist.length;
      // ability estimate: final staircase level blended with the mean level of successes
      const succ = st.hist.filter((h) => h.c).map((h) => h.l);
      const level = Math.max(1, 0.6 * st.lv + 0.4 * (succ.length ? succ.reduce((a, b) => a + b, 0) / succ.length : st.lv * 0.7));
      cats[c as CategoryId] = { level: Math.round(level * 10) / 10, acc: Math.round(acc * 100) / 100, n: st.hist.length, novel: st.hist.filter((h) => h.novel).length };
    }
    const a: Assessment = { id: getProfile().deviceId + '-' + Date.now().toString(36), t: Date.now(), kind: this.kindA, form: this.kindA === 'baseline' ? 'A' : 'B+', cats, minutes: Math.round((Date.now() - this.t0) / 60000), d: getProfile().deviceId };
    mutate((p) => {
      p.assessments.push(a);
      if (this.kindA === 'baseline') {
        // seed every exercise in each measured domain with the estimated starting level
        for (const e of EXERCISES) { const est = cats[e.category]; if (!est) continue; const cur = p.ex[e.id]; if (!cur || cur.n < 3) { const s = newState(Math.max(1, est.level - 2), targetRate(e.scoring)); s.sigma = 0.8; p.ex[e.id] = { ...s, n: cur?.n || 0 }; } }
        p.onboarded = Date.now();
      }
    }, true);
    this.s.assessment = a;
    return a;
  }
  summary() { return this.s; }
}
function interleave<T extends { cat: string }>(xs: T[]): T[] {
  const groups = new Map<string, T[]>(); for (const x of xs) groups.set(x.cat, [...(groups.get(x.cat) || []), x]);
  const out: T[] = []; let added = true;
  while (added) { added = false; for (const g of groups.values()) { const x = g.shift(); if (x) { out.push(x); added = true; } } }
  return out;
}
export { today };
