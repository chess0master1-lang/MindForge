import type { RNG } from '../../core/rng';
import type { ChoiceItem, CustomItem, OrderItem } from '../../core/types';
import { assert, choiceSet, retry, permutations, cap, listAnd, ordinal, range, esc } from '../../core/util';
import { F, V, Not, And, Or, Imp, Iff, Xor, ev, envs, entails, consistent, equivalent, sym, eng, randF, CLAUSES, VARS, atoms } from './logic';
import { shape, svgWrap, type ShapeKind } from '../svg';

/* ───────────────────────────── Syllogisms ───────────────────────────── */
type Q = 'A' | 'E' | 'I' | 'O';
interface Cat { q: Q; x: number; y: number }
// region bitmask: bit0 = S, bit1 = M, bit2 = P
const holds = (c: Cat, model: number) => {
  const regs = range(8).filter((r) => model & (1 << r));
  const inX = (r: number) => !!(r & (1 << c.x)), inY = (r: number) => !!(r & (1 << c.y));
  switch (c.q) {
    case 'A': return !regs.some((r) => inX(r) && !inY(r));
    case 'E': return !regs.some((r) => inX(r) && inY(r));
    case 'I': return regs.some((r) => inX(r) && inY(r));
    case 'O': return regs.some((r) => inX(r) && !inY(r));
  }
};
export const sylValid = (prem: Cat[], concl: Cat) => {
  for (let m = 0; m < 256; m++) if (prem.every((p) => holds(p, m)) && !holds(concl, m)) return false;
  return true;
};
const sentence = (c: Cat, T: string[]) => {
  const X = T[c.x], Y = T[c.y];
  return c.q === 'A' ? `All ${X} are ${Y}` : c.q === 'E' ? `No ${X} are ${Y}` : c.q === 'I' ? `Some ${X} are ${Y}` : `Some ${X} are not ${Y}`;
};
const NONSENSE = ['blickets', 'daxes', 'wugs', 'florps', 'zorbs', 'quills', 'tarns', 'vimps', 'gloms', 'snerds', 'kivas', 'brindles'];
const REALISH = ['pilots', 'chess players', 'violinists', 'engineers', 'gardeners', 'poets', 'surgeons', 'sailors', 'painters', 'runners', 'bakers', 'astronomers', 'linguists', 'farmers', 'jugglers'];
export function genSyllogism(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const T = r.sample(level < 25 ? NONSENSE : r.bool() ? NONSENSE : REALISH, 3);
    const qs: Q[] = ['A', 'E', 'I', 'O'];
    // premise 1 relates S(0) & M(1), premise 2 relates M(1) & P(2), random figure
    const p1: Cat = r.bool() ? { q: r.pick(qs), x: 0, y: 1 } : { q: r.pick(qs), x: 1, y: 0 };
    const p2: Cat = r.bool() ? { q: r.pick(qs), x: 1, y: 2 } : { q: r.pick(qs), x: 2, y: 1 };
    const prem = r.shuffle([p1, p2]);
    const form = level < 12 ? 'judge' : r.pick(['judge', 'choose']);
    if (form === 'judge') {
      const concl: Cat = { q: r.pick(qs), x: 0, y: 2 };
      const valid = sylValid(prem, concl);
      // keep roughly balanced, and favour tempting invalid conclusions at higher levels
      assert(valid || r.bool(level < 20 ? 0.6 : 0.85), 'balance');
      return {
        kind: 'choice', key: 'sy:' + prem.map((p) => p.q + p.x + p.y).join() + concl.q + T.join(), family: 'syllogism-judge', level,
        prompt: 'Does the conclusion follow necessarily from the premises?',
        stimulus: `<div class="argument"><p>${sentence(prem[0], T)}.</p><p>${sentence(prem[1], T)}.</p><p class="concl">Therefore, ${sentence(concl, T).replace(/^./, (c) => c.toLowerCase())}.</p></div><p class="note">“All X are Y” does not imply that any X exist.</p>`,
        choices: ['Valid — it must be true', 'Invalid — it could be false'], answer: valid ? 0 : 1, estSeconds: 35,
        explain: { steps: ['Draw three overlapping circles for the three terms.', `Shade/mark regions according to each premise: “${sentence(prem[0], T)}” and “${sentence(prem[1], T)}”.`, valid ? 'In every diagram consistent with the premises, the conclusion holds.' : 'There is at least one diagram where both premises are true but the conclusion is false — so it does not follow.'], principle: 'Validity concerns form, not content: an argument is valid only if no situation makes all premises true and the conclusion false. Search for a counterexample.' },
      };
    }
    const opts: (Cat | null)[] = [{ q: 'A', x: 0, y: 2 }, { q: 'E', x: 0, y: 2 }, { q: 'I', x: 0, y: 2 }, { q: 'O', x: 0, y: 2 }, { q: 'O', x: 2, y: 0 }];
    const valids = opts.filter((o) => o && sylValid(prem, o));
    assert(valids.length <= 1, 'multiple');
    const choices = [...opts.map((o) => (o ? sentence(o, T) : '')), 'No conclusion about these two terms follows'];
    const ans = valids.length ? opts.indexOf(valids[0]) : 5;
    return {
      kind: 'choice', key: 'syc:' + prem.map((p) => p.q + p.x + p.y).join() + T.join(), family: 'syllogism-choose', level,
      prompt: `What, if anything, follows about ${T[0]} and ${T[2]}?`,
      stimulus: `<div class="argument"><p>${sentence(prem[0], T)}.</p><p>${sentence(prem[1], T)}.</p></div><p class="note">“All X are Y” does not imply that any X exist.</p>`,
      choices, answer: ans, estSeconds: 45,
      explain: { steps: ['Represent the premises in a three-circle diagram.', valids.length ? `In every consistent diagram, “${choices[ans]}” is true.` : 'Every candidate conclusion can be made false in some diagram consistent with the premises.'], principle: 'A conclusion follows only if it is true in all models of the premises. Particular conclusions (“some”) require a particular premise.' },
    };
  });
}

