import type { RNG } from '../../core/rng';
import type { ChoiceItem, CustomItem, NumericItem } from '../../core/types';
import { assert, choiceSet, retry, range, Frac, cap } from '../../core/util';
import { FALLACIES, BIASES, ASSUMPTIONS, STRENGTHEN, COUNTER, CONCLUSIONS } from '../../content/critical';
import { CALIB } from '../../content/texts';

const NAMES = ['Alex', 'Priya', 'Tomás', 'Mei', 'Jonah', 'Amara', 'Lukas', 'Sofia', 'Kenji', 'Leila'];
const fillNames = (r: RNG, s: string) => { const [a, b] = r.sample(NAMES, 2); return s.replace(/\{A\}/g, a).replace(/\{B\}/g, b); };
const shuffled = (r: RNG, o: string[], a: number) => { const idx = r.shuffle(range(o.length)); return { choices: idx.map((i) => o[i]), answer: idx.indexOf(a) }; };

export function genFallacy(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const pool = level < 15 ? FALLACIES.slice(0, 10) : FALLACIES;
    const f = r.pick(pool); const ex = fillNames(r, r.pick(f.ex));
    const ds = r.shuffle(pool.filter((x) => x !== f)).map((x) => x.name);
    const { choices, answer } = choiceSet(r, f.name, ds, level < 25 ? 4 : 5);
    return { kind: 'choice', key: 'fa:' + ex, family: 'fallacy-' + f.name, level, prompt: 'Which fallacy does this argument commit?', stimulus: `<blockquote>${ex}</blockquote>`, choices, answer, estSeconds: 25,
      explain: { steps: [`${f.name}: ${f.def}.`], principle: 'Naming a fallacy is useful only if you can say why the reasoning fails — what would actually be needed to support the conclusion.' } };
  });
}

export function genBias(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const b = r.pick(BIASES); const ex = r.pick(b.ex);
    const { choices, answer } = choiceSet(r, b.name, r.shuffle(BIASES.filter((x) => x !== b)).map((x) => x.name), 4);
    return { kind: 'choice', key: 'bi:' + ex, family: 'bias-' + b.name, level, prompt: 'Which cognitive bias best explains this?', stimulus: `<blockquote>${ex}</blockquote>`, choices, answer, estSeconds: 25,
      explain: { steps: [`${b.name}: ${b.def}.`], principle: 'Recognising biases in concrete situations is the first step; debiasing training with feedback has produced measurable, if modest, improvements in decision-making.' } };
  });
}

export function genAssumption(rng: RNG, level: number): ChoiceItem {
  const x = rng.pick(ASSUMPTIONS); const { choices, answer } = shuffled(rng, x.o, x.a);
  return { kind: 'choice', key: 'as:' + x.arg, family: 'assumption', level, prompt: 'Which unstated assumption does the argument depend on?', stimulus: `<blockquote>${x.arg}</blockquote>`, choices, answer, estSeconds: 35,
    explain: { steps: [x.why, 'Test: if the assumption were false, would the argument collapse? If so, it is required.'], principle: 'The negation test: a necessary assumption is one whose denial destroys the argument.' } };
}

export function genEvidence(rng: RNG, level: number): ChoiceItem {
  const x = rng.pick(STRENGTHEN); const { choices, answer } = shuffled(rng, x.o, x.a);
  return { kind: 'choice', key: 'ev:' + x.arg, family: 'evidence-' + x.ask, level, prompt: `Which finding would most ${x.ask.toUpperCase()} the conclusion?`, stimulus: `<blockquote>${x.arg}</blockquote>`, choices, answer, estSeconds: 35,
    explain: { steps: [x.why], principle: 'Evidence bears on a causal conclusion mainly by ruling alternative explanations in or out.' } };
}

