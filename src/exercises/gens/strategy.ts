import type { RNG } from '../../core/rng';
import type { ChoiceItem, CustomItem, MultiItem, NumericItem } from '../../core/types';
import { assert, retry, range, gcd, choiceSet } from '../../core/util';

/* ───────── Water jugs (multi-step planning) ───────── */
export function jugBFS(a: number, b: number, t: number): number {
  const seen = new Set<string>(['0,0']); let fr: [number, number][] = [[0, 0]];
  for (let d = 0; d < 60; d++) {
    if (fr.some(([x, y]) => x === t || y === t)) return d;
    const nx: [number, number][] = [];
    for (const [x, y] of fr) {
      const p1 = Math.min(x, b - y), p2 = Math.min(y, a - x);
      for (const s of [[a, y], [x, b], [0, y], [x, 0], [x - p1, y + p1], [x + p2, y - p2]] as [number, number][]) { const k = s.join(); if (!seen.has(k)) { seen.add(k); nx.push(s); } }
    }
    fr = nx;
  }
  return -1;
}
export function genJugs(rng: RNG, level: number): CustomItem {
  return retry(rng, (r) => {
    const a = r.int(3, 5 + Math.floor(level / 8)), b = r.int(a + 1, a + 4 + Math.floor(level / 6));
    const t = r.int(1, b - 1);
    assert(t % gcd(a, b) === 0 && t !== a, 'impossible');
    const d = jugBFS(a, b, t);
    assert(d >= Math.min(8, 2 + Math.floor(level / 10)), 'too easy');
    return { kind: 'custom', view: 'jugs', key: 'jg:' + a + b + t, family: 'jugs', level, prompt: `Using a ${a}-litre and a ${b}-litre jug (no markings), measure exactly ${t} litres.`, data: { a, b, t, optimal: d }, estSeconds: 40 + d * 6,
      explain: { steps: [`The shortest solution takes ${d} steps.`, 'Useful moves repeat: fill one jug, pour into the other, empty the other when full — the amounts left behind step through multiples of the jug sizes.'], principle: 'Means–ends analysis: keep track of the state space and the gap to the goal; recognising a repeating cycle makes the solution systematic.' } };
  });
}

/* ───────── Knapsack optimisation ───────── */
export function genKnapsack(rng: RNG, level: number): MultiItem {
  return retry(rng, (r) => {
    const n = level < 15 ? 5 : level < 40 ? 6 : 8;
    const names = ['tent', 'stove', 'camera', 'rope', 'map', 'book', 'radio', 'first-aid kit', 'binoculars', 'lantern'];
    const items = r.sample(names, n).map((nm) => ({ nm, w: r.int(1, 9), v: r.int(2, 20) }));
    const cap = Math.round(items.reduce((s, x) => s + x.w, 0) * r.float(0.4, 0.6));
    let best = -1, bestSets: number[] = [];
    for (let m = 0; m < 1 << n; m++) { let w = 0, v = 0; for (let i = 0; i < n; i++) if (m & (1 << i)) { w += items[i].w; v += items[i].v; } if (w <= cap) { if (v > best) { best = v; bestSets = [m]; } else if (v === best) bestSets.push(m); } }
    assert(bestSets.length === 1, 'tie');
    const sel = range(n).filter((i) => bestSets[0] & (1 << i));
    // greedy-by-ratio must fail at higher levels (so the item requires real optimisation)
    if (level > 20) { const order = range(n).sort((x, y) => items[y].v / items[y].w - items[x].v / items[x].w); let w = 0, v = 0; for (const i of order) if (w + items[i].w <= cap) { w += items[i].w; v += items[i].v; } assert(v < best, 'greedy works'); }
    return { kind: 'multi', key: 'ks:' + items.map((x) => x.nm + x.w + x.v).join() + cap, family: 'knapsack-' + n, level, prompt: `Choose items with total weight at most ${cap} kg to maximise total value.`, choices: items.map((x) => `${x.nm} — ${x.w} kg, value ${x.v}`), answers: sel, estSeconds: 60 + n * 10,
      explain: { steps: [`Best total value: ${best} (weight ${sel.reduce((s, i) => s + items[i].w, 0)} kg): ${sel.map((i) => items[i].nm).join(', ')}.`, 'Picking by best value-per-kilo first is a good heuristic but can miss the optimum when capacity is left unused.'], principle: 'Optimisation under constraints: heuristics are fast but not always optimal; systematic comparison of combinations guarantees the best answer.' } };
  });
}