/* ───────────────────────────── Conditional reasoning ───────────────────────────── */
export function genConditional(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const cl = r.sample(CLAUSES, 3);
    const A = cl.map((c) => c[0]), N = cl.map((c) => c[1]);
    const p = V(0), q = V(1), s = V(2);
    type Form = { name: string; prem: F[]; concl: F; text?: string[] };
    const forms: Form[] = [
      { name: 'MP', prem: [Imp(p, q), p], concl: q },
      { name: 'MT', prem: [Imp(p, q), Not(q)], concl: Not(p) },
      { name: 'AC', prem: [Imp(p, q), q], concl: p },
      { name: 'DA', prem: [Imp(p, q), Not(p)], concl: Not(q) },
    ];
    if (level >= 12) forms.push(
      { name: 'HS', prem: [Imp(p, q), Imp(q, s)], concl: Imp(p, s) },
      { name: 'onlyif', prem: [Imp(p, q), Not(q)], concl: Not(p), text: [`${cap(A[0])} only if ${A[1]}`, `${cap(N[1])}`] },
      { name: 'onlyif-AC', prem: [Imp(p, q), q], concl: p, text: [`${cap(A[0])} only if ${A[1]}`, `${cap(A[1])}`] },
      { name: 'unless', prem: [Imp(Not(q), p), Not(p)], concl: q, text: [`${cap(A[0])} unless ${A[1]}`, `${cap(N[0])}`] },
      { name: 'unless-bad', prem: [Imp(Not(q), p), q], concl: Not(p), text: [`${cap(A[0])} unless ${A[1]}`, `${cap(A[1])}`] },
    );
    if (level >= 25) forms.push(
      { name: 'DS', prem: [Or(p, q), Not(p)], concl: q },
      { name: 'chainMT', prem: [Imp(p, q), Imp(q, s), Not(s)], concl: Not(p) },
      { name: 'converse', prem: [Imp(p, q), Imp(q, s), s], concl: p },
      { name: 'iffDA', prem: [Iff(p, q), Not(p)], concl: Not(q) },
      { name: 'orAff', prem: [Or(p, q), p], concl: Not(q) },
      { name: 'contra', prem: [Imp(p, q)], concl: Imp(Not(q), Not(p)) },
      { name: 'contraBad', prem: [Imp(p, q)], concl: Imp(Not(p), Not(q)) },
    );
    const f = r.pick(forms);
    const valid = entails(f.prem, f.concl);
    const txt = f.text || f.prem.map((x) => cap(eng(x, A, N)));
    return {
      kind: 'choice', key: 'cd:' + f.name + A.join(), family: 'conditional-' + f.name, level,
      prompt: 'Assuming the premises are true, does the conclusion necessarily follow?',
      stimulus: `<div class="argument">${txt.map((t) => `<p>${t}.</p>`).join('')}<p class="concl">Therefore, ${eng(f.concl, A, N)}.</p></div>`,
      choices: ['Yes, it must be true', 'No, it does not follow'], answer: valid ? 0 : 1, estSeconds: 25,
      explain: {
        steps: [
          f.name.includes('only') ? '“X only if Y” means: if X, then Y.' : f.name.includes('unless') ? '“X unless Y” means: if not Y, then X.' : 'Translate each premise into “if … then …” form.',
          valid ? 'There is no possible situation in which all premises are true and the conclusion false.' : 'There is a possible situation where every premise is true but the conclusion is false, so the inference is invalid.',
          ({ MP: 'This is modus ponens (affirming the antecedent) — valid.', MT: 'This is modus tollens (denying the consequent) — valid.', AC: 'This is affirming the consequent — a classic fallacy: the consequent could be true for other reasons.', DA: 'This is denying the antecedent — a fallacy: the consequent might still occur another way.', HS: 'Chaining conditionals (hypothetical syllogism) is valid.', DS: 'Disjunctive syllogism: one option is ruled out, so the other must hold — valid.', orAff: '“Or” is inclusive: knowing one disjunct is true tells you nothing about the other.', contra: 'Every conditional is equivalent to its contrapositive.', contraBad: 'The inverse (“if not P then not Q”) is not equivalent to the original conditional.', iffDA: 'With a biconditional, denying one side does deny the other.', converse: 'Knowing the final consequent is true does not let you run the chain backwards.', chainMT: 'Modus tollens applied twice along a chain — valid.' } as Record<string, string>)[f.name.replace(/-.*$/, '')] || '',
        ].filter(Boolean),
        principle: 'A conditional “if P then Q” is only violated when P is true and Q is false. Valid: affirm P or deny Q. Invalid: affirm Q or deny P.',
      },
    };
  });
}

/* ───────────────────────────── Propositional equivalence ───────────────────────────── */
export function genPropositional(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const nv = level < 20 ? 2 : 3;
    const ops: F['t'][] = level < 15 ? ['and', 'or', 'imp'] : ['and', 'or', 'imp', 'iff', 'xor'];
    const target = randF(r, nv, level < 15 ? 2 : 3, ops);
    assert(atoms(target).size >= 2, 'few vars');
    const mode = r.pick(['equiv', 'negation']);
    const goal = mode === 'equiv' ? target : Not(target);
    // candidates: random formulas, keep exactly one equivalent
    let correct: F | null = null;
    for (let i = 0; i < 400 && !correct; i++) { const c = randF(r, nv, 3, ops); if (equivalent(c, goal) && sym(c) !== sym(goal) && sym(c) !== sym(target)) correct = c; }
    assert(correct, 'no equivalent found');
    const ds: F[] = [];
    for (let i = 0; i < 400 && ds.length < 8; i++) { const c = randF(r, nv, 3, ops); if (!equivalent(c, goal)) ds.push(c); }
    // tempting distractors: equivalent to target when asking negation, or common mistakes
    if (mode === 'negation') ds.unshift(target);
    const { choices, answer } = choiceSet(r, correct!, ds, 4, sym);
    return {
      kind: 'choice', key: 'pl:' + mode + sym(target), family: 'prop-' + mode, level,
      prompt: mode === 'equiv' ? 'Which formula is logically equivalent to the one shown?' : 'Which formula is equivalent to the negation of the one shown?',
      stimulus: `<div class="formula">${mode === 'equiv' ? '' : '¬('}${sym(target)}${mode === 'equiv' ? '' : ')'}</div>`,
      choices: choices.map((c) => `<span class="formula sm">${sym(c)}</span>`), answer, estSeconds: 60,
      explain: { steps: ['Useful identities: p → q ≡ ¬p ∨ q;  ¬(p ∧ q) ≡ ¬p ∨ ¬q;  ¬(p ∨ q) ≡ ¬p ∧ ¬q;  p ↔ q ≡ (p → q) ∧ (q → p);  p ⊕ q ≡ ¬(p ↔ q).', `The equivalent formula is ${sym(correct!)} — both have identical truth values in every row of the truth table.`, 'Check a distractor by finding one assignment where it differs.'], principle: 'Two formulas are equivalent when they agree under every assignment of truth values. A single counterexample row disproves equivalence.' },
    };
  });
}

/* ───────────────────────────── Truth tables (interactive) ───────────────────────────── */
export function genTruthTable(rng: RNG, level: number): CustomItem {
  return retry(rng, (r) => {
    const nv = level < 12 ? 2 : 3;
    const ops: F['t'][] = level < 10 ? ['and', 'or'] : level < 25 ? ['and', 'or', 'imp'] : ['and', 'or', 'imp', 'iff', 'xor'];
    const f = randF(r, nv, level < 10 ? 1 : level < 30 ? 2 : 3, ops);
    assert(atoms(f).size === nv && f.t !== 'v' && f.t !== 'not', 'trivial');
    const rows = envs(nv);
    const vals = rows.map((e) => ev(f, e));
    assert(vals.some((x) => x) && vals.some((x) => !x), 'constant');
    return {
      kind: 'custom', view: 'truthtable', key: 'tt:' + sym(f), family: 'truthtable-' + nv, level,
      prompt: 'Complete the truth table for the formula.',
      data: { vars: VARS.slice(0, nv), rows, formula: sym(f), answer: vals },
      estSeconds: 20 + rows.length * 8,
      explain: { steps: ['Evaluate the innermost sub-formulas first, row by row.', '∧ is true only when both sides are true; ∨ is false only when both sides are false; → is false only when the left is true and the right is false; ↔ is true when both sides match; ⊕ when they differ.', `Result column: ${vals.map((x) => (x ? 'T' : 'F')).join(' ')}.`], principle: 'Truth tables give a mechanical decision procedure for validity and equivalence in propositional logic.' },
    };
  });
}

