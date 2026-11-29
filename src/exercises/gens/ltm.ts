import type { RNG } from '../../core/rng';
import type { ChoiceItem, CustomItem, OpenItem } from '../../core/types';
import { range, choiceSet, retry, assert } from '../../core/util';

const NOUNS = ['anchor', 'violin', 'lantern', 'cactus', 'compass', 'helmet', 'feather', 'kettle', 'saddle', 'tulip', 'glacier', 'pyramid', 'trumpet', 'pillow', 'rocket', 'walnut', 'mirror', 'ladder', 'candle', 'basket', 'dragon', 'harbour', 'meadow', 'zipper', 'oyster', 'pencil', 'scarf', 'teapot', 'umbrella', 'volcano', 'whistle', 'barrel', 'cobweb', 'diamond', 'engine', 'falcon', 'goblet', 'hammock', 'igloo', 'jigsaw', 'kayak', 'lemon', 'magnet', 'needle', 'orchid', 'parrot', 'quiver', 'ribbon', 'statue', 'tractor'];
const ABSTRACT = ['justice', 'patience', 'theory', 'freedom', 'duty', 'logic', 'mercy', 'reason', 'virtue', 'idea', 'truth', 'chance', 'order', 'merit', 'notion'];

export function genPairedAssoc(rng: RNG, level: number): CustomItem {
  const n = Math.min(14, 4 + Math.floor(level / 6));
  const abstract = level > 40;
  const cues = rng.sample(abstract ? [...NOUNS.slice(0, 25), ...ABSTRACT] : NOUNS, n);
  const targets = rng.sample(NOUNS.filter((x) => !cues.includes(x)), n);
  return { kind: 'custom', view: 'pairs', key: 'pa:' + cues.join() + targets.join(), family: 'pairs-' + n, level, prompt: `Learn ${n} word pairs. You will be given the first word and must recall the second.`, data: { cues, targets, studyMs: Math.max(1800, 3500 - level * 15), delaySeconds: level > 20 ? 15 : 0 }, estSeconds: n * 6 + 15,
    explain: { steps: ['Create a vivid interactive image linking each pair (e.g. a violin playing inside a kettle).', 'Elaborative, bizarre or emotional images are recalled far better than rote repetition.'], principle: 'Paired-associate learning improves with elaborative encoding and retrieval practice — strategies that transfer to real study.' } };
}

export function genWordList(rng: RNG, level: number): CustomItem {
  const n = Math.min(24, 6 + Math.floor(level / 4));
  const words = rng.sample(NOUNS, n);
  const lures = rng.sample(NOUNS.filter((w) => !words.includes(w)), Math.min(NOUNS.length - n, n));
  return { kind: 'custom', view: 'wordlist', key: 'wl:' + words.join(), family: 'wordlist-' + n, level, prompt: `Memorise ${n} words, then pick them out from a larger set.`, data: { words, lures: lures.slice(0, Math.max(6, Math.floor(n * 0.8))), studyMs: Math.max(900, 2000 - level * 8), distract: level > 25 ? 20 : 0 }, estSeconds: n * 3 + 20,
    explain: { steps: ['Group the words into categories or link them into a story as you study.'], principle: 'Organisation at encoding (clustering, stories) improves free recall and recognition.' } };
}

export function genDelayedRecall(rng: RNG, level: number): CustomItem {
  const n = Math.min(16, 5 + Math.floor(level / 6));
  const words = rng.sample(NOUNS, n);
  const lures = rng.sample(NOUNS.filter((w) => !words.includes(w)), n);
  return { kind: 'custom', view: 'wordlist', key: 'dr:' + words.join(), family: 'delayed-' + n, level, prompt: `Study ${n} words. After a short arithmetic task you will need to recognise them.`, data: { words, lures, studyMs: 1800, distract: 45 + Math.min(60, level) }, estSeconds: n * 2 + 60,
    explain: { steps: ['A filled delay prevents rehearsal: only well-encoded words survive.'], principle: 'Delayed recall measures consolidation; spaced retrieval is the best-supported way to make memories durable.' } };
}