/* ───────── Game theory (2×2 games) ───────── */
export function genGameTheory(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const P = range(2).map(() => range(2).map(() => [r.int(0, 9), r.int(0, 9)] as [number, number]));
    const rowBest = (c: number) => (P[0][c][0] > P[1][c][0] ? [0] : P[0][c][0] < P[1][c][0] ? [1] : [0, 1]);
    const colBest = (rr: number) => (P[rr][0][1] > P[rr][1][1] ? [0] : P[rr][0][1] < P[rr][1][1] ? [1] : [0, 1]);
    const ne: string[] = []; for (const rr of [0, 1]) for (const c of [0, 1]) if (rowBest(c).includes(rr) && colBest(rr).includes(c)) ne.push(rr + '' + c);
    const labels = ['Up–Left', 'Up–Right', 'Down–Left', 'Down–Right'];
    const q = level < 25 ? 'ne' : r.pick(['ne', 'dominant']);
    if (q === 'ne') {
      assert(ne.length === 1 || (ne.length === 0 && level > 15), 'ne count');
      const ans = ne.length ? ['00', '01', '10', '11'].indexOf(ne[0]) : 4;
      return { kind: 'choice', key: 'gt:' + P.flat(2).join(), family: 'game-ne', level, prompt: 'Payoffs are (Row, Column). Which outcome is a pure-strategy Nash equilibrium?', stimulus: tbl(P), choices: [...labels, 'There is no pure-strategy equilibrium'], answer: ans,
        estSeconds: 50, explain: { steps: ['For each column choice, mark Row’s best reply; for each row choice, mark Column’s best reply.', ne.length ? `${labels[ans]} is a mutual best reply: neither player gains by changing alone.` : 'No cell is a best reply for both players at once.'], principle: 'A Nash equilibrium is a pair of strategies where each is a best response to the other.' } };
    }
    const rowDom = rowBest(0).length === 1 && rowBest(1).length === 1 && rowBest(0)[0] === rowBest(1)[0] ? rowBest(0)[0] : -1;
    assert(rowDom >= 0 || r.bool(0.3), 'balance');
    return { kind: 'choice', key: 'gd:' + P.flat(2).join(), family: 'game-dominant', level, prompt: 'Payoffs are (Row, Column). Does Row have a strictly dominant strategy?', stimulus: tbl(P), choices: ['Yes — Up', 'Yes — Down', 'No'], answer: rowDom === -1 ? 2 : rowDom,
      estSeconds: 35, explain: { steps: ['Compare Row’s payoffs for Up vs Down in each column separately.', rowDom >= 0 ? `${rowDom ? 'Down' : 'Up'} gives Row more whatever Column does.` : 'Row’s better choice depends on Column’s choice, so there is no dominant strategy.'], principle: 'A dominant strategy is best regardless of what others do — the simplest form of strategic reasoning.' } };
  });
}
const tbl = (P: [number, number][][]) => `<table class="ct game"><tr><th></th><th>Left</th><th>Right</th></tr>${['Up', 'Down'].map((rn, i) => `<tr><th>${rn}</th>${P[i].map(([a, b]) => `<td>(${a}, ${b})</td>`).join('')}</tr>`).join('')}</table>`;