/* ───────────────────────────── Knights and knaves ───────────────────────────── */
type KS = { text: (N: string[]) => string; f: (k: boolean[]) => boolean };
export function genKnights(rng: RNG, level: number): CustomItem {
  return retry(rng, (r) => {
    const n = level < 10 ? 2 : level < 35 ? 3 : 4;
    const names = r.sample(['Ada', 'Bo', 'Cy', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal'], n);
    const stmtFor = (i: number): KS => {
      const others = range(n).filter((j) => j !== i);
      const j = r.pick(others), k = r.pick(others.length > 1 ? others.filter((x) => x !== j) : others);
      const opts: KS[] = [
        { text: (N) => `${N[j]} is a knave.`, f: (x) => !x[j] },
        { text: (N) => `${N[j]} is a knight.`, f: (x) => x[j] },
        { text: (N) => `${N[j]} and I are the same kind.`, f: (x) => x[j] === x[i] },
        { text: (N) => `${N[j]} and I are different kinds.`, f: (x) => x[j] !== x[i] },
        { text: () => `At least one of us is a knave.`, f: (x) => x.some((v) => !v) },
        { text: () => `Exactly one of us is a knight.`, f: (x) => x.filter((v) => v).length === 1 },
      ];
      if (n >= 3) opts.push(
        { text: (N) => `${N[j]} and ${N[k]} are both knights.`, f: (x) => x[j] && x[k] },
        { text: (N) => `Either ${N[j]} or ${N[k]} is a knave.`, f: (x) => !x[j] || !x[k] },
        { text: () => `There are exactly two knights among us.`, f: (x) => x.filter((v) => v).length === 2 },
        { text: (N) => `If ${N[j]} is a knight, then so is ${N[k]}.`, f: (x) => !x[j] || x[k] },
      );
      if (level >= 30) opts.push({ text: () => `I am a knave or ${names[j]} is a knight.`, f: (x) => !x[i] || x[j] });
      return r.pick(opts);
    };
    const speakers = level < 20 ? range(n) : r.sample(range(n), Math.max(n - 1, 2)).sort();
    const stmts = speakers.map((i) => ({ i, s: stmtFor(i) }));
    const sols = envs(n).filter((k) => stmts.every(({ i, s }) => s.f(k) === k[i]));
    assert(sols.length === 1, 'not unique');
    const sol = sols[0];
    return {
      kind: 'custom', view: 'assign', key: 'kk:' + stmts.map(({ i, s }) => i + s.text(names)).join('|'), family: 'knights-' + n, level,
      prompt: 'Knights always tell the truth; knaves always lie. Determine each person’s type.',
      stimulus: `<ul class="quotes">${stmts.map(({ i, s }) => `<li><b>${names[i]}</b> says: “${s.text(names)}”</li>`).join('')}</ul>`,
      data: { rows: names.map((nm) => ({ label: nm, options: ['Knight', 'Knave'] })), answer: sol.map((x) => (x ? 0 : 1)) },
      estSeconds: 40 + n * 25,
      explain: { steps: ['Suppose a speaker is a knight: their statement must be true. Suppose a knave: it must be false.', 'Test each assumption and look for contradictions; keep only the consistent assignment.', `The only consistent assignment: ${names.map((nm, i) => `${nm} is a ${sol[i] ? 'knight' : 'knave'}`).join(', ')}.`], principle: 'Proof by cases with contradiction: a statement made by someone is equivalent to “speaker is a knight ⇔ statement is true”.' },
    };
  });
}

/* ───────────────────────────── Logic grid puzzles ───────────────────────────── */
const GRID_THEMES = [
  { base: ['Ana', 'Ben', 'Chen', 'Dara', 'Emil'], cats: [{ name: 'Pet', vals: ['cat', 'dog', 'parrot', 'rabbit', 'turtle'] }, { name: 'Drink', vals: ['tea', 'coffee', 'juice', 'milk', 'water'] }, { name: 'City', vals: ['Oslo', 'Lima', 'Pune', 'Kyiv', 'Cairo'] }] },
  { base: ['Iris', 'Jon', 'Kai', 'Lea', 'Max'], cats: [{ name: 'Instrument', vals: ['piano', 'flute', 'drums', 'harp', 'violin'] }, { name: 'Colour', vals: ['red', 'blue', 'green', 'gold', 'grey'] }, { name: 'Sport', vals: ['chess', 'tennis', 'rowing', 'judo', 'golf'] }] },
  { base: ['Noor', 'Otto', 'Pia', 'Quin', 'Rosa'], cats: [{ name: 'Job', vals: ['chef', 'nurse', 'pilot', 'judge', 'tailor'] }, { name: 'Car', vals: ['van', 'coupe', 'jeep', 'sedan', 'truck'] }, { name: 'Fruit', vals: ['fig', 'kiwi', 'lime', 'pear', 'plum'] }] },
];
interface GClue { text: string; need: number; ok: (sol: number[][]) => boolean }
export function genLogicGrid(rng: RNG, level: number): CustomItem {
  return retry(rng, (r) => {
    const n = level < 10 ? 3 : level < 40 ? 4 : 5;
    const ordered = level >= 18; // an ordered "Age" category enables comparison clues
    const kc = n === 5 ? 2 : level < 25 ? 2 : 3;
    const th = r.pick(GRID_THEMES);
    const people = th.base.slice(0, n);
    const cats = th.cats.slice(0, kc - (ordered && kc === 3 ? 1 : 0)).map((c) => ({ name: c.name, vals: r.sample(c.vals, n) }));
    if (ordered) cats.push({ name: 'Age', vals: range(n).map((i) => String(20 + i * 5)) });
    const sol = cats.map(() => r.shuffle(range(n))); // sol[c][p] = value index
    const who = (c: number, v: number, s: number[][]) => s[c].indexOf(v);
    const ageC = ordered ? cats.length - 1 : -1;
    const isAge = (c: number) => c === ageC;
    const val = (c: number, v: number) => (isAge(c) ? cats[c].vals[v] : 'the ' + cats[c].vals[v]);
    const pool: GClue[] = [];
    for (let tries = 0; tries < 200; tries++) {
      const t = r.int(0, ordered ? 6 : 4);
      const c1 = r.int(0, cats.length - 1), c2 = r.int(0, cats.length - 1), p = r.int(0, n - 1), q = r.int(0, n - 1);
      const v1 = sol[c1][p];
      if (t === 0) pool.push({ text: isAge(c1) ? `${people[p]} is ${cats[c1].vals[v1]}.` : `${people[p]} has ${val(c1, v1)}.`, need: c1, ok: (s) => s[c1][p] === v1 });
      else if (t === 1) { const w = (v1 + r.int(1, n - 1)) % n; pool.push({ text: isAge(c1) ? `${people[p]} is not ${cats[c1].vals[w]}.` : `${people[p]} does not have ${val(c1, w)}.`, need: c1, ok: (s) => s[c1][p] !== w }); }
      else if (t === 2 && c1 !== c2) {
        const v2 = sol[c2][p];
        const subj = isAge(c1) ? `The person aged ${cats[c1].vals[v1]}` : `The person with ${val(c1, v1)}`;
        const pred = isAge(c2) ? `is ${cats[c2].vals[v2]}` : `also has ${val(c2, v2)}`;
        pool.push({ text: `${subj} ${pred}.`, need: Math.max(c1, c2), ok: (s) => who(c1, v1, s) === who(c2, v2, s) });
      } else if (t === 3 && c1 !== c2 && !isAge(c1) && !isAge(c2)) {
        const w = (sol[c2][p] + r.int(1, n - 1)) % n;
        pool.push({ text: `The person with ${val(c1, v1)} does not have ${val(c2, w)}.`, need: Math.max(c1, c2), ok: (s) => who(c1, v1, s) !== who(c2, w, s) });
      } else if (t === 4 && p !== q && !isAge(c1)) {
        pool.push({ text: `${cap(val(c1, v1))} belongs to either ${people[p]} or ${people[q]}.`, need: c1, ok: (s) => { const w = who(c1, v1, s); return w === p || w === q; } });
      } else if (t === 5 && ordered && p !== q) {
        const ap = sol[ageC][p], aq = sol[ageC][q];
        pool.push({ text: `${people[p]} is ${ap > aq ? 'older' : 'younger'} than ${people[q]}.`, need: ageC, ok: (s) => (ap > aq ? s[ageC][p] > s[ageC][q] : s[ageC][p] < s[ageC][q]) });
      } else if (t === 6 && ordered && p !== q && !isAge(c1)) {
        const d = sol[ageC][p] - sol[ageC][q];
        if (Math.abs(d) === 1 || (level > 45 && Math.abs(d) === 2)) pool.push({ text: `The person with ${val(c1, v1)} is exactly ${5 * Math.abs(d)} years ${d > 0 ? 'older' : 'younger'} than ${people[q]}.`, need: Math.max(c1, ageC), ok: (s) => s[ageC][who(c1, v1, s)] - s[ageC][q] === d });
      }
    }
    const perms = permutations(range(n));
    const countSols = (clues: GClue[], cap2 = 2) => {
      let count = 0; const cur: number[][] = [];
      const byNeed = cats.map((_, c) => clues.filter((cl) => cl.need === c));
      const rec = (c: number) => {
        if (c === cats.length) { count++; return; }
        for (const p of perms) { cur[c] = p; if (byNeed[c].every((cl) => cl.ok(cur))) rec(c + 1); if (count >= cap2) return; }
      };
      rec(0); return count;
    };
    const uniq = new Map<string, GClue>(); pool.forEach((c) => uniq.set(c.text, c));
    const sorted = r.shuffle([...uniq.values()]).sort((a, b) => (level > 30 ? (/ has the | is \d+\.$/.test(a.text) ? 1 : 0) - (/ has the | is \d+\.$/.test(b.text) ? 1 : 0) : 0));
    const chosen: GClue[] = [];
    for (const cl of sorted) { chosen.push(cl); if (chosen.length >= n - 1 && countSols(chosen) === 1) break; }
    assert(countSols(chosen) === 1, 'not unique');
    for (let i = chosen.length - 1; i >= 0; i--) { const test = chosen.filter((_, j) => j !== i); if (countSols(test) === 1) chosen.splice(i, 1); }
    return {
      kind: 'custom', view: 'logicgrid', key: 'lg:' + chosen.map((c) => c.text).sort().join('|'), family: `logicgrid-${n}x${cats.length}`, level,
      prompt: 'Use the clues to find the unique solution. Tap cells to mark ✕ (ruled out) or ● (confirmed), then enter your answer.',
      data: { people, cats: cats.map((c) => ({ name: c.name, vals: c.vals })), clues: r.shuffle(chosen.map((c) => c.text)), answer: sol },
      estSeconds: 60 + chosen.length * 25, timeLimit: 900,
      explain: { steps: ['Mark direct facts first; then eliminate — each value belongs to exactly one person.', 'When a row or column has only one unmarked cell left, it must be ●.', 'Transfer information between categories: if X has A and A goes with B, then X has B.', 'Solution: ' + people.map((pp, i) => `${pp} — ${cats.map((c, ci) => (c.name === 'Age' ? 'age ' : '') + c.vals[sol[ci][i]]).join(', ')}`).join('; ') + '.'], principle: 'Constraint propagation: each deduction narrows the possibilities, and one-to-one matching turns eliminations into confirmations.' },
    };
  });
}

/* ───────────────────────────── Ordering & scheduling ───────────────────────────── */
export function genOrdering(rng: RNG, level: number): OrderItem {
  return retry(rng, (r) => {
    const n = level < 8 ? 4 : level < 30 ? 5 : 6;
    const story = r.pick([
      { items: ['Ava', 'Ben', 'Cleo', 'Dev', 'Eun', 'Finn'], pos: 'seat', before: 'left of', after: 'right of', first: 'leftmost', last: 'rightmost', intro: 'Six friends sit in a row of seats numbered from left to right.', place: (k: number) => `seat ${k}` },
      { items: ['audit', 'backup', 'cleanup', 'deploy', 'email', 'filing'], pos: 'day', before: 'earlier than', after: 'later than', first: 'first', last: 'last', intro: 'Tasks are scheduled one per day on consecutive days.', place: (k: number) => `day ${k}` },
      { items: ['Juno', 'Kip', 'Lior', 'Mina', 'Nils', 'Odile'], pos: 'finish', before: 'ahead of', after: 'behind', first: 'first', last: 'last', intro: 'Runners finish a race with no ties.', place: (k: number) => `${ordinal(k)} place` },
    ]);
    const items = story.items.slice(0, n);
    const sol = r.shuffle(range(n)); // sol[pos] = item
    const at = (perm: number[], it: number) => perm.indexOf(it);
    type C = { text: string; ok: (p: number[]) => boolean };
    const pool: C[] = [];
    for (let i = 0; i < 80; i++) {
      const a = r.int(0, n - 1), b = r.int(0, n - 1); if (a === b) continue;
      const pa = at(sol, a), pb = at(sol, b);
      const t = r.int(0, level < 15 ? 2 : 5);
      if (t === 0) pool.push({ text: `${cap(items[a])} is ${pa < pb ? story.before : story.after} ${items[b]}.`, ok: (p) => (pa < pb ? at(p, a) < at(p, b) : at(p, a) > at(p, b)) });
      else if (t === 1 && Math.abs(pa - pb) === 1) pool.push({ text: `${cap(items[a])} is immediately ${pa < pb ? story.before : story.after} ${items[b]}.`, ok: (p) => at(p, a) - at(p, b) === pa - pb });
      else if (t === 2) pool.push({ text: `${cap(items[a])} is in ${story.place(pa + 1)}.`, ok: (p) => at(p, a) === pa });
      else if (t === 3 && pa !== 0 && pa !== n - 1) pool.push({ text: `${cap(items[a])} is neither ${story.first} nor ${story.last}.`, ok: (p) => at(p, a) !== 0 && at(p, a) !== n - 1 });
      else if (t === 4 && Math.abs(pa - pb) > 1) pool.push({ text: `Exactly ${Math.abs(pa - pb) - 1} ${Math.abs(pa - pb) - 1 === 1 ? 'position separates' : 'positions separate'} ${items[a]} and ${items[b]}.`, ok: (p) => Math.abs(at(p, a) - at(p, b)) === Math.abs(pa - pb) });
      else if (t === 5) { const w = (pa + r.int(1, n - 1)) % n; pool.push({ text: `${cap(items[a])} is not in ${story.place(w + 1)}.`, ok: (p) => at(p, a) !== w }); }
    }
    const perms = permutations(range(n));
    const count = (cs: C[]) => { let c = 0; for (const p of perms) if (cs.every((x) => x.ok(p))) { c++; if (c > 1) break; } return c; };
    const chosen: C[] = [];
    const sorted = level < 15 ? r.shuffle(pool) : r.shuffle(pool).sort((a, b) => (a.text.includes(' in ') && !a.text.includes('not') ? 1 : 0) - (b.text.includes(' in ') && !b.text.includes('not') ? 1 : 0));
    for (const c of sorted) { if (chosen.some((x) => x.text === c.text)) continue; chosen.push(c); if (count(chosen) === 1) break; }
    assert(count(chosen) === 1, 'not unique');
    for (let i = chosen.length - 1; i >= 0; i--) { const t = chosen.filter((_, j) => j !== i); if (count(t) === 1) chosen.splice(i, 1); }
    const shuffled = r.shuffle(range(n));
    const entries = shuffled.map((i) => cap(items[i]));
    const answer = sol.map((it) => shuffled.indexOf(it));
    return {
      kind: 'order', key: 'or:' + chosen.map((c) => c.text).join('|'), family: 'ordering-' + n, level,
      prompt: `Arrange them in order (${story.first} at the top).`,
      stimulus: `<p class="intro">${story.intro.replace('Six', cap(['', '', '', 'Three', 'Four', 'Five', 'Six'][n]))}</p><ul class="premises">${chosen.map((c) => `<li>${c.text}</li>`).join('')}</ul>`,
      entries, answer, estSeconds: 40 + chosen.length * 15,
      explain: { steps: ['Place any item whose position is fixed directly.', 'Use “immediately” and distance clues to form blocks that move together.', 'Test the remaining possibilities against the negative clues.', 'Unique order: ' + sol.map((i) => cap(items[i])).join(' → ') + '.'], principle: 'Build partial structures (blocks, fixed points) before enumerating; it shrinks the search space dramatically.' },
    };
  });
}

/* ───────────────────────────── Constraint satisfaction (number assignment) ───────────────────────────── */
export function genConstraint(rng: RNG, level: number): CustomItem {
  return retry(rng, (r) => {
    const n = level < 10 ? 3 : level < 35 ? 4 : 5;
    const vars = ['A', 'B', 'C', 'D', 'E'].slice(0, n);
    const vals = r.shuffle(range(n, 1)); // each var a distinct number 1..n
    type C = { text: string; ok: (x: number[]) => boolean };
    const pool: C[] = [];
    for (let i = 0; i < 60; i++) {
      const a = r.int(0, n - 1), b = r.int(0, n - 1), c = r.int(0, n - 1);
      if (a === b) continue;
      const t = r.int(0, 5);
      if (t === 0) pool.push({ text: `${vars[a]} ${vals[a] > vals[b] ? '>' : '<'} ${vars[b]}`, ok: (x) => (vals[a] > vals[b] ? x[a] > x[b] : x[a] < x[b]) });
      if (t === 1 && c !== a && c !== b && vals[a] + vals[b] === vals[c]) pool.push({ text: `${vars[a]} + ${vars[b]} = ${vars[c]}`, ok: (x) => x[a] + x[b] === x[c] });
      if (t === 2) pool.push({ text: `${vars[a]} + ${vars[b]} = ${vals[a] + vals[b]}`, ok: (x) => x[a] + x[b] === vals[a] + vals[b] });
      if (t === 3) pool.push({ text: `${vars[a]} is ${vals[a] % 2 ? 'odd' : 'even'}`, ok: (x) => x[a] % 2 === vals[a] % 2 });
      if (t === 4) pool.push({ text: `|${vars[a]} − ${vars[b]}| = ${Math.abs(vals[a] - vals[b])}`, ok: (x) => Math.abs(x[a] - x[b]) === Math.abs(vals[a] - vals[b]) });
      if (t === 5 && level > 20) pool.push({ text: `${vars[a]} × ${vars[b]} ${vals[a] * vals[b] > n + 1 ? '>' : '≤'} ${n + 1}`, ok: (x) => (vals[a] * vals[b] > n + 1 ? x[a] * x[b] > n + 1 : x[a] * x[b] <= n + 1) });
    }
    const perms = permutations(range(n, 1));
    const count = (cs: C[]) => perms.filter((p) => cs.every((c) => c.ok(p))).length;
    const chosen: C[] = [];
    for (const c of r.shuffle(pool)) { if (chosen.some((x) => x.text === c.text)) continue; chosen.push(c); if (count(chosen) === 1) break; }
    assert(count(chosen) === 1, 'not unique');
    for (let i = chosen.length - 1; i >= 0; i--) { const t = chosen.filter((_, j) => j !== i); if (count(t) === 1) chosen.splice(i, 1); }
    return {
      kind: 'custom', view: 'assign', key: 'cs:' + chosen.map((c) => c.text).join('|'), family: 'csp-' + n, level,
      prompt: `Each letter is a different whole number from 1 to ${n}. Find the unique assignment.`,
      stimulus: `<ul class="equations">${chosen.map((c) => `<li>${c.text}</li>`).join('')}</ul>`,
      data: { rows: vars.map((v) => ({ label: v, options: range(n, 1).map(String) })), answer: vals.map((x) => x - 1) },
      estSeconds: 40 + chosen.length * 15,
      explain: { steps: ['List the possible values of each letter and strike out those excluded by each constraint.', 'Use the all-different rule: once a value is fixed, remove it from every other letter.', 'Solution: ' + vars.map((v, i) => `${v} = ${vals[i]}`).join(', ') + '.'], principle: 'Constraint satisfaction combines domain reduction (eliminating values) with case analysis when progress stalls.' },
    };
  });
}

/* ───────────────────────────── Contradiction detection ───────────────────────────── */
export function genContradiction(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    void 0;
    const nv = level < 20 ? 3 : 4, k = level < 15 ? 4 : 5;
    const cl = r.sample(CLAUSES, nv);
    const A = cl.map((c) => c[0]), N = cl.map((c) => c[1]);
    const ops: F['t'][] = ['and', 'or', 'imp'];
    const fs: F[] = Array.from({ length: k }, () => randF(r, nv, level < 25 ? 1 : 2, ops));
    assert(!consistent(fs), 'consistent set');
    const culprits = range(k).filter((i) => consistent(fs.filter((_, j) => j !== i)));
    assert(culprits.length === 1, 'not unique culprit');
    assert(fs.every((f) => consistent([f])), 'self-contradiction');
    assert(new Set(fs.map((f) => sym(f))).size === k, 'dupe');
    return {
      kind: 'choice', key: 'ct:' + fs.map((f) => sym(f)).join('|'), family: 'contradiction', level,
      prompt: 'These statements cannot all be true. Removing exactly one of them makes the rest consistent. Which one?',
      choices: fs.map((f) => cap(eng(f, A, N)) + '.'), answer: culprits[0], estSeconds: 60 + k * 10,
      explain: { steps: ['Look for statements that fix a fact outright, then follow what they force through the conditionals.', `Without statement ${culprits[0] + 1}, there is an assignment of facts satisfying all the others; with it, none exists.`, 'Removing any other statement leaves the set still inconsistent.'], principle: 'A set is inconsistent when no possible situation satisfies all members. Locate the minimal conflicting core.' },
    };
  }, 400);
}

