import type { RNG } from '../../core/rng';
import type { ChoiceItem, CustomItem, NumericItem } from '../../core/types';
import { assert, choiceSet, retry, range, cap, sum } from '../../core/util';
import { shape, svgWrap, FILLS, type ShapeKind } from '../svg';

/* ───────────── Rule discovery (2-4-6 style, interactive hypothesis testing) ───────────── */
type TripleRule = { text: string; f: (t: number[]) => boolean; cx: number };
const TRIPLE_RULES: TripleRule[] = [
  { text: 'Any three increasing numbers', f: ([a, b, c]) => a < b && b < c, cx: 1 },
  { text: 'Each number is 2 more than the previous', f: ([a, b, c]) => b === a + 2 && c === b + 2, cx: 1 },
  { text: 'All three numbers are even', f: (t) => t.every((x) => x % 2 === 0), cx: 1 },
  { text: 'The numbers increase by the same amount', f: ([a, b, c]) => b - a === c - b && b > a, cx: 2 },
  { text: 'The third number is the sum of the first two', f: ([a, b, c]) => c === a + b, cx: 2 },
  { text: 'The middle number is the largest', f: ([a, b, c]) => b > a && b > c, cx: 2 },
  { text: 'The sum of the three numbers is even', f: (t) => sum(t) % 2 === 0, cx: 2 },
  { text: 'All three numbers are different', f: ([a, b, c]) => a !== b && b !== c && a !== c, cx: 2 },
  { text: 'The first number is the smallest', f: ([a, b, c]) => a < b && a < c, cx: 2 },
  { text: 'At least one number is a multiple of 3', f: (t) => t.some((x) => x % 3 === 0), cx: 3 },
  { text: 'The numbers double each time', f: ([a, b, c]) => b === 2 * a && c === 2 * b, cx: 2 },
  { text: 'The last number is larger than the sum of the first two', f: ([a, b, c]) => c > a + b, cx: 3 },
  { text: 'Any three numbers whose sum is greater than 10', f: (t) => sum(t) > 10, cx: 3 },
  { text: 'The numbers alternate between odd and even', f: ([a, b, c]) => a % 2 !== b % 2 && b % 2 !== c % 2, cx: 3 },
];
export function genRuleDiscovery(rng: RNG, level: number): CustomItem {
  return retry(rng, (r) => {
    const pool = TRIPLE_RULES.filter((x) => x.cx <= (level < 10 ? 2 : 3));
    const hidden = r.pick(pool);
    // example triple consistent with the hidden rule and with several alternatives
    let ex: number[] = [];
    for (let i = 0; i < 300; i++) { const t = [r.int(1, 12), r.int(1, 20), r.int(1, 30)]; if (hidden.f(t)) { const fits = pool.filter((p) => p.f(t)).length; if (fits >= 3) { ex = t; break; } } }
    assert(ex.length, 'no example');
    const alts = pool.filter((p) => p !== hidden && p.f(ex));
    assert(alts.length >= 2, 'alts');
    const options = r.shuffle([hidden, ...r.sample(alts, Math.min(level < 20 ? 3 : 4, alts.length))]);
    // ensure each alternative is distinguishable from hidden by some test triple in range
    for (const o of options) if (o !== hidden) {
      let diff = false; for (let a = 1; a <= 20 && !diff; a++) for (let b = 1; b <= 20 && !diff; b++) for (const c of [1, 2, 3, 4, 6, 8, 10, 12, 15, 20, 24, 30, 40]) if (o.f([a, b, c]) !== hidden.f([a, b, c])) { diff = true; break; }
      assert(diff, 'indistinguishable');
    }
    return {
      kind: 'custom', view: 'ruletest', key: 'rd:' + hidden.text + ex.join() + options.map((o) => o.text).join(), family: 'ruletest', level,
      prompt: `The triple ${ex.join(', ')} follows a secret rule. Test your own triples to discover the rule, then choose it.`,
      data: { example: ex, options: options.map((o) => o.text), answer: options.indexOf(hidden), ruleIndex: TRIPLE_RULES.indexOf(hidden), optionIdx: options.map((o) => TRIPLE_RULES.indexOf(o)), minTests: level < 15 ? 2 : 3 },
      estSeconds: 90,
      explain: { steps: ['Many rules fit the example. Confirming tests (triples you expect to fit) rarely discriminate between them.', 'Choose tests your favoured hypothesis predicts will FAIL — a “yes” then refutes it.', `The rule was: ${hidden.text.toLowerCase()}.`], principle: 'Wason’s 2-4-6 task shows confirmation bias: people test cases that fit their hypothesis. Falsification-oriented testing is the core of scientific reasoning.' },
    };
  });
}

