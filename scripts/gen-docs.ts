// Generates docs/EXERCISES.md and docs/EVIDENCE.md from the live registry (run: npx vite-node scripts/gen-docs.ts, or via vitest helper)
import { writeFileSync, mkdirSync } from 'node:fs';
import { EXERCISES } from '../src/exercises/registry';
import { CATEGORIES } from '../src/exercises/categories';
import { SOURCES } from '../src/research/sources';

const EVL: Record<string, string> = { strong: 'Strong', moderate: 'Moderate', mixed: 'Preliminary / mixed', specific: 'Primarily task-specific' };
let md = `# MindForge exercise catalog\n\n${EXERCISES.length} exercise types across ${CATEGORIES.length} domains. Every objectively scored exercise is procedurally generated from a seed with an independently computed answer; items marked *bank* draw from original question banks written for MindForge. Generated automatically from \`src/exercises/registry.ts\`.\n\n`;
for (const c of CATEGORIES) {
  const xs = EXERCISES.filter((e) => e.category === c.id);
  md += `## ${c.name} (${xs.length})\n\n${c.blurb}${c.scored ? '' : ' **Self-assessed; excluded from objective scores.**'}\n\n| Exercise | What you do | Primary benefit | Skill evidence | Transfer evidence | Source |\n|---|---|---|---|---|---|\n`;
  for (const e of xs) md += `| ${e.name} | ${e.description} | ${e.primary}${e.secondary.length ? ` (also: ${e.secondary.join(', ')})` : ''} | ${EVL[e.evidence.target]} | ${EVL[e.evidence.transfer]} | ${e.tags?.includes('bank') ? 'bank' : 'procedural'} |\n`;
  md += '\n';
}
mkdirSync('docs', { recursive: true });
writeFileSync('docs/EXERCISES.md', md);

let ev = `# Scientific evidence registry\n\nAll ${SOURCES.length} sources are published works with DOIs. Summaries are MindForge's own brief paraphrases; consult the originals for details.\n\n`;
for (const t of [...new Set(SOURCES.map((s) => s.topic))]) {
  ev += `## ${t}\n\n`;
  for (const s of SOURCES.filter((x) => x.topic === t)) ev += `- ${s.cite}. **${s.title}.** *${s.venue}.* https://doi.org/${s.doi}  \n  _${s.type}_ — ${s.summary}\n`;
  ev += '\n';
}
ev += `## How evidence is classified per exercise\n\n- **Strong** — consistent findings across meta-analyses or multiple well-controlled trials.\n- **Moderate** — reliable effects of moderate size, or strong evidence with important limits.\n- **Preliminary / mixed** — small-sample, early or conflicting findings.\n- **Primarily task-specific** — improvement mainly on the trained task.\n\nEach exercise carries two ratings: improvement of the targeted skill, and transfer beyond it. See docs/EXERCISES.md.\n`;
writeFileSync('docs/EVIDENCE.md', ev);
console.log('docs written');
