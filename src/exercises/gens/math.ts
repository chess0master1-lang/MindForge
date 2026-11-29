import type { RNG } from '../../core/rng';
import type { ChoiceItem, NumericItem, OrderItem, CustomItem } from '../../core/types';
import { assert, choiceSet, retry, gcd, lcm, isPrime, nCr, nPr, factorial, Frac, fracHtml, iramp, range, sum, mean, median, fmtNum, cap, permutations, ordinal } from '../../core/util';

const num = (x: number) => (x < 0 ? '−' + Math.abs(x).toLocaleString('en-US') : x.toLocaleString('en-US'));
const big = (s: string) => `<div class="mathbig">${s}</div>`;

/* ───────────── Mental addition & subtraction ───────────── */
export function genAddSub(rng: RNG, level: number): NumericItem {
  const digits = Math.min(6, 1 + Math.floor((level + 4) / 12));
  const terms = level < 30 ? 2 : level < 60 ? 3 : 4;
  const xs = range(terms).map((i) => rng.int(10 ** (digits - 1), 10 ** digits - 1) * (i > 0 && level > 10 && rng.bool(0.45) ? -1 : 1));
  const ans = sum(xs);
  const expr = xs.map((x, i) => (i === 0 ? num(x) : x < 0 ? ` − ${num(-x)}` : ` + ${num(x)}`)).join('');
  return {
    kind: 'numeric', key: 'as:' + xs.join(), family: `addsub-${digits}d${terms}`, level, prompt: 'Calculate mentally.', stimulus: big(expr + ' ='), answer: ans,
    estSeconds: 4 + digits * terms * 2.2, timeLimit: Math.round(8 + digits * terms * 3),
    explain: { steps: ['Work left to right, or regroup: add the round parts first, then adjust.', `${expr} = ${num(ans)}.`], principle: 'Compensation (e.g. +49 = +50 − 1) and left-to-right place-value addition reduce working-memory load.' },
  };
}

/* ───────────── Mental multiplication & division ───────────── */
export function genMulDiv(rng: RNG, level: number): NumericItem {
  const div = rng.bool(0.4);
  const a = rng.int(2, iramp(level, 9, 99)), b = rng.int(2, iramp(level, 9, level > 50 ? 999 : 99));
  if (div) {
    const prod = a * b;
    return { kind: 'numeric', key: 'dv:' + prod + '/' + a, family: 'div', level, prompt: 'Calculate mentally.', stimulus: big(`${num(prod)} ÷ ${a} =`), answer: b, estSeconds: 5 + Math.log10(prod) * 4,
      explain: { steps: [`Think: ${a} × ? = ${num(prod)}.`, `${a} × ${b} = ${num(prod)}, so the answer is ${b}.`], principle: 'Division is inverse multiplication; estimate the size of the quotient first, then refine.' } };
  }
  return { kind: 'numeric', key: 'ml:' + a + 'x' + b, family: 'mul', level, prompt: 'Calculate mentally.', stimulus: big(`${a} × ${b} =`), answer: a * b, estSeconds: 4 + Math.log10(a * b) * 4,
    explain: { steps: [b >= 10 ? `Split ${b} into ${Math.floor(b / 10) * 10} + ${b % 10}: ${a}×${Math.floor(b / 10) * 10} = ${a * Math.floor(b / 10) * 10}, ${a}×${b % 10} = ${a * (b % 10)}.` : `${a} × ${b}.`, `Total: ${num(a * b)}.`], principle: 'The distributive law lets you break hard products into easy partial products.' } };
}

/* ───────────── Fractions & percentages ───────────── */
export function genFracPct(rng: RNG, level: number): NumericItem {
  return retry(rng, (r) => {
    const t = r.int(0, level < 15 ? 2 : 5);
    if (t === 0) { const p = r.pick([5, 10, 15, 20, 25, 30, 40, 50, 75, 12.5, 35, 45, 60, 80]); const base = r.int(2, 40) * (p === 12.5 ? 8 : 20); const ans = (p * base) / 100; assert(Number.isInteger(ans) || level > 20); return { kind: 'numeric', key: 'pc:' + p + base, family: 'pct-of', level, prompt: 'Calculate.', stimulus: big(`${p}% of ${num(base)} =`), answer: ans, tolerance: 0.001, estSeconds: 12, explain: { steps: [`${p}% = ${p}/100.`, `${p}/100 × ${base} = ${ans}.`], principle: 'Anchor on 10% and 1%, then combine (e.g. 15% = 10% + 5%).' } } as NumericItem; }
    if (t === 1) { const a = new Frac(r.int(1, 9), r.int(2, 12)), b = new Frac(r.int(1, 9), r.int(2, 12)); const op = r.pick(['+', '−']); const res = op === '+' ? a.add(b) : a.sub(b); return { kind: 'numeric', allowFraction: true, key: 'fr:' + a + op + b, family: 'frac-addsub', level, prompt: 'Calculate. Enter a fraction such as 7/12.', stimulus: big(`${a.html()} ${op} ${b.html()} =`), answer: res.value, tolerance: 1e-9, estSeconds: 25, explain: { steps: [`Common denominator: ${lcm(a.d, b.d)}.`, `Result: ${res.toString()}.`], principle: 'Fractions can only be added once they share a unit (a common denominator).' } } as NumericItem; }
    if (t === 2) { const a = new Frac(r.int(1, 9), r.int(2, 9)), b = new Frac(r.int(1, 9), r.int(2, 9)); const op = r.pick(['×', '÷']); const res = op === '×' ? a.mul(b) : a.div(b); return { kind: 'numeric', allowFraction: true, key: 'fm:' + a + op + b, family: 'frac-muldiv', level, prompt: 'Calculate. Enter a fraction such as 7/12.', stimulus: big(`${a.html()} ${op} ${b.html()} =`), answer: res.value, tolerance: 1e-9, estSeconds: 20, explain: { steps: [op === '×' ? 'Multiply numerators and denominators.' : 'Dividing by a fraction = multiplying by its reciprocal.', `Result: ${res.toString()}.`], principle: 'Simplify before multiplying to keep numbers small.' } } as NumericItem; }
    if (t === 3) { const base = r.int(2, 50) * 10, ch = r.pick([10, 20, 25, 50, 15]); const up = r.bool(); const after = base * (1 + (up ? ch : -ch) / 100); assert(Number.isInteger(after)); const back = r.bool(); if (back) { return { kind: 'numeric', key: 'pr:' + after + ch + up, family: 'pct-reverse', level, prompt: `After a ${ch}% ${up ? 'increase' : 'decrease'}, a price is ${num(after)}. What was the original price?`, answer: base, tolerance: 0.01, estSeconds: 35, explain: { steps: [`The new price is ${up ? 100 + ch : 100 - ch}% of the original.`, `Original = ${after} ÷ ${(up ? 100 + ch : 100 - ch) / 100} = ${base}.`], principle: 'Reverse percentages divide by the multiplier; subtracting the percentage from the new value is a classic error.' } } as NumericItem; } return { kind: 'numeric', key: 'pi:' + base + ch + up, family: 'pct-change', level, prompt: `A price of ${num(base)} ${up ? 'rises' : 'falls'} by ${ch}%. What is the new price?`, answer: after, tolerance: 0.01, estSeconds: 20, explain: { steps: [`Multiplier: ${(up ? 100 + ch : 100 - ch) / 100}.`, `${base} × ${(up ? 100 + ch : 100 - ch) / 100} = ${after}.`], principle: 'Percentage change = multiplication by (1 ± rate).' } } as NumericItem; }
    if (t === 4) { const a = r.pick([10, 20, 25, 50]), b = r.pick([10, 20, 25, 50]); const up = r.bool(); const net = Math.round(((up ? (1 + a / 100) * (1 - b / 100) : (1 - a / 100) * (1 + b / 100)) - 1) * 10000) / 100; return { kind: 'numeric', key: 'pc2:' + a + b + up, family: 'pct-successive', level, prompt: `A value ${up ? 'increases' : 'decreases'} by ${a}%, then ${up ? 'decreases' : 'increases'} by ${b}%. What is the overall percentage change? (Negative for a decrease.)`, answer: net, tolerance: 0.01, unit: '%', estSeconds: 40, explain: { steps: [`Overall multiplier: ${up ? `${1 + a / 100} × ${1 - b / 100}` : `${1 - a / 100} × ${1 + b / 100}`} = ${(1 + net / 100).toFixed(4)}.`, `Change: ${net}%.`], principle: 'Successive percentage changes multiply; they do not add.' } } as NumericItem; }
    const p = r.int(1, 9), q = r.pick([8, 20, 25, 40, 16, 50]); const fr = new Frac(p, q); assert(fr.d === q || level > 30); return { kind: 'numeric', key: 'fp:' + p + '/' + q, family: 'frac-to-pct', level, prompt: 'Express as a percentage.', stimulus: big(`${fr.html()} =`), answer: Math.round((p / q) * 1e6) / 1e4, tolerance: 0.01, unit: '%', estSeconds: 18, explain: { steps: [`${fr} = ${p / q}.`, `× 100 = ${(p / q) * 100}%.`], principle: 'Scale the denominator to 100 when possible.' } } as NumericItem;
  });
}