/* ───────────── Concept learning (Bongard-style hidden rule) ───────────── */
interface Obj { shape: number; fill: number; size: number; count: number }
const CSH: ShapeKind[] = ['circle', 'square', 'triangle', 'star'];
const CNAME = ['circles', 'squares', 'triangles', 'stars'];
type Hyp = { text: string; f: (o: Obj) => boolean };
function hypotheses(level: number): Hyp[] {
  const atoms: Hyp[] = [];
  CSH.forEach((_, i) => atoms.push({ text: `the shapes are ${CNAME[i]}`, f: (o) => o.shape === i }));
  ['outlined', 'shaded', 'solid'].forEach((n, i) => atoms.push({ text: `the shapes are ${n}`, f: (o) => o.fill === i }));
  atoms.push({ text: 'the shapes are large', f: (o) => o.size === 1 }, { text: 'the shapes are small', f: (o) => o.size === 0 });
  [1, 2, 3].forEach((k) => atoms.push({ text: `there ${k === 1 ? 'is exactly one shape' : `are exactly ${k} shapes`}`, f: (o) => o.count === k }));
  atoms.push({ text: 'there is an odd number of shapes', f: (o) => o.count % 2 === 1 });
  if (level < 20) return atoms;
  const out = atoms.slice();
  for (let i = 0; i < atoms.length; i++) for (let j = i + 1; j < atoms.length; j++) {
    out.push({ text: `${atoms[i].text} AND ${atoms[j].text.replace(/^the shapes are /, '').replace(/^there /, 'there ')}`, f: (o) => atoms[i].f(o) && atoms[j].f(o) });
    if (level >= 40) out.push({ text: `${atoms[i].text} OR ${atoms[j].text.replace(/^the shapes are /, '')}`, f: (o) => atoms[i].f(o) || atoms[j].f(o) });
  }
  return out;
}
const drawObj = (o: Obj) => { const pos = o.count === 1 ? [[50, 50]] : o.count === 2 ? [[32, 50], [68, 50]] : [[50, 30], [30, 68], [70, 68]]; const rr = (o.size ? 16 : 9) * (o.count === 1 ? 1.5 : 1); return svgWrap(pos.map(([x, y]) => shape(CSH[o.shape], x, y, rr, FILLS[o.fill])).join(''), 100, 100, 'fig opt'); };
export function genConceptLearning(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const H = hypotheses(level);
    const target = r.pick(level < 20 ? H : H.filter((h) => h.text.includes(' AND ') || h.text.includes(' OR ') || r.bool(0.2)));
    const rand = (): Obj => ({ shape: r.int(0, 3), fill: r.int(0, 2), size: r.int(0, 1), count: r.int(1, 3) });
    const nEx = level < 20 ? 6 : 8;
    const pos: Obj[] = [], neg: Obj[] = [];
    for (let i = 0; i < 500 && (pos.length < nEx / 2 || neg.length < nEx / 2); i++) { const o = rand(); (target.f(o) ? pos : neg).length < nEx / 2 && (target.f(o) ? pos : neg).push(o); }
    assert(pos.length === nEx / 2 && neg.length === nEx / 2, 'examples');
    const consistent = H.filter((h) => pos.every(h.f) && neg.every((o) => !h.f(o)));
    let test: Obj | null = null;
    for (let i = 0; i < 300 && !test; i++) { const o = rand(); const votes = new Set(consistent.map((h) => h.f(o))); if (votes.size === 1) test = o; }
    assert(test, 'no unambiguous test');
    // make sure the test item is informative: avoid duplicates of examples
    const k = (o: Obj) => `${o.shape}${o.fill}${o.size}${o.count}`;
    assert(![...pos, ...neg].some((o) => k(o) === k(test!)), 'repeat');
    const follows = target.f(test!);
    return {
      kind: 'choice', key: 'cl:' + [...pos, ...neg].map(k).join() + k(test!), family: 'concept-' + (target.text.includes(' AND ') ? 'and' : target.text.includes(' OR ') ? 'or' : 'single'), level,
      prompt: 'The left group follows a hidden rule; the right group does not. Does the new item follow the rule?',
      stimulus: `<div class="bongard"><div class="bg-yes"><span>Follows</span><div>${pos.map(drawObj).join('')}</div></div><div class="bg-no"><span>Does not</span><div>${neg.map(drawObj).join('')}</div></div></div><div class="target">${drawObj(test!)}</div>`,
      choices: ['Follows the rule', 'Does not follow'], answer: follows ? 0 : 1, estSeconds: 40,
      explain: { steps: ['Find what every “follows” item shares that no “does not” item has.', `The rule: ${target.text}.`, `Every rule consistent with all examples gives the same verdict for the new item: it ${follows ? 'follows' : 'does not follow'} the rule.`], principle: 'Concept learning uses both positive and negative examples; negative examples are what rule out over-general hypotheses.' },
    };
  });
}