export function genCounter(rng: RNG, level: number): ChoiceItem {
  const x = rng.pick(COUNTER.filter((c) => c.kind === 'counter')); const { choices, answer } = shuffled(rng, x.o, x.a);
  return { kind: 'choice', key: 'co:' + x.claim, family: 'counterarg', level, prompt: 'Which is the strongest counterargument?', stimulus: `<blockquote>${x.claim}</blockquote>`, choices, answer, estSeconds: 35,
    explain: { steps: [x.why], principle: 'Strong counterarguments target the reasoning — a hidden assumption, a missing comparison or a mechanism — not the person or tradition.' } };
}
export function genSteelman(rng: RNG, level: number): ChoiceItem {
  const x = rng.pick(COUNTER.filter((c) => c.kind === 'steelman')); const { choices, answer } = shuffled(rng, x.o, x.a);
  return { kind: 'choice', key: 'st:' + x.claim, family: 'steelman', level, prompt: x.claim, choices, answer, estSeconds: 30,
    explain: { steps: [x.why], principle: 'Steelmanning — engaging the best version of an opposing view — guards against straw men and improves the quality of your own conclusions.' } };
}
export function genConclusion(rng: RNG, level: number): ChoiceItem {
  const x = rng.pick(CONCLUSIONS); const { choices, answer } = shuffled(rng, x.o, x.a);
  return { kind: 'choice', key: 'cn:' + x.text, family: 'argstructure', level, prompt: 'What is the main conclusion of this argument?', stimulus: `<blockquote>${x.text}</blockquote>`, choices, answer, estSeconds: 25,
    explain: { steps: [`Conclusion: “${x.o[x.a]}”. The other statements are offered as reasons for it.`, 'Indicator words such as “therefore”, “so”, “clearly” and “we should” often signal a conclusion; “because” and “since” signal premises.'], principle: 'Mapping argument structure (premises → conclusion) is the foundation of all argument evaluation.' } };
}

const FO: [string, string, string][] = [
  ['The Amazon River', 'flows into the Atlantic Ocean', 'is the most breathtaking river in the world'], ['Mount Kilimanjaro', 'is the highest mountain in Africa', 'is the most rewarding climb a person can attempt'],
  ['The city library', 'opens at nine o’clock on weekdays', 'is the most relaxing place in the city'], ['This smartphone', 'weighs 180 grams', 'is far too expensive for what it offers'],
  ['The Apollo 11 landing', 'took place in July 1969', 'was humanity’s greatest achievement'], ['The new park', 'covers about four hectares', 'is a delightful addition to the neighbourhood'],
  ['Mozart', 'composed more than forty symphonies', 'wrote more moving music than any modern composer'], ['The airport train', 'departs every fifteen minutes', 'is the most pleasant way to reach the airport'],
  ['Electric cars', 'produce no tailpipe emissions while driving', 'are the only sensible choice for a modern driver'], ['The museum’s new wing', 'was designed by a Danish architect', 'is an eyesore'],
  ['Coffee', 'contains caffeine', 'tastes better than tea'], ['The novel', 'was translated into thirty languages', 'is too long and should have been edited more'],
  ['The bridge', 'is 1.2 kilometres long', 'is the most elegant structure in the region'], ['Chess', 'is played on a board of 64 squares', 'is the most intellectually demanding game'],
];
export function genFactOpinion(rng: RNG, level: number): ChoiceItem {
  const [s, f, o] = rng.pick(FO); const isFact = rng.bool();
  const hedge = level > 25 && rng.bool(0.4) ? rng.pick(['Experts agree that ', 'It is widely known that ', 'Everyone knows that ']) : '';
  const text = `${hedge}${hedge ? s.charAt(0).toLowerCase() + s.slice(1) : s} ${isFact ? f : o}.`;
  return { kind: 'choice', key: 'fo:' + text, family: 'factopinion', level, prompt: 'Is this a factual claim (checkable, whether true or false) or an opinion (a value judgement)?', stimulus: `<blockquote>${text}</blockquote>`, choices: ['Factual claim', 'Opinion'], answer: isFact ? 0 : 1, estSeconds: 10,
    explain: { steps: [isFact ? 'It can be checked against evidence — it is a factual claim (it could still be false).' : 'It expresses an evaluation (“best”, “beautiful”, “too expensive”) that evidence alone cannot settle.', hedge ? 'Phrases like “experts agree” or “everyone knows” do not change the type of claim.' : ''].filter(Boolean), principle: 'A factual claim is about what is the case and is in principle verifiable; an opinion expresses a judgement or preference.' } };
}