export function genMemoryPalace(rng: RNG, level: number): CustomItem {
  const n = Math.min(12, 5 + Math.floor(level / 10));
  const loci = ['front door', 'doormat', 'coat hook', 'hallway mirror', 'kitchen sink', 'fridge', 'dining table', 'sofa', 'bookshelf', 'staircase', 'bathtub', 'bed', 'wardrobe', 'window'];
  const items = rng.sample(NOUNS, n);
  return { kind: 'custom', view: 'palace', key: 'mp:' + items.join(), family: 'palace-' + n, level, prompt: `Method of loci: place ${n} items along a familiar route through a house, then recall them in order.`, data: { loci: loci.slice(0, n), items, studyMs: Math.max(3000, 6000 - level * 30) }, estSeconds: n * 8 + 20,
    explain: { steps: ['At each location, imagine the item interacting with it in an exaggerated way.', 'To recall, walk the route mentally and “see” what is at each place.'], principle: 'The method of loci uses well-learned spatial memory as a scaffold; meta-analytic evidence shows large gains for ordered lists.' } };
}

export function genPegMethod(rng: RNG, level: number): CustomItem {
  const pegs = ['bun', 'shoe', 'tree', 'door', 'hive', 'sticks', 'heaven', 'gate', 'vine', 'hen'];
  const n = Math.min(10, 5 + Math.floor(level / 12));
  const items = rng.sample(NOUNS, n);
  return { kind: 'custom', view: 'palace', key: 'peg:' + items.join(), family: 'peg-' + n, level, prompt: `Peg method: link each item to its rhyming number peg (1-bun, 2-shoe, 3-tree…), then recall by number.`, data: { loci: pegs.slice(0, n).map((p, i) => `${i + 1} — ${p}`), items, studyMs: Math.max(3000, 6000 - level * 30), peg: true }, estSeconds: n * 8 + 20,
    explain: { steps: ['Picture each item combined with its peg image: item 1 squashed in a bun, item 2 stuffed in a shoe…'], principle: 'Peg systems give each position a fixed, memorable hook, allowing ordered and random-access recall.' } };
}

export function genChunking(rng: RNG, level: number): CustomItem {
  const len = Math.min(24, 8 + Math.floor(level / 4));
  const digits = range(len).map(() => String(rng.int(0, 9)));
  const chunk = level < 30 ? 3 : 4;
  return { kind: 'custom', view: 'span', key: 'ck:' + digits.join(''), family: 'chunk-' + len, level, prompt: `Memorise ${len} digits shown in chunks of ${chunk}, then type them back.`, data: { seq: digits, answer: digits, pool: range(10).map(String), ms: 900, chunk, mode: 'chunk' }, estSeconds: len * 1.4 + 10,
    explain: { steps: ['Recode each chunk into something meaningful — a year, a time, an age or a pattern (e.g. 1969 → Moon landing).'], principle: 'Chunking expands effective memory capacity by grouping items into meaningful units — the basis of expert memory.' } };
}