/* ───────────── Function machines (identifying relationships) ───────────── */
export function genFunctionMachine(rng: RNG, level: number): NumericItem {
  return retry(rng, (r) => {
    type Fn = { text: string; f: (x: number) => number; cx: number };
    const a = r.int(2, 6), b = r.int(1, 12), c = r.int(1, 5);
    const fams: Fn[] = [
      { text: `y = x + ${b}`, f: (x) => x + b, cx: 1 }, { text: `y = ${a}x`, f: (x) => a * x, cx: 1 },
      { text: `y = ${a}x + ${b}`, f: (x) => a * x + b, cx: 2 }, { text: `y = ${a}x − ${b}`, f: (x) => a * x - b, cx: 2 },
      { text: `y = x² + ${c}`, f: (x) => x * x + c, cx: 3 }, { text: `y = ${c}x² `, f: (x) => c * x * x, cx: 3 },
      { text: `y = x² − x`, f: (x) => x * x - x, cx: 3 }, { text: `y = (x + ${c})²`, f: (x) => (x + c) ** 2, cx: 4 },
      { text: `y = 2ˣ`, f: (x) => 2 ** x, cx: 4 }, { text: `y = x³ − ${c}`, f: (x) => x ** 3 - c, cx: 5 },
      { text: `y = ${a}(x − ${c})`, f: (x) => a * (x - c), cx: 2 }, { text: `y = x(x + ${c})`, f: (x) => x * (x + c), cx: 4 },
    ];
    const pool = fams.filter((f) => f.cx <= 1 + Math.floor(level / 12));
    const fn = r.pick(pool);
    const xs = r.sample(range(9, 0), level < 20 ? 4 : 3).sort((p, q) => p - q);
    const tx = r.pick(range(13, 0).filter((x) => !xs.includes(x)));
    // ambiguity: other families (with any small params) fitting all examples must agree on tx
    const ys = xs.map(fn.f);
    for (let A = -6; A <= 6; A++) for (let B = -15; B <= 15; B++) {
      const lin = (x: number) => A * x + B; if (xs.every((x, i) => lin(x) === ys[i])) assert(lin(tx) === fn.f(tx), 'ambiguous lin');
      for (let C = -3; C <= 3; C++) { if (!C) continue; const q = (x: number) => C * x * x + A * x + B; if (xs.length >= 3 && xs.every((x, i) => q(x) === ys[i])) assert(q(tx) === fn.f(tx), 'ambiguous quad'); }
    }
    return {
      kind: 'numeric', key: 'fm:' + fn.text + xs.join() + tx, family: 'fmachine-' + fn.cx, level, prompt: `A machine turns each input x into an output y. What does it output for x = ${tx}?`,
      stimulus: `<table class="io"><tr><th>x</th>${xs.map((x) => `<td>${x}</td>`).join('')}<td class="q">${tx}</td></tr><tr><th>y</th>${ys.map((y) => `<td>${y}</td>`).join('')}<td class="q">?</td></tr></table>`,
      answer: fn.f(tx), estSeconds: 30 + fn.cx * 10,
      explain: { steps: ['Look at how y changes as x increases by 1: constant change → linear; steadily increasing change → quadratic; doubling → exponential.', `The rule is ${fn.text}.`, `For x = ${tx}: y = ${fn.f(tx)}.`], principle: 'Inferring a function from examples is inductive generalisation; checking every example guards against a rule that fits only some.' },
    };
  });
}