/* ───────── Decision trees ───────── */
export function genDecisionTree(rng: RNG, level: number): NumericItem {
  return retry(rng, (r) => {
    const mkOpt = () => { const p = r.pick([0.2, 0.25, 0.4, 0.5, 0.6, 0.75, 0.8]); const win = r.int(5, 30) * 10, lose = -r.int(0, 15) * 10; const cost = r.int(0, 5) * 10; return { p, win, lose, cost, ev: p * win + (1 - p) * lose - cost }; };
    const A = mkOpt(), B = mkOpt(); const safe = r.int(0, 10) * 10;
    const best = Math.max(A.ev, B.ev, safe);
    assert([A.ev, B.ev, safe].filter((x) => Math.abs(x - best) < 1e-9).length === 1, 'tie');
    const desc = (o: typeof A, nm: string) => `<li><b>${nm}</b>: costs ${o.cost}; then ${o.p * 100}% chance of ${o.win}, otherwise ${o.lose}.</li>`;
    return { kind: 'numeric', key: 'dt:' + [A, B].map((o) => Object.values(o).join()).join('|') + safe, family: 'dectree', level, prompt: 'Choose the option with the highest expected value. What is that expected value?', stimulus: `<ul class="premises">${desc(A, 'Project A')}${desc(B, 'Project B')}<li><b>Safe option</b>: a guaranteed ${safe}.</li></ul>`, answer: Math.round(best * 100) / 100, tolerance: 0.01, estSeconds: 60,
      explain: { steps: [`A: ${A.p}×${A.win} + ${(1 - A.p).toFixed(2)}×${A.lose} − ${A.cost} = ${A.ev}.`, `B: ${B.p}×${B.win} + ${(1 - B.p).toFixed(2)}×${B.lose} − ${B.cost} = ${B.ev}.`, `Safe: ${safe}. Best: ${best}.`], principle: 'Fold back a decision tree: compute expected values at chance nodes, then choose the maximum at decision nodes.' } };
  });
}

/* ───────── Algorithmic thinking (trace a program) ───────── */
export function genAlgorithm(rng: RNG, level: number): NumericItem {
  return retry(rng, (r) => {
    const t = r.int(0, level < 15 ? 2 : 5);
    let code = '', out = 0;
    if (t === 0) { const a = r.int(1, 5), n = r.int(3, 6), k = r.int(2, 4); code = `x ← ${a}\nrepeat ${n} times:\n    x ← x + ${k}\noutput x`; out = a + n * k; }
    else if (t === 1) { const a = r.int(1, 4), n = r.int(3, 5); let x = a, s = 0; for (let i = 0; i < n; i++) { s += x; x *= 2; } code = `x ← ${a}\ns ← 0\nrepeat ${n} times:\n    s ← s + x\n    x ← x × 2\noutput s`; out = s; }
    else if (t === 2) { const a = r.int(20, 200); let x = a, c = 0; while (x > 1) { x = Math.floor(x / 2); c++; } code = `x ← ${a}\ncount ← 0\nwhile x > 1:\n    x ← floor(x / 2)\n    count ← count + 1\noutput count`; out = c; }
    else if (t === 3) { const a = r.int(5, 30); let x = a, c = 0; while (x !== 1 && c < 200) { x = x % 2 ? 3 * x + 1 : x / 2; c++; } assert(c < 40, 'long'); code = `x ← ${a}\nsteps ← 0\nwhile x ≠ 1:\n    if x is even: x ← x / 2\n    else: x ← 3x + 1\n    steps ← steps + 1\noutput steps`; out = c; }
    else if (t === 4) { const n = r.int(3, 6), m = r.int(2, 5); let c = 0; for (let i = 1; i <= n; i++) for (let j = i; j <= m + i; j++) c++; code = `count ← 0\nfor i from 1 to ${n}:\n    for j from i to i + ${m}:\n        count ← count + 1\noutput count`; out = c; }
    else { const arr = range(r.int(5, 7)).map(() => r.int(1, 30)); let a = arr.slice(), sw = 0; for (let i = 0; i < a.length - 1; i++) if (a[i] > a[i + 1]) { [a[i], a[i + 1]] = [a[i + 1], a[i]]; sw++; } code = `list ← [${arr.join(', ')}]\nswaps ← 0\nfor i from 1 to length − 1:\n    if list[i] > list[i+1]:\n        swap list[i] and list[i+1]\n        swaps ← swaps + 1\noutput swaps`; out = sw; void a; }
    return { kind: 'numeric', key: 'al:' + code, family: 'algo-' + t, level, prompt: 'What does this program output?', stimulus: `<pre class="code">${code}</pre>`, answer: out, estSeconds: 45 + t * 10,
      explain: { steps: ['Trace the variables in a table, one row per iteration.', `Output: ${out}.`], principle: 'Tracing code builds precise, step-by-step reasoning about state — the core of algorithmic thinking.' } };
  });
}