/* ───────────── Estimation ───────────── */
export function genEstimation(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const t = r.int(0, 3);
    let expr = '', val = 0;
    if (t === 0) { const a = r.int(100, 9999), b = r.int(11, 999); expr = `${num(a)} × ${num(b)}`; val = a * b; }
    else if (t === 1) { const a = r.int(1000, 999999), b = r.int(11, 99); expr = `${num(a)} ÷ ${b}`; val = a / b; }
    else if (t === 2) { const xs = range(r.int(4, 6)).map(() => r.int(100, 9999)); expr = xs.map(num).join(' + '); val = sum(xs); }
    else { const a = r.int(2, 99), p = r.int(11, 89); expr = `${p}% of ${num(a * 1000)}`; val = (p / 100) * a * 1000; }
    const spread = level < 20 ? 0.6 : level < 50 ? 0.3 : 0.15; // closer options at higher levels
    const ds = [1 + spread, 1 - spread * 0.7, 1 + 2 * spread, 1 - spread * 0.4, 1 + spread * 3].map((m) => val * m);
    const round = (x: number) => { const mag = 10 ** Math.max(0, Math.floor(Math.log10(Math.abs(x))) - 1); return Math.round(x / mag) * mag; };
    const { choices, answer } = choiceSet(r, round(val), ds.map(round), 4, (x) => String(x));
    return {
      kind: 'choice', layout: 'row', key: 'es:' + expr, family: 'estimate-' + t, level, prompt: 'Which value is closest? Estimate — don’t calculate exactly.', stimulus: big(expr), choices: choices.map((c) => `<span class="big">≈ ${fmtNum(c)}</span>`), answer, timeLimit: level < 30 ? 15 : 10, estSeconds: 10,
      explain: { steps: ['Round each number to one or two significant figures.', `Exact value: ${fmtNum(Math.round(val * 100) / 100)}.`], principle: 'Estimation relies on order-of-magnitude thinking and rounding; it is the best check on any exact calculation.' },
    };
  });
}

/* ───────────── Number relationships (GCD/LCM, divisibility, primes) ───────────── */
export function genNumberRelations(rng: RNG, level: number): NumericItem {
  return retry(rng, (r) => {
    const t = r.int(0, 4);
    const M = iramp(level, 30, 400);
    if (t === 0) { const g = r.int(2, 15), a = g * r.int(2, M / 10 + 2), b = g * r.int(2, M / 10 + 2); assert(a !== b); return { kind: 'numeric', key: 'gcd' + a + ',' + b, family: 'gcd', level, prompt: `What is the greatest common divisor of ${a} and ${b}?`, answer: gcd(a, b), estSeconds: 25, explain: { steps: [`Euclid: gcd(${a}, ${b}) = gcd(${b}, ${a % b}) … = ${gcd(a, b)}.`], principle: 'Euclid’s algorithm: gcd(a, b) = gcd(b, a mod b).' } } as NumericItem; }
    if (t === 1) { const a = r.int(2, 30), b = r.int(2, 30); assert(a !== b && lcm(a, b) < 1000); return { kind: 'numeric', key: 'lcm' + a + ',' + b, family: 'lcm', level, prompt: `What is the least common multiple of ${a} and ${b}?`, answer: lcm(a, b), estSeconds: 25, explain: { steps: [`lcm = a × b ÷ gcd = ${a} × ${b} ÷ ${gcd(a, b)} = ${lcm(a, b)}.`], principle: 'lcm(a,b) × gcd(a,b) = a × b.' } } as NumericItem; }
    if (t === 2) { const lo = r.int(1, M), hi = lo + r.int(10, 30); const c = range(hi - lo + 1, lo).filter(isPrime).length; return { kind: 'numeric', key: 'pc' + lo + '-' + hi, family: 'prime-count', level, prompt: `How many prime numbers are there from ${lo} to ${hi} inclusive?`, answer: c, estSeconds: 45, explain: { steps: [`Primes: ${range(hi - lo + 1, lo).filter(isPrime).join(', ') || 'none'}.`], principle: 'Test divisibility only by primes up to √n.' } } as NumericItem; }
    if (t === 3) { const n = r.int(2, 9) * r.int(2, 12) * r.pick([1, 2, 3, 5]); const divs = range(n, 1).filter((d) => n % d === 0).length; return { kind: 'numeric', key: 'nd' + n, family: 'divisor-count', level, prompt: `How many positive divisors does ${n} have?`, answer: divs, estSeconds: 40, explain: { steps: [`Factorise ${n} = ${factorStr(n)}.`, `Number of divisors = product of (exponent + 1) = ${divs}.`], principle: 'If n = p^a · q^b · …, it has (a+1)(b+1)… divisors.' } } as NumericItem; }
    const a = r.int(100, 9999), m = r.int(3, 13); return { kind: 'numeric', key: 'md' + a + '%' + m, family: 'remainder', level, prompt: `What is the remainder when ${num(a)} is divided by ${m}?`, answer: a % m, estSeconds: 25, explain: { steps: [`${a} = ${m} × ${Math.floor(a / m)} + ${a % m}.`], principle: 'Reduce piece by piece: remainders of sums are sums of remainders (mod m).' } } as NumericItem;
  });
}
function factorStr(n: number) { const f: string[] = []; let x = n; for (let p = 2; p * p <= x; p++) { let e = 0; while (x % p === 0) { x /= p; e++; } if (e) f.push(e > 1 ? `${p}<sup>${e}</sup>` : String(p)); } if (x > 1) f.push(String(x)); return f.join(' × '); }

