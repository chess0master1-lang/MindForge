import { it } from 'vitest';
declare const process: { env: Record<string, string | undefined> };
// Regenerates docs/EXERCISES.md and docs/EVIDENCE.md when GEN_DOCS=1
it.runIf(process.env.GEN_DOCS === '1')('generate docs', async () => { await import('../scripts/gen-docs'); });