/* ───────── Nim (strategic foresight vs an optimal opponent) ───────── */
export function genNim(rng: RNG, level: number): CustomItem {
  return retry(rng, (r) => {
    const k = level < 15 ? 2 : level < 40 ? 3 : 4;
    const heaps = range(k).map(() => r.int(1, 3 + Math.floor(level / 10)));
    assert(heaps.reduce((a, b) => a ^ b, 0) !== 0, 'losing start');
    const misere = level > 60 && r.bool(0.3);
    if (misere) assert(heaps.some((h) => h > 1), 'misere trivial');
    return { kind: 'custom', view: 'nim', key: 'nim:' + heaps.join() + misere, family: 'nim-' + k + (misere ? 'm' : ''), level, prompt: `Nim: take any number of stones from one heap per turn. Whoever takes the last stone ${misere ? 'LOSES' : 'wins'}. You move first against a perfect opponent.`, data: { heaps, misere }, estSeconds: 60,
      explain: { steps: ['Write heap sizes in binary and XOR them (the nim-sum).', 'Always move to a position with nim-sum 0; your opponent is then forced to break it.', misere ? 'Misère twist: play normally until one move would leave only heaps of size 1, then leave an odd number of them.' : ''].filter(Boolean), principle: 'Backward induction and invariants: classify positions as winning or losing, then always move to a losing position for the opponent.' } };
  });
}

/* ───────── Risk analysis ───────── */
export function genRisk(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const T = r.pick([50, 100, 150]);
    const opts = range(3).map(() => { const outs = range(3).map(() => ({ p: 0, v: r.int(-20, 30) * 10 })); const ps = r.pick([[50, 30, 20], [60, 30, 10], [40, 40, 20], [70, 20, 10], [34, 33, 33]]); outs.forEach((o, i) => (o.p = ps[i])); return outs; });
    const pLoss = opts.map((o) => o.filter((x) => x.v < -T).reduce((s, x) => s + x.p, 0));
    const m = Math.min(...pLoss); assert(pLoss.filter((x) => x === m).length === 1, 'tie');
    const fmt = (o: { p: number; v: number }[]) => o.map((x) => `${x.p}%: ${x.v >= 0 ? '+' : ''}${x.v}`).join(' · ');
    return { kind: 'choice', key: 'rk:' + opts.map(fmt).join('|') + T, family: 'risk', level, prompt: `Your rule: minimise the probability of losing more than ${T}. Which option?`, choices: opts.map(fmt), answer: pLoss.indexOf(m), estSeconds: 40,
      explain: { steps: opts.map((o, i) => `Option ${i + 1}: P(loss > ${T}) = ${pLoss[i]}%.`), principle: 'Risk analysis often focuses on tail outcomes (the chance of a catastrophic loss), not just the average.' } };
  });
}