/* ───────────────────────────── Necessary & sufficient conditions ───────────────────────────── */
export function genNecSuff(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const pairs: [string, string, string][] = [
      ['having a valid ticket', 'boarding the train', 'a passenger'], ['being over 18', 'voting in the election', 'a citizen'], ['passing the exam', 'receiving the certificate', 'a student'],
      ['having oxygen', 'a fire burning', 'the room'], ['practising daily', 'mastering the piece', 'the pianist'], ['a key card', 'entering the lab', 'an employee'],
      ['rain falling', 'the match being cancelled', 'the tournament'], ['completing the training', 'operating the crane', 'a worker'], ['submitting by Friday', 'being reviewed this month', 'an application'],
      ['a quorum being present', 'the vote being binding', 'a meeting'], ['scoring above 90', 'earning a distinction', 'a student'], ['holding a licence', 'driving the bus', 'a driver'],
      ['the fuse being intact', 'the lamp lighting up', 'a circuit'],
      ['a signed consent form', 'joining the study', 'a volunteer'], ['the password being correct', 'the account opening', 'a login'], ['a two-thirds majority', 'the amendment passing', 'a parliament'],
      ['the seed receiving water', 'the seed germinating', 'a garden'], ['being registered', 'competing in the final', 'an athlete'], ['the bridge being inspected', 'the bridge reopening', 'a city'],
      ['a full tank of fuel', 'completing the flight', 'a pilot'], ['a valid passport', 'crossing the border', 'a traveller'], ['an invitation', 'attending the gala', 'a guest'],
    ];
    const [X, Y] = r.pick(pairs);
    const type = r.pick(['nec', 'suff', ...(level > 20 ? ['both'] : [])]);
    const stem = type === 'nec' ? `${cap(X)} is necessary for ${Y}.` : type === 'suff' ? `${cap(X)} is sufficient for ${Y}.` : `${cap(X)} is necessary and sufficient for ${Y}.`;
    const xx = V(0), yy = V(1);
    const meaning: F = type === 'nec' ? Imp(yy, xx) : type === 'suff' ? Imp(xx, yy) : Iff(xx, yy);
    const optsF: [string, F][] = [
      [`If ${Y} occurs, then ${X} is the case.`, Imp(yy, xx)],
      [`If ${X} is the case, then ${Y} occurs.`, Imp(xx, yy)],
      [`Without ${X}, ${Y} cannot occur.`, Imp(Not(xx), Not(yy))],
      [`Without ${X}, ${Y} still might occur.`, Not(Imp(Not(xx), Not(yy)))],
      [`If ${Y} does not occur, then ${X} is not the case.`, Imp(Not(yy), Not(xx))],
      [`${cap(X)} guarantees ${Y}, and ${Y} requires ${X}.`, Iff(xx, yy)],
    ];
    const correct = optsF.filter(([, f]) => equivalent(f, meaning));
    const wrong = optsF.filter(([, f]) => !entails([meaning], f));
    assert(correct.length >= 1 && wrong.length >= 3, 'options');
    const ans = r.pick(correct);
    const { choices, answer } = choiceSet(r, ans, r.shuffle(wrong), 4, (x) => x[0]);
    return {
      kind: 'choice', key: 'ns:' + type + X + ans[0], family: 'necsuff-' + type, level,
      prompt: 'Which statement means the same as the one shown?',
      stimulus: `<div class="argument"><p>${stem}</p></div>`,
      choices: choices.map((c) => c[0]), answer, estSeconds: 30,
      explain: { steps: ['“X is sufficient for Y” = if X then Y.', '“X is necessary for Y” = if Y then X  (equivalently: if not X, then not Y).', `So the statement means: ${ans[0]}`], principle: 'Necessary conditions are what the outcome requires; sufficient conditions are what guarantees it. Confusing the two is one of the most common reasoning errors.' },
    };
  });
}