/** Procedural faces for name–face association. */
function faceSvg(seed: number[]) {
  const [skin, hair, hs, eyes, mouth, glasses, brow] = seed;
  const skins = ['#f2d3b3', '#e0b48f', '#c68c62', '#8d5a3b', '#5c3a24'], hairs = ['#2b2018', '#6b4a2b', '#b08a4a', '#d8c08a', '#8a8a8a', '#a33b20'];
  const hairPath = [
    'M28 42 Q50 10 72 42 Q72 26 50 22 Q28 26 28 42Z', 'M26 50 Q24 18 50 16 Q76 18 74 50 L70 40 Q50 28 30 40Z', 'M30 38 Q50 18 70 38 L70 30 Q50 14 30 30Z', 'M24 60 Q22 16 50 16 Q78 16 76 60 L70 44 Q50 30 30 44Z', '',
  ][hs % 5];
  const eyeY = 50, m = ['M42 70 Q50 76 58 70', 'M42 72 L58 72', 'M42 72 Q50 66 58 72', 'M40 70 Q50 80 60 70'][mouth % 4];
  return `<svg class="fig face" viewBox="0 0 100 100" aria-hidden="true"><ellipse cx="50" cy="54" rx="24" ry="29" fill="${skins[skin % 5]}"/>${hairPath ? `<path d="${hairPath}" fill="${hairs[hair % 6]}"/>` : ''}<ellipse cx="41" cy="${eyeY}" rx="${2.5 + (eyes % 2)}" ry="3" fill="#222"/><ellipse cx="59" cy="${eyeY}" rx="${2.5 + (eyes % 2)}" ry="3" fill="#222"/><path d="M36 ${43 - (brow % 3)} L46 ${43 - ((brow + 1) % 3)}M54 ${43 - ((brow + 1) % 3)} L64 ${43 - (brow % 3)}" stroke="${hairs[hair % 6]}" stroke-width="2"/>${glasses % 3 === 0 ? '<g fill="none" stroke="#333" stroke-width="1.6"><circle cx="41" cy="50" r="7"/><circle cx="59" cy="50" r="7"/><path d="M48 50h4"/></g>' : ''}<path d="M50 54 L48 63 L52 63" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="1.4"/><path d="${m}" fill="none" stroke="#7a3b3b" stroke-width="2" stroke-linecap="round"/></svg>`;
}
export function genNameFace(rng: RNG, level: number): CustomItem {
  const n = Math.min(10, 3 + Math.floor(level / 10));
  const first = ['Hana', 'Oscar', 'Leona', 'Ivan', 'Zara', 'Felix', 'Nadia', 'Bruno', 'Clara', 'Diego', 'Ingrid', 'Malik', 'Rosa', 'Theo', 'Yara', 'Emil'];
  const jobs = ['baker', 'pilot', 'surgeon', 'teacher', 'architect', 'florist', 'judge', 'chemist', 'sailor', 'violinist'];
  const names = rng.sample(first, n);
  const faces = range(n).map(() => range(7).map(() => rng.int(0, 11)));
  const useJobs = level > 30;
  const js = useJobs ? rng.sample(jobs, n) : [];
  return { kind: 'custom', view: 'faces', key: 'nf:' + names.join() + JSON.stringify(faces), family: 'faces-' + n, level, prompt: `Learn ${n} people’s names${useJobs ? ' and jobs' : ''}, then match them.`, data: { names, jobs: js, faces: faces.map(faceSvg), studyMs: Math.max(2500, 5000 - level * 25) }, estSeconds: n * 9 + 10,
    explain: { steps: ['Pick a distinctive facial feature and link it to the name (e.g. Rosa — rosy cheeks).'], principle: 'Name–face associations are notoriously hard because names are arbitrary; meaningful links make them memorable.' } };
}

export function genVisualRecall(rng: RNG, level: number): CustomItem {
  const size = level < 25 ? 4 : 5;
  const k = Math.min(size * size - 3, 4 + Math.floor(level / 5));
  const cells = rng.sample(range(size * size), k);
  return { kind: 'custom', view: 'gridrecall', key: 'vr:' + cells.join(), family: 'visrecall-' + k, level, prompt: 'Memorise the pattern; after a short delay, reproduce it.', data: { size, cells, ms: 1500 + k * 150, delayMs: 3000 + Math.min(7000, level * 60) }, estSeconds: k * 1.5 + 12,
    explain: { steps: ['See the pattern as shapes (an L, a diagonal) rather than isolated squares.'], principle: 'Visual memory benefits from structuring a pattern into meaningful parts.' } };
}

