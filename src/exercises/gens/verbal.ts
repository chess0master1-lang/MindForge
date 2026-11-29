import type { RNG } from '../../core/rng';
import type { ChoiceItem, CustomItem, OpenItem, TextItem } from '../../core/types';
import { assert, choiceSet, retry, cap, range } from '../../core/util';
import { VOCAB, SYNONYMS, ANTONYMS, ANALOGY_RELATIONS, CATEGORIES } from '../../content/vocab';
import { PASSAGES, IMPLIED, CONTEXT, SCIENCE, FACTS, type Q } from '../../content/texts';

const tierFor = (level: number) => Math.min(5, 1 + Math.floor(level / 18));
/** Spaced repetition of individual cards: a seed may carry |card=<id> to regenerate that exact card (with fresh options). */
export const forcedCard = (r: RNG) => { const m = /\|card=([^/|]+)/.exec(r.seed); return m ? decodeURIComponent(m[1]) : null; };
const card = (id: string) => 'card:' + id;

export function genVocabulary(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const tier = tierFor(level);
    const pool = VOCAB.filter((v) => Math.abs(v[3] - tier) <= 1);
    const fc = forcedCard(r); const w = (fc && VOCAB.find((v) => v[0] === fc)) || r.pick(pool);
    const reverse = level > 25 && r.bool(0.4);
    const same = VOCAB.filter((v) => v[1] === w[1] && v[0] !== w[0]);
    const ds = r.shuffle(same).slice(0, 8);
    if (!reverse) {
      const { choices, answer } = choiceSet(r, w[2], ds.map((d) => d[2]), level < 15 ? 4 : 5);
      return { kind: 'choice', key: 'vo:' + w[0], family: card(w[0]), level, prompt: `What does <b>${w[0]}</b> mean?`, choices: choices.map(cap), answer, estSeconds: 12,
        explain: { steps: [`<b>${w[0]}</b> (${w[1]}): ${w[2]}.`], principle: 'Vocabulary grows fastest through retrieval (testing yourself) spread over time, and through meeting words in varied contexts.' } };
    }
    const { choices, answer } = choiceSet(r, w[0], ds.map((d) => d[0]), 5);
    return { kind: 'choice', key: 'vr:' + w[0], family: card(w[0]), level, prompt: `Which word means: “${w[2]}”?`, choices, answer, estSeconds: 15,
      explain: { steps: [`<b>${w[0]}</b>: ${w[2]}.`], principle: 'Producing a word from its meaning (recall) is harder — and better for memory — than recognising its meaning.' } };
  });
}

export function genAcademicVocab(rng: RNG, level: number): ChoiceItem { return genVocabulary(rng, Math.max(level, 60)); }

export function genWordRelations(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const fc = forcedCard(r);
    const syn = fc ? fc.startsWith('s:') : r.bool();
    const bank = syn ? SYNONYMS : ANTONYMS;
    const [a, b] = (fc && bank.find((x) => x[0] === fc.slice(2))) || r.pick(bank);
    const other = syn ? ANTONYMS.filter((p) => p[0] === a).map((p) => p[1]) : SYNONYMS.filter((p) => p[0] === a).map((p) => p[1]);
    const randomWords = r.shuffle([...SYNONYMS, ...ANTONYMS].map((p) => p[1]).filter((x) => x !== b && !other.includes(x)));
    const ds = [...other, ...randomWords];
    const { choices, answer } = choiceSet(r, b, ds, 4);
    return { kind: 'choice', key: 'wr:' + a + syn, family: card((syn ? 's:' : 'a:') + a), level, prompt: `Choose the word most nearly <b>${syn ? 'SIMILAR' : 'OPPOSITE'}</b> in meaning to <b>${a}</b>.`, choices, answer, estSeconds: 12,
      explain: { steps: [`${a} — ${b}: ${syn ? 'synonyms' : 'antonyms'}.`, other.length ? `Trap: “${other[0]}” is the ${syn ? 'opposite' : 'synonym'}, a common error when reading quickly.` : ''].filter(Boolean), principle: 'Precise vocabulary distinguishes near-synonyms; read the instruction (similar vs opposite) carefully.' } };
  });
}

