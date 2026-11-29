import type { RNG } from '../../core/rng';
import type { CustomItem } from '../../core/types';
import { range, LETTERS } from '../../core/util';

const WM_NOTE = 'Improvement on this task reflects better performance on this and closely related tasks. Meta-analyses find little reliable transfer from working-memory training to general intelligence.';

/** N-back stream: modalities subset of position, letter (audio), colour. */
function nbackStream(rng: RNG, n: number, trials: number, mods: string[]) {
  const letters = ['C', 'H', 'K', 'L', 'Q', 'R', 'S', 'T'];
  const colors = ['#e0565b', '#3b82f6', '#22a06b', '#e2a400', '#9b5de5', '#f97316', '#14b8a6', '#64748b'];
  const seq: Record<string, number[]> = {};
  for (const m of mods) {
    const k = 8; const s: number[] = [];
    for (let i = 0; i < trials + n; i++) {
      if (i >= n && rng.bool(0.3)) s.push(s[i - n]);
      else { let v = rng.int(0, k - 1); if (i >= n && v === s[i - n]) v = (v + 1 + rng.int(0, k - 2)) % k; s.push(v); }
    }
    seq[m] = s;
  }
  return { seq, letters, colors };
}
function nback(id: string, mods: string[]) {
  return (rng: RNG, level: number): CustomItem => {
    const base = mods.length === 1 ? 1 : mods.length === 2 ? 1 : 1;
    const n = base + Math.floor((level - 1) / (mods.length === 1 ? 10 : mods.length === 2 ? 12 : 15));
    const trials = 20 + n * 2;
    const ms = Math.max(1800, 3000 - Math.max(0, level - 60) * 15);
    const { seq, letters, colors } = nbackStream(rng, n, trials, mods);
    return {
      kind: 'custom', view: 'nback', key: id + ':' + JSON.stringify(seq).slice(0, 80), family: id + '-' + n, level,
      prompt: `${mods.length > 1 ? (mods.length === 2 ? 'Dual' : 'Triple') : 'Single'} ${n}-back`,
      data: { n, mods, seq, letters, colors, ms, trials: trials + n },
      estSeconds: ((trials + n) * ms) / 1000,
      explain: { steps: [`Respond when the current stimulus matches the one ${n} step${n > 1 ? 's' : ''} back${mods.length > 1 ? ', separately for each channel' : ''}.`, 'Score uses hits minus false alarms, so pressing randomly is never rewarded.'], principle: WM_NOTE },
    };
  };
}
export const genNBack1 = nback('nback1', ['pos']);
export const genNBack2 = nback('nback2', ['pos', 'audio']);
export const genNBack3 = nback('nback3', ['pos', 'audio', 'color']);

function span(id: string, kind: 'digits' | 'letters', backward: boolean, audio = false) {
  return (rng: RNG, level: number): CustomItem => {
    const len = Math.min(14, (backward ? 2 : 3) + Math.floor((level + 3) / 7));
    const pool = kind === 'digits' ? range(10).map(String) : 'BCDFGHJKLMNPQRSTVWXZ'.split('');
    const seq: string[] = [];
    while (seq.length < len) { const x = rng.pick(pool); if (seq[seq.length - 1] !== x && seq.filter((y) => y === x).length < (len > 9 ? 2 : 1)) seq.push(x); }
    const answer = backward ? seq.slice().reverse() : seq.slice();
    return {
      kind: 'custom', view: 'span', key: id + ':' + seq.join(''), family: id + '-' + len, level,
      prompt: `${backward ? 'Backward' : 'Forward'} ${kind === 'digits' ? 'digit' : 'letter'} span — ${len} items`,
      data: { seq, answer, pool: kind === 'digits' ? range(10).map(String) : pool, ms: Math.max(550, 1000 - level * 3), audio, backward },
      estSeconds: len * 1.1 + len * 1.5 + 3,
      explain: { steps: [`The sequence was ${seq.join(' ')}.`, backward ? `Reversed: ${answer.join(' ')}.` : 'Chunk items into groups of 3–4 and rehearse them silently.'], principle: WM_NOTE },
    };
  };
}
export const genDigitForward = span('digitf', 'digits', false);
export const genDigitBackward = span('digitb', 'digits', true);
export const genLetterSpan = span('letters', 'letters', false);
export const genAuditorySpan = span('audiospan', 'digits', false, true);