/* ───────────── Predicting outcomes (cellular automata) ───────────── */
export function genAutomaton(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const W = level < 20 ? 9 : 11; const rows = level < 30 ? 4 : 3;
    const rule = r.int(1, 254);
    const step = (row: number[]) => row.map((_, i) => { const L = row[(i - 1 + W) % W], C = row[i], R = row[(i + 1) % W]; return (rule >> (L * 4 + C * 2 + R)) & 1; });
    const g: number[][] = [range(W).map(() => (r.bool(0.4) ? 1 : 0))];
    for (let i = 1; i <= rows; i++) g.push(step(g[i - 1]));
    // all neighbourhoods used in the final step must have appeared in earlier steps (so the rule is inferable)
    const seen = new Set<number>();
    for (let i = 0; i < rows - 1; i++) g[i].forEach((_, j) => { const L = g[i][(j - 1 + W) % W], C = g[i][j], R = g[i][(j + 1) % W]; seen.add(L * 4 + C * 2 + R); });
    const need = new Set<number>(); g[rows - 1].forEach((_, j) => { const row = g[rows - 1]; need.add(row[(j - 1 + W) % W] * 4 + row[j] * 2 + row[(j + 1) % W]); });
    assert([...need].every((x) => seen.has(x)), 'not inferable');
    const ans = g[rows]; const k = (x: number[]) => x.join('');
    assert(new Set(g.map(k)).size === g.length && ans.some((x) => x) && ans.some((x) => !x), 'boring');
    const flip = (x: number[], i: number) => x.map((v, j) => (j === i ? 1 - v : v));
    const cands = [flip(ans, r.int(0, W - 1)), flip(ans, r.int(0, W - 1)), g[rows - 1], ans.slice().reverse(), ans.map((v) => 1 - v), [...ans.slice(1), ans[0]]];
    const { choices, answer } = choiceSet(r, ans, r.shuffle(cands), 4, k);
    const pic = (rowsArr: number[][], hidden = false) => `<svg class="fig ca" viewBox="0 0 ${W * 14} ${rowsArr.length * 14 + (hidden ? 14 : 0)}">${rowsArr.map((row, i) => row.map((v, j) => `<rect x="${j * 14 + 1}" y="${i * 14 + 1}" width="12" height="12" rx="2" ${v ? 'class="on"' : 'class="off"'}/>`).join('')).join('')}${hidden ? range(W).map((j) => `<rect x="${j * 14 + 1}" y="${rowsArr.length * 14 + 1}" width="12" height="12" rx="2" class="unk"/>`).join('') : ''}</svg>`;
    return {
      kind: 'choice', key: 'ca:' + rule + k(g[0]), family: 'automaton', level,
      prompt: 'Each row is produced from the row above by a fixed local rule: a cell’s new colour depends only on itself and its two neighbours (the row wraps around). Which row comes next?',
      stimulus: pic(g.slice(0, rows), true), choices: choices.map((c) => pic([c])), answer, estSeconds: 70, timeLimit: 240,
      explain: { steps: ['For each cell in the last row, look up its 3-cell neighbourhood (left, self, right).', 'Find where that same neighbourhood occurred earlier, and copy the result it produced below it.', 'Every neighbourhood needed has appeared in earlier rows, so the next row is fully determined.'], principle: 'Prediction from an inferred rule: extract a local regularity from examples and apply it systematically to new cases.' },
    };
  });
}

