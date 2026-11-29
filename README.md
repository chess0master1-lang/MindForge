# MindForge

**Live app:** https://chess0master1-lang.github.io/MindForge/ — open in Safari on iPhone → Share → Add to Home Screen.

A free, offline-first, scientifically grounded cognitive training app. It is a Progressive Web App
that installs to the iPhone home screen and runs on Windows. **167 exercise types** in 13 domains, each with
unlimited procedurally generated, independently verified items, adaptive difficulty, spaced mistake review
and a research-informed daily routine.

- **Today** – a personalised 30/45/60/custom-minute routine weighted by evidence and by your weakest areas,
  with pause/resume, skip, “different exercise”, optional breaks and an end-of-session summary.
- **Library** – every exercise, unlimited, in adaptive, fixed-level, timed, untimed and review-mistakes modes,
  with search, domain/evidence/level filters, favourites and recent exercises.
- **Progress** – an internal Cognitive Performance Index (explicitly *not* IQ), domain radar compared with your
  baseline, a consistency heatmap, difficulty/accuracy/response-time trends, performance on unfamiliar formats,
  the mistake database and 30-day benchmarks.
- **Research** – what the evidence does and does not support, near versus far transfer, how time is allocated,
  how difficulty adapts, item-quality guarantees, and a registry of 50 real sources with DOI links.

## Use it

```powershell
npm install
npm run dev        # development server
npm test           # unit, verification and simulation tests (Vitest)
npm run build      # production build in dist/
npx playwright test   # end-to-end tests in WebKit (iPhone 15 Pro Max, iPhone SE, desktop)
```

### Deploy (free, permanent HTTPS)

**GitHub Pages:** create an empty public repository named `mindforge`, then run

```powershell
powershell -ExecutionPolicy Bypass -File .\deploy.ps1
```

After that, every push to `main` is tested, built and published by `.github/workflows/deploy.yml`.
Alternatives: `deploy-cloudflare.ps1` (Cloudflare Pages) or any static host (`netlify.toml` is included).

### Install on iPhone

Open the site in Safari → Share → **Add to Home Screen**. MindForge then runs full-screen and offline.

### Sync between iPhone and computer (optional)

Progress is stored on each device (IndexedDB). For automatic sync, create a free Supabase project, run the SQL
in **Settings → Sync → Setup guide** (also in `src/core/sync.ts`), then enter the project URL, anon key, an email
and a password on each device. Without an account you can move progress with **Export / Import backup**, which
merges instead of overwriting.

## Documentation

- [docs/EXERCISES.md](docs/EXERCISES.md) — the full exercise catalogue with benefits and evidence ratings
- [docs/EVIDENCE.md](docs/EVIDENCE.md) — scientific evidence registry
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — technical architecture, generation and validation
- [docs/STATUS.md](docs/STATUS.md) — implementation progress, test results and known limitations

## Credits

Typefaces: [Inter](https://github.com/rsms/inter) and [Bricolage Grotesque](https://github.com/ateliertriay/bricolage),
both under the SIL Open Font License 1.1 (see [src/fonts/LICENSE.md](src/fonts/LICENSE.md)). The app icon is drawn
by `scripts/make-icons.mjs` (no external assets).