export function genCorsi(rng: RNG, level: number): CustomItem {
  const len = Math.min(12, 3 + Math.floor((level + 2) / 8));
  const backward = level > 40 && rng.bool(0.4);
  const blocks = 9 + (level > 50 ? 3 : 0);
  // irregular block layout (fixed per item)
  const pos: [number, number][] = [];
  while (pos.length < blocks) { const p: [number, number] = [rng.int(5, 88), rng.int(5, 88)]; if (pos.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > 17)) pos.push(p); }
  const seq: number[] = []; while (seq.length < len) { const x = rng.int(0, blocks - 1); if (seq[seq.length - 1] !== x) seq.push(x); }
  return { kind: 'custom', view: 'corsi', key: 'corsi:' + seq.join() + pos.flat().join(), family: 'corsi-' + len, level, prompt: `${backward ? 'Backward ' : ''}Corsi blocks — ${len} taps`, data: { pos, seq, answer: backward ? seq.slice().reverse() : seq, ms: Math.max(500, 900 - level * 3), backward }, estSeconds: len * 2.2 + 3,
    explain: { steps: ['Watch the blocks light up, then tap them in the same order' + (backward ? ' reversed.' : '.'), 'Tracing an imaginary path through the blocks helps.'], principle: WM_NOTE } };
}

export function genOperationSpan(rng: RNG, level: number): CustomItem {
  const len = Math.min(9, 2 + Math.floor((level + 4) / 10));
  const letters = rng.sample('FHJKLNPQRSTY'.split(''), len);
  const eqs = range(len).map(() => {
    const a = rng.int(1, 9), b = rng.int(1, 9), op = rng.pick(['+', '−', '×']);
    const val = op === '+' ? a + b : op === '−' ? a - b : a * b;
    const shown = rng.bool() ? val : val + rng.pick([-2, -1, 1, 2]);
    return { text: `${a} ${op} ${b} = ${shown}`, correct: shown === val };
  });
  return { kind: 'custom', view: 'ospan', key: 'ospan:' + letters.join('') + eqs.map((e) => e.text).join(), family: 'ospan-' + len, level, prompt: `Operation span — ${len} letters`, data: { letters, eqs, ms: 1000 }, estSeconds: len * 5 + 6,
    explain: { steps: ['Verify each equation, then remember the letter that follows.', `Letters: ${letters.join(' ')}.`], principle: 'Complex span tasks measure working memory capacity under processing load; they are among the strongest correlates of fluid intelligence, but training them shows mostly near transfer.' } };
}

export function genRunningSpan(rng: RNG, level: number): CustomItem {
  const k = Math.min(8, 3 + Math.floor(level / 12));
  const total = k + rng.int(2, 6 + Math.floor(level / 10));
  const seq = range(total).map(() => rng.pick('BCDFGHJKLMNPRSTV'.split('')));
  return { kind: 'custom', view: 'span', key: 'run:' + seq.join(''), family: 'running-' + k, level, prompt: `Running span — recall the last ${k}`, data: { seq, answer: seq.slice(-k), pool: 'BCDFGHJKLMNPRSTV'.split(''), ms: Math.max(450, 800 - level * 3), running: k }, estSeconds: total * 0.9 + k * 1.5,
    explain: { steps: [`The stream stops unpredictably; you need the final ${k} items in order.`, `They were: ${seq.slice(-k).join(' ')}.`], principle: 'Running span requires continuous updating rather than simple storage.' } };
}

export function genMemoryUpdating(rng: RNG, level: number): CustomItem {
  const boxes = Math.min(5, 1 + Math.ceil(level / 15));
  const steps = Math.min(14, 3 + Math.floor(level / 6));
  const init = range(boxes).map(() => rng.int(1, 9));
  const vals = init.slice(); const ops: { box: number; d: number }[] = [];
  for (let i = 0; i < steps; i++) { const b = rng.int(0, boxes - 1); let d = rng.pick([-3, -2, -1, 1, 2, 3, 4]); if (vals[b] + d < 0 || vals[b] + d > 15) d = -d; vals[b] += d; ops.push({ box: b, d }); }
  return { kind: 'custom', view: 'updating', key: 'upd:' + init.join() + ops.map((o) => o.box + ':' + o.d).join(), family: 'updating-' + boxes, level, prompt: `Memory updating — ${boxes} box${boxes > 1 ? 'es' : ''}`, data: { init, ops, answer: vals, ms: Math.max(1100, 2000 - level * 8) }, estSeconds: steps * 1.8 + boxes * 3,
    explain: { steps: [`Final values: ${vals.join(', ')}.`], principle: 'Updating — replacing old contents of working memory with new — is one of the three core executive functions.' } };
}

