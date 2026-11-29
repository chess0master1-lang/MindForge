declare const process: { env: Record<string, string | undefined> };
import { describe, it, expect } from 'vitest';
import { RNG } from '../src/core/rng';
const mods = (process.env.MODS || 'fluid').split(',');
const N = +(process.env.N || 150);
for (const name of mods) {
  describe(name, async () => {
    const m: any = await import(`../src/exercises/gens/${name}.ts`);
    for (const fn of Object.keys(m).filter((k) => k.startsWith('gen'))) {
      it(fn, () => {
        let fails = 0; const keys = new Set<string>(); const msgs: string[] = []; const t0 = Date.now();
        for (let i = 0; i < N; i++) {
          const level = 1 + ((i * 7) % 140);
          try {
            const it = m[fn](new RNG(fn + i), level);
            keys.add(it.key);
            if (it.kind === 'choice') { if (!(it.answer >= 0 && it.answer < it.choices.length)) throw new Error('bad idx'); if (new Set(it.choices).size !== it.choices.length) throw new Error('dupe choices'); }
            if (it.kind === 'numeric' && !Number.isFinite(it.answer)) throw new Error('bad numeric');
          } catch (e: any) { fails++; if (msgs.length < 3) msgs.push(level + ': ' + e.message); }
        }
        console.log(`${name}.${fn}: fails=${fails} unique=${keys.size}/${N} ${Date.now() - t0}ms ${msgs.join(' | ')}`);
        expect(fails).toBe(0);
      });
    }
  });
}
