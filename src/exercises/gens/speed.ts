import type { RNG } from '../../core/rng';
import type { CustomItem } from '../../core/types';
import { range } from '../../core/util';

/**
 * Timed trial blocks. The "speed" view presents trials one at a time, records RT and accuracy,
 * and scores with a guessing-corrected speed–accuracy composite (see core/adaptive.ts).
 * Device/input latency is handled in the view by subtracting a per-device simple-RT baseline.
 */
export interface Trial { s: string; a: number; c?: string }
export interface SpeedData {
  trials: Trial[]; options: string[]; keys: string[]; seconds: number; chance: number; targetRt: number;
  mode?: 'choice' | 'gonogo'; window?: number; isi?: number; layout?: 'row' | 'pad'; key?: string; countQuestion?: { text: string; answer: number };
}
const block = (id: string, level: number, prompt: string, data: SpeedData, principle: string, steps: string[]): CustomItem => ({
  kind: 'custom', view: 'speed', key: id + ':' + data.trials.slice(0, 6).map((t) => t.s + t.a).join('|'), family: id, level, prompt, data,
  estSeconds: data.seconds, explain: { steps, principle },
});
const secs = (level: number) => 40 + Math.min(20, Math.floor(level / 5));
const tRt = (base: number, level: number) => Math.max(base * 0.55, base * (1 - level / 220));

const SYMS = ['⊕', '⊗', '⊘', '△', '▽', '◇', '◈', '☆', '♢', '⊞', '⊟', '⋈', '∆', '∇', '≡', '≈', 'Ω', 'Ψ', 'Σ', 'Φ', 'λ', 'π', 'ξ', '∂'];