export function genSourceCred(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const topic = r.pick(['whether a new drug reduces blood pressure', 'whether a bridge is structurally safe', 'the effect of screen time on sleep', 'the safety of a food additive', 'whether a historical letter is authentic']);
    type S = { t: string; s: number };
    const exp = r.pick([{ t: 'a researcher who specialises in the field', s: 3 }, { t: 'a journalist with no technical training', s: 1 }, { t: 'a celebrity', s: 0 }, { t: 'an expert in an unrelated field', s: 1 }]);
    const mk = (): S => {
      const e = r.pick([{ t: 'a specialist in the field', s: 3 }, { t: 'a general-interest blogger', s: 0 }, { t: 'an expert from an unrelated field', s: 1 }, { t: 'a science journalist', s: 1 }]);
      const coi = r.pick([{ t: 'with no financial stake', s: 2 }, { t: 'paid by a company that profits from one answer', s: -2 }]);
      const meth = r.pick([{ t: 'summarising several independent, peer-reviewed studies', s: 3 }, { t: 'citing a single unpublished study', s: 0 }, { t: 'based on personal experience', s: -1 }, { t: 'reporting a large pre-registered trial', s: 3 }]);
      return { t: `${cap(e.t)}, ${coi.t}, ${meth.t}.`, s: e.s + coi.s + meth.s };
    };
    void exp;
    const srcs: S[] = []; for (let i = 0; i < 30 && srcs.length < 4; i++) { const s = mk(); if (!srcs.some((x) => x.t === s.t || x.s === s.s)) srcs.push(s); }
    assert(srcs.length === 4, 'sources');
    const best = srcs.reduce((a, b) => (b.s > a.s ? b : a));
    return { kind: 'choice', key: 'sc:' + srcs.map((s) => s.t).join('|'), family: 'credibility', level, prompt: `You want reliable information about ${topic}. Which source is most credible?`, choices: srcs.map((s) => s.t), answer: srcs.indexOf(best), estSeconds: 35,
      explain: { steps: ['Weigh three things: relevant expertise, independence from interests, and the quality of the evidence cited.', `“${best.t}” scores best on these criteria combined.`], principle: 'Credibility comes from relevant expertise, freedom from conflicts of interest and transparent, replicable evidence — not from confidence or fame.' } };
  });
}