export function genLetterNumber(rng: RNG, level: number): CustomItem {
  const len = Math.min(10, 3 + Math.floor(level / 9));
  const items: string[] = [];
  while (items.length < len) { const x = rng.bool() ? String(rng.int(1, 9)) : rng.pick('ABCDEFGHJKLMNPRST'.split('')); if (!items.includes(x)) items.push(x); }
  const answer = [...items.filter((x) => /\d/.test(x)).sort(), ...items.filter((x) => /[A-Z]/.test(x)).sort()];
  return { kind: 'custom', view: 'span', key: 'lns:' + items.join(''), family: 'lns-' + len, level, prompt: 'Letter–number sequencing: recall numbers in ascending order, then letters alphabetically.', data: { seq: items, answer, pool: [...'123456789'.split(''), ...'ABCDEFGHJKLMNPRST'.split('')], ms: 1000, mode: 'lns' }, estSeconds: len * 2.5 + 5,
    explain: { steps: [`Presented: ${items.join(' ')}.`, `Reordered: ${answer.join(' ')}.`], principle: 'Holding items while re-ordering them requires both storage and manipulation.' } };
}

export function genSpatialWM(rng: RNG, level: number): CustomItem {
  const size = level < 20 ? 4 : level < 50 ? 5 : 6;
  const k = Math.min(size * size - 2, 3 + Math.floor(level / 6));
  const cells = rng.sample(range(size * size), k);
  return { kind: 'custom', view: 'gridrecall', key: 'swm:' + size + cells.join(), family: 'spatialwm-' + k, level, prompt: `Remember the ${k} highlighted squares`, data: { size, cells, ms: 900 + k * 220 }, estSeconds: k * 1.5 + 4,
    explain: { steps: ['Group the squares into shapes or lines to reduce memory load.'], principle: WM_NOTE } };
}

export function genManipulation(rng: RNG, level: number): CustomItem {
  const len = Math.min(8, 3 + Math.floor(level / 12));
  const WORDS = ['maple', 'river', 'candle', 'zebra', 'orbit', 'lemon', 'piano', 'falcon', 'quartz', 'harbor', 'violet', 'tundra', 'ember', 'nectar', 'goblet', 'saddle', 'walnut', 'yonder', 'kettle', 'jasper', 'ivory', 'ribbon', 'bishop', 'cobalt', 'dagger', 'meadow'];
  const words = rng.sample(WORDS, len);
  const mode = rng.pick(level < 20 ? ['alpha'] : ['alpha', 'length', 'reverse']);
  const answer = mode === 'alpha' ? words.slice().sort() : mode === 'length' ? words.slice().sort((a, b) => a.length - b.length || a.localeCompare(b)) : words.slice().reverse();
  return { kind: 'custom', view: 'span', key: 'man:' + words.join() + mode, family: 'manip-' + mode, level, prompt: mode === 'alpha' ? 'Recall the words in alphabetical order.' : mode === 'length' ? 'Recall the words from shortest to longest (ties alphabetically).' : 'Recall the words in reverse order.', data: { seq: words, answer, pool: words, ms: 1300, mode: 'words', shufflePool: true }, estSeconds: len * 3 + 6,
    explain: { steps: [`Words: ${words.join(', ')}.`, `Required order: ${answer.join(', ')}.`], principle: 'Mental manipulation — reorganising information held in mind — is the “work” in working memory.' } };
}

export function genComplexSequence(rng: RNG, level: number): CustomItem {
  const len = Math.min(10, 3 + Math.floor(level / 8));
  const shapes = ['●', '▲', '■', '◆', '★', '✚'];
  const colors = ['red', 'blue', 'green', 'gold'];
  const seq = range(len).map(() => rng.pick(shapes) + '|' + rng.pick(colors));
  return { kind: 'custom', view: 'span', key: 'cseq:' + seq.join(), family: 'complexseq-' + len, level, prompt: 'Recall the sequence of coloured symbols in order.', data: { seq, answer: seq, pool: shapes.flatMap((s) => colors.map((c) => s + '|' + c)), ms: Math.max(700, 1200 - level * 4), mode: 'symbols' }, estSeconds: len * 3 + 4,
    explain: { steps: ['Bind each symbol to its colour; verbal labels (“red star, blue square…”) help.'], principle: 'Binding features into objects and keeping their order taxes working memory more than simple spans.' } };
}

export { LETTERS };