export function genSymbolSearch(rng: RNG, level: number): CustomItem {
  const g = Math.min(7, 3 + Math.floor(level / 15));
  const trials = range(80).map(() => {
    const t = rng.pick(SYMS); const yes = rng.bool();
    const group = rng.sample(SYMS.filter((x) => x !== t), g); if (yes) group[rng.int(0, g - 1)] = t;
    return { s: `<div class="ss"><span class="tgt">${t}</span><span class="grp">${group.join(' ')}</span></div>`, a: yes ? 0 : 1 };
  });
  return block('symbolsearch', level, 'Does the left symbol appear in the group?', { trials, options: ['Yes', 'No'], keys: ['f', 'j'], seconds: secs(level), chance: 0.5, targetRt: tRt(1700, level) }, 'Symbol search is a classic processing-speed measure. Practice improves speed on this task; transfer to broader abilities is limited.', ['Scan the group once, left to right, without re-checking.']);
}
export function genSymbolDigit(rng: RNG, level: number): CustomItem {
  const syms = rng.sample(SYMS, 9);
  const key = `<div class="sdkey">${syms.map((s, i) => `<span><b>${s}</b><i>${i + 1}</i></span>`).join('')}</div>`;
  const trials = range(100).map(() => { const i = rng.int(0, 8); return { s: `<span class="big">${syms[i]}</span>`, a: i }; });
  return block('symboldigit', level, 'Enter the digit that goes with each symbol.', { trials, options: range(9).map((i) => String(i + 1)), keys: range(9).map((i) => String(i + 1)), seconds: secs(level), chance: 1 / 9, targetRt: tRt(1500, level), layout: 'pad', key }, 'Symbol–digit coding (as in the WAIS Coding / SDMT tests) indexes processing speed and associative learning.', ['Learning the pairings (rather than looking them up each time) is what drives speed up.']);
}
export function genRapidCompare(rng: RNG, level: number): CustomItem {
  const len = Math.min(12, 4 + Math.floor(level / 8));
  const trials = range(80).map(() => {
    const pool = rng.bool() ? '0123456789' : 'BCDFGHJKLMNPQRSTVWXZ';
    const a = range(len).map(() => rng.pick(pool.split(''))).join('');
    const same = rng.bool(); let b = a;
    if (!same) { const i = rng.int(0, len - 1); const arr = a.split(''); if (rng.bool() && i < len - 1) { [arr[i], arr[i + 1]] = [arr[i + 1], arr[i]]; } else arr[i] = pool[(pool.indexOf(arr[i]) + 1 + rng.int(0, pool.length - 2)) % pool.length]; b = arr.join(''); }
    return { s: `<div class="cmp"><span>${a}</span><span>${b}</span></div>`, a: a === b ? 0 : 1 };
  });
  return block('rapidcompare', level, 'Are the two strings identical?', { trials, options: ['Same', 'Different'], keys: ['f', 'j'], seconds: secs(level), chance: 0.5, targetRt: tRt(1200 + len * 120, level) }, 'Perceptual comparison speed; useful practice for proof-reading and data checking.', ['Compare in chunks of three or four characters.']);
}
export function genVisualScan(rng: RNG, level: number): CustomItem {
  const n = Math.min(36, 12 + Math.floor(level / 3));
  const trials = range(50).map(() => {
    const tgt = rng.pick(['E', 'F']); const dis = tgt === 'E' ? 'F' : 'E';
    const yes = rng.bool(); const items = range(n).map(() => rng.pick([dis, 'T', 'L', 'H', 'P'].slice(0, 2 + Math.floor(level / 30))));
    if (yes) items[rng.int(0, n - 1)] = tgt;
    return { s: `<div class="scan"><div class="ask">Find: <b>${tgt}</b></div><div class="sgrid" style="--cols:${Math.ceil(Math.sqrt(n))}">${items.map((x) => `<span>${x}</span>`).join('')}</div></div>`, a: yes ? 0 : 1 };
  });
  return block('visualscan', level, 'Is the target letter present?', { trials, options: ['Present', 'Absent'], keys: ['f', 'j'], seconds: secs(level), chance: 0.5, targetRt: tRt(900 + n * 60, level) }, 'Serial visual scanning; set size controls difficulty.', ['Scan in a fixed order (rows) to avoid revisiting areas.']);
}
export function genTargetID(rng: RNG, level: number): CustomItem {
  const shapes = ['▲', '▼', '◀', '▶'];
  const trials = range(80).map(() => {
    const pos = rng.int(0, 3); const t = rng.pick(['◆', '●']);
    const cells = range(4).map((i) => (i === pos ? `<b>${t}</b>` : `<i>${rng.pick(shapes)}</i>`));
    return { s: `<div class="tid"><div>${t === '◆' ? 'Where is the ◆?' : 'Where is the ●?'}</div><div class="quad">${cells.map((c) => `<span>${c}</span>`).join('')}</div></div>`, a: pos };
  });
  return block('targetid', level, 'Locate the target as fast as possible.', { trials, options: ['↖', '↗', '↙', '↘'], keys: ['q', 'w', 'a', 's'], seconds: secs(level), chance: 0.25, targetRt: tRt(1100, level), layout: 'pad' }, 'Target localisation speed.', ['Keep your eyes on the centre and let the target pop out.']);
}
const LIVING = ['otter', 'fern', 'eagle', 'mushroom', 'shark', 'oak', 'beetle', 'moss', 'falcon', 'tulip', 'whale', 'lichen', 'cactus', 'lizard', 'salmon', 'ivy', 'bison', 'coral', 'ant', 'algae', 'heron', 'bamboo', 'octopus', 'yeast'];
const NONLIVING = ['granite', 'spoon', 'cloud', 'violin', 'glacier', 'brick', 'comet', 'pencil', 'river', 'magnet', 'candle', 'satellite', 'quartz', 'kettle', 'volcano', 'ladder', 'mirror', 'sand', 'anvil', 'helmet', 'sponge', 'compass', 'crystal', 'statue'];
export function genCategorize(rng: RNG, level: number): CustomItem {
  const rule = level < 30 ? 'living' : rng.pick(['living', 'size']);
  const BIG = ['whale', 'oak', 'glacier', 'volcano', 'bison', 'satellite', 'statue', 'shark', 'bamboo', 'comet', 'river', 'cloud', 'eagle', 'ladder'];
  const trials = range(80).map(() => {
    const w = rng.pick([...LIVING, ...NONLIVING]);
    return { s: `<span class="word">${w}</span>`, a: rule === 'living' ? (LIVING.includes(w) ? 0 : 1) : BIG.includes(w) ? 0 : 1 };
  });
  return block('categorize', level, rule === 'living' ? 'Is it (or was it) a living thing?' : 'Is it larger than a person?', { trials, options: rule === 'living' ? ['Living', 'Non-living'] : ['Larger', 'Smaller'], keys: ['f', 'j'], seconds: secs(level), chance: 0.5, targetRt: tRt(1000, level) }, 'Semantic categorisation speed — how quickly meaning is accessed.', ['Respond from your first impression; accuracy should stay high.']);
}
export function genPatternDisc(rng: RNG, level: number): CustomItem {
  const N = level < 20 ? 3 : level < 50 ? 4 : 5;
  const grid = (cells: number[]) => `<span class="pg" style="--n:${N}">${cells.map((v) => `<i class="${v ? 'on' : ''}"></i>`).join('')}</span>`;
  const trials = range(70).map(() => {
    const a: number[] = range(N * N).map(() => (rng.bool(0.45) ? 1 : 0)); const same = rng.bool();
    const b = a.slice(); if (!same) { const i = rng.int(0, N * N - 1); b[i] = 1 - b[i]; }
    return { s: `<div class="cmp">${grid(a)}${grid(b)}</div>`, a: same ? 0 : 1 };
  });
  return block('patterndisc', level, 'Are the two patterns identical?', { trials, options: ['Same', 'Different'], keys: ['f', 'j'], seconds: secs(level), chance: 0.5, targetRt: tRt(900 + N * N * 50, level) }, 'Fine visual discrimination under time pressure.', ['Compare row by row rather than the whole pattern at once.']);
}
export function genChoiceRT(rng: RNG, level: number): CustomItem {
  const k = level < 20 ? 2 : 4;
  const arrows = ['←', '→', '↑', '↓'].slice(0, k);
  const trials = range(120).map(() => { const i = rng.int(0, k - 1); return { s: `<span class="big">${arrows[i]}</span>`, a: i }; });
  return block('choicert', level, 'Press the matching arrow as fast as possible.', { trials, options: arrows, keys: ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].slice(0, k), seconds: 35, chance: 1 / k, targetRt: tRt(k === 2 ? 480 : 600, level), isi: 350 }, 'Choice reaction time grows with the number of alternatives (Hick’s law). It is largely a measure, not a trainable skill with broad benefits.', ['Rest your fingers on the keys (or thumbs on the buttons) before starting.']);
}
export function genVisualSearch(rng: RNG, level: number): CustomItem {
  const n = Math.min(30, 6 + Math.floor(level / 3));
  const trials = range(50).map(() => {
    const yes = rng.bool(); const items = range(n).map(() => ({ ch: 'L', rot: rng.pick([0, 90, 180, 270]) }));
    if (yes) items[rng.int(0, n - 1)] = { ch: 'T', rot: rng.pick([0, 90, 180, 270]) };
    const pos = rng.sample(range(49), n);
    return { s: `<div class="vs">${items.map((it, i) => `<span style="left:${(pos[i] % 7) * 14 + 3 + rng.int(0, 4)}%;top:${Math.floor(pos[i] / 7) * 14 + 3 + rng.int(0, 4)}%;transform:rotate(${it.rot}deg)">${it.ch}</span>`).join('')}</div>`, a: yes ? 0 : 1 };
  });
  return block('visualsearch', level, 'Is there a T among the Ls?', { trials, options: ['T present', 'Absent'], keys: ['f', 'j'], seconds: secs(level), chance: 0.5, targetRt: tRt(900 + n * 55, level) }, 'Conjunction-like search requires focused attention item by item (feature integration theory).', ['T and L share their parts — only the junction differs. Scan systematically.']);
}
export function genNumCompare(rng: RNG, level: number): CustomItem {
  const trials = range(90).map(() => {
    const mag = level < 20 ? 100 : level < 50 ? 1000 : 10000;
    const a = rng.int(mag / 10, mag); let b = a + rng.sign() * rng.int(1, Math.max(2, Math.floor(mag / (8 + level / 4))));
    if (b === a) b = a + 1;
    const frac = level >= 40 && rng.bool(0.4);
    const fa = frac ? (a / mag).toFixed(3) : String(a), fb = frac ? (b / mag).toFixed(3) : String(b);
    return { s: `<div class="cmp nums"><span>${fa}</span><span>${fb}</span></div>`, a: a > b ? 0 : 1 };
  });
  return block('numcompare', level, 'Which number is larger?', { trials, options: ['Left', 'Right'], keys: ['f', 'j'], seconds: secs(level), chance: 0.5, targetRt: tRt(900, level) }, 'Numerical magnitude comparison; closer pairs are slower (the distance effect).', ['Compare digit by digit from the left.']);
}