/* ───────── Systems thinking (stocks and flows) ───────── */
export function genStockFlow(rng: RNG, level: number): NumericItem {
  return retry(rng, (r) => {
    const t = r.int(0, 2);
    if (t === 0) { const s0 = r.int(5, 20) * 100, rate = r.pick([10, 20, 5]), harvest = r.int(1, 5) * 10, n = r.int(2, 4); let s = s0; for (let i = 0; i < n; i++) s = s * (1 + rate / 100) - harvest; s = Math.round(s * 10) / 10; return { kind: 'numeric', key: 'sf0:' + [s0, rate, harvest, n].join(), family: 'stockflow-pop', level, prompt: `A fish population of ${s0} grows by ${rate}% each year, then ${harvest} fish are caught. What is the population after ${n} years? (One decimal place.)`, answer: s, tolerance: 0.11, estSeconds: 60, explain: { steps: [`Each year: P → P × ${1 + rate / 100} − ${harvest}.`, `After ${n} years: ${s}.`], principle: 'Stocks change by inflows minus outflows; proportional growth creates reinforcing feedback.' } } as NumericItem; }
    if (t === 1) { const v0 = r.int(50, 200), inflow = r.int(5, 20), out = r.pick([10, 20, 25]), n = r.int(2, 4); let v = v0; for (let i = 0; i < n; i++) v = v + inflow - (out / 100) * v; v = Math.round(v * 10) / 10; return { kind: 'numeric', key: 'sf1:' + [v0, inflow, out, n].join(), family: 'stockflow-tank', level, prompt: `A tank holds ${v0} L. Each minute ${inflow} L flows in and ${out}% of the current volume drains out. What is the volume after ${n} minutes? (Apply inflow and drain from the volume at the start of each minute; one decimal place.)`, answer: v, tolerance: 0.11, estSeconds: 60, explain: { steps: [`Each minute: V → V + ${inflow} − ${out / 100}·V.`, `Result: ${v}. Long-run equilibrium: inflow = outflow → V* = ${inflow} / ${out / 100} = ${inflow / (out / 100)} L.`], principle: 'Balancing (negative) feedback drives a stock toward an equilibrium where inflow equals outflow.' } } as NumericItem; }
    const inflow = r.int(10, 40), out = r.pick([5, 10, 20, 25]); return { kind: 'numeric', key: 'sf2:' + inflow + out, family: 'stockflow-eq', level, prompt: `A lake receives ${inflow} tonnes of sediment per year, and ${out}% of the sediment present is washed out each year. At what stock level does the amount stay constant?`, answer: inflow / (out / 100), tolerance: 0.01, unit: 't', estSeconds: 40, explain: { steps: [`Equilibrium when inflow = outflow: ${inflow} = ${out / 100}·S.`, `S = ${inflow / (out / 100)}.`], principle: 'In a stock with proportional outflow, the equilibrium is inflow ÷ outflow rate.' } } as NumericItem;
  });
}

/* ───────── Critical path (project scheduling) ───────── */
export function genCriticalPath(rng: RNG, level: number): NumericItem {
  return retry(rng, (r) => {
    const n = level < 20 ? 5 : level < 50 ? 7 : 9;
    const names = 'ABCDEFGHI'.split('').slice(0, n);
    const dur = names.map(() => r.int(1, 9));
    const deps = names.map((_, i) => (i === 0 ? [] : r.sample(range(i), Math.min(i, r.int(1, 2)))));
    const finish: number[] = [];
    names.forEach((_, i) => { finish[i] = dur[i] + Math.max(0, ...deps[i].map((d) => finish[d])); });
    const total = Math.max(...finish);
    return { kind: 'numeric', key: 'cp:' + dur.join() + JSON.stringify(deps), family: 'critpath-' + n, level, prompt: 'Tasks can run in parallel unless one depends on another. What is the shortest possible total project time (in days)?', stimulus: `<table class="ct"><tr><th>Task</th><th>Days</th><th>Needs</th></tr>${names.map((nm, i) => `<tr><td>${nm}</td><td>${dur[i]}</td><td>${deps[i].map((d) => names[d]).join(', ') || '—'}</td></tr>`).join('')}</table>`, answer: total, estSeconds: 60 + n * 8,
      explain: { steps: ['Compute each task’s earliest finish = its duration + the latest finish among its prerequisites.', `Earliest finishes: ${names.map((nm, i) => `${nm}=${finish[i]}`).join(', ')}.`, `The project ends when the last task finishes: ${total} days.`], principle: 'The critical path — the longest chain of dependent tasks — determines the project duration; speeding up other tasks does not help.' } };
  });
}

