# MindForge — technical architecture

MindForge is a static, client-side Progressive Web App. Every core feature — exercise generation, answer
validation, adaptive difficulty, scoring, routine generation and progress analytics — runs on the device.
There is no application server: once installed, the app works with the computer off, Claude closed and no
network connection. The only optional network feature is cross-device sync through a user-owned Supabase
project (free tier).

```
index.html ─ main.tsx ─ app.tsx (hash router, shell, nav)
                         ├─ pages/  Today · Library · Progress · Research · Settings · (Gallery: dev QA)
                         └─ ui/Player.tsx  (focused training screen; pause/skip/replace/hint/feedback/summary)
                               └─ ui/ItemView.tsx → views/{standard, logic, memory, speed, puzzles}.tsx
core/
  rng.ts        seeded PRNG (mulberry32 + string hashing) → every item is reproducible from its seed
  types.ts      Item kinds: choice · multi · numeric · text · order · open · custom(view)
  adaptive.ts   logistic ability model, item level selection, score functions (accuracy, speed–accuracy)
  profile.ts    persistent state, recordResult (adaptive update, attempt log, day stats, mistake DB), merge
  db.ts         IndexedDB key–value store (in-memory fallback)
  session.ts    item generation with duplicate avoidance + integrity validation; mistake review planning
  drivers.ts    Routine / Practice / Review / Assessment session drivers
  routine.ts    evidence-weighted, adaptive daily allocation and exercise selection
  analytics.ts  CPI, trends, heatmap, strengths, novel-format performance, benchmarks
  sync.ts       Supabase REST sync (no SDK), JSON backup export/import
exercises/
  registry.ts   167 exercise definitions with benefits and evidence ratings
  categories.ts 13 domains with OKLCH hue palette
  svg.ts        figure toolkit; gens/geom.ts polyomino/polycube geometry + isometric renderer
  gens/*.ts     generators: matrix, fluid, deductive, logic engine, inductive, wm, math, spatial,
                speed/attention, verbal, critical, ltm, puzzles (Sudoku/nonogram/Kakuro/cages/lights),
                strategy, creativity; seqfit.ts = ambiguity checker for sequences
content/        original question banks (vocabulary, analogies, categories, passages, science, facts, critical)
research/sources.ts  evidence registry (real publications with DOIs)
scripts/        sw-plugin (build-time precache manifest), sw-template, make-icons (PNG rasteriser), gen-docs
```

## Item generation and validation

* `generate(rng, level)` builds an item deterministically from a seed. Generators throw `GenError` when an
  instance is invalid or ambiguous; `retry()` re-rolls with derived seeds.
* Ambiguity / uniqueness guarantees:
  * **Series** (number, letter): every rule family in `seqfit.ts` that fits the visible terms must predict
    the same continuation (polynomial, geometric, recurrences, interleaved, alternating operations, primes…).
  * **Matrices**: each attribute's grid is fitted with every rule family (constant, row/column constant,
    progressions, distribution-of-three, arithmetic); all fits must agree on the missing cell. Distractors
    differ from the answer in one attribute and therefore violate a rule.
  * **Analogies / transformations**: every transformation in the library that maps the example must give
    the same result on the target.
  * **Logic grids, ordering, CSP, knights & knaves, elimination**: exhaustive or backtracking solvers
    require exactly one solution; redundant clues are pruned.
  * **Sudoku**: bitmask solver confirms uniqueness after each clue removal. **Nonograms**: accepted only if
    solvable by line logic (⇒ unique, no guessing). **Kakuro / cage puzzles**: solver counts solutions; givens
    or cage splits are added at points of divergence until unique.
  * **Spatial**: chirality checked with canonical forms under rotation groups (2D: 4, 3D: 24); cube nets are
    derived by enumerating hexominoes and folding; cube views are validated with an orientation determinant.
* `session.validate()` re-checks structural integrity before any item is shown; recently seen item keys
  are avoided.

## Adaptive difficulty

Per exercise: ability θ on an open-ended level scale; P(success) = 1/(1+e^-(θ−d)/4). Items are served at the
level giving ≈78–80% success (plus small jitter). θ ← θ + K(score − P), with K shrinking as evidence
accumulates and re-expanding after long breaks or runs of consistent successes/failures. Displayed level =
θ − 4·logit(0.78). Scores: accuracy items 0/0.45–1 (time, hints); speed blocks use a guessing-corrected
speed–accuracy composite; device latency is absorbed by a per-device simple-RT calibration.

## Persistence, sync and offline

* Profile saved to IndexedDB after every item (and on page hide). `navigator.storage.persist()` requested.
* Merge is conflict-free: attempts union by id, exercise states and mistakes last-writer-wins by timestamp,
  per-device day statistics, favourites LWW. Used both by sync and by backup import.
* Service worker (generated at build with a hashed version and full precache list): network-first for the
  app shell, cache-first for hashed assets; never intercepts sync traffic.

## Security & privacy

No data leaves the device unless sync is enabled. Sync uses only the public anon key; Row Level Security
isolates each user's row. Credentials (tokens) are stored locally and excluded from uploads and exports.
Netlify headers include a strict Content-Security-Policy (no third-party scripts).