/* ───────────────────────────── Predicate logic (quantifiers over a visual world) ───────────────────────────── */
interface Ob { s: ShapeKind; c: number; big: boolean; x: number }
const WSH: ShapeKind[] = ['circle', 'square', 'triangle'];
const COL = ['red', 'blue', 'green'];
const COLV = ['var(--c-red)', 'var(--c-blue)', 'var(--c-green)'];
export function genPredicate(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const n = level < 15 ? 5 : 7;
    const world: Ob[] = range(n).map((i) => ({ s: r.pick(WSH), c: r.int(0, 2), big: r.bool(), x: i }));
    type St = { text: string; v: boolean };
    const P = () => {
      const t = r.int(0, 2);
      if (t === 0) { const s = r.pick(WSH); return { pl: s + 's', sg: s, pred: s + 's', predSg: 'a ' + s, f: (o: Ob) => o.s === s }; }
      if (t === 1) { const c = r.int(0, 2); return { pl: COL[c] + ' shapes', sg: COL[c] + ' shape', pred: COL[c], predSg: COL[c], f: (o: Ob) => o.c === c }; }
      const b = r.bool(); const w = b ? 'large' : 'small';
      return { pl: w + ' shapes', sg: w + ' shape', pred: w, predSg: w, f: (o: Ob) => o.big === b };
    };
    const mk = (): St => {
      const A = P(), B = P();
      const t = r.int(0, level < 20 ? 3 : 7);
      const As = world.filter(A.f);
      switch (t) {
        case 0: return { text: `All ${A.pl} are ${B.pred}.`, v: As.every(B.f) };
        case 1: return { text: `Some ${A.sg} is ${B.predSg}.`, v: As.some(B.f) };
        case 2: return { text: `No ${A.sg} is ${B.predSg}.`, v: !As.some(B.f) };
        case 3: { const k = r.int(1, 3); return { text: `There ${k === 1 ? 'is' : 'are'} exactly ${k} ${k === 1 ? A.sg : A.pl}.`, v: As.length === k }; }
        case 4: return { text: `Every ${A.sg} is to the left of some ${B.sg}.`, v: As.every((a) => world.some((b) => B.f(b) && b.x > a.x)) };
        case 5: return { text: `Some ${A.sg} is to the right of every ${B.sg}.`, v: As.some((a) => world.filter(B.f).every((b) => b.x < a.x)) };
        case 6: return { text: `Every ${A.sg} is next to a ${B.sg}.`, v: As.every((a) => world.some((b) => B.f(b) && Math.abs(b.x - a.x) === 1)) };
        default: return { text: `At most one ${A.sg} is ${B.predSg}.`, v: As.filter(B.f).length <= 1 };
      }
    };
    const sts: St[] = []; for (let i = 0; i < 40 && sts.length < 12; i++) { const s = mk(); if (!sts.some((x) => x.text === s.text)) sts.push(s); }
    const trues = sts.filter((s) => s.v), falses = sts.filter((s) => !s.v);
    const askTrue = r.bool();
    const [good, bad] = askTrue ? [trues, falses] : [falses, trues];
    assert(good.length >= 1 && bad.length >= 3, 'balance');
    const { choices, answer } = choiceSet(r, good[0], bad, 4, (x) => x.text);
    let g = '';
    world.forEach((o, i) => { g += `<g style="color:${COLV[o.c]}">${shape(o.s, 30 + i * 52, 40, o.big ? 20 : 11, 'solid')}</g>`; });
    return {
      kind: 'choice', key: 'pr:' + world.map((o) => o.s[0] + o.c + +o.big).join('') + answer + askTrue, family: 'predicate', level,
      prompt: `Which statement is ${askTrue ? 'TRUE' : 'FALSE'} of this row of shapes?`,
      stimulus: svgWrap(g, n * 52 + 8, 80, 'fig world'),
      choices: choices.map((c) => c.text), answer, estSeconds: 45,
      explain: { steps: ['“All A are B” is false if you can find one A that is not B (and true if there are no A at all).', '“Some A is B” needs one witness; “No A is B” needs zero.', 'For nested quantifiers (“every … some …”), check each A in turn for a suitable B.', `Correct: “${good[0].text}”`], principle: 'Quantified statements are evaluated by searching for witnesses (for “some”) or counterexamples (for “all”). Quantifier order changes meaning.' },
    };
  });
}