export function genMisleadingStats(rng: RNG, level: number): ChoiceItem | NumericItem {
  return retry(rng, (r) => {
    const t = r.int(0, 3);
    if (t === 0) {
      const base = r.pick([1, 2, 4, 5]) , rel = r.pick([50, 100, 200, 25]);
      const newRate = base * (1 + rel / 100);
      const per = 1000;
      return { kind: 'numeric', key: 'ms0:' + base + rel, family: 'stats-relrisk', level, prompt: `A headline says a habit “increases the risk of a condition by ${rel}%”. The baseline risk is ${base} in ${per.toLocaleString()} people. How many additional cases per ${per.toLocaleString()} people does this represent?`, answer: newRate - base, tolerance: 0.01, estSeconds: 35,
        explain: { steps: [`A ${rel}% relative increase on ${base} per ${per} gives ${newRate} per ${per}.`, `Absolute increase: ${newRate - base} per ${per}.`], principle: 'Relative risk sounds dramatic; absolute risk tells you how much difference it makes. Always ask “out of how many?”' } } as NumericItem;
    }
    if (t === 1) {
      const a = r.int(40, 60), b = a + r.int(2, 8); const lo = a - r.int(1, 3);
      const bars = `<svg class="fig chart" viewBox="0 0 220 150"><line x1="30" y1="10" x2="30" y2="130" class="axis"/><line x1="30" y1="130" x2="210" y2="130" class="axis"/><text x="26" y="134" text-anchor="end" class="tick">${lo}</text><text x="26" y="14" text-anchor="end" class="tick">${b + 1}</text><rect x="60" y="${130 - ((a - lo) / (b + 1 - lo)) * 120}" width="50" height="${((a - lo) / (b + 1 - lo)) * 120}" class="bar"/><rect x="140" y="${130 - ((b - lo) / (b + 1 - lo)) * 120}" width="50" height="${((b - lo) / (b + 1 - lo)) * 120}" class="bar b2"/><text x="85" y="145" text-anchor="middle" class="tick">A: ${a}</text><text x="165" y="145" text-anchor="middle" class="tick">B: ${b}</text></svg>`;
      const ratio = Math.round((b / a) * 100) / 100;
      const opts = [`About ${ratio}× (B is ${Math.round((b / a - 1) * 100)}% larger)`, `About ${Math.round(((b - lo) / (a - lo)) * 10) / 10}× (B’s bar is that much taller)`, 'Exactly the same', 'B is about half of A'];
      const { choices, answer } = shuffled(r, opts, 0);
      return { kind: 'choice', key: 'ms1:' + a + b + lo, family: 'stats-axis', level, prompt: 'How much larger is B than A, really?', stimulus: bars, choices, answer, estSeconds: 30,
        explain: { steps: [`The vertical axis starts at ${lo}, not zero, which exaggerates the visual difference.`, `Actual ratio: ${b}/${a} ≈ ${ratio}.`], principle: 'Truncated axes inflate differences; read the numbers, not the bar heights.' } } as ChoiceItem;
    }
    if (t === 2) {
      const n = r.int(6, 9); const sal = range(n).map(() => r.int(25, 45) * 1000); const ceo = r.int(8, 20) * 100000; const all = [...sal, ceo];
      const mean = Math.round(all.reduce((a, b) => a + b, 0) / all.length); const sorted = all.slice().sort((a, b) => a - b); const med = sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
      const opts = [`The median (≈${med.toLocaleString()}), because one very high salary inflates the mean`, `The mean (≈${mean.toLocaleString()}), because it uses all the data`, 'The highest salary', 'The mean and median are equally representative here'];
      const { choices, answer } = shuffled(r, opts, 0);
      return { kind: 'choice', key: 'ms2:' + all.join(), family: 'stats-meanmedian', level, prompt: `A small firm advertises its “average salary”. Salaries are: ${all.map((x) => x.toLocaleString()).join(', ')}. Which figure better represents a typical employee?`, choices, answer, estSeconds: 40,
        explain: { steps: [`Mean ≈ ${mean.toLocaleString()}; median = ${med.toLocaleString()}.`, 'A single outlier pulls the mean far above what most employees earn.'], principle: 'With skewed data, the median describes the typical case better than the mean.' } } as ChoiceItem;
    }
    const a = r.int(10, 40), d = r.int(2, 9);
    const opts = [`${d} percentage points, which is a ${Math.round((d / a) * 1000) / 10}% relative increase`, `${d}%, in both absolute and relative terms`, `${a + d}%`, `${Math.round((d / a) * 1000) / 10} percentage points`];
    const { choices, answer } = shuffled(r, opts, 0);
    return { kind: 'choice', key: 'ms3:' + a + d, family: 'stats-points', level, prompt: `Support for a policy rose from ${a}% to ${a + d}%. Which description is accurate?`, choices, answer, estSeconds: 30,
      explain: { steps: [`The difference is ${d} percentage points.`, `Relative to the starting level: ${d}/${a} = ${Math.round((d / a) * 1000) / 10}%.`], principle: 'Percentage points measure absolute change between percentages; percent change is relative. Confusing them is a common way statistics mislead.' } } as ChoiceItem;
  });
}