/* ───────────── Attention & executive control blocks ───────────── */
const INK = [{ n: 'RED', c: 'var(--c-red)' }, { n: 'BLUE', c: 'var(--c-blue)' }, { n: 'GREEN', c: 'var(--c-green)' }, { n: 'YELLOW', c: 'var(--c-yellow)' }];
export function genStroop(rng: RNG, level: number): CustomItem {
  const pInc = Math.min(0.8, 0.4 + level / 200);
  const trials = range(90).map(() => {
    const ink = rng.int(0, 3); const inc = rng.bool(pInc); const word = inc ? (ink + rng.int(1, 3)) % 4 : ink;
    return { s: `<span class="big stroop" style="color:${INK[ink].c}">${INK[word].n}</span>`, a: ink, c: inc ? 'incongruent' : 'congruent' };
  });
  return block('stroop', level, 'Respond to the INK colour, not the word.', { trials, options: ['Red', 'Blue', 'Green', 'Yellow'], keys: ['d', 'f', 'j', 'k'], seconds: secs(level), chance: 0.25, targetRt: tRt(1000, level) }, 'The Stroop task measures interference control. Training reduces interference on Stroop itself; broad transfer is not established.', ['Focus on the colour of the letters; treat the word as noise.']);
}
export function genFlanker(rng: RNG, level: number): CustomItem {
  const pInc = Math.min(0.75, 0.4 + level / 200);
  const trials = range(100).map(() => {
    const dir = rng.int(0, 1); const inc = rng.bool(pInc); const f = inc ? 1 - dir : dir; const ar = ['←', '→'];
    const k = level < 40 ? 2 : 3;
    return { s: `<span class="big flank">${ar[f].repeat(k)}<b>${ar[dir]}</b>${ar[f].repeat(k)}</span>`, a: dir, c: inc ? 'incongruent' : 'congruent' };
  });
  return block('flanker', level, 'Which way does the CENTRE arrow point?', { trials, options: ['←', '→'], keys: ['ArrowLeft', 'ArrowRight'], seconds: secs(level), chance: 0.5, targetRt: tRt(650, level), isi: 300 }, 'The Eriksen flanker task measures resistance to distracting information near the target.', ['Narrow your attention to the middle arrow.']);
}
export function genGoNoGo(rng: RNG, level: number): CustomItem {
  const pNo = level < 30 ? 0.25 : 0.33;
  const trials = range(70).map(() => { const no = rng.bool(pNo); return { s: `<span class="dot ${no ? 'nogo' : 'go'}"></span>`, a: no ? -1 : 0, c: no ? 'nogo' : 'go' }; });
  return block('gonogo', level, 'Tap for GREEN. Do nothing for RED.', { trials, options: ['Tap'], keys: [' '], seconds: secs(level), chance: 0, targetRt: tRt(450, level), mode: 'gonogo', window: Math.max(450, 900 - level * 4), isi: 400 }, 'Go/no-go measures response inhibition — stopping a prepared action.', ['Be fast on green, but treat every red as a stop sign.']);
}
export function genSART(rng: RNG, level: number): CustomItem {
  const trials = range(120).map(() => { const d = rng.int(1, 9); return { s: `<span class="big">${d}</span>`, a: d === 3 ? -1 : 0, c: d === 3 ? 'nogo' : 'go' }; });
  return block('sart', level, 'Tap for every digit EXCEPT 3.', { trials, options: ['Tap'], keys: [' '], seconds: 60 + Math.min(60, level), chance: 0, targetRt: tRt(500, level), mode: 'gonogo', window: Math.max(600, 1000 - level * 3), isi: 200 }, 'The Sustained Attention to Response Task: errors on rare no-go digits reveal lapses of attention (“mind-wandering”).', ['Rhythm makes the task feel automatic — resist it, and keep checking each digit.']);
}
export function genSelective(rng: RNG, level: number): CustomItem {
  const V = 'AEIOU', C = 'BCDFGHKLMNPRST';
  const trials = range(80).map(() => {
    const red = rng.bool() ? rng.pick(V.split('')) : rng.pick(C.split('')); const blue = rng.bool(0.7) ? (V.includes(red) ? rng.pick(C.split('')) : rng.pick(V.split(''))) : rng.pick((V + C).split(''));
    const order = rng.bool();
    const a = `<span style="color:var(--c-red)">${red}</span>`, b = `<span style="color:var(--c-blue)">${blue}</span>`;
    return { s: `<span class="big sel">${order ? a + b : b + a}</span>`, a: V.includes(red) ? 0 : 1 };
  });
  return block('selective', level, 'Look only at the RED letter: is it a vowel or a consonant?', { trials, options: ['Vowel', 'Consonant'], keys: ['f', 'j'], seconds: secs(level), chance: 0.5, targetRt: tRt(900, level) }, 'Selective attention: filtering a relevant feature while ignoring a competing one.', ['Find red first, then decide.']);
}
export function genTaskSwitch(rng: RNG, level: number): CustomItem {
  const pSwitch = Math.min(0.6, 0.3 + level / 200);
  let task = 0;
  const trials = range(90).map(() => {
    if (rng.bool(pSwitch)) task = 1 - task;
    const num = rng.int(1, 9); const letter = rng.pick('AEIUKGMRST'.split(''));
    const s = `<div class="ts ${task ? 'bottom' : 'top'}"><span>${task ? '' : num + letter}</span><span>${task ? num + letter : ''}</span></div>`;
    const a = task === 0 ? (num % 2 === 0 ? 0 : 1) : ('AEIU'.includes(letter) ? 0 : 1);
    return { s, a, c: task ? 'letter' : 'number' };
  });
  return block('taskswitch', level, 'TOP: is the number even? BOTTOM: is the letter a vowel?', { trials, options: ['Yes', 'No'], keys: ['f', 'j'], seconds: secs(level), chance: 0.5, targetRt: tRt(1100, level) }, 'Task switching measures cognitive flexibility; the “switch cost” is the extra time needed after a change of task.', ['Check the position first — it tells you which question to answer.']);
}
export function genAntiArrow(rng: RNG, level: number): CustomItem {
  const pAnti = Math.min(0.6, 0.35 + level / 250);
  const trials = range(100).map(() => {
    const dir = rng.int(0, 1); const anti = rng.bool(pAnti);
    return { s: `<span class="big arrowbox ${anti ? 'anti' : 'pro'}">${['←', '→'][dir]}</span>`, a: anti ? 1 - dir : dir, c: anti ? 'anti' : 'pro' };
  });
  return block('antiarrow', level, 'BLUE box: press the arrow’s direction. ORANGE box: press the OPPOSITE direction.', { trials, options: ['←', '→'], keys: ['ArrowLeft', 'ArrowRight'], seconds: secs(level), chance: 0.5, targetRt: tRt(750, level), isi: 300 }, 'Overriding a prepotent response (inhibitory control) — the logic of anti-saccade tasks.', ['Read the box colour before the arrow.']);
}
export function genDistractor(rng: RNG, level: number): CustomItem {
  const nd = Math.min(16, 4 + Math.floor(level / 6));
  const trials = range(80).map(() => {
    const t = rng.pick(['X', 'O']); const pos = range(nd).map(() => [rng.int(5, 90), rng.int(5, 85)]);
    return { s: `<div class="dr">${pos.map(([x, y]) => `<i style="left:${x}%;top:${y}%">${rng.pick(['X', 'O', 'K', 'N', 'Q', 'V'])}</i>`).join('')}<b>${t}</b></div>`, a: t === 'X' ? 0 : 1 };
  });
  return block('distractor', level, 'Identify the large central letter, ignoring the clutter.', { trials, options: ['X', 'O'], keys: ['f', 'j'], seconds: secs(level), chance: 0.5, targetRt: tRt(700, level) }, 'Distractor resistance: maintaining focus despite irrelevant, competing stimuli.', ['Fix your gaze on the centre.']);
}
export function genRuleSwitch(rng: RNG, level: number): CustomItem {
  const rules = level < 30 ? ['COLOUR', 'SHAPE'] : ['COLOUR', 'SHAPE', 'SIZE'];
  const trials = range(80).map(() => {
    const rule = rng.int(0, rules.length - 1); const col = rng.int(0, 1), shp = rng.int(0, 1), big = rng.int(0, 1);
    const s = `<div class="rs"><div class="cue">${rules[rule]}</div><span class="obj ${shp ? 'sq' : 'ci'} ${big ? 'big' : 'sm'}" style="background:${col ? 'var(--c-blue)' : 'var(--c-red)'}"></span></div>`;
    const a = rule === 0 ? col : rule === 1 ? shp : big;
    return { s, a, c: rules[rule] };
  });
  const opt = level < 30 ? ['Red / Circle', 'Blue / Square'] : ['Red / Circle / Small', 'Blue / Square / Large'];
  return block('ruleswitch', level, 'Classify the object by the dimension named in the cue.', { trials, options: opt, keys: ['f', 'j'], seconds: secs(level), chance: 0.5, targetRt: tRt(1100, level) }, 'Rule switching requires reconfiguring the active task set on every trial.', ['Read the cue, then look at only that feature.']);
}
export function genDualTask(rng: RNG, level: number): CustomItem {
  let count = 0;
  const trials = range(60).map(() => {
    const d = rng.int(1, 9); const star = rng.bool(0.15 + Math.min(0.1, level / 500)); if (star) count++;
    return { s: `<span class="big">${d}${star ? '<sup class="star">★</sup>' : ''}</span>`, a: d % 2 === 0 ? 0 : 1 };
  });
  return block('dualtask', level, 'Judge each digit odd/even AND silently count the stars.', { trials, options: ['Even', 'Odd'], keys: ['f', 'j'], seconds: 45, chance: 0.5, targetRt: tRt(900, level), countQuestion: { text: 'How many stars did you see?', answer: -1 } }, 'Dividing attention between a speeded task and a monitoring task (attention allocation).', ['Keep the running count with an inner voice; keep responding steadily.']);
}

