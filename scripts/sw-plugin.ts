import type { Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Generates the service worker at build time with a precache list of every emitted asset
 * (plus files in /public), versioned by a content hash so updates are detected reliably.
 */
export function swPlugin(): Plugin {
  return {
    name: 'mindforge-sw',
    apply: 'build',
    generateBundle(_opts, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith('.map'));
      const pub: string[] = [];
      const walk = (dir: string, rel = '') => {
        for (const f of readdirSync(dir)) {
          const p = join(dir, f); const r = rel ? rel + '/' + f : f;
          if (statSync(p).isDirectory()) walk(p, r); else if (!/^sw\.js$|\.md$/.test(r)) pub.push(r);
        }
      };
      try { walk('public'); } catch { /* no public dir */ }
      const all = ['./', ...[...files, ...pub].map((f) => './' + f)];
      const hash = createHash('sha256');
      for (const f of files) { const c = bundle[f] as any; hash.update(f); hash.update(c.code || c.source || ''); }
      for (const f of pub) hash.update(readFileSync(join('public', f)));
      const version = hash.digest('hex').slice(0, 12);
      const tpl = readFileSync('scripts/sw-template.js', 'utf8');
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: tpl.replace('__VERSION__', version).replace('__PRECACHE__', JSON.stringify(all)) });
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version, built: new Date().toISOString() }) });
    },
  };
}