/* ───────────── Scientific reasoning: control of variables ───────────── */
export function genControlVariables(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const scen = r.pick([
      { what: 'how quickly a plant grows', vars: [['light', ['shade', 'sun']], ['water', ['little', 'lots']], ['soil', ['sand', 'compost']], ['pot', ['small', 'large']]] },
      { what: 'how far a ball rolls', vars: [['ramp', ['low', 'steep']], ['ball', ['rubber', 'steel']], ['surface', ['carpet', 'wood']], ['start', ['pushed', 'released']]] },
      { what: 'how fast sugar dissolves', vars: [['water', ['cold', 'hot']], ['sugar', ['cubes', 'granules']], ['stirring', ['none', 'stirred']], ['cup', ['glass', 'metal']]] },
      { what: 'how long a battery lasts', vars: [['brand', ['A', 'B']], ['temperature', ['cold', 'warm']], ['device', ['torch', 'radio']], ['age', ['new', 'old']]] },
      { what: 'the pitch of a string', vars: [['length', ['short', 'long']], ['tension', ['loose', 'tight']], ['material', ['nylon', 'steel']], ['thickness', ['thin', 'thick']]] },
    ]);
    const nv = level < 15 ? 3 : 4;
    const vars = scen.vars.slice(0, nv) as [string, string[]][];
    const focus = r.int(0, nv - 1);
    const setup = () => vars.map(() => r.int(0, 1));
    const base = setup();
    const correct = [base, base.map((v, i) => (i === focus ? 1 - v : v))];
    const pairs: number[][][] = [];
    // confounded: change focus and another variable
    for (let i = 0; i < nv; i++) if (i !== focus) pairs.push([base, base.map((v, j) => (j === focus || j === i ? 1 - v : v))]);
    // wrong variable changed
    for (let i = 0; i < nv; i++) if (i !== focus) pairs.push([base, base.map((v, j) => (j === i ? 1 - v : v))]);
    pairs.push([base, base]);
    const desc = (s: number[]) => vars.map(([n, vals], i) => `${vals[s[i]]} ${n}`).join(', ');
    const fmt = (p: number[][]) => `<div class="exp"><span>Trial 1: ${desc(p[0])}</span><span>Trial 2: ${desc(p[1])}</span></div>`;
    const { choices, answer } = choiceSet(r, correct, r.shuffle(pairs), 4, (p) => p.map((x) => x.join('')).join('|'));
    return {
      kind: 'choice', key: 'cv:' + scen.what + focus + base.join(''), family: 'cov-' + nv, level,
      prompt: `You want to test whether <b>${vars[focus][0]}</b> affects ${scen.what}. Which pair of trials is a fair test?`,
      choices: choices.map(fmt), answer, estSeconds: 35,
      explain: { steps: [`A fair test changes only the variable of interest (${vars[focus][0]}) and keeps everything else the same.`, 'If two things change at once, any difference cannot be attributed to either one (confounding).'], principle: 'The control-of-variables strategy is a foundational, teachable scientific-reasoning skill.' },
    };
  });
}

/* ───────────── Evidence-based inference: covariation (2×2 tables) ───────────── */
export function genCovariation(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const ctx = r.pick([
      ['took the supplement', 'recovered within a week'], ['used the new fertiliser', 'had a high yield'], ['attended the workshop', 'passed the exam'],
      ['received the reminder email', 'paid on time'], ['wore the brace', 'reported less pain'], ['used the app', 'improved their score'],
    ]);
    const scale = level < 20 ? 10 : r.pick([10, 7, 13]);
    const a = r.int(2, 12) * scale / 2 | 0, b = r.int(2, 12) * scale / 2 | 0, c = r.int(2, 12) * scale / 2 | 0, d = r.int(2, 12) * scale / 2 | 0;
    const p1 = a / (a + b), p2 = c / (c + d);
    assert(Math.abs(p1 - p2) > 0.08 || Math.abs(p1 - p2) < 0.005, 'too close');
    const rel = Math.abs(p1 - p2) < 0.005 ? 2 : p1 > p2 ? 0 : 1;
    // tempting: large a cell but no association
    return {
      kind: 'choice', key: 'co:' + [a, b, c, d].join() + ctx[0], family: 'covariation', level,
      prompt: `Based only on these data, how is “${ctx[0]}” related to “${ctx[1]}”?`,
      stimulus: `<table class="ct"><tr><th></th><th>${cap(ctx[1])}</th><th>Did not</th></tr><tr><th>${cap(ctx[0])}</th><td>${a}</td><td>${b}</td></tr><tr><th>Did not</th><td>${c}</td><td>${d}</td></tr></table>`,
      choices: [`Positively — those who ${ctx[0]} more often ${ctx[1]}`, `Negatively — those who ${ctx[0]} less often ${ctx[1]}`, 'No association in these data'], answer: rel, estSeconds: 45,
      explain: { steps: ['Compare rates, not raw counts: what fraction in each row had the outcome?', `With: ${a}/${a + b} = ${(p1 * 100).toFixed(0)}%. Without: ${c}/${c + d} = ${(p2 * 100).toFixed(0)}%.`, rel === 2 ? 'The rates are equal — no association.' : `The rate is ${rel === 0 ? 'higher' : 'lower'} with it.`, 'Even a real association would not by itself show causation.'], principle: 'People over-weight the “both present” cell. Proper covariation assessment compares conditional proportions across all four cells.' },
    };
  });
}