export function genBayes(rng: RNG, level: number): NumericItem {
  return retry(rng, (r) => {
    const prev = r.pick(level < 20 ? [10, 20, 5] : [1, 2, 5, 0.5, 10]);
    const sens = r.pick([80, 90, 95, 99]), fpr = r.pick([5, 10, 2, 1, 20]);
    const N = 10000;
    const sick = (prev / 100) * N, healthy = N - sick;
    const tp = (sens / 100) * sick, fp = (fpr / 100) * healthy;
    const ppv = Math.round((tp / (tp + fp)) * 1000) / 10;
    assert(Number.isFinite(ppv), 'nan');
    const ctx = r.pick([['a disease', 'test positive', 'have the disease'], ['a fraudulent transaction', 'are flagged by the system', 'are actually fraudulent'], ['a manufacturing defect', 'fail the quality check', 'are actually defective']]);
    return { kind: 'numeric', key: 'by:' + prev + sens + fpr + ctx[0], family: 'bayes', level, prompt: `${prev}% of cases involve ${ctx[0]}. A screening test detects ${sens}% of true cases, but also gives a positive result for ${fpr}% of cases without it. Of those who ${ctx[1]}, what percentage ${ctx[2]}? (Round to one decimal place.)`, answer: ppv, tolerance: 0.6, unit: '%', estSeconds: 90, timeLimit: 300,
      explain: { steps: [`Imagine ${N.toLocaleString()} cases: ${sick.toLocaleString()} with it, ${healthy.toLocaleString()} without.`, `True positives: ${sens}% × ${sick} = ${tp}. False positives: ${fpr}% × ${healthy} = ${fp}.`, `Share of positives that are real: ${tp} ÷ (${tp} + ${fp}) ≈ ${ppv}%.`], principle: 'Bayesian reasoning becomes intuitive with natural frequencies: picture a concrete population and count. Low base rates mean many positives are false.' } };
  });
}

export function genEV(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const mk = () => { const k = r.int(2, 3); const ps = k === 2 ? (() => { const p = r.pick([10, 20, 25, 40, 50, 60, 75, 80, 90]); return [p, 100 - p]; })() : [r.pick([20, 30]), r.pick([30, 40]), 0].map((x, i, a) => (i === 2 ? 100 - a[0] - a[1] : x)); const vs = ps.map(() => r.int(-5, 20) * 10); return { ps, vs, ev: ps.reduce((s, p, i) => s + (p * vs[i]) / 100, 0) }; };
    const opts = range(3).map(mk);
    const evs = opts.map((o) => o.ev);
    const max = Math.max(...evs); assert(evs.filter((e) => Math.abs(e - max) < 1e-9).length === 1, 'tie');
    assert(Math.max(...evs) - Math.min(...evs) > 3, 'too close');
    const fmt = (o: typeof opts[0]) => o.ps.map((p, i) => `${p}% chance of ${o.vs[i] >= 0 ? 'gaining' : 'losing'} ${Math.abs(o.vs[i])}`).join(', ');
    return { kind: 'choice', key: 'ev:' + opts.map(fmt).join('|'), family: 'expected-value', level, prompt: 'Which option has the highest expected value?', choices: opts.map(fmt), answer: evs.indexOf(max), estSeconds: 50,
      explain: { steps: opts.map((o, i) => `Option ${i + 1}: ${o.ps.map((p, j) => `${p / 100}×${o.vs[j]}`).join(' + ')} = ${o.ev}.`), principle: 'Expected value weighs each outcome by its probability. It is the right criterion for repeated, modest bets; for one-off large risks, variance and risk tolerance also matter.' } };
  });
}

export function genWason(rng: RNG, level: number): CustomItem {
  const thematic = rng.bool(level < 20 ? 0.6 : 0.3);
  let rule = '', cards: string[] = [], answer: number[] = [], why = '';
  if (thematic) {
    const age = rng.int(16, 19), drinks = rng.pick(['beer', 'wine']);
    rule = `If a person is drinking ${drinks}, they must be over ${age}.`;
    const ord = rng.shuffle([0, 1, 2, 3]); const base = [`Drinking ${drinks}`, 'Drinking cola', `Age ${age + 6}`, `Age ${age - 2}`];
    cards = ord.map((i) => base[i]); answer = [ord.indexOf(0), ord.indexOf(3)].sort();
    why = `Check the ${drinks} drinker (P) and the under-age person (not-Q). The others cannot violate the rule.`;
  } else {
    const v = rng.pick(['A', 'E', 'U']), c = rng.pick(['K', 'D', 'R']), ev = rng.pick([2, 4, 8]), od = rng.pick([3, 7, 9]);
    rule = 'If a card has a vowel on one side, then it has an even number on the other side.';
    const ord = rng.shuffle([0, 1, 2, 3]); const base = [v, c, String(ev), String(od)];
    cards = ord.map((i) => base[i]); answer = [ord.indexOf(0), ord.indexOf(3)].sort();
    why = `Turn the vowel (${v}) to check for an even number, and the odd number (${od}) to check there is no vowel. The even card cannot falsify the rule.`;
  }
  return { kind: 'custom', view: 'wason', key: 'wa:' + rule + cards.join(), family: 'wason-' + (thematic ? 'social' : 'abstract'), level, prompt: 'Which cards must you turn over to test whether the rule is being followed? Select all that are necessary — and no more.', data: { rule, cards, answer },
    estSeconds: 40, explain: { steps: [why, 'Turning the card that shows Q (“confirming”) is the classic error: no result could disprove the rule.'], principle: 'Hypothesis testing means looking for possible falsifications: check P and not-Q.' } };
}