export function genVerbalAnalogy(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const rel = r.pick(ANALOGY_RELATIONS);
    const [p1, p2] = r.sample(rel.pairs, 2);
    const reversed = level > 30 && r.bool(0.3);
    const [A, B] = reversed ? [p1[1], p1[0]] : p1;
    const [C, D] = reversed ? [p2[1], p2[0]] : p2;
    // distractors: words from other relations (and the "other side" of same relation pairs) that are NOT related to C by this relation
    const sameSide = rel.pairs.filter((p) => p !== p2).map((p) => (reversed ? p[0] : p[1]));
    const otherRel = ANALOGY_RELATIONS.filter((x) => x !== rel).flatMap((x) => x.pairs.filter((p) => p[0] === C || p[1] === C).map((p) => (p[0] === C ? p[1] : p[0])));
    const misc = r.shuffle(ANALOGY_RELATIONS.flatMap((x) => x.pairs.map((p) => p[1])));
    const valid = (w: string) => !rel.pairs.some((p) => (reversed ? p[1] === C && p[0] === w : p[0] === C && p[1] === w));
    const ds = [...otherRel, ...r.shuffle(sameSide).slice(0, 2), ...misc].filter((w) => w !== D && w !== C && valid(w));
    const { choices, answer } = choiceSet(r, D, ds, level < 15 ? 4 : 5);
    return { kind: 'choice', key: 'an:' + A + B + C, family: 'analogy-' + rel.name, level, prompt: `<b>${A}</b> is to <b>${B}</b> as <b>${C}</b> is to …`, choices, answer, estSeconds: 18,
      explain: { steps: [reversed ? `${B} ${rel.desc} ${A}.` : `${cap(A)} ${rel.desc} ${B}.`, reversed ? `Likewise, ${D} ${rel.desc} ${C}.` : `Likewise, ${C} ${rel.desc} ${D}.`, otherRel.length ? `Distractors such as “${otherRel[0]}” are associated with ${C}, but by a different relation.` : ''].filter(Boolean), principle: 'State the relationship in a precise sentence (“A is a part of B”), then test each option in the same sentence. Mere association is the classic trap.' } };
  });
}

export function genSemanticOdd(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const cats = Object.keys(CATEGORIES);
    const [c1, c2] = r.sample(cats, 2);
    const k = level < 20 ? 4 : 5;
    const ins = r.sample(CATEGORIES[c1], k - 1);
    const odd = r.pick(CATEGORIES[c2].filter((w) => !Object.entries(CATEGORIES).some(([c, ws]) => c !== c2 && ws.includes(w))));
    assert(!CATEGORIES[c1].includes(odd), 'overlap');
    const items = r.shuffle([...ins, odd]);
    return { kind: 'choice', layout: 'row', key: 'so:' + items.join(), family: 'semodd', level, prompt: 'Which word does not belong?', choices: items.map((w) => `<span class="word">${w}</span>`), answer: items.indexOf(odd), estSeconds: 12,
      explain: { steps: [`The others are ${c1}; “${odd}” belongs to ${c2}.`], principle: 'Semantic classification depends on knowing category membership — part of crystallised knowledge.' } };
  });
}

function passageItem(r: RNG, level: number, mode: 'comp' | 'complex' | 'summary'): ChoiceItem {
  const pool = PASSAGES.filter((p) => (mode === 'complex' ? p.level >= 3 : Math.abs(p.level - (1 + level / 25)) <= 1.6));
  const p = r.pick(pool.length ? pool : PASSAGES);
  const body = `<article class="passage"><h4>${p.title}</h4><p>${p.text}</p></article>`;
  if (mode === 'summary') {
    const idx = r.shuffle(range(p.summary.o.length));
    return { kind: 'choice', key: 'sum:' + p.id, family: 'summary', level, prompt: 'Which is the best summary of the passage?', stimulus: body, choices: idx.map((i) => p.summary.o[i]), answer: idx.indexOf(p.summary.a), estSeconds: 70,
      explain: { steps: [p.summary.why], principle: 'A good summary is complete (covers the main claim and its support) yet selective, and it never adds or distorts claims.' } };
  }
  const qs = mode === 'complex' ? p.qs.filter((q) => ['purpose', 'structure', 'stance', 'assumption', 'reasoning', 'inference'].includes(q.t || '')) : p.qs;
  const q: Q = r.pick(qs.length ? qs : p.qs);
  const idx = r.shuffle(range(q.o.length));
  return { kind: 'choice', key: 'rc:' + p.id + q.q, family: 'reading-' + (q.t || 'q'), level, prompt: q.q, stimulus: body, choices: idx.map((i) => q.o[i]), answer: idx.indexOf(q.a), estSeconds: 60,
    explain: { steps: [q.why], principle: 'Answer from the text, not from background beliefs: locate the sentence that supports your choice.' } };
}
export const genReading = (rng: RNG, level: number) => passageItem(rng, level, 'comp');
export const genComplexText = (rng: RNG, level: number) => passageItem(rng, level, 'complex');
export const genSummarize = (rng: RNG, level: number) => passageItem(rng, level, 'summary');