/* ───────────── Abduction: best explanation (diagnosis) ───────────── */
export function genDiagnosis(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const sys = r.pick([
      { what: 'A home network', causes: ['the router has failed', 'the modem has failed', 'the laptop’s Wi-Fi card is faulty', 'the DNS server is down', 'a cable is unplugged', 'the ISP has an outage'], obs: ['the laptop cannot load websites', 'the phone cannot load websites', 'the router lights are off', 'the modem lights are off', 'the laptop sees no Wi-Fi networks', 'websites load by IP address but not by name', 'the TV streaming box is offline', 'the neighbours also have no internet'] },
      { what: 'A car', causes: ['the battery is flat', 'the starter motor failed', 'the fuel tank is empty', 'a fuse has blown', 'the alternator failed', 'the spark plugs are worn'], obs: ['the engine does not crank', 'the dashboard lights are dim', 'the radio does not work', 'the engine cranks but will not start', 'the fuel gauge shows empty', 'the headlights work normally', 'the battery warning light came on while driving', 'the engine misfires when it does run'] },
      { what: 'A garden', causes: ['the plants have too little water', 'the soil lacks nitrogen', 'aphids are present', 'there was a frost', 'the plants get too little sun', 'a fungal infection'], obs: ['leaves are wilting', 'older leaves are turning yellow', 'leaves are sticky', 'leaf tips are blackened', 'stems are long and spindly', 'white powder on leaves', 'the soil is dry', 'growth is stunted'] },
    ]);
    const nC = level < 20 ? 4 : 5;
    const causes = r.sample(range(sys.causes.length), nC);
    // random cause→observation profiles (each cause predicts 2–3 observations)
    const prof = new Map<number, Set<number>>();
    causes.forEach((c) => prof.set(c, new Set(r.sample(range(sys.obs.length), r.int(2, 3)))));
    const truth = r.pick(causes);
    const observed = [...prof.get(truth)!];
    const explainsAll = causes.filter((c) => observed.every((o) => prof.get(c)!.has(o)));
    assert(explainsAll.length === 1, 'ambiguous');
    // each distractor must explain at least one observation (plausible)
    assert(causes.filter((c) => c !== truth).every((c) => observed.some((o) => prof.get(c)!.has(o))) || level < 10, 'implausible distractors');
    const table = `<table class="ct small"><tr><th>If…</th><th>…you would expect</th></tr>${causes.map((c) => `<tr><td>${cap(sys.causes[c])}</td><td>${[...prof.get(c)!].map((o) => sys.obs[o]).join('; ')}</td></tr>`).join('')}</table>`;
    return {
      kind: 'choice', key: 'dx:' + sys.what + causes.join() + truth, family: 'abduction', level,
      prompt: `${sys.what} has a problem. You observe: <b>${observed.map((o) => sys.obs[o]).join('; ')}</b>. Which single cause best explains all the observations?`,
      stimulus: table, choices: causes.map((c) => cap(sys.causes[c])), answer: causes.indexOf(truth), estSeconds: 45,
      explain: { steps: ['Check each candidate cause against every observation, not just the most salient one.', `Only “${sys.causes[truth]}” predicts all of: ${observed.map((o) => sys.obs[o]).join('; ')}.`], principle: 'Inference to the best explanation: prefer the hypothesis that accounts for all the evidence with the fewest extra assumptions.' },
    };
  });
}

