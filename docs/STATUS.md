# Implementation status, test results and known limitations

_Last updated: 29 November 2026_

## Implemented and tested

| Area | Status | Verified by |
|---|---|---|
| 167 exercise types in 13 domains (procedural generators + original banks) | Done | `tests/generators.test.ts` — every exercise at 12 levels (1 → 400), ~25 seeds each (≈50,000 items per run): structural validity, no `undefined`/`NaN` in text, determinism, variety, generation speed |
| Independent answer verification | Done | `tests/verification.test.ts` — arithmetic re-evaluated by a separate parser; symbol equations brute-forced; series ambiguity re-checked; truth tables evaluated by an independent evaluator; Sudoku/nonogram/Kakuro/cage solutions checked against every constraint and uniqueness; make-the-target solutions re-evaluated; lights-out, jug, Tower of London and Hanoi optima re-computed; all 11 cube nets derived by enumeration |
| Adaptive difficulty | Done | Simulated learners at levels 5–150 converge within a few levels with ≈79% success; no promotion on volume alone; no cap at 100; guessing earns zero on speed tasks |
| Daily routine (30/45/60/custom), weakness weighting, interleaving, spaced mistake review, breaks, pause/skip/replace, summary | Done | `tests/engine.test.ts` (allocation sums, weakness weighting, determinism, full routine run) + E2E |
| Baseline (10 domains, ~20–25 min) and 30-day benchmarks with alternate forms | Done | `tests/engine.test.ts` |
| Progress: CPI (documented, not IQ), radar vs baseline, heatmap, trends, unfamiliar-format performance, mistake DB, benchmarks | Done | Visual QA with simulated history |
| Research tab with 50 real sources (DOI links) and per-exercise evidence ratings | Done | Manual review |
| Persistence (IndexedDB, saved after every item), backup export/import with merge | Done | `tests/sync.test.ts`, E2E reload test |
| Cross-device sync (Supabase REST, RLS, offline-tolerant) | Implemented | `tests/sync.test.ts` against a mock of the Supabase auth/REST API (iPhone ↔ desktop, offline catch-up, user isolation, wrong password). **Not yet tested against a live Supabase project** (needs your account). |
| PWA: manifest, icons, iOS splash screens, service worker, offline | Done | E2E in WebKit, locally and against the live site: manifest/icons served, service worker active, app and exercises work with the network disabled |
| Responsive UI (iPhone SE → Pro Max → desktop), light/dark themes | Done | E2E in WebKit on iPhone 15 Pro Max, iPhone SE and 1440×900; no horizontal overflow on any page |

**Latest results:** 202 unit/verification/simulation/performance tests passed; 57/57 browser tests passed in WebKit (8 end-to-end scenarios and 11 accessibility audits — light and dark, plus the training screen — on iPhone 15 Pro Max, iPhone SE and desktop). The axe audits report no serious or critical WCAG 2 A/AA violations.

## Deployment

**Live:** https://chess0master1-lang.github.io/MindForge/ — GitHub Pages (free), served over HTTPS from the `gh-pages`
branch of the public repository `chess0master1-lang/MindForge`. It does not depend on this computer: every core feature
runs in the browser, and after the first visit the service worker keeps the app available offline.

- Every push to `main` runs `.github/workflows/deploy.yml`: install, unit/verification tests, build, publish to `gh-pages`.
- Verified on the live site (29 Nov 2026): all pages, assets, manifest, icons and splash screens served with correct types;
  65/65 Playwright tests passed against the live URL in WebKit on iPhone 15 Pro Max, iPhone SE, iPhone landscape and
  desktop (navigation, training, persistence across reloads, service worker, offline mode, accessibility in light/dark).
- Run the browser suite against the live site: `$env:BASE_URL = "https://chess0master1-lang.github.io/MindForge/"; npx playwright test`.
- `deploy.ps1` republishes manually; `deploy-cloudflare.ps1` is an alternative host.
- The earlier claude.ai artifact preview is superseded by the live site.
- Netlify was tried first: the account's free credits are exhausted (adding credits would cost money, so it was not
  done). An empty site `mindforge-cognitive` was created during that attempt and can be deleted from the Netlify dashboard.

## Known limitations

- **Bank-based exercises repeat sooner** than procedural ones (reading passages, implied meanings, fallacies,
  biases, science concepts, remote associates). They are flagged *bank* in the catalogue. The banks are original
  and can be extended in `src/content/`.
- **Creativity tasks are self-assessed** (rubric) and deliberately excluded from scores.
- **Speech-based tasks** (dual/triple n-back sound channel, auditory span) use the device's built-in speech
  voices; if none is available the letters are shown visually instead.
- **Haptics:** iPhones provide only a light system tap (iOS Safari has no vibration API); Android/desktop Chrome
  use the Vibration API.
- **The CPI is not normed.** It reflects MindForge's own difficulty scale; part of any increase reflects practice
  with these formats (see the unfamiliar-format measure and benchmarks).
- **Logic-grid aid** marks person × attribute cells; attribute × attribute sub-grids are not shown.
- **Sync** needs a free Supabase project you create (credentials are never bundled).
