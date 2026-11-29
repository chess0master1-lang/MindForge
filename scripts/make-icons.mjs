// Generates MindForge app icons, maskable icon, favicon and iOS splash screens as PNGs
// using a tiny built-in rasteriser (anti-aliased convex polygons + gradients) — no dependencies.
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function png(w, h, rgba) {
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4); }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
class Canvas {
  constructor(w, h) { this.w = w; this.h = h; this.d = Buffer.alloc(w * h * 4); }
  fill(fn, clip = () => 1) { for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { const a = clip(x + 0.5, y + 0.5); if (a <= 0) continue; this.blend(x, y, fn(x / this.w, y / this.h), a); } }
  blend(x, y, [r, g, b, a = 1], cov) { const i = (y * this.w + x) * 4; const A = a * cov; const da = this.d[i + 3] / 255; const oa = A + da * (1 - A); if (oa <= 0) return; this.d[i] = (r * A + this.d[i] * da * (1 - A)) / oa; this.d[i + 1] = (g * A + this.d[i + 1] * da * (1 - A)) / oa; this.d[i + 2] = (b * A + this.d[i + 2] * da * (1 - A)) / oa; this.d[i + 3] = oa * 255; }
  /** anti-aliased convex polygon (4×4 supersampling within its bounding box) */
  poly(pts, color) {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const x0 = Math.max(0, Math.floor(Math.min(...xs))), x1 = Math.min(this.w - 1, Math.ceil(Math.max(...xs))), y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(this.h - 1, Math.ceil(Math.max(...ys)));
    const inside = (px, py) => { let s = 0; for (let i = 0; i < pts.length; i++) { const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length]; const c = (bx - ax) * (py - ay) - (by - ay) * (px - ax); if (c !== 0) { if (s === 0) s = Math.sign(c); else if (Math.sign(c) !== s) return false; } } return true; };
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { let n = 0; for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++) if (inside(x + (sx + 0.5) / 4, y + (sy + 0.5) / 4)) n++; if (n) this.blend(x, y, typeof color === 'function' ? color(x, y) : color, n / 16); }
  }
}
const roundRect = (w, h, r) => (x, y) => { const dx = Math.max(r - x, 0, x - (w - r)), dy = Math.max(r - y, 0, y - (h - r)); const d = Math.hypot(dx, dy) - r; return Math.max(0, Math.min(1, 0.5 - d)); };
const C1 = hex('#4f46e5'), C2 = hex('#7c3aed'), C3 = hex('#c084fc'), DEEP = hex('#312e81');
function background(cv, opts = {}) {
  cv.fill((u, v) => { let c = mix(C1, C2, Math.min(1, (u + v) / 1.6)); const rg = Math.max(0, 1 - Math.hypot(u - 0.85, v - 0.1) / 0.75); c = mix(c, C3, rg * 0.45); const dk = Math.max(0, (v - 0.55) / 0.45); c = mix(c, DEEP, dk * 0.35); return [...c, 1]; }, opts.clip);
}
/** The MindForge mark: an isometric cube (three faces) — reasoning made solid. */
function cube(cv, cx, cy, s) {
  const P = (a) => [cx + s * Math.cos((a * Math.PI) / 180), cy + s * Math.sin((a * Math.PI) / 180)];
  const top = P(-90), ur = P(-30), lr = P(30), bot = P(90), ll = P(150), ul = P(210), c = [cx, cy];
  cv.poly([top, ur, c, ul], [255, 255, 255, 0.97]);
  cv.poly([ul, c, bot, ll], [255, 255, 255, 0.58]);
  cv.poly([c, ur, lr, bot], [255, 255, 255, 0.78]);
  // inner corner: a smaller cube carved into the top face gives depth ("forged" facet)
  const k = 0.42; const Q = (p) => [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k - s * 0.5];
  const t2 = Q(top), r2 = Q(ur), l2 = Q(ul), c2 = Q(c);
  cv.poly([t2, r2, c2, l2], [...hex('#6d5ce8'), 0.55]);
}
function icon(size, { rounded = false, scale = 0.56, file }) {
  const cv = new Canvas(size, size);
  background(cv, { clip: rounded ? roundRect(size, size, size * 0.225) : undefined });
  cube(cv, size / 2, size / 2 + size * 0.02, (size * scale) / 2);
  writeFileSync(file, png(size, size, cv.d));
}
mkdirSync('public/icons', { recursive: true }); mkdirSync('public/splash', { recursive: true });
icon(512, { rounded: true, file: 'public/icons/icon-512.png' });
icon(192, { rounded: true, file: 'public/icons/icon-192.png' });
icon(512, { rounded: false, scale: 0.46, file: 'public/icons/maskable-512.png' });
icon(180, { rounded: false, file: 'public/icons/apple-touch-icon.png' });
icon(32, { rounded: true, scale: 0.66, file: 'public/icons/favicon-32.png' });
// splash screens: warm paper background with the mark and wordmark-free composition (text rendering not needed)
for (const [w, h] of [[1320, 2868], [1290, 2796], [1206, 2622], [1179, 2556], [1284, 2778], [1170, 2532], [1125, 2436], [828, 1792], [750, 1334]]) {
  const cv = new Canvas(w, h); cv.d.fill(0);
  const bg = hex('#f5f4ef'); for (let i = 0; i < w * h; i++) { cv.d[i * 4] = bg[0]; cv.d[i * 4 + 1] = bg[1]; cv.d[i * 4 + 2] = bg[2]; cv.d[i * 4 + 3] = 255; }
  const t = Math.round(w * 0.24); const ox = Math.round((w - t) / 2), oy = Math.round(h * 0.42 - t / 2);
  const tile = new Canvas(t, t); background(tile, { clip: roundRect(t, t, t * 0.225) }); cube(tile, t / 2, t / 2 + t * 0.02, (t * 0.56) / 2);
  for (let y = 0; y < t; y++) for (let x = 0; x < t; x++) { const i = (y * t + x) * 4; const a = tile.d[i + 3] / 255; if (a) cv.blend(ox + x, oy + y, [tile.d[i], tile.d[i + 1], tile.d[i + 2], 1], a); }
  writeFileSync(`public/splash/splash-${w}x${h}.png`, png(w, h, cv.d));
}
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4f46e5"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs><rect width="64" height="64" rx="14.4" fill="url(#g)"/><g transform="translate(32 32.6)"><path d="M0-18L15.6-9 0 0-15.6-9z" fill="#fff" fill-opacity=".97"/><path d="M-15.6-9L0 0V18L-15.6 9z" fill="#fff" fill-opacity=".58"/><path d="M0 0L15.6-9V9L0 18z" fill="#fff" fill-opacity=".78"/><path d="M0-16.6L6.6-12.8 0-9-6.6-12.8z" fill="#6d5ce8" fill-opacity=".55"/></g></svg>`;
writeFileSync('public/icons/icon.svg', svg);
console.log('icons and splash screens written');