/* ───────────── Competing hypotheses: choosing a discriminating test ───────────── */
export function genDiscriminatingTest(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const nH = level < 25 ? 2 : 3, nT = 4;
    const H = ['H1', 'H2', 'H3'].slice(0, nH);
    // predictions[t][h] ∈ {+, −}
    const pred = range(nT).map(() => H.map(() => (r.bool() ? 1 : 0)));
    const splits = pred.map((p) => new Set(p).size);
    const best = nH === 2 ? range(nT).filter((t) => splits[t] === 2) : range(nT).filter((t) => new Set(pred[t]).size === 2 && pred[t].filter((x) => x).length !== 0);
    // for 3 hypotheses ask for the test that rules out the most hypotheses whichever way it comes out — all binary splits are equal; so instead ask which test can distinguish H1 from H2
    const target = range(nT).filter((t) => pred[t][0] !== pred[t][1]);
    assert(target.length === 1, 'unique');
    void best;
    const scen = r.pick([
      ['Your houseplant is wilting', ['it is under-watered', 'it has root rot from over-watering', 'it is too cold']],
      ['Sales dropped last month', ['a competitor cut prices', 'the website was slow', 'it was a seasonal dip']],
      ['A student’s grades fell', ['they are sleeping too little', 'the course got harder', 'they changed study methods']],
    ] as [string, string[]][]);
    const testsTxt = ['Test A', 'Test B', 'Test C', 'Test D'];
    const rows = pred.map((p, t) => `<tr><td>${testsTxt[t]}</td>${p.map((x) => `<td>${x ? 'positive' : 'negative'}</td>`).join('')}</tr>`).join('');
    return {
      kind: 'choice', key: 'dt:' + pred.flat().join('') + scen[0], family: 'discriminate-' + nH, level,
      prompt: `${scen[0]}. Two leading explanations are H1 (${scen[1][0]}) and H2 (${scen[1][1]}). The table shows the result each hypothesis predicts for each test. Which test can tell H1 and H2 apart?`,
      stimulus: `<table class="ct"><tr><th></th>${H.map((h, i) => `<th>${h}${i < 3 ? ': ' + scen[1][i] : ''}</th>`).join('')}</tr>${rows}</table>`,
      choices: testsTxt, answer: target[0], estSeconds: 35,
      explain: { steps: ['A test is diagnostic only if the hypotheses predict different results for it.', `Only ${testsTxt[target[0]]} has different predictions under H1 and H2.`, 'Tests where both predict the same outcome cannot change their relative plausibility, however the test turns out.'], principle: 'Seek diagnostic evidence: the value of a test lies in how differently the competing hypotheses predict its outcome (the likelihood ratio).' },
    };
  });
}