/* ───────────────────────────── Formal validity & multi-premise deduction ───────────────────────────── */
export function genValidity(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const nv = level < 20 ? 3 : 4, np = level < 15 ? 2 : level < 40 ? 3 : 4;
    const ops: F['t'][] = level < 25 ? ['and', 'or', 'imp'] : ['and', 'or', 'imp', 'iff'];
    const prem = range(np).map(() => randF(r, nv, 1 + (level > 35 ? 1 : 0), ops));
    assert(consistent(prem), 'inconsistent premises');
    const concl = randF(r, nv, 1, ops);
    const valid = entails(prem, concl);
    assert(!entails([], concl), 'tautology');
    assert(valid || r.bool(0.8), 'balance');
    const symbolic = level >= 30 && r.bool(0.5);
    const cl = r.sample(CLAUSES, nv); const A = cl.map((c) => c[0]), N = cl.map((c) => c[1]);
    const show = (f: F) => (symbolic ? `<span class="formula sm">${sym(f)}</span>` : cap(eng(f, A, N)) + '.');
    return {
      kind: 'choice', key: 'va:' + prem.map((f) => sym(f)).join(',') + sym(concl), family: 'validity-' + np, level,
      prompt: 'Is this argument valid?',
      stimulus: `<div class="argument">${prem.map((p) => `<p>${show(p)}</p>`).join('')}<p class="concl">∴ ${show(concl)}</p></div>`,
      choices: ['Valid', 'Invalid'], answer: valid ? 0 : 1, estSeconds: 40 + np * 15,
      explain: { steps: ['Try to construct a counterexample: make the conclusion false, then see if every premise can still be true.', valid ? 'Every attempt fails: whenever the conclusion is false, some premise is false. The argument is valid.' : 'A counterexample exists: ' + (() => { const n = Math.max(nv, 1); const e = envs(n).find((e) => prem.every((p) => ev(p, e)) && !ev(concl, e))!; return range(n).map((i) => (symbolic ? `${VARS[i]} = ${e[i] ? 'T' : 'F'}` : e[i] ? A[i] : N[i])).join('; ') + '.'; })()], principle: 'The counterexample method: an argument is invalid exactly when the premises can all be true while the conclusion is false.' },
    };
  });
}
export function genMultiPremise(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const nv = level < 25 ? 3 : 4, np = level < 20 ? 3 : 4;
    const cl = r.sample(CLAUSES, nv); const A = cl.map((c) => c[0]), N = cl.map((c) => c[1]);
    const prem = range(np).map(() => randF(r, nv, 1, ['and', 'or', 'imp']));
    assert(consistent(prem), 'inconsistent');
    const cands: F[] = [];
    for (let i = 0; i < nv; i++) { cands.push(V(i), Not(V(i))); }
    for (let i = 0; i < 30; i++) cands.push(randF(r, nv, 1, ['and', 'or', 'imp']));
    const follows = cands.filter((c) => entails(prem, c) && !entails([], c) && !prem.some((p) => equivalent(p, c)));
    const nots = cands.filter((c) => !entails(prem, c) && consistent([...prem, c]));
    assert(follows.length >= 1 && nots.length >= 3, 'options');
    const { choices, answer } = choiceSet(r, follows[0], r.shuffle(nots), 4, sym);
    return {
      kind: 'choice', key: 'mp:' + prem.map((f) => sym(f)).join(','), family: 'multipremise-' + np, level,
      prompt: 'Which statement must be true if all the premises are true?',
      stimulus: `<ul class="premises">${prem.map((p) => `<li>${cap(eng(p, A, N))}.</li>`).join('')}</ul>`,
      choices: choices.map((c) => cap(eng(c, A, N)) + '.'), answer, estSeconds: 50 + np * 15,
      explain: { steps: ['Find premises that settle a fact outright, then propagate through the conditionals and disjunctions.', `“${cap(eng(follows[0], A, N))}” holds in every situation where all premises are true.`, 'Each other option is consistent with the premises but not forced by them.'], principle: 'Distinguish what is necessarily true from what is merely possible given the evidence.' },
    };
  });
}