/* ───────────── Number theory (modular, digits, last digits) ───────────── */
export function genNumberTheory(rng: RNG, level: number): NumericItem {
  return retry(rng, (r) => {
    const t = r.int(0, 3);
    if (t === 0) { const b = r.int(2, 9), e = r.int(10, 40 + level); let ld = 1; for (let i = 0; i < e; i++) ld = (ld * b) % 10; return { kind: 'numeric', key: 'ld' + b + '^' + e, family: 'last-digit', level, prompt: `What is the last digit of ${b}<sup>${e}</sup>?`, answer: ld, estSeconds: 40, explain: { steps: [`Last digits of powers of ${b} repeat in a cycle: ${cycle(b).join(', ')}.`, `${e} mod ${cycle(b).length} picks position → ${ld}.`], principle: 'Modular arithmetic: last digits depend only on the last digit, and powers cycle.' } } as NumericItem; }
    if (t === 1) { const m = r.int(3, 11), b = r.int(2, 12), e = r.int(5, 30); let v = 1; for (let i = 0; i < e; i++) v = (v * b) % m; return { kind: 'numeric', key: 'pm' + b + e + m, family: 'pow-mod', level, prompt: `What is the remainder when ${b}<sup>${e}</sup> is divided by ${m}?`, answer: v, estSeconds: 60, explain: { steps: [`Reduce stepwise mod ${m}: powers of ${b} mod ${m} cycle: ${cycleMod(b, m).join(', ')}.`, `Result: ${v}.`], principle: 'Replace numbers by their remainders at each step; look for repeating cycles.' } } as NumericItem; }
    if (t === 2) { const n = r.int(10, 30 + level * 3); const ds = String(factorial(Math.min(n, 20))).length; const z = Math.floor(n / 5) + Math.floor(n / 25) + Math.floor(n / 125); return { kind: 'numeric', key: 'tz' + n, family: 'trailing-zeros', level, prompt: `How many zeros does ${n}! end with?`, answer: z, estSeconds: 40, explain: { steps: ['Each trailing zero needs a factor 10 = 2 × 5; fives are scarcer.', `Count multiples of 5, 25, 125 up to ${n}: ${Math.floor(n / 5)} + ${Math.floor(n / 25)} + ${Math.floor(n / 125)} = ${z}.`], principle: 'Legendre’s formula counts prime factors in factorials.' + (ds ? '' : '') } } as NumericItem; }
    const lo = r.int(1, 50), hi = lo + r.int(50, 400), d = r.int(3, 13); const c = Math.floor(hi / d) - Math.floor((lo - 1) / d); return { kind: 'numeric', key: 'mc' + lo + hi + d, family: 'multiples-count', level, prompt: `How many multiples of ${d} are there from ${lo} to ${hi} inclusive?`, answer: c, estSeconds: 30, explain: { steps: [`⌊${hi}/${d}⌋ − ⌊${lo - 1}/${d}⌋ = ${Math.floor(hi / d)} − ${Math.floor((lo - 1) / d)} = ${c}.`], principle: 'Count up to the top, subtract those below the bottom.' } } as NumericItem;
  });
}
function cycle(b: number) { const out: number[] = []; let v = b % 10; while (!out.includes(v)) { out.push(v); v = (v * b) % 10; } return out; }
function cycleMod(b: number, m: number) { const out: number[] = []; let v = b % m; for (let i = 0; i < 12 && !out.includes(v); i++) { out.push(v); v = (v * b) % m; } return out; }