export function genImplied(rng: RNG, level: number): ChoiceItem {
  const fc = forcedCard(rng); const q = (fc && IMPLIED[+fc]) || rng.pick(IMPLIED); const idx = rng.shuffle(range(q.o.length));
  return { kind: 'choice', key: 'im:' + q.q, family: card(String(IMPLIED.indexOf(q))), level, prompt: 'What is most likely meant or implied?', stimulus: `<blockquote>${q.q}</blockquote>`, choices: idx.map((i) => q.o[i]), answer: idx.indexOf(q.a), estSeconds: 20,
    explain: { steps: [q.why], principle: 'Pragmatic inference: speakers communicate more than they literally say, relying on shared assumptions about relevance and informativeness.' } };
}

export function genContext(rng: RNG, level: number): ChoiceItem {
  const fc = forcedCard(rng); const [s, ans, ds] = (fc && CONTEXT[+fc]) || rng.pick(CONTEXT);
  const { choices, answer } = choiceSet(rng, ans, ds, 4);
  return { kind: 'choice', key: 'cx:' + s, family: card(String(CONTEXT.findIndex((c) => c[0] === s))), level, prompt: 'The bold word is invented. What does it most likely mean?', stimulus: `<blockquote>${s}</blockquote>`, choices, answer, estSeconds: 15,
    explain: { steps: ['Look for clues: contrasts (“unlike”), causes and effects (“so … that”), and restatements.', `Here the context indicates “${ans}”.`], principle: 'Most vocabulary is learned from context; actively using contextual clues accelerates word learning.' } };
}

export function genScienceLit(rng: RNG, level: number): ChoiceItem {
  const fc = forcedCard(rng); const q = (fc && SCIENCE[+fc]) || rng.pick(SCIENCE); const idx = rng.shuffle(range(q.o.length));
  return { kind: 'choice', key: 'sl:' + q.q, family: card(String(SCIENCE.indexOf(q))), level, prompt: q.q, choices: idx.map((i) => q.o[i]), answer: idx.indexOf(q.a), estSeconds: 20,
    explain: { steps: [q.why], principle: 'Scientific literacy combines core concepts with an understanding of how evidence is produced and evaluated.' } };
}

/** Verbal deduction: True / False / Cannot say from a generated factual passage. */
export function genVerbalDeduction(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const firm = r.pick(['Halden Robotics', 'Corvel Foods', 'Lumen Bank', 'Arbor Transit', 'Quill Publishing']);
    const offices = r.sample(['Leeds', 'Porto', 'Lyon', 'Gdańsk', 'Turin', 'Ghent'], 3);
    const staff = offices.map(() => r.int(4, 30) * 10);
    const founded = r.int(1960, 2010);
    const ceo = r.pick(['Dr Mira Patel', 'Jonas Berg', 'Elena Ruiz', 'Kwame Asante']);
    const growth = r.int(2, 15);
    const text = `${firm} was founded in ${founded} and has offices in ${offices.join(', ')}. The ${offices[0]} office, the company’s headquarters, employs ${staff[0]} people; the ${offices[1]} office employs ${staff[1]}. ${ceo} became chief executive in ${founded + r.int(5, 12)}. Last year revenue grew by ${growth}%, mainly because of higher sales in ${offices[r.int(0, 1)]}.`;
    const largest = staff[0] > staff[1];
    const cands: [string, number, string][] = [
      [`The headquarters is in ${offices[0]}.`, 0, 'Stated directly.'],
      [`The ${offices[0]} office employs more people than the ${offices[1]} office.`, largest ? 0 : 1, `${staff[0]} vs ${staff[1]}.`],
      [`The ${offices[2]} office is the smallest.`, 2, `The passage gives no staff figure for ${offices[2]}.`],
      [`${firm} was founded before ${founded - r.int(1, 5)}.`, 1, `It was founded in ${founded}.`],
      [`${ceo} founded the company.`, 2, 'The passage says only when they became chief executive, not who founded it.'],
      [`Revenue fell last year.`, 1, `Revenue grew by ${growth}%.`],
      [`${firm} has more than two offices.`, 0, 'Three offices are listed.'],
      [`Revenue growth will continue next year.`, 2, 'The passage reports only last year.'],
      [`All employees work in ${offices[0]} or ${offices[1]}.`, 2, `${offices[2]} also has an office, whose size is not stated — so this cannot be determined… and an office implies staff.`],
    ];
    const pick = r.pick(cands.slice(0, 8));
    return { kind: 'choice', key: 'vd:' + text + pick[0], family: 'verbded-' + ['true', 'false', 'cannot'][pick[1]], level, prompt: 'Based only on the passage, is the statement true, false, or impossible to determine?',
      stimulus: `<article class="passage"><p>${text}</p></article><blockquote>${pick[0]}</blockquote>`, choices: ['True', 'False', 'Cannot say'], answer: pick[1], estSeconds: 35,
      explain: { steps: [pick[2]], principle: '“Cannot say” is correct whenever the passage neither confirms nor contradicts the statement — even if the statement seems likely in real life.' } };
  });
}