/* ───────────────────────────── Proof construction (inference rules) ───────────────────────────── */
export function genProof(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const perm = r.shuffle([0, 1, 2, 3]);
    const p = V(perm[0]), q = V(perm[1]), s = V(perm[2]), t = V(perm[3]);
    type Step = { f: F; just: string; rule?: string };
    const rules = ['Modus ponens', 'Modus tollens', 'Hypothetical syllogism', 'Disjunctive syllogism', 'Simplification', 'Conjunction', 'Addition', 'Contraposition', 'De Morgan'];
    const templates: (() => Step[])[] = [
      () => [{ f: Imp(p, q), just: 'Premise' }, { f: Imp(q, s), just: 'Premise' }, { f: p, just: 'Premise' }, { f: q, just: '1, 3', rule: 'Modus ponens' }, { f: s, just: '2, 4', rule: 'Modus ponens' }],
      () => [{ f: Imp(p, q), just: 'Premise' }, { f: Not(q), just: 'Premise' }, { f: Not(p), just: '1, 2', rule: 'Modus tollens' }],
      () => [{ f: Or(p, q), just: 'Premise' }, { f: Not(p), just: 'Premise' }, { f: q, just: '1, 2', rule: 'Disjunctive syllogism' }, { f: Or(q, s), just: '3', rule: 'Addition' }],
      () => [{ f: And(p, q), just: 'Premise' }, { f: Imp(q, s), just: 'Premise' }, { f: q, just: '1', rule: 'Simplification' }, { f: s, just: '2, 3', rule: 'Modus ponens' }, { f: p, just: '1', rule: 'Simplification' }, { f: And(p, s), just: '4, 5', rule: 'Conjunction' }],
      () => [{ f: Imp(p, q), just: 'Premise' }, { f: Imp(q, s), just: 'Premise' }, { f: Imp(p, s), just: '1, 2', rule: 'Hypothetical syllogism' }, { f: Imp(Not(s), Not(p)), just: '3', rule: 'Contraposition' }],
      () => [{ f: Not(Or(p, q)), just: 'Premise' }, { f: And(Not(p), Not(q)), just: '1', rule: 'De Morgan' }, { f: Not(q), just: '2', rule: 'Simplification' }, { f: Imp(s, q), just: 'Premise' }, { f: Not(s), just: '3, 4', rule: 'Modus tollens' }],
      () => [{ f: Imp(p, And(q, s)), just: 'Premise' }, { f: p, just: 'Premise' }, { f: And(q, s), just: '1, 2', rule: 'Modus ponens' }, { f: s, just: '3', rule: 'Simplification' }, { f: Imp(s, t), just: 'Premise' }, { f: t, just: '4, 5', rule: 'Modus ponens' }],
      () => [{ f: Or(Not(p), q), just: 'Premise' }, { f: p, just: 'Premise' }, { f: q, just: '1, 2', rule: 'Disjunctive syllogism' }, { f: Imp(q, Not(s)), just: 'Premise' }, { f: Not(s), just: '3, 4', rule: 'Modus ponens' }],
    ];
    const pool = level < 15 ? templates.slice(0, 3) : templates;
    const steps = r.pick(pool)();
    // validate each derived step semantically
    steps.forEach((st, i) => { if (st.rule) assert(entails(steps.slice(0, i).map((x) => x.f), st.f), 'invalid step'); });
    const derived = steps.map((s, i) => i).filter((i) => steps[i].rule);
    const hideI = r.pick(derived);
    const ans = steps[hideI].rule!;
    // rename variables for variety
    const { choices, answer } = choiceSet(r, ans, r.shuffle(rules), 5);
    return {
      kind: 'choice', key: 'pf:' + steps.map((s) => sym(s.f)).join(',') + hideI, family: 'proof', level,
      prompt: `Which inference rule justifies step ${hideI + 1}?`,
      stimulus: `<table class="proof">${steps.map((s, i) => `<tr${i === hideI ? ' class="hl"' : ''}><td>${i + 1}.</td><td class="formula sm">${sym(s.f)}</td><td>${i === hideI ? '<b>?</b>' + (s.just ? ' (' + s.just + ')' : '') : s.rule ? s.rule + ' (' + s.just + ')' : s.just}</td></tr>`).join('')}</table>`,
      choices, answer, estSeconds: 40,
      explain: { steps: ['Look at which earlier lines the step uses and how its form relates to them.', `Step ${hideI + 1} (${sym(steps[hideI].f)}) follows by ${ans}.`, ({ 'Modus ponens': 'From P → Q and P, infer Q.', 'Modus tollens': 'From P → Q and ¬Q, infer ¬P.', 'Hypothetical syllogism': 'From P → Q and Q → R, infer P → R.', 'Disjunctive syllogism': 'From P ∨ Q and ¬P, infer Q.', Simplification: 'From P ∧ Q, infer P (or Q).', Conjunction: 'From P and Q, infer P ∧ Q.', Addition: 'From P, infer P ∨ Q.', Contraposition: 'P → Q is equivalent to ¬Q → ¬P.', 'De Morgan': '¬(P ∨ Q) ≡ ¬P ∧ ¬Q and ¬(P ∧ Q) ≡ ¬P ∨ ¬Q.' } as Record<string, string>)[ans]], principle: 'A formal proof is a chain where each line follows from earlier lines by a truth-preserving rule. Knowing the rules lets you plan proofs backwards from the goal.' },
    };
  });
}