/* ───────────── Planning puzzles ───────────── */
export function genHanoi(rng: RNG, level: number): CustomItem {
  const n = Math.min(8, 3 + Math.floor(level / 15));
  const target = rng.pick([1, 2]);
  return { kind: 'custom', view: 'hanoi', key: 'hanoi:' + n + target + rng.int(0, 1e6), family: 'hanoi-' + n, level, prompt: `Move all ${n} discs to peg ${target === 1 ? 'B' : 'C'}. A larger disc may never sit on a smaller one.`, data: { n, target, optimal: 2 ** n - 1 }, estSeconds: (2 ** n - 1) * 2.5,
    explain: { steps: [`The minimum is 2^${n} − 1 = ${2 ** n - 1} moves.`, 'Recursive plan: move the top n−1 discs to the spare peg, move the largest disc, then move the n−1 discs on top of it.'], principle: 'Planning by sub-goals: decompose a goal into smaller versions of the same problem.' } };
}
/** Tower of London: 3 pegs with capacities 3,2,1; balls of 3 colours. BFS gives the minimum moves. */
type ToL = number[][];
const tolKey = (s: ToL) => s.map((p) => p.join('')).join('|');
export function tolMoves(s: ToL): ToL[] { const caps = [3, 2, 1]; const out: ToL[] = []; for (let i = 0; i < 3; i++) if (s[i].length) for (let j = 0; j < 3; j++) if (i !== j && s[j].length < caps[j]) { const n = s.map((p) => p.slice()); n[j].push(n[i].pop()!); out.push(n); } return out; }
export function tolDistance(a: ToL, b: ToL): number { const tk = tolKey(b); const seen = new Set([tolKey(a)]); let fr = [a]; for (let d = 0; d < 20; d++) { if (fr.some((x) => tolKey(x) === tk)) return d; const nx: ToL[] = []; for (const s of fr) for (const m of tolMoves(s)) { const k = tolKey(m); if (!seen.has(k)) { seen.add(k); nx.push(m); } } fr = nx; } return -1; }
export function genTowerLondon(rng: RNG, level: number): CustomItem {
  const want = Math.min(8, 2 + Math.floor(level / 10));
  const rand = (): ToL => { const balls = rng.shuffle([0, 1, 2]); const s: ToL = [[], [], []]; for (const b of balls) { const opts = [0, 1, 2].filter((i) => s[i].length < [3, 2, 1][i]); s[rng.pick(opts)].push(b); } return s; };
  let start = rand(), goal = rand(), d = tolDistance(start, goal);
  for (let i = 0; i < 400 && d !== want; i++) { start = rand(); goal = rand(); d = tolDistance(start, goal); if (d >= want - 1 && want > 7 && d > 0) break; }
  return { kind: 'custom', view: 'tol', key: 'tol:' + tolKey(start) + '>' + tolKey(goal), family: 'tol-' + d, level, prompt: `Rearrange the balls to match the goal in exactly ${d} moves. Plan before you move.`, data: { start, goal, optimal: d }, estSeconds: 15 + d * 6,
    explain: { steps: [`The minimum is ${d} moves.`, 'Work backwards from the goal: which ball must be placed last, and what must be cleared first?'], principle: 'Tower of London taps planning — mentally simulating move sequences before acting.' } };
}