/* ───────────── Algebra ───────────── */
export function genAlgebra(rng: RNG, level: number): NumericItem {
  return retry(rng, (r) => {
    const t = r.int(0, level < 15 ? 0 : level < 35 ? 2 : 4);
    const x = r.int(-12, 15);
    if (t === 0) { const a = r.pick([2, 3, 4, 5, 6, 7, -2, -3]), b = r.int(-20, 20), c = a * x + b; return { kind: 'numeric', key: 'al1:' + a + b + c, family: 'linear', level, prompt: 'Solve for x.', stimulus: big(`${a}<i class="mv">x</i> ${b < 0 ? '−' : '+'} ${Math.abs(b)} = ${num(c)}`), answer: x, estSeconds: 20, explain: { steps: [`Subtract ${b}: ${a}x = ${c - b}.`, `Divide by ${a}: x = ${x}.`], principle: 'Undo operations in reverse order, doing the same to both sides.' } } as NumericItem; }
    if (t === 1) { const a = r.int(2, 6), b = r.int(1, 9), c = r.int(1, a - 1 || 1), d = (a - c) * x + b; assert(a !== c); return { kind: 'numeric', key: 'al2:' + a + b + c + d, family: 'linear-both', level, prompt: 'Solve for x.', stimulus: big(`${a}<i class="mv">x</i> + ${b} = ${c}<i class="mv">x</i> + ${num(d)}`), answer: (d - b) / (a - c), estSeconds: 30, explain: { steps: [`Collect x terms: ${a - c}x = ${d - b}.`, `x = ${(d - b) / (a - c)}.`], principle: 'Gather variables on one side, constants on the other.' } } as NumericItem; }
    if (t === 2) { const y = r.int(-9, 12); const a = r.int(1, 4), b = r.int(1, 4), c = r.int(1, 4), d = -r.int(1, 4); assert(a * d - b * c !== 0); const e = a * x + b * y, f = c * x + d * y; const ask = r.pick(['x', 'y']); return { kind: 'numeric', key: 'al3:' + [a, b, c, d, e, f].join(), family: 'system', level, prompt: `Solve the system. What is ${ask}?`, stimulus: big(`${a}x + ${b}y = ${num(e)}<br/>${c}x − ${-d}y = ${num(f)}`), answer: ask === 'x' ? x : y, estSeconds: 70, explain: { steps: ['Eliminate one variable by scaling and adding the equations.', `x = ${x}, y = ${y}.`], principle: 'Elimination or substitution reduces two unknowns to one.' } } as NumericItem; }
    if (t === 3) { const p = r.int(-9, 9), q = r.int(-9, 9); assert(p !== q); const s = p + q, pr = p * q; return { kind: 'numeric', key: 'al4:' + s + ',' + pr, family: 'quadratic', level, prompt: 'What is the larger solution?', stimulus: big(`x<sup>2</sup> ${-s < 0 ? '−' : '+'} ${Math.abs(s)}x ${pr < 0 ? '−' : '+'} ${Math.abs(pr)} = 0`), answer: Math.max(p, q), estSeconds: 45, explain: { steps: [`Find two numbers with sum ${s} and product ${pr}: ${p} and ${q}.`, `(x − ${p})(x − ${q}) = 0, so x = ${p} or ${q}.`], principle: 'For monic quadratics, roots sum to −b and multiply to c (Vieta).' } } as NumericItem; }
    const a = r.int(2, 5), b = r.int(1, 5); const val = r.int(1, 6); const fx = (z: number) => a * z * z - b * z; return { kind: 'numeric', key: 'al5:' + a + b + val, family: 'function-comp', level, prompt: `If f(x) = ${a}x² − ${b}x and g(x) = x + 1, what is f(g(${val}))?`, answer: fx(val + 1), estSeconds: 35, explain: { steps: [`g(${val}) = ${val + 1}.`, `f(${val + 1}) = ${a}·${(val + 1) ** 2} − ${b}·${val + 1} = ${fx(val + 1)}.`], principle: 'Evaluate composite functions from the inside out.' } } as NumericItem;
  });
}

/* ───────────── Probability ───────────── */
export function genProbability(rng: RNG, level: number): NumericItem {
  return retry(rng, (r) => {
    const t = r.int(0, level < 15 ? 2 : 5);
    const F = (n: number, d: number) => new Frac(n, d);
    let p: Frac, q = '', steps: string[] = [];
    if (t === 0) { const s = r.int(2, 12); let c = 0; for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (a + b === s) c++; p = F(c, 36); q = `Two fair dice are rolled. What is the probability their sum is ${s}?`; steps = [`There are 36 equally likely outcomes; ${c} give a sum of ${s}.`]; }
    else if (t === 1) { const red = r.int(2, 8), blue = r.int(2, 8); p = F(red, red + blue).mul(F(red - 1, red + blue - 1)); q = `A bag has ${red} red and ${blue} blue marbles. Two are drawn without replacement. What is the probability both are red?`; steps = [`P(first red) = ${red}/${red + blue}; P(second red | first red) = ${red - 1}/${red + blue - 1}.`, 'Multiply.']; }
    else if (t === 2) { const n = r.int(3, 6), k = r.int(1, n - 1); p = F(nCr(n, k), 2 ** n); q = `A fair coin is tossed ${n} times. What is the probability of exactly ${k} heads?`; steps = [`C(${n},${k}) = ${nCr(n, k)} favourable sequences out of 2^${n} = ${2 ** n}.`]; }
    else if (t === 3) { const n = r.int(2, 5); p = F(1, 1).sub(F(5 ** n, 6 ** n)); q = `A die is rolled ${n} times. What is the probability of at least one six?`; steps = ['Use the complement: P(no six) = (5/6)^' + n + '.', 'P(at least one) = 1 − (5/6)^' + n + '.']; }
    else if (t === 4) { const a = r.int(1, 9) * 10, b = r.int(1, 9) * 10; p = F(a, 100).add(F(b, 100)).sub(F(a * b, 10000)); q = `Events A and B are independent with P(A) = ${a}% and P(B) = ${b}%. What is P(A or B)?`; steps = ['P(A ∪ B) = P(A) + P(B) − P(A)P(B) for independent events.']; }
    else if (t === 5) { const n = r.int(4, 8); p = F(2, n); q = `${n} people sit in a random order in a row of ${n} chairs. What is the probability that two particular people sit next to each other?`; steps = [`Treat the pair as a block: 2 × ${n - 1}! arrangements out of ${n}!.`, `= 2/${n}.`]; }
    else { const w = r.int(1, 5), l = r.int(1, 5); p = F(w, w + l); q = `A game is won with probability ${w}/${w + l} per round, independently. Players alternate starting with you; the first to win a round wins. Actually: what is the probability you win the first round?`; steps = ['Read carefully: only the first round matters.']; assert(false, 'skip'); }
    return { kind: 'numeric', allowFraction: true, key: 'pb:' + q, family: 'prob-' + t, level, prompt: q + ' Enter a fraction (e.g. 5/36).', answer: p.value, tolerance: 1e-9, estSeconds: 45 + t * 5,
      explain: { steps: [...steps, `Answer: ${p.toString()}.`], principle: 'Count equally likely outcomes, multiply along sequences, and use the complement for “at least one”.' } };
  });
}