/* ───────────────────────────── Elimination (liars) puzzles ───────────────────────────── */
export function genElimination(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const n = level < 15 ? 3 : level < 40 ? 4 : 5;
    const names = r.sample(['Adler', 'Brook', 'Cruz', 'Dahl', 'Ekko', 'Ford', 'Gray'], n);
    const truthMode = r.pick(level < 20 ? ['oneLiar', 'oneTruth'] : ['oneLiar', 'oneTruth', 'twoLiars']);
    type S = { text: string; f: (culprit: number) => boolean };
    const stmt = (i: number): S => {
      const j = r.pick(range(n).filter((x) => x !== i)), k = r.int(0, n - 1);
      const opts: S[] = [
        { text: `${names[j]} did it.`, f: (c) => c === j },
        { text: `I didn't do it.`, f: (c) => c !== i },
        { text: `${names[j]} didn't do it.`, f: (c) => c !== j },
      ];
      if (k !== j) opts.push({ text: `It was either ${names[j]} or ${names[k]}.`, f: (c) => c === j || c === k });
      return r.pick(opts);
    };
    const st = range(n).map(stmt);
    const liarsOk = (c: number) => { const truths = st.map((s) => s.f(c)); const lies = truths.filter((x) => !x).length; return truthMode === 'oneLiar' ? lies === 1 : truthMode === 'oneTruth' ? lies === n - 1 : lies === 2; };
    const sols = range(n).filter(liarsOk);
    assert(sols.length === 1, 'not unique');
    const c = sols[0];
    const cond = truthMode === 'oneLiar' ? 'Exactly one of them is lying.' : truthMode === 'oneTruth' ? 'Exactly one of them is telling the truth.' : 'Exactly two of them are lying.';
    return {
      kind: 'choice', key: 'el:' + st.map((s) => s.text).join('|') + truthMode, family: 'elimination-' + truthMode, level,
      prompt: `One of the suspects broke the vase. ${cond} Who did it?`,
      stimulus: `<ul class="quotes">${st.map((s, i) => `<li><b>${names[i]}</b>: “${s.text}”</li>`).join('')}</ul>`,
      choices: names, answer: c, estSeconds: 40 + n * 15,
      explain: { steps: ['Try each suspect as the culprit in turn.', 'For each hypothesis, count how many statements would be true.', `Only if ${names[c]} is the culprit does the count match the condition (“${cond}”).`], principle: 'Hypothesis elimination: assume, derive consequences, discard hypotheses that contradict the given constraints.' },
    };
  });
}

export { esc, listAnd, Xor };
