import type { RNG } from '../../core/rng';
import type { CustomItem, OpenItem, TextItem } from '../../core/types';
import { assert, retry, range } from '../../core/util';
import { RAT } from '../../content/vocab';

const open = (id: string, level: number, prompt: string, rubric: string[], seconds = 180, min = 5, sample: string[] = []): OpenItem => ({
  kind: 'open', key: id + ':' + prompt, family: id, level, prompt, rubric, seconds, minResponses: min, sample, estSeconds: seconds,
  explain: { steps: ['Review your list: which ideas are most original? Which categories did you not use?'], principle: 'Creativity tasks are self-assessed here and never affect your reasoning scores. Evidence suggests creative-thinking training can improve divergent-thinking test performance; broader effects are less certain.' },
});
const OBJECTS = ['a brick', 'a paperclip', 'a newspaper', 'a shoe', 'a bucket', 'a spoon', 'a rubber band', 'a tyre', 'an umbrella', 'a coat hanger', 'a candle', 'a towel'];
export const genAltUses = (rng: RNG, level: number) => open('altuses', level, `List as many unusual uses as you can for <b>${rng.pick(OBJECTS)}</b>.`, ['Fluency: number of distinct ideas', 'Flexibility: number of different categories of use', 'Originality: ideas few people would think of', 'Elaboration: ideas developed with useful detail'], 120 + Math.min(120, level * 2), 8, ['Doorstop', 'Garden edging', 'Pestle for grinding spices']);
const CONSEQ = ['humans no longer needed to sleep', 'everyone could read each other’s thoughts', 'gravity became half as strong', 'all money disappeared overnight', 'people lived to 200 years', 'it never got dark', 'animals could talk', 'every lie made your nose glow'];
export const genConsequences = (rng: RNG, level: number) => open('consequences', level, `What would happen if <b>${rng.pick(CONSEQ)}</b>? List as many consequences as you can — obvious and remote.`, ['Number of consequences', 'Range across domains (social, economic, biological, personal…)', 'Remote, non-obvious consequences', 'Chains of consequences (A leads to B leads to C)'], 180, 6);
const PAIRS = [['bicycle', 'library'], ['umbrella', 'telephone'], ['tree', 'calculator'], ['bridge', 'song'], ['mirror', 'garden'], ['clock', 'kitchen'], ['backpack', 'lamp'], ['window', 'bank']];
export const genConceptCombo = (rng: RNG, level: number) => { const [a, b] = rng.pick(PAIRS); return open('combo', level, `Combine <b>${a}</b> and <b>${b}</b> into a new product, service or idea. Describe 3 different combinations.`, ['Each idea genuinely integrates both concepts', 'Ideas are useful or meaningful', 'Ideas differ from each other', 'At least one idea is surprising'], 180, 3); };
const OBS = ['Sales of umbrellas rose sharply in a city where it did not rain more than usual.', 'A student who usually fails maths suddenly scored top marks.', 'Birds in one park have started singing at night.', 'A restaurant’s busiest day has shifted from Friday to Tuesday.', 'A plant grows better in the corner of the room furthest from the window.', 'More people are visiting a museum since its entry price was raised.'];
export const genAltExplain = (rng: RNG, level: number) => open('altexplain', level, `Generate as many different explanations as you can: <b>${rng.pick(OBS)}</b>`, ['Number of distinct explanations', 'Explanations from different domains', 'Each explanation is testable', 'You identify how you would tell them apart'], 180, 5);
const REFRAME = ['How can we get people to exercise more?', 'How can a small shop compete with online retailers?', 'How can we reduce food waste at home?', 'How can students remember more of what they study?', 'How can a city reduce traffic jams?', 'How can meetings be less of a waste of time?'];
export const genReframe = (rng: RNG, level: number) => open('reframe', level, `Restate this problem in at least 5 different ways (change the goal, the stakeholder, the scale, or invert it): <b>${rng.pick(REFRAME)}</b>`, ['Variety of reframings', 'At least one inversion (“how could we make it worse?”)', 'At least one change of perspective/stakeholder', 'A reframing that suggests a new solution'], 180, 5);
const LATERAL: [string, string][] = [
  ['A man pushes his car to a hotel and tells the owner he is bankrupt. Why?', 'He is playing a board game about property.'],
  ['A woman shoots her husband, holds him under water for five minutes and hangs him. Later they go out to dinner. How?', 'She photographed him: shooting a photo, developing it in water, hanging it to dry.'],
  ['How can you drop an egg onto a concrete floor without cracking the floor?', 'Concrete floors are hard to crack; dropping an egg will not crack the floor.'],
  ['A man lives on the 20th floor. Every day he takes the lift down to the ground floor. Coming home, he rides to the 10th floor and walks the rest — except on rainy days. Why?', 'He is short and can only reach the button for floor 10 — on rainy days he uses his umbrella to press 20.'],
  ['What can you hold in your right hand but never in your left hand?', 'Your left hand (or left elbow).'],
  ['Two mothers and two daughters share three apples equally, each getting one whole apple. How?', 'There are three people: grandmother, mother and daughter.'],
  ['A man walks into a bar and asks for a glass of water. The bartender points a gun at him. The man says “Thank you” and leaves. Why?', 'He had hiccups; the scare cured them.'],
];
export function genLateral(rng: RNG, level: number): OpenItem {
  const [q, a] = rng.pick(LATERAL);
  return { ...open('lateral', level, q, ['Question your assumptions about the words used', 'Generate several hypotheses before settling on one', 'Your best hypothesis explains every detail'], 150, 1), sample: [a] };
}
export function genAssocChain(rng: RNG, level: number): OpenItem {
  const W = ['volcano', 'violin', 'library', 'penguin', 'satellite', 'honey', 'castle', 'desert', 'clock', 'ocean', 'pepper', 'glacier'];
  const [a, b] = rng.sample(W, 2);
  return open('chain', level, `Connect <b>${a}</b> to <b>${b}</b> through a chain of associations (each step a clear link). Then find a second, completely different chain.`, ['Each link is a genuine association', 'The two chains use different kinds of links', 'Chains are short but not trivial', 'At least one surprising link'], 150, 2);
}
export function genRAT(rng: RNG, level: number): TextItem {
  const m = /\|card=([^/|]+)/.exec(rng.seed); const [a, b, c, ans] = (m && RAT[+decodeURIComponent(m[1])]) || rng.pick(RAT);
  return { kind: 'text', key: 'rat:' + ans + a, family: 'card:' + RAT.findIndex((x) => x[3] === ans && x[0] === a), level, prompt: `Find one word that forms a common compound or phrase with each of: <b>${a}</b> · <b>${b}</b> · <b>${c}</b>`, accept: [ans], placeholder: 'One word', estSeconds: 40, timeLimit: 90,
    explain: { steps: [`Answer: ${ans} (${[a, b, c].join(', ')}).`], principle: 'Remote-associate problems tap convergent thinking: searching widely through associations, then converging on one answer that fits all cues.' } };
}