/* ───────────── Statistics ───────────── */
export function genStatistics(rng: RNG, level: number): NumericItem {
  return retry(rng, (r) => {
    const n = level < 20 ? 5 : r.int(6, 9);
    const xs = range(n).map(() => r.int(1, 30));
    const t = r.int(0, level < 15 ? 1 : 4);
    if (t === 0) { const m = mean(xs); assert(Number.isInteger(m)); return { kind: 'numeric', key: 'mn' + xs, family: 'mean', level, prompt: `What is the mean of: ${xs.join(', ')}?`, answer: m, estSeconds: 25, explain: { steps: [`Sum = ${sum(xs)}; ÷ ${n} = ${m}.`], principle: 'The mean is the balance point of the data.' } } as NumericItem; }
    if (t === 1) { return { kind: 'numeric', key: 'md' + xs, family: 'median', level, prompt: `What is the median of: ${xs.join(', ')}?`, answer: median(xs), tolerance: 0.001, estSeconds: 25, explain: { steps: [`Sorted: ${xs.slice().sort((a, b) => a - b).join(', ')}.`, `Median: ${median(xs)}.`], principle: 'The median is the middle value; unlike the mean it resists outliers.' } } as NumericItem; }
    if (t === 2) { const m = mean(xs); assert(Number.isInteger(m)); const add = r.int(1, 40); const nm = (sum(xs) + add) / (n + 1); assert(Number.isInteger(nm)); return { kind: 'numeric', key: 'mn2' + xs + add, family: 'mean-update', level, prompt: `${n} values have mean ${m}. A new value ${add} is added. What is the new mean?`, answer: nm, estSeconds: 30, explain: { steps: [`Total was ${n} × ${m} = ${n * m}. New total ${n * m + add}, ÷ ${n + 1} = ${nm}.`], principle: 'Work with totals: mean × count = sum.' } } as NumericItem; }
    if (t === 3) { const m = r.int(5, 20), k = r.int(3, 6), target = r.int(m + 1, m + 10); const need = target * (k + 1) - m * k; return { kind: 'numeric', key: 'ne' + m + k + target, family: 'mean-needed', level, prompt: `Your average over ${k} tests is ${m}. What score on the next test raises your average to exactly ${target}?`, answer: need, estSeconds: 35, explain: { steps: [`Required total: ${target} × ${k + 1} = ${target * (k + 1)}. Current total: ${m * k}.`, `Needed: ${need}.`], principle: 'Convert averages into totals to reason about changes.' } } as NumericItem; }
    const ys = range(4).map(() => r.int(1, 9)); const m = mean(ys); assert(Number.isInteger(m)); const v = mean(ys.map((y) => (y - m) ** 2)); return { kind: 'numeric', key: 'va' + ys, family: 'variance', level, prompt: `What is the (population) variance of ${ys.join(', ')}?`, answer: v, tolerance: 0.001, estSeconds: 50, explain: { steps: [`Mean = ${m}. Squared deviations: ${ys.map((y) => (y - m) ** 2).join(', ')}.`, `Variance = their mean = ${v}.`], principle: 'Variance is the average squared distance from the mean.' } } as NumericItem;
  });
}

/* ───────────── Combinatorics ───────────── */
export function genCombinatorics(rng: RNG, level: number): NumericItem {
  return retry(rng, (r) => {
    const t = r.int(0, level < 15 ? 2 : 6);
    let q = '', ans = 0, steps: string[] = [];
    if (t === 0) { const n = r.int(4, 10), k = r.int(2, Math.min(4, n - 1)); ans = nCr(n, k); q = `How many ways can a committee of ${k} be chosen from ${n} people?`; steps = [`Order doesn't matter: C(${n},${k}) = ${ans}.`]; }
    else if (t === 1) { const n = r.int(4, 9), k = r.int(2, 4); ans = nPr(n, k); q = `In how many ways can gold, silver${k > 2 ? ', bronze' : ''}${k > 3 ? ' and fourth place' : ''} be awarded among ${n} runners?`; steps = [`Order matters: ${n} × ${n - 1}${k > 2 ? ` × ${n - 2}` : ''}${k > 3 ? ` × ${n - 3}` : ''} = ${ans}.`]; assert(k <= 4); }
    else if (t === 2) { const w = r.pick(['LEVEL', 'BANANA', 'ATLAS', 'PEPPER', 'TOTTER', 'COOKIE', 'MAMMAL']); const counts: Record<string, number> = {}; for (const c of w) counts[c] = (counts[c] || 0) + 1; ans = factorial(w.length) / Object.values(counts).reduce((p, c) => p * factorial(c), 1); q = `How many distinct arrangements of the letters of ${w} are there?`; steps = [`${w.length}! divided by the factorials of repeated letters (${Object.entries(counts).filter(([, c]) => c > 1).map(([k, c]) => `${k}:${c}`).join(', ')}) = ${ans}.`]; }
    else if (t === 3) { const a = r.int(2, 6), b = r.int(2, 6); ans = nCr(a + b, a); q = `On a grid, how many shortest paths go from (0,0) to (${a},${b}) moving only right or up?`; steps = [`Choose which ${a} of the ${a + b} moves go right: C(${a + b},${a}) = ${ans}.`]; }
    else if (t === 4) { const n = r.int(4, 8); ans = factorial(n - 1); q = `In how many distinct ways can ${n} people sit around a round table (rotations considered the same)?`; steps = [`Fix one person; arrange the rest: (${n} − 1)! = ${ans}.`]; }
    else if (t === 5) { const n = r.int(5, 12), k = r.int(2, 4); ans = nCr(n - 1, k - 1); q = `In how many ways can ${n} identical sweets be shared among ${k} children if each child gets at least one?`; steps = [`Stars and bars: C(${n} − 1, ${k} − 1) = ${ans}.`]; }
    else { const n = r.int(3, 6); const perms = permutations(range(n)); ans = perms.filter((p) => p.every((x, i) => x !== i)).length; q = `${n} letters are put into ${n} addressed envelopes at random. In how many arrangements does no letter go into its correct envelope?`; steps = [`These are derangements: D(${n}) = ${ans} (D(n) = (n−1)(D(n−1) + D(n−2))).`]; }
    return { kind: 'numeric', key: 'cb:' + q, family: 'comb-' + t, level, prompt: q, answer: ans, estSeconds: 45 + t * 8, explain: { steps, principle: 'Decide whether order matters and whether repetition is allowed; then choose the counting model (permutation, combination, stars and bars, complement).' } };
  });
}