/* ───────── Shortest path (optimisation on a graph) ───────── */
export function genShortestPath(rng: RNG, level: number): NumericItem {
  return retry(rng, (r) => {
    const n = level < 20 ? 5 : level < 50 ? 6 : 7;
    const pos = range(n).map((i) => [20 + (i / (n - 1)) * 260, 40 + r.int(0, 140)]);
    const edges: [number, number, number][] = [];
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (j - i <= 2 && r.bool(j - i === 1 ? 0.9 : 0.6)) edges.push([i, j, r.int(1, 12)]);
    const dist = Array(n).fill(Infinity); dist[0] = 0; const done = new Set<number>();
    while (done.size < n) { let u = -1; for (let i = 0; i < n; i++) if (!done.has(i) && (u < 0 || dist[i] < dist[u])) u = i; if (!Number.isFinite(dist[u])) break; done.add(u); for (const [a, b, w] of edges) { if (a === u && dist[u] + w < dist[b]) dist[b] = dist[u] + w; if (b === u && dist[u] + w < dist[a]) dist[a] = dist[u] + w; } }
    assert(Number.isFinite(dist[n - 1]), 'disconnected');
    // must not be simply the straight chain
    const chain = edges.filter(([a, b]) => b === a + 1).length === n - 1 ? edges.filter(([a, b]) => b === a + 1).reduce((s, e) => s + e[2], 0) : Infinity;
    assert(level < 15 || chain !== dist[n - 1], 'trivial');
    const L = 'ABCDEFG';
    const svg = `<svg class="fig graph" viewBox="0 0 300 200">${edges.map(([a, b, w]) => `<line x1="${pos[a][0]}" y1="${pos[a][1]}" x2="${pos[b][0]}" y2="${pos[b][1]}" class="edge"/><text x="${(pos[a][0] + pos[b][0]) / 2}" y="${(pos[a][1] + pos[b][1]) / 2 - 4}" class="w">${w}</text>`).join('')}${pos.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="11" class="node"/><text x="${x}" y="${y + 4}" class="nl">${L[i]}</text>`).join('')}</svg>`;
    return { kind: 'numeric', key: 'sp:' + edges.flat().join(), family: 'shortpath-' + n, level, prompt: `What is the length of the shortest route from A to ${L[n - 1]}?`, stimulus: svg, answer: dist[n - 1], estSeconds: 50,
      explain: { steps: ['Work outward from A, recording the shortest known distance to each node and updating it when a shorter route appears (Dijkstra’s method).', `Shortest distances: ${range(n).map((i) => `${L[i]}=${dist[i]}`).join(', ')}.`], principle: 'Greedy expansion from the start node with “best-so-far” bookkeeping guarantees optimal routes when all weights are positive.' } };
  });
}

/* ───────── Resource allocation (diminishing returns) ───────── */
export function genAllocation(rng: RNG, level: number): NumericItem {
  return retry(rng, (r) => {
    const P = level < 25 ? 3 : 4, B = level < 25 ? 4 : 5;
    const names = ['Marketing', 'Research', 'Training', 'Support'].slice(0, P);
    const table = names.map(() => { let v = 0; const row = [0]; let inc = r.int(8, 20); for (let k = 1; k <= B; k++) { v += inc; row.push(v); inc = Math.max(0, inc - r.int(2, 6)); } return row; });
    let best = -1; const rec = (i: number, left: number, acc: number) => { if (i === P) { best = Math.max(best, acc); return; } for (let k = 0; k <= left; k++) rec(i + 1, left - k, acc + table[i][k]); }; rec(0, B, 0);
    return { kind: 'numeric', key: 'ra:' + table.flat().join(), family: 'allocation', level, prompt: `You have ${B} budget units to divide among the departments. The table shows the total return for each number of units given. What is the maximum total return?`, stimulus: `<table class="ct"><tr><th>Units</th>${range(B + 1).map((k) => `<th>${k}</th>`).join('')}</tr>${names.map((nm, i) => `<tr><th>${nm}</th>${table[i].map((v) => `<td>${v}</td>`).join('')}</tr>`).join('')}</table>`, answer: best, estSeconds: 70,
      explain: { steps: ['Give each next unit to whichever department gains the most from one more unit (marginal return). With diminishing returns this greedy rule is optimal.', `Maximum total: ${best}.`], principle: 'Marginal thinking: allocate each additional unit where its extra benefit is largest.' } };
  });
}

export { choiceSet };