const CONNECT: [string[], string, string[]][] = [
  [['photosynthesis', 'solar panel', 'chlorophyll'], 'converting light into usable energy', ['water storage', 'carbon release', 'heat insulation']],
  [['vaccine', 'fire drill', 'flight simulator'], 'safe rehearsal that prepares a response to a real threat', ['permanent cure', 'random chance', 'entertainment']],
  [['thermostat', 'predator–prey cycle', 'blood-sugar regulation'], 'negative feedback that keeps a system near a set point', ['exponential growth', 'one-off events', 'decorative design']],
  [['compound interest', 'viral spread', 'nuclear chain reaction'], 'exponential growth through repeated multiplication', ['linear decline', 'random noise', 'fixed limits']],
  [['dam', 'capacitor', 'savings account'], 'storing something to release later', ['instant consumption', 'measurement', 'destruction']],
  [['natural selection', 'market competition', 'trial and error'], 'variation filtered by selection over time', ['central planning', 'pure luck with no filtering', 'fixed design']],
  [['map', 'model aircraft', 'equation of motion'], 'simplified representations that keep only relevant structure', ['exact copies', 'decorations', 'random sketches']],
  [['immune memory', 'muscle memory', 'a trained habit'], 'past experience making future responses faster', ['forgetting', 'genetic mutation', 'pure reflex with no learning']],
  [['bottleneck', 'slowest worker on an assembly line', 'narrowest pipe'], 'the limiting element that determines overall throughput', ['the fastest element', 'the cheapest component', 'redundant parts']],
  [['peer review', 'double-entry bookkeeping', 'a second medical opinion'], 'independent checking to catch errors', ['speeding up decisions', 'reducing costs', 'hiding mistakes']],
  [['antibiotic resistance', 'pesticide-resistant insects', 'weeds surviving herbicides'], 'selection pressure favouring resistant variants', ['random decay', 'deliberate design', 'seasonal cycles']],
  [['traffic jam waves', 'bank runs', 'stampedes'], 'individual reactions amplifying into a collective pattern', ['central planning', 'random noise with no interaction', 'fixed rules imposed from outside']],
  [['insurance', 'diversified investment', 'backup generators'], 'reducing the impact of uncertain bad outcomes by spreading or hedging risk', ['maximising average return', 'eliminating all uncertainty', 'increasing variance']],
  [['a recipe', 'a computer program', 'a knitting pattern'], 'a precise sequence of steps that transforms inputs into an output', ['a random collection of ideas', 'a physical object', 'a measurement']],
  [['the placebo effect', 'self-fulfilling prophecies', 'stock-market bubbles'], 'beliefs changing the outcomes they are about', ['purely physical causes', 'random coincidence', 'fixed laws unaffected by belief']],
  [['a keystone species', 'a central bank', 'a router in a network'], 'a single node whose removal disproportionately disrupts the whole system', ['the largest component', 'an unimportant part', 'a redundant backup']],
];
export function genConnections(rng: RNG, level: number): ChoiceItem {
  const [items, ans, ds] = rng.pick(CONNECT);
  const { choices, answer } = choiceSet(rng, ans, ds, 4);
  return { kind: 'choice', key: 'cn:' + items.join(), family: 'connections', level, prompt: 'What deep principle connects these?', stimulus: `<div class="chips">${items.map((i) => `<span>${i}</span>`).join('')}</div>`, choices, answer, estSeconds: 25,
    explain: { steps: [`All three share: ${ans}.`], principle: 'Recognising shared deep structure across domains is a hallmark of expertise and a key route to transfer of learning.' } };
}

export function genSelfExplain(rng: RNG, level: number): OpenItem {
  const prompts = [
    'Why does multiplying two negative numbers give a positive number? Explain in your own words.',
    'Explain why a heavier object and a lighter one fall at the same rate in a vacuum.',
    'Why does random assignment allow causal conclusions in experiments?',
    'Explain why the median can be a better summary than the mean for incomes.',
    'Explain why a diagonal of a square is longer than its side, using the Pythagorean theorem.',
    'Why do we see the Moon’s phases? Explain the geometry.',
    'Explain why “affirming the consequent” is invalid, with an everyday example.',
    'Why does spacing out study sessions help long-term memory more than cramming?',
    'Explain why the sum of the angles of any triangle is 180°.',
    'Why does ice float, and why does that matter for life in lakes?',
  ];
  const p = rng.pick(prompts);
  return { kind: 'open', key: 'se:' + p, family: 'selfexplain', level, prompt: p, rubric: ['States the key principle correctly', 'Explains each step of the reasoning', 'Uses a concrete example or diagram in words', 'Connects to something you already know', 'Identifies what would make the explanation wrong'], minResponses: 1, seconds: 180, estSeconds: 180,
    explain: { steps: ['After writing, check a trusted source and compare.'], principle: 'Self-explanation prompts — explaining why each step holds — reliably improve understanding and problem solving.' } };
}

export { retry, assert };