/* ───────────── Word problems ───────────── */
export function genWordProblem(rng: RNG, level: number): NumericItem {
  return retry(rng, (r) => {
    const t = r.int(0, 6);
    let q = '', ans = 0, steps: string[] = [], unit = '';
    if (t === 0) { const v1 = r.int(4, 12) * 5, v2 = r.int(4, 12) * 5, d = (v1 + v2) * r.int(1, 4); ans = d / (v1 + v2); q = `Two trains ${d} km apart travel towards each other at ${v1} km/h and ${v2} km/h. After how many hours do they meet?`; steps = [`Closing speed = ${v1 + v2} km/h.`, `${d} ÷ ${v1 + v2} = ${ans} h.`]; unit = 'h'; }
    else if (t === 1) { const a = r.pick([2, 3, 4, 6]), b = r.pick([3, 4, 6, 12]); assert(a !== b); const f = new Frac(a * b, a + b); ans = f.value; q = `One pipe fills a tank in ${a} hours, another in ${b} hours. Together, how many hours does it take? (Fractions allowed.)`; steps = [`Rates add: 1/${a} + 1/${b} = ${new Frac(a + b, a * b)} tank per hour.`, `Time = ${f.toString()} h.`]; unit = 'h'; }
    else if (t === 2) { const age = r.int(5, 15), k = r.int(2, 4), yrs = r.int(2, 10); const parent = age * k; const later = parent + yrs; q = `A parent is ${k} times as old as their child. In ${yrs} years the parent will be ${later}. How old is the child now?`; ans = age; steps = [`Parent now: ${later} − ${yrs} = ${parent}.`, `Child: ${parent} ÷ ${k} = ${age}.`]; }
    else if (t === 3) { const c1 = r.pick([10, 20, 30]), c2 = r.pick([40, 50, 60]), tgt = r.pick([25, 30, 35, 40, 45]); assert(tgt > c1 && tgt < c2); const total = r.pick([10, 20, 30, 40]); const x = (total * (c2 - tgt)) / (c2 - c1); assert(Number.isInteger(x)); ans = x; q = `How many litres of a ${c1}% solution must be mixed with a ${c2}% solution to make ${total} L of a ${tgt}% solution?`; steps = [`Let x litres be ${c1}%: ${c1}x + ${c2}(${total} − x) = ${tgt}·${total}.`, `x = ${x}.`]; unit = 'L'; }
    else if (t === 4) { const [v1, v2] = r.pick([[30, 60], [20, 30], [40, 60], [60, 90], [10, 15], [12, 24], [45, 90], [60, 120]]); ans = (2 * v1 * v2) / (v1 + v2); q = `You drive to a town at ${v1} km/h and return along the same road at ${v2} km/h. What is your average speed for the whole trip, in km/h?`; steps = ['Average speed = total distance ÷ total time, not the average of the speeds.', `For distance d each way: 2d ÷ (d/${v1} + d/${v2}) = ${ans}.`]; unit = 'km/h'; }
    else if (t === 5) { const n = r.int(3, 8), s = r.int(20, 60); const first = s - (n - 1); assert(first > 0 && (n * s - (n * (n - 1)) / 2) > 0); const total = n * first + (n * (n - 1)) / 2; ans = first + n - 1; q = `${n} consecutive integers add up to ${total}. What is the largest of them?`; steps = [`Middle value = ${total} ÷ ${n} = ${total / n}.`, `Largest = ${ans}.`]; }
    else { const w = r.int(3, 9), l = w + r.int(1, 8); const per = 2 * (w + l); ans = w * l; q = `A rectangle has perimeter ${per} cm and its length is ${l - w} cm more than its width. What is its area?`; steps = [`2(w + w + ${l - w}) = ${per} → w = ${w}, length = ${l}.`, `Area = ${w * l} cm².`]; unit = 'cm²'; }
    return { kind: 'numeric', allowFraction: true, key: 'wp:' + q, family: 'word-' + t, level, prompt: q, answer: ans, tolerance: 1e-6, unit, estSeconds: 60,
      explain: { steps, principle: 'Translate words into an equation by naming the unknown, then express every quantity in terms of it.' } };
  });
}

/* ───────────── Quantitative comparison ───────────── */
export function genQuantComparison(rng: RNG, level: number): ChoiceItem {
  return retry(rng, (r) => {
    const t = r.int(0, 5);
    let A = '', B = '', cond = '', rel: 0 | 1 | 2 | 3 = 3; let why = '';
    const sample = (f: (x: number) => number, g: (x: number) => number, xs: number[]) => {
      const s = xs.map((x) => Math.sign(+(f(x) - g(x)).toFixed(9)));
      return s.every((v) => v > 0) ? 0 : s.every((v) => v < 0) ? 1 : s.every((v) => v === 0) ? 2 : 3;
    };
    const reals = [-3, -2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2, 3, 10];
    if (t === 0) { const a = r.int(11, 99), b = r.int(11, 99), c = r.int(11, 99), d = r.int(11, 99); A = `${a} × ${b}`; B = `${c} × ${d}`; rel = a * b > c * d ? 0 : a * b < c * d ? 1 : 2; why = `${a * b} vs ${c * d}.`; }
    else if (t === 1) { cond = 'x > 0'; const k = r.int(2, 5); A = `x<sup>${k}</sup>`; B = 'x'; rel = sample((x) => x ** k, (x) => x, reals.filter((x) => x > 0)); why = 'For 0 < x < 1, xᵏ < x; for x > 1, xᵏ > x; at x = 1 they are equal.'; }
    else if (t === 2) { cond = r.pick(['x < 0', 'x > 1', '0 < x < 1']); const sel = cond === 'x < 0' ? reals.filter((x) => x < 0) : cond === 'x > 1' ? reals.filter((x) => x > 1) : [0.1, 0.25, 0.5, 0.9]; A = '1/x'; B = 'x'; rel = sample((x) => 1 / x, (x) => x, sel); why = `Test values in the range ${cond} (including boundary-near values).`; }
    else if (t === 3) { const n = r.int(3, 9); A = `C(${n + 3}, 3)`; B = `C(${n + 3}, ${n})`; rel = 2; why = 'C(n, k) = C(n, n − k).'; }
    else if (t === 4) { const p = r.int(10, 40), q = r.int(10, 40); A = `${p}% of ${q}`; B = `${q}% of ${p}`; rel = 2; why = 'p% of q = pq/100 = q% of p.'; }
    else { const S = r.pick([6, 8, 10, 12]); cond = `x and y are integers with x + y = ${S}`; A = 'x · y'; B = String((S / 2) ** 2); rel = 3; why = `x·y ≤ ${(S / 2) ** 2} with equality only at x = y = ${S / 2}, so A can equal B or be smaller — the relationship cannot be determined.`; }
    const choices = ['Quantity A is greater', 'Quantity B is greater', 'The two quantities are equal', 'The relationship cannot be determined'];
    return { kind: 'choice', key: 'qc:' + A + B + cond, family: 'quantcomp-' + t, level, prompt: 'Compare the two quantities.', stimulus: `${cond ? `<p class="cond">Given: ${cond}</p>` : ''}<div class="qcomp"><div><span>Quantity A</span><b>${A}</b></div><div><span>Quantity B</span><b>${B}</b></div></div>`, choices, answer: rel, estSeconds: 35,
      explain: { steps: ['Try several values, especially edge cases: 0, 1, negatives, fractions, and extremes.', why], principle: 'If two allowed cases give different relationships, the answer is “cannot be determined”. Plug in strategically, not randomly.' } };
  });
}

