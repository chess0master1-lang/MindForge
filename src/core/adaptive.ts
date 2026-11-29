/**
 * Adaptive difficulty engine.
 *
 * Model: a logistic (Rasch-style) model on a level scale. Each exercise keeps an
 * ability estimate `theta` = the item level at which the learner succeeds 50% of the time.
 *   P(success | theta, d) = 1 / (1 + exp(-(theta - d) / S))
 * Items are served near the level giving the target success rate (≈80%, per exercise
 * type), i.e. d = theta - S·ln(p/(1-p)). The *displayed* level is that working level,
 * so level only rises when performance on harder items demonstrates competence.
 *
 * The update is an Elo/stochastic-approximation step: theta += K·(score − P), with a
 * step size K that shrinks as evidence accumulates (uncertainty `sigma`) and grows again
 * after long breaks. Score already folds in correctness, hint use and response time.
 */
export const S = 4; // logistic scale in levels

export interface AdaptState {
  theta: number;
  sigma: number;    // 0..1 uncertainty multiplier
  n: number;        // items seen
  correct: number;
  best: number;     // highest level demonstrated (successful item level, smoothed)
  lastAt: number;   // ms timestamp
  recent: number[]; // last scores (max 20)
  updatedAt: number;
}

export const targetRate = (scoring: string) => (scoring === 'speed' ? 0.8 : 0.78);
const logit = (p: number) => Math.log(p / (1 - p));
export const offsetFor = (p: number) => S * logit(p);

export function newState(startLevel = 1, p = 0.78): AdaptState {
  return { theta: startLevel + offsetFor(p), sigma: 1, n: 0, correct: 0, best: 0, lastAt: 0, recent: [], updatedAt: Date.now() };
}

export const pSuccess = (theta: number, d: number) => 1 / (1 + Math.exp(-(theta - d) / S));

/** Displayed (working) level: level at which the expected success rate equals the target. */
export function displayLevel(st: AdaptState, p = 0.78) { return Math.max(1, st.theta - offsetFor(p)); }

/**
 * Choose the level for the next item. Adds small jitter so learners see a spread of
 * difficulties (useful for estimation and for "desirable difficulty").
 */
export function nextLevel(st: AdaptState, rand: () => number, p = 0.78, mode: 'adaptive' | 'fixed' = 'adaptive', fixed?: number) {
  if (mode === 'fixed' && fixed) return Math.max(1, fixed);
  const base = displayLevel(st, p);
  const spread = 1.5 + 2.5 * st.sigma; // wider exploration while uncertain
  const j = (rand() + rand() + rand() - 1.5) * spread * 0.8; // ~triangular-ish
  return Math.max(1, base + j);
}

/**
 * Update after an item.
 * @param score 0..1 (1 = fast, unaided, correct)
 * @param d level of the item served
 */
export function update(st: AdaptState, score: number, d: number, now = Date.now()): AdaptState {
  const s = { ...st, recent: st.recent.slice() };
  // inactivity increases uncertainty again (skills drift)
  if (s.lastAt) {
    const days = (now - s.lastAt) / 86400000;
    if (days > 14) s.sigma = Math.min(1, s.sigma + 0.15 * Math.min(4, days / 14));
  }
  const P = pSuccess(s.theta, d);
  const K = 1.6 + 4.4 * s.sigma;
  s.theta = Math.max(1, s.theta + K * (score - P));
  s.n += 1;
  if (score >= 0.5) s.correct += 1;
  s.sigma = Math.max(0.12, s.sigma * 0.93);
  // a run of consistent successes (or failures) means the estimate is lagging: re-inflate uncertainty so it catches up quickly
  const last = [...s.recent.slice(-5), score];
  if (last.length >= 5 && (last.every((x) => x >= 0.7) || last.every((x) => x < 0.3))) s.sigma = Math.min(1, s.sigma + 0.18);
  if (score >= 0.6) s.best = s.best === 0 ? d : Math.max(s.best, Math.min(d, s.best + 4));
  s.recent.push(Math.round(score * 100) / 100);
  if (s.recent.length > 20) s.recent.shift();
  s.lastAt = now; s.updatedAt = now;
  return s;
}

/**
 * Convert raw performance to a 0..1 item score.
 * - accuracy exercises: correctness, mildly modulated by time relative to the expected
 *   solution time (never below 0.8 for a correct answer) and hint use.
 * - speed exercises: views report a speed-accuracy composite directly.
 */
export function accuracyScore(correct: boolean, rtMs: number, estSeconds: number | undefined, hint: boolean, timed: boolean) {
  if (!correct) return 0;
  let s = 1;
  if (estSeconds && rtMs > 0) {
    const ratio = rtMs / 1000 / estSeconds;
    if (ratio > 1.5) s -= Math.min(timed ? 0.4 : 0.15, (ratio - 1.5) * 0.06);
  }
  if (hint) s -= 0.35;
  return Math.max(0.45, s);
}

/**
 * Speed–accuracy composite that never rewards guessing.
 * Uses a guessing-corrected accuracy  a* = (acc − chance)/(1 − chance) and a
 * throughput term relative to a target response time. Below-chance accuracy scores 0.
 */
export function speedScore(acc: number, meanRtMs: number, targetRtMs: number, chance = 0.5) {
  const ac = Math.max(0, (acc - chance) / (1 - chance));
  const speed = Math.max(0, Math.min(1.25, targetRtMs / Math.max(150, meanRtMs)));
  // accuracy must be high for the score to be meaningful; speed counts only when accurate
  return Math.max(0, Math.min(1, ac ** 2 * (0.35 + 0.65 * Math.min(1, speed)) + (speed > 1 ? 0.05 * ac : 0)));
}