/* ───────────── Correlation vs causation ───────────── */
const CORR = [
  { claim: 'Cities with more ice-cream sales have more drowning incidents, so ice cream causes drowning.', ans: 0, why: 'Hot weather increases both ice-cream sales and swimming (a confounding third variable).' },
  { claim: 'Students who own more books get better grades, so buying books raises grades.', ans: 0, why: 'Family income and parental education may drive both book ownership and grades.' },
  { claim: 'People who carry lighters are more likely to develop lung disease, so lighters cause lung disease.', ans: 0, why: 'Smoking causes both carrying a lighter and lung disease.' },
  { claim: 'Towns with more police officers have more crime, so police cause crime.', ans: 1, why: 'Plausibly reversed: towns with more crime hire more police.' },
  { claim: 'People who exercise more report being happier, so exercise makes people happy.', ans: 1, why: 'Happier, more energetic people may be more likely to exercise (reverse causation), so the direction is unclear.' },
  { claim: 'Children who watch more TV are more aggressive, so TV causes aggression.', ans: 1, why: 'More aggressive children may prefer more TV; the causal direction could run either way.' },
  { claim: 'A survey of a magazine’s readers found most prefer its style, so most people prefer that style.', ans: 2, why: 'Readers of a magazine are a self-selected sample, not representative of everyone.' },
  { claim: 'Successful founders often dropped out of college, so dropping out helps you succeed.', ans: 2, why: 'Survivorship bias: we only hear about the dropouts who succeeded, not the many who did not.' },
  { claim: 'Hospitals with the best surgeons have higher death rates, so the best surgeons are dangerous.', ans: 0, why: 'The best surgeons are sent the most severe cases (case severity confounds the comparison).' },
  { claim: 'In one town, a new road sign was installed and accidents fell the next month, so the sign worked.', ans: 3, why: 'A single month’s change may be random fluctuation or regression to the mean after an unusually bad period.' },
  { claim: 'A patient took a remedy at the peak of a cold and felt better two days later, so the remedy works.', ans: 3, why: 'Colds improve on their own (natural course / regression to the mean); there is no comparison group.' },
  { claim: 'Countries that eat more chocolate win more Nobel prizes, so chocolate makes people smarter.', ans: 0, why: 'National wealth is a plausible common cause of both chocolate consumption and research output.' },
  { claim: 'Employees who use the company gym take fewer sick days, so the gym prevents illness.', ans: 2, why: 'Healthier employees are more likely to choose to use the gym (self-selection).' },
  { claim: 'Areas with more storks have more births, so storks deliver babies.', ans: 0, why: 'Rural areas have both more storks and higher birth rates (confounding by region).' },
  { claim: 'After a school banned phones, test scores rose that year, so the ban raised scores.', ans: 3, why: 'Without a comparison school or multi-year data, the rise could be chance or due to other changes that year.' },
  { claim: 'Students who eat breakfast get better grades, so breakfast improves academic performance.', ans: 0, why: 'Household stability and routines may lead both to eating breakfast and to better grades.' },
  { claim: 'Patients who received more medical tests had worse outcomes, so testing harms patients.', ans: 1, why: 'Sicker patients receive more tests; illness severity drives testing, not the reverse.' },
  { claim: 'An online poll on a fitness website found that 80% of respondents exercise daily, so most people exercise daily.', ans: 2, why: 'People who visit a fitness site and choose to answer are not representative.' },
  { claim: 'After a new coach arrived, a team that had a terrible season had a much better one, so the coach transformed the team.', ans: 3, why: 'After an unusually bad season, performance tends to move back toward average regardless of the coach (regression to the mean).' },
  { claim: 'Neighbourhoods with more coffee shops have higher house prices, so coffee shops raise house prices.', ans: 1, why: 'Affluent neighbourhoods attract coffee shops, so prices may cause the shops rather than the reverse.' },
  { claim: 'Famous old violins sound better than modern ones, so violin-making was better in the past.', ans: 2, why: 'Survivorship: inferior old instruments were discarded long ago, so the survivors are a highly selected sample.' },
  { claim: 'A town tried a new reading scheme in one school, and that school’s scores rose slightly the next year, so the scheme works.', ans: 3, why: 'A small change in one school in one year is easily explained by chance variation.' },
  { claim: 'People who own pets live longer, so getting a pet extends your life.', ans: 0, why: 'Healthier, wealthier or more active people may be more able to keep pets.' },
  { claim: 'People who sleep with the light on are more likely to be short-sighted, so light causes myopia.', ans: 0, why: 'Short-sighted parents (genetics) may be more likely both to leave lights on and to have short-sighted children.' },
];
export function genCorrelationCausation(rng: RNG, level: number): ChoiceItem {
  const c = rng.pick(CORR);
  const choices = ['A third factor (confounder) could cause both', 'The causation could run in the reverse direction', 'The sample is selected in a biased way', 'The change could be chance or regression to the mean'];
  return {
    kind: 'choice', key: 'cc:' + c.claim, family: 'corrcause-' + c.ans, level, prompt: 'What is the most important flaw in this causal conclusion?',
    stimulus: `<blockquote>${c.claim}</blockquote>`, choices, answer: c.ans, estSeconds: 30,
    explain: { steps: [c.why, 'To establish causation you would want a randomised comparison, or at least to measure and adjust for the alternative explanation.'], principle: 'Correlation can arise from confounding, reverse causation, selection effects or chance. Name the specific alternative, then ask what evidence would rule it out.' },
  };
}

export { cap };