/* ───────────── Multi-step mental calculation ───────────── */
export function genChainCalc(rng: RNG, level: number): CustomItem {
  const steps = Math.min(12, 3 + Math.floor(level / 8));
  let v = rng.int(2, 20); const start = v; const ops: string[] = [];
  for (let i = 0; i < steps; i++) {
    const t = rng.int(0, level < 20 ? 1 : 3);
    if (t === 0) { const k = rng.int(2, 9 + level / 5); v += k; ops.push(`+ ${Math.round(k)}`); v = Math.round(v); }
    else if (t === 1) { const k = Math.min(v - 1, rng.int(1, 9 + level / 5)); if (k > 0) { v -= Math.round(k); ops.push(`− ${Math.round(k)}`); } else { v += 3; ops.push('+ 3'); } }
    else if (t === 2) { const k = rng.int(2, 4); if (v * k < 1000) { v *= k; ops.push(`× ${k}`); } else { v -= 5; ops.push('− 5'); } }
    else { const ds = [2, 3, 4, 5].filter((d) => v % d === 0); if (ds.length) { const d = rng.pick(ds); v /= d; ops.push(`÷ ${d}`); } else { v += 1; ops.push('+ 1'); } }
  }
  return { kind: 'custom', view: 'chain', key: 'ch:' + start + ops.join(''), family: 'chain-' + steps, level, prompt: 'Keep a running total in your head.', data: { start, ops, answer: v, ms: Math.max(1200, 3200 - level * 18) }, estSeconds: steps * 3 + 5,
    explain: { steps: [`Start: ${start}`, ...ops.map((o, i) => `${o}`), `Final: ${v}`], principle: 'Sequential mental arithmetic trains updating of working memory along with fluency.' } };
}

/* ───────────── Mathematical sequences (closed forms, sums) ───────────── */
export function genMathSequence(rng: RNG, level: number): NumericItem {
  return retry(rng, (r) => {
    const t = r.int(0, 3);
    if (t === 0) { const a = r.int(1, 20), d = r.int(2, 9), n = r.int(10, 60); return { kind: 'numeric', key: 'aq' + a + d + n, family: 'arith-nth', level, prompt: `An arithmetic sequence starts ${a}, ${a + d}, ${a + 2 * d}, … What is the ${ordinal(n)} term?`, answer: a + (n - 1) * d, estSeconds: 30, explain: { steps: [`aₙ = a₁ + (n − 1)d = ${a} + ${n - 1}·${d} = ${a + (n - 1) * d}.`], principle: 'Closed forms avoid stepping through every term.' } } as NumericItem; }
    if (t === 1) { const n = r.int(10, 100); return { kind: 'numeric', key: 'sn' + n, family: 'sum-1-n', level, prompt: `What is 1 + 2 + 3 + … + ${n}?`, answer: (n * (n + 1)) / 2, estSeconds: 30, explain: { steps: [`Pair first and last terms: ${n} × ${n + 1} ÷ 2 = ${(n * (n + 1)) / 2}.`], principle: 'Gauss’s pairing trick: sum = (number of terms) × (average term).' } } as NumericItem; }
    if (t === 2) { const a = r.int(1, 5), q = r.pick([2, 3]), n = r.int(4, 8); const s = (a * (q ** n - 1)) / (q - 1); return { kind: 'numeric', key: 'gs' + a + q + n, family: 'geom-sum', level, prompt: `What is the sum of the first ${n} terms of ${a}, ${a * q}, ${a * q * q}, …?`, answer: s, estSeconds: 45, explain: { steps: [`S = a(qⁿ − 1)/(q − 1) = ${a}(${q}^${n} − 1)/${q - 1} = ${s}.`], principle: 'Geometric sums telescope when multiplied by (q − 1).' } } as NumericItem; }
    const a = r.int(1, 30), d = r.int(2, 7), last = a + d * r.int(5, 25); const n = (last - a) / d + 1; return { kind: 'numeric', key: 'ac' + a + d + last, family: 'arith-count', level, prompt: `How many terms are in the sequence ${a}, ${a + d}, ${a + 2 * d}, …, ${last}?`, answer: n, estSeconds: 30, explain: { steps: [`(${last} − ${a}) ÷ ${d} + 1 = ${n}.`], principle: 'Fencepost reasoning: count gaps, then add one.' } } as NumericItem;
  });
}