export function genKnowledge(rng: RNG, level: number): TextItem {
  const fc = forcedCard(rng); const [q, a] = (fc && FACTS[+fc]) || rng.pick(FACTS);
  return { kind: 'text', key: 'kn:' + q, family: card(String(FACTS.findIndex((f) => f[0] === q))), level, prompt: q, accept: [a.toLowerCase(), a.toLowerCase().replace(/s$/, '')], placeholder: 'Type your answer', estSeconds: 15,
    explain: { steps: [`Answer: ${a}.`], principle: 'Retrieval practice — actively recalling rather than rereading — is one of the best-supported learning techniques.' } };
}

export function genConceptExplain(rng: RNG, level: number): OpenItem {
  const concepts = ['opportunity cost', 'natural selection', 'regression to the mean', 'the placebo effect', 'compound interest', 'photosynthesis', 'supply and demand', 'entropy', 'a control group', 'confirmation bias', 'exponential growth', 'statistical significance', 'plate tectonics', 'the immune response', 'inflation', 'a feedback loop'];
  const c = rng.pick(concepts);
  return { kind: 'open', key: 'ce:' + c, family: 'explain', level, prompt: `Explain <b>${c}</b> as if to an intelligent 12-year-old. Use a concrete example.`, rubric: ['States the core idea accurately in one or two sentences', 'Gives a concrete, correct example', 'Explains why or how it works (mechanism), not just what it is', 'Avoids jargon or defines any technical term used', 'Mentions a common misconception or limitation'], minResponses: 1, seconds: 240, estSeconds: 240,
    explain: { steps: ['Compare your explanation with a reliable source afterwards and note any gaps.'], principle: 'Self-explanation and teaching (the protégé effect) reveal gaps in understanding and strengthen learning.' } };
}

export function genLearnText(rng: RNG, level: number): CustomItem {
  // invented "planet" facts: learn, then answer questions (unfamiliar information)
  const names = ['Veyra', 'Oslan', 'Tirun', 'Kessa', 'Moru'];
  const planet = rng.pick(names);
  const moons = rng.int(2, 7), day = rng.int(14, 60), colour = rng.pick(['violet', 'amber', 'teal', 'crimson']);
  const crop = rng.pick(['glassroot', 'sunmoss', 'ember-wheat', 'frostbean']); const capital = rng.pick(['Aldor', 'Myrr', 'Senn', 'Quorra']);
  const rule = rng.pick(['harvests happen only when all moons are full', 'children are named after the moon visible at birth', 'trade is forbidden during the long storm season']);
  const facts: [string, string, string[]][] = [
    [`How many moons does ${planet} have?`, String(moons), [String(moons + 1), String(moons - 1), String(moons + 2)]],
    [`How long is a day on ${planet}?`, `${day} hours`, [`${day + 6} hours`, `${day - 4} hours`, `${day * 2} hours`]],
    [`What colour is ${planet}’s sky?`, colour, ['violet', 'amber', 'teal', 'crimson'].filter((c) => c !== colour)],
    [`What is the main crop?`, crop, ['glassroot', 'sunmoss', 'ember-wheat', 'frostbean'].filter((c) => c !== crop)],
    [`What is the capital city?`, capital, ['Aldor', 'Myrr', 'Senn', 'Quorra'].filter((c) => c !== capital)],
    [`Which custom is described?`, rule, ['harvests happen only when all moons are full', 'children are named after the moon visible at birth', 'trade is forbidden during the long storm season'].filter((x) => x !== rule)],
  ];
  const text = `${planet} is a cold world with ${moons} moons and a ${colour} sky. A day there lasts ${day} hours. Its people grow ${crop}, their main crop, in terraced valleys around the capital, ${capital}. By long tradition, ${rule}.`;
  const n = Math.min(facts.length, 3 + Math.floor(level / 20));
  const qs = rng.sample(facts, n).map(([q, a, ds]) => { const opts = rng.shuffle([a, ...ds.slice(0, 3)]); return { q, o: opts, a: opts.indexOf(a) }; });
  return { kind: 'custom', view: 'studyquiz', key: 'lt:' + text, family: 'learnnew', level, prompt: 'Read and learn the information. You will then answer questions without seeing it.', data: { text, qs, studySeconds: Math.max(20, 45 - level / 4), delay: level > 30 },
    estSeconds: 70, explain: { steps: ['Link facts into a story or image (e.g. picture the coloured sky over the capital).'], principle: 'Learning genuinely new information and recalling it soon after strengthens encoding skills used in all study.' } };
}