export function genCalibration(rng: RNG, level: number): CustomItem {
  const n = 5;
  const qs = rng.sample(CALIB, n);
  return { kind: 'custom', view: 'calibration', key: 'cal:' + qs.map((q) => q[0]).join('|'), family: 'calibration', level, prompt: 'For each question, give a range you are 80% confident contains the true value. Good calibration means about 4 of 5 ranges contain the truth — with ranges as narrow as possible.', data: { qs: qs.map(([q, v, u]) => ({ q, v, u })), target: 0.8 },
    estSeconds: 120, explain: { steps: ['Most people’s “80%” ranges are far too narrow (overconfidence).', 'Strategy: think of a value you would be surprised to be below, and one you would be surprised to be above.'], principle: 'Calibration — matching confidence to accuracy — is trainable with feedback and is central to good judgement under uncertainty.' } };
}

export function genUncertainty(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    // decision under uncertainty: choose minimax-regret or dominance
    const acts = ['Plan A', 'Plan B', 'Plan C'], states = ['Demand low', 'Demand medium', 'Demand high'];
    const pay = acts.map(() => states.map(() => r.int(-3, 12) * 10));
    const crit = r.pick(level < 25 ? ['maximin', 'dominance'] : ['maximin', 'maximax', 'regret', 'dominance']);
    let ans = -1; let why = '';
    if (crit === 'dominance') {
      const dom = (i: number, j: number) => pay[i].every((v, k) => v >= pay[j][k]) && pay[i].some((v, k) => v > pay[j][k]);
      const dominated = acts.map((_, j) => acts.some((_, i) => i !== j && dom(i, j)));
      assert(dominated.filter((x) => x).length === 1, 'dominance');
      ans = dominated.indexOf(true); why = `${acts[ans]} is never better and sometimes worse than another plan in every state — it is dominated.`;
    } else if (crit === 'maximin') {
      const mins = pay.map((r_) => Math.min(...r_)); const m = Math.max(...mins); assert(mins.filter((x) => x === m).length === 1, 'tie'); ans = mins.indexOf(m); why = `Worst cases: ${mins.join(', ')}. ${acts[ans]} has the best worst case.`;
    } else if (crit === 'maximax') {
      const maxs = pay.map((r_) => Math.max(...r_)); const m = Math.max(...maxs); assert(maxs.filter((x) => x === m).length === 1, 'tie'); ans = maxs.indexOf(m); why = `Best cases: ${maxs.join(', ')}. ${acts[ans]} has the highest possible payoff.`;
    } else {
      const best = states.map((_, k) => Math.max(...pay.map((p) => p[k]))); const regret = pay.map((p) => Math.max(...p.map((v, k) => best[k] - v))); const m = Math.min(...regret); assert(regret.filter((x) => x === m).length === 1, 'tie'); ans = regret.indexOf(m); why = `Maximum regrets: ${regret.join(', ')}. ${acts[ans]} minimises the worst regret.`;
    }
    const q = { maximin: 'You want to make the worst possible outcome as good as possible (maximin). Which plan?', maximax: 'You are an optimist seeking the highest possible payoff (maximax). Which plan?', regret: 'You want to minimise your maximum regret (how much worse you could do than the best plan for the state that occurs). Which plan?', dominance: 'Which plan should be eliminated because another plan is at least as good in every state and better in at least one?' }[crit as 'maximin'];
    return { kind: 'choice', key: 'du:' + pay.flat().join() + crit, family: 'decision-' + crit, level, prompt: q, stimulus: `<table class="ct"><tr><th></th>${states.map((s) => `<th>${s}</th>`).join('')}</tr>${pay.map((p, i) => `<tr><th>${acts[i]}</th>${p.map((v) => `<td>${v}</td>`).join('')}</tr>`).join('')}</table>`, choices: acts, answer: ans, estSeconds: 50,
      explain: { steps: [why], principle: 'When probabilities are unknown, different decision rules encode different attitudes to risk. Eliminating dominated options is always rational.' } };
  });
}