/* ───────────── Proof reasoning (find the flawed step / order a proof) ───────────── */
export function genMathProof(rng: RNG, level: number): ChoiceItem | OrderItem {
  const proofs = [
    { claim: 'The sum of two odd numbers is even.', steps: ['Let the odd numbers be 2a + 1 and 2b + 1 for integers a, b.', 'Their sum is 2a + 2b + 2.', 'This equals 2(a + b + 1).', 'Since a + b + 1 is an integer, the sum is even.'] },
    { claim: '√2 is irrational.', steps: ['Suppose √2 = p/q in lowest terms.', 'Then p² = 2q², so p² is even.', 'Hence p is even; write p = 2k.', 'Then 4k² = 2q², so q² = 2k² and q is even.', 'Both p and q even contradicts lowest terms, so √2 is irrational.'] },
    { claim: 'There are infinitely many primes.', steps: ['Suppose there are finitely many primes p₁, …, pₙ.', 'Let N = p₁p₂…pₙ + 1.', 'N leaves remainder 1 when divided by every pᵢ.', 'So N has a prime factor not in the list.', 'This contradicts the assumption, so there are infinitely many primes.'] },
    { claim: 'n² − n is even for every integer n.', steps: ['Write n² − n = n(n − 1).', 'n and n − 1 are consecutive integers.', 'One of two consecutive integers is even.', 'So their product is even.'] },
    { claim: 'The angles of a triangle sum to 180°.', steps: ['Draw a line through one vertex parallel to the opposite side.', 'The two angles formed with the parallel line equal the two base angles (alternate angles).', 'Those two angles plus the vertex angle form a straight line.', 'A straight angle is 180°, so the triangle’s angles sum to 180°.'] },
    { claim: 'If n² is odd then n is odd.', steps: ['Prove the contrapositive: if n is even then n² is even.', 'Let n = 2k.', 'Then n² = 4k² = 2(2k²).', 'So n² is even, which proves the original statement.'] },
    { claim: '1 + 3 + 5 + … + (2n − 1) = n².', steps: ['Base case: for n = 1, the sum is 1 = 1².', 'Assume the formula holds for n = k: the sum is k².', 'Adding the next odd number 2k + 1 gives k² + 2k + 1.', 'This equals (k + 1)², so the formula holds for k + 1.', 'By induction it holds for all n ≥ 1.'] },
    { claim: 'Among any 3 integers, two have the same parity.', steps: ['Each integer is either even or odd — two categories.', 'Three integers placed into two categories means one category receives at least two.', 'Those two integers have the same parity (pigeonhole principle).'] },
  ];
  const pr = rng.pick(proofs);
  // flawed-step variant at higher levels
  const flaws: Record<string, [number, string, string]> = {
    'The sum of two odd numbers is even.': [0, 'Let both odd numbers be 2a + 1.', 'Using the same variable assumes the two odd numbers are equal — the proof would only cover that special case.'],
    'n² − n is even for every integer n.': [2, 'One of two consecutive integers is odd.', 'Knowing one is odd does not make the product even; the key fact is that one of them is even.'],
    'If n² is odd then n is odd.': [0, 'Prove the converse: if n is odd then n² is odd.', 'The converse is a different statement; proving it does not prove the original. The contrapositive is the equivalent form.'],
    'Among any 3 integers, two have the same parity.': [1, 'Three integers placed into two categories means each category receives at least two.', 'Pigeonhole only guarantees at least one category with two; “each” is false (e.g. 1, 3, 2).'],
  };
  const fl = flaws[pr.claim];
  if (level >= 20 && fl && rng.bool(0.6)) {
    const steps = pr.steps.slice(); steps[fl[0]] = fl[1];
    return { kind: 'choice', key: 'pfx:' + pr.claim, family: 'proof-flaw', level, prompt: `This attempted proof that “${pr.claim}” contains one flawed step. Which one?`, choices: steps.map((s, i) => `${i + 1}. ${s}`), answer: fl[0], estSeconds: 60,
      explain: { steps: [fl[2]], principle: 'Checking each step’s justification — not just whether the conclusion is true — is the heart of mathematical rigour.' } };
  }
  const shuffled = rng.shuffle(range(pr.steps.length));
  return { kind: 'order', key: 'pfo:' + pr.claim + shuffled.join(''), family: 'proof-order', level, prompt: `Arrange the steps into a valid proof that ${pr.claim.charAt(0).toLowerCase() + pr.claim.slice(1)}`, entries: shuffled.map((i) => pr.steps[i]), answer: range(pr.steps.length).map((i) => shuffled.indexOf(i)), estSeconds: 50,
    explain: { steps: pr.steps.map((s, i) => `${i + 1}. ${s}`), principle: 'Proofs move from assumptions through justified steps to the claim; each step must rely only on earlier ones.' } };
}

/* ───────────── Olympiad-style problems (verified by brute force) ───────────── */
export function genOlympiad(rng: RNG, level: number): NumericItem {
  return retry(rng, (r) => {
    const t = r.int(0, 5);
    let q = '', ans = 0, steps: string[] = [];
    if (t === 0) { const s = r.int(5, 20), lim = r.pick([99, 999]); ans = range(lim, 1).filter((n) => String(n).split('').reduce((a, c) => a + +c, 0) === s).length; q = `How many positive integers less than ${lim + 1} have digit sum ${s}?`; steps = ['Count digit strings with the given sum (stars and bars with an upper limit of 9 per digit), or enumerate systematically by the leading digit.']; }
    else if (t === 1) { const n = r.int(20, 120), a = r.int(2, 5), b = r.int(a + 1, 9); assert(gcd(a, b) === 1); ans = range(n, 1).filter((x) => x % a === 0 || x % b === 0).length; q = `How many integers from 1 to ${n} are divisible by ${a} or ${b}?`; steps = [`Inclusion–exclusion: ⌊${n}/${a}⌋ + ⌊${n}/${b}⌋ − ⌊${n}/${a * b}⌋ = ${Math.floor(n / a)} + ${Math.floor(n / b)} − ${Math.floor(n / (a * b))}.`]; }
    else if (t === 2) { const N = r.int(30, 200); let c = 0; for (let x = 0; x * x <= N; x++) for (let y = 0; y * y <= N - x * x; y++) if (x * x + y * y === N) c++; assert(c > 0); ans = c; q = `How many ordered pairs of non-negative integers (x, y) satisfy x² + y² = ${N}?`; steps = [`Check x from 0 to ⌊√${N}⌋ and test whether ${N} − x² is a perfect square.`]; }
    else if (t === 3) { const n = r.int(4, 9); ans = range(2 ** n).filter((m) => !(m & (m >> 1))).length; q = `How many binary strings of length ${n} contain no two adjacent 1s?`; steps = ['Let aₙ be the count; a string ends in 0 (any valid n−1 string) or in 01 (any valid n−2 string): aₙ = aₙ₋₁ + aₙ₋₂ — Fibonacci numbers.']; }
    else if (t === 4) { const k = r.int(2, 6); const n = r.int(10, 40); ans = range(n, 1).filter((x) => gcd(x, n) === 1).length; q = `How many integers from 1 to ${n} share no common factor with ${n} (other than 1)?`; steps = [`This is Euler’s totient φ(${n}); use φ(n) = n·∏(1 − 1/p) over primes p dividing n.`]; assert(k > 0); }
    else { const m = r.int(3, 7); const target = r.int(1, m - 1); let c = 0; for (let a = 1; a <= 30; a++) if ((a * a) % m === target) c++; assert(c > 0); ans = c; q = `How many integers a with 1 ≤ a ≤ 30 satisfy a² ≡ ${target} (mod ${m})?`; steps = [`Squares mod ${m} repeat with period ${m}; find which residues work, then count them up to 30.`]; }
    return { kind: 'numeric', key: 'ol:' + q, family: 'olympiad-' + t, level, prompt: q, answer: ans, estSeconds: 120, timeLimit: 600, explain: { steps: [...steps, `Answer: ${ans}.`], principle: 'Competition problems reward finding structure — recursion, symmetry, inclusion–exclusion, invariants — instead of brute calculation.' } };
  });
}

export { cap, big };
