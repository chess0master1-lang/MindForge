// Packages the production build as a claude.ai Artifact page (fragment HTML + supporting files).
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync, readdirSync } from 'node:fs';
const html = readFileSync('dist/index.html', 'utf8');
const js = html.match(/<script type="module" crossorigin src="\.\/(assets\/[^"]+\.js)"/)[1];
const css = html.match(/<link rel="stylesheet" crossorigin href="\.\/(assets\/[^"]+\.css)"/)[1];
rmSync('artifact', { recursive: true, force: true }); mkdirSync('artifact/assets', { recursive: true }); mkdirSync('artifact/icons', { recursive: true });
cpSync('dist/' + js, 'artifact/' + js); cpSync('dist/' + css, 'artifact/' + css);
cpSync('dist/icons/icon.svg', 'artifact/icons/icon.svg');
const page = `<title>MindForge</title>
<meta name="description" content="Free, scientifically grounded cognitive training with unlimited adaptive exercises.">
<link rel="stylesheet" href="./${css}">
<style>:root{--sat:0px}html,body{background:var(--bg)}</style>
<script>window.__MF_HOSTED_ARTIFACT=1</script>
<div id="app"><p style="padding:24px;font:15px system-ui;color:#666">Loading MindForge…</p></div>
<script type="module" src="./${js}"></script>
`;
writeFileSync('artifact/index.html', page);
console.log('artifact ready:', readdirSync('artifact/assets').join(', '));