/* ───────── Make the target (multiple solutions, objectively checked) ───────── */
type Ex = { v: number; s: string };
export function allSolutions(nums: number[], target: number): Set<string> {
  const out = new Set<string>();
  const rec = (items: Ex[]) => {
    if (items.length === 1) { if (Math.abs(items[0].v - target) < 1e-9) out.add(canon(items[0].s)); return; }
    for (let i = 0; i < items.length; i++) for (let j = 0; j < items.length; j++) if (i !== j) {
      const rest = items.filter((_, k) => k !== i && k !== j); const a = items[i], b = items[j];
      const cands: Ex[] = [{ v: a.v + b.v, s: `(${a.s}+${b.s})` }, { v: a.v - b.v, s: `(${a.s}-${b.s})` }, { v: a.v * b.v, s: `(${a.s}*${b.s})` }];
      if (b.v !== 0) cands.push({ v: a.v / b.v, s: `(${a.s}/${b.s})` });
      for (const c of cands) if (i < j || c.s.includes('-') || c.s.includes('/')) rec([...rest, c]);
    }
  };
  rec(nums.map((n) => ({ v: n, s: String(n) })));
  return out;
}
/** Canonicalise an expression string: evaluate structure with commutative sorting. */
export function canon(s: string): string {
  const t = parse(s); return t ? canonTree(t) : s;
}
type Node = { op: string; a?: Node; b?: Node; v?: number };
export function parse(src: string): Node | null {
  const s = src.replace(/\s+/g, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-'); let i = 0;
  const expr = (): Node | null => { let l = term(); while (l && (s[i] === '+' || s[i] === '-')) { const op = s[i++]; const r = term(); if (!r) return null; l = { op, a: l, b: r }; } return l; };
  const term = (): Node | null => { let l = fac(); while (l && (s[i] === '*' || s[i] === '/')) { const op = s[i++]; const r = fac(); if (!r) return null; l = { op, a: l, b: r }; } return l; };
  const fac = (): Node | null => { if (s[i] === '(') { i++; const e = expr(); if (s[i] !== ')') return null; i++; return e; } const m = /^\d+/.exec(s.slice(i)); if (!m) return null; i += m[0].length; return { op: 'n', v: +m[0] }; };
  const e = expr(); return e && i === s.length ? e : null;
}
export function evalNode(n: Node): number { if (n.op === 'n') return n.v!; const a = evalNode(n.a!), b = evalNode(n.b!); return n.op === '+' ? a + b : n.op === '-' ? a - b : n.op === '*' ? a * b : a / b; }
export const leaves = (n: Node): number[] => (n.op === 'n' ? [n.v!] : [...leaves(n.a!), ...leaves(n.b!)]);
function flat(n: Node, op: string, out: Node[]) { if (n.op === op) { flat(n.a!, op, out); flat(n.b!, op, out); } else out.push(n); }
function canonTree(n: Node): string {
  if (n.op === 'n') return String(n.v);
  if (n.op === '+' || n.op === '*') { const xs: Node[] = []; flat(n, n.op, xs); return '(' + xs.map(canonTree).sort().join(n.op) + ')'; }
  return '(' + canonTree(n.a!) + n.op + canonTree(n.b!) + ')';
}
export function genMakeTarget(rng: RNG, level: number): CustomItem {
  return retry(rng, (r) => {
    const k = level < 30 ? 4 : 5;
    const nums = range(k).map(() => r.int(1, level < 15 ? 9 : 13));
    const target = level < 30 ? 24 : r.pick([24, 10, 36, 100, 12]);
    const sols = allSolutions(nums, target);
    assert(sols.size >= 2 && sols.size <= 40, 'solution count');
    return { kind: 'custom', view: 'maketarget', key: 'mt:' + nums.join() + '=' + target, family: 'maketarget', level, prompt: `Use each number exactly once with + − × ÷ and brackets to make ${target}. Find as many genuinely different solutions as you can.`, data: { nums, target, solutions: [...sols] }, estSeconds: 180, timeLimit: 300,
      explain: { steps: [`There are ${sols.size} structurally different solutions (rearrangements of addition and multiplication count once).`, `Example: ${[...sols][0]}`], principle: 'Multiple-solution problems train flexible search; looking for a second, different method deepens understanding more than repeating the first.' } };
  });
}