export function genHypTest(rng: RNG, level: number): ChoiceItem {
  // scientific hypothesis testing: which result would refute? (prediction logic)
  return retry(rng, (r) => {
    const h = r.pick([
      { h: 'Plants of this species need sunlight to produce flowers.', refute: 'A plant of this species kept in total darkness flowers normally.', others: ['A plant kept in sunlight flowers.', 'A plant kept in darkness does not flower.', 'Plants of another species flower in darkness.'] },
      { h: 'All swans in this lake are white.', refute: 'A black swan is observed living in the lake.', others: ['Twenty white swans are observed in the lake.', 'A black swan is observed in another country.', 'A white duck is observed in the lake.'] },
      { h: 'The new alloy does not corrode in salt water.', refute: 'A sample of the alloy shows corrosion after a month in salt water.', others: ['A sample stays clean in fresh water.', 'Steel corrodes in salt water.', 'A sample stays clean in salt water for a week.'] },
      { h: 'Students who sleep at least eight hours remember more vocabulary the next day.', refute: 'In a controlled study, students allowed eight hours of sleep remembered no more than those allowed five.', others: ['A student who slept nine hours did well on the test.', 'Most students prefer sleeping late.', 'Some students who slept five hours did well.'] },
      { h: 'Caffeine improves reaction time.', refute: 'In a double-blind trial, participants given caffeine reacted no faster than those given a placebo.', others: ['A coffee drinker reports feeling sharper.', 'Caffeine is the world’s most widely used stimulant.', 'Some athletes drink coffee before races.'] },
      { h: 'Metal objects always sink in water.', refute: 'A steel ship floats on the sea.', others: ['A steel bolt sinks in a bucket of water.', 'A wooden block floats.', 'An iron nail sinks in a river.'] },
      { h: 'This bacterium cannot survive above 60 °C.', refute: 'Colonies of the bacterium grow in a sample kept at 70 °C.', others: ['The bacterium grows well at 37 °C.', 'Many bacteria die at high temperatures.', 'The bacterium dies at 90 °C.'] },
      { h: 'All mammals give birth to live young.', refute: 'The platypus, a mammal, lays eggs.', others: ['Dogs give birth to live puppies.', 'Birds lay eggs.', 'Whales give birth to live calves.'] },
      { h: 'Longer single study sessions always produce better exam scores.', refute: 'Students who studied in several short, spaced sessions outscored students who studied for the same total time in one long session.', others: ['A student who studied for ten hours passed.', 'Most students study the night before.', 'Exams test memory.'] },
      { h: 'The new fertiliser increases tomato yield.', refute: 'In a trial with randomly assigned plots, fertilised plots yielded no more tomatoes than unfertilised ones.', others: ['A gardener says her tomatoes grew well with it.', 'The fertiliser contains nitrogen.', 'Tomatoes need sunlight.'] },
      { h: 'This drug lowers blood pressure in adults.', refute: 'In a large randomised trial, adults on the drug showed no greater fall in blood pressure than those on placebo.', others: ['Some patients on the drug felt better.', 'The drug is popular with doctors.', 'One patient’s blood pressure fell after taking it.'] },
    ]);
    const { choices, answer } = choiceSet(r, h.refute, r.shuffle(h.others), 4);
    return { kind: 'choice', key: 'ht:' + h.h, family: 'hyptest', level, prompt: 'Which observation would most clearly count AGAINST the hypothesis?', stimulus: `<blockquote>${h.h}</blockquote>`, choices, answer, estSeconds: 25,
      explain: { steps: [`“${h.refute}” contradicts what the hypothesis predicts.`, 'Confirming instances are consistent with the hypothesis but cannot prove a general claim; a clear counterexample can refute it.'], principle: 'Hypotheses are tested by deriving predictions that could fail. Seek the observation that the hypothesis forbids.' } };
  });
}

export { Frac };
