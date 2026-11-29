// Generates the MindForge icon set (app icons, maskable, favicon, iOS splash screens) with a small,
// dependency-free rasteriser: anti-aliased shapes, per-shape paint functions, radial glows.
// Motif: a cut crystal seen from above — 6 crown facets around a faceted table — glowing on deep indigo.
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function png(w, h, rgba) {
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4); }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * Math.max(0, Math.min(1, t)));
const smooth = (t) => t * t * (3 - 2 * t);

class Canvas {
  constructor(w, h) { this.w = w; this.h = h; this.d = Buffer.alloc(w * h * 4); }
  blend(x, y, [r, g, b, a = 1], cov) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4; const A = a * cov; if (A <= 0) return; const da = this.d[i + 3] / 255; const oa = A + da * (1 - A);
    this.d[i] = (r * A + this.d[i] * da * (1 - A)) / oa; this.d[i + 1] = (g * A + this.d[i + 1] * da * (1 - A)) / oa; this.d[i + 2] = (b * A + this.d[i + 2] * da * (1 - A)) / oa; this.d[i + 3] = oa * 255;
  }
  /** fill a region given by an inside(x,y) predicate within a bounding box, 4×4 supersampled; paint(x,y) → rgba */
  shape(bbox, inside, paint) {
    const [x0, y0, x1, y1] = bbox.map((v, i) => (i < 2 ? Math.max(0, Math.floor(v)) : Math.min(i === 2 ? this.w - 1 : this.h - 1, Math.ceil(v))));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      // fast path: pixels fully inside or fully outside need no supersampling
      const c4 = (inside(x, y) ? 1 : 0) + (inside(x + 1, y) ? 1 : 0) + (inside(x, y + 1) ? 1 : 0) + (inside(x + 1, y + 1) ? 1 : 0);
      let n = 0;
      if (c4 === 4) n = 16; else if (c4 === 0 && !inside(x + 0.5, y + 0.5)) n = 0;
      else for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++) if (inside(x + (sx + 0.5) / 4, y + (sy + 0.5) / 4)) n++;
      if (n) this.blend(x, y, paint(x + 0.5, y + 0.5), n / 16);
    }
  }
  poly(pts, paint) {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const inside = (px, py) => { let s = 0; for (let i = 0; i < pts.length; i++) { const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length]; const c = (bx - ax) * (py - ay) - (by - ay) * (px - ax); if (c !== 0) { if (!s) s = Math.sign(c); else if (Math.sign(c) !== s) return false; } } return true; };
    this.shape([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], inside, typeof paint === 'function' ? paint : () => paint);
  }
  line(a, b, w, color) { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), nx = (-dy / L) * w / 2, ny = (dx / L) * w / 2; this.poly([[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]], color); }
  glow(cx, cy, rx, ry, color, alpha) { this.shape([cx - rx, cy - ry, cx + rx, cy + ry], (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, (x, y) => { const d = Math.sqrt(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2); return [...color, alpha * (1 - smooth(Math.min(1, d))) ** 1.6]; }); }
}
const roundRect = (w, h, r) => (x, y) => { const dx = Math.max(r - x, 0, x - (w - r)), dy = Math.max(r - y, 0, y - (h - r)); return Math.hypot(dx, dy) <= r; };

const INK0 = hex('#2b1d86'), INK1 = hex('#120f3a'), INK2 = hex('#07061c');
const VIOLET = hex('#8b5cf6'), CYAN = hex('#22d3ee'), PINK = hex('#e879f9');
/** Background: deep indigo with a violet bloom behind the gem and a cool teal bloom at the bottom-left. */
function background(cv, S, clip) {
  cv.shape([0, 0, S, S], clip || (() => true), (x, y) => { const u = x / S, v = y / S; const t = Math.min(1, (u * 0.55 + v * 0.85)); return [...(t < 0.5 ? mix(INK0, INK1, t * 2) : mix(INK1, INK2, (t - 0.5) * 2)), 1]; });
  const inClip = clip || (() => true);
  const g = (cx, cy, r, c, a) => cv.shape([cx - r, cy - r, cx + r, cy + r], (x, y) => inClip(x, y) && (x - cx) ** 2 + (y - cy) ** 2 <= r * r, (x, y) => [...c, a * (1 - smooth(Math.min(1, Math.hypot(x - cx, y - cy) / r))) ** 1.4]);
  g(S * 0.5, S * 0.47, S * 0.6, VIOLET, 0.9);
  g(S * 0.18, S * 0.92, S * 0.42, CYAN, 0.22);
  g(S * 0.86, S * 0.12, S * 0.3, PINK, 0.18);
}
/** Cut crystal: 6 crown facets + 6 table facets, shaded by facet orientation against a top-left light. */
function gem(cv, cx, cy, R) {
  const P = (r, k) => { const a = ((-90 + 60 * k) * Math.PI) / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
  const outer = [0, 1, 2, 3, 4, 5].map((k) => P(R, k)), inner = [0, 1, 2, 3, 4, 5].map((k) => P(R * 0.5, k + 0.0)), c = [cx, cy - R * 0.03];
  cv.glow(cx, cy, R * 1.55, R * 1.55, hex('#7c3aed'), 0.55); // halo behind the crystal
  cv.glow(cx, cy + R * 1.04, R * 0.95, R * 0.18, hex('#c4b5fd'), 0.55); // reflected light below
  const light = (-125 * Math.PI) / 180;
  const shadeFor = (ang) => Math.pow(0.5 + 0.5 * Math.cos(ang - light), 1.35);
  const deep = hex('#2a1484'), mid = hex('#6d4bff'), bright = hex('#e4ddff'), ice = hex('#8be9fb');
  for (let k = 0; k < 6; k++) {
    const k2 = (k + 1) % 6; const ang = ((-60 + 60 * k) * Math.PI) / 180; const b = shadeFor(ang);
    const base = b < 0.5 ? mix(deep, mid, b * 2) : mix(mid, bright, (b - 0.5) * 2);
    const tint = mix(base, ice, Math.max(0, Math.cos(ang - (150 * Math.PI) / 180)) * 0.35);
    const quad = [outer[k], outer[k2], inner[k2], inner[k]];
    const [ox, oy] = [(outer[k][0] + outer[k2][0]) / 2, (outer[k][1] + outer[k2][1]) / 2], [ix, iy] = [(inner[k][0] + inner[k2][0]) / 2, (inner[k][1] + inner[k2][1]) / 2];
    cv.poly(quad, (x, y) => { const t = ((x - ox) * (ix - ox) + (y - oy) * (iy - oy)) / ((ix - ox) ** 2 + (iy - oy) ** 2); return [...mix(mix(tint, deep, 0.25), tint, t * 1.1), 1]; });
  }
  for (let k = 0; k < 6; k++) {
    const k2 = (k + 1) % 6; const ang = ((-60 + 60 * k) * Math.PI) / 180; const b = 0.62 + 0.38 * shadeFor(ang + Math.PI);
    const col = mix(hex('#b9a8ff'), hex('#ffffff'), b - 0.45);
    cv.poly([inner[k], inner[k2], c], (x, y) => [...mix(col, mix(col, ice, 0.25), (y - (cy - R * 0.5)) / R), 1]);
  }
  const edge = [255, 255, 255, 0.5], w = Math.max(1, R * 0.018);
  for (let k = 0; k < 6; k++) { const k2 = (k + 1) % 6; cv.line(outer[k], outer[k2], w * 1.3, [255, 255, 255, 0.35]); cv.line(inner[k], inner[k2], w, edge); cv.line(outer[k], inner[k], w, [255, 255, 255, 0.3]); cv.line(inner[k], c, w * 0.8, [255, 255, 255, 0.4]); }
  // specular sparkle on the upper-left crown
  const sx = cx - R * 0.48, sy = cy - R * 0.5, s = R * 0.24;
  cv.glow(sx, sy, s * 1.5, s * 1.5, [255, 255, 255], 0.55);
  cv.poly([[sx, sy - s], [sx + s * 0.13, sy], [sx, sy + s], [sx - s * 0.13, sy]], [255, 255, 255, 0.95]);
  cv.poly([[sx - s, sy], [sx, sy - s * 0.13], [sx + s, sy], [sx, sy + s * 0.13]], [255, 255, 255, 0.95]);
}
function icon(size, { rounded = false, scale = 0.6, file }) {
  const S = size * 4; // render at 4× then downsample for extra smoothness
  const cv = new Canvas(S, S);
  background(cv, S, rounded ? roundRect(S, S, S * 0.225) : undefined);
  gem(cv, S / 2, S / 2 - S * 0.015, (S * scale) / 2);
  writeFileSync(file, png(size, size, downsample(cv, 4)));
}
function downsample(cv, f) { const w = cv.w / f, h = cv.h / f, out = Buffer.alloc(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let r = 0, g = 0, b = 0, a = 0; for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) { const k = ((y * f + j) * cv.w + x * f + i) * 4; const al = cv.d[k + 3]; r += cv.d[k] * al; g += cv.d[k + 1] * al; b += cv.d[k + 2] * al; a += al; } const o = (y * w + x) * 4; out[o] = a ? r / a : 0; out[o + 1] = a ? g / a : 0; out[o + 2] = a ? b / a : 0; out[o + 3] = a / (f * f); } return out; }

mkdirSync('public/icons', { recursive: true }); mkdirSync('public/splash', { recursive: true });
icon(512, { rounded: true, file: 'public/icons/icon-512.png' });
icon(192, { rounded: true, file: 'public/icons/icon-192.png' });
icon(512, { rounded: false, scale: 0.5, file: 'public/icons/maskable-512.png' });
icon(180, { rounded: false, file: 'public/icons/apple-touch-icon.png' });
icon(32, { rounded: true, scale: 0.78, file: 'public/icons/favicon-32.png' });
// splash: the glowing crystal on the night background (matches the icon; reads well in light and dark)
for (const [w, h] of [[1320, 2868], [1290, 2796], [1206, 2622], [1179, 2556], [1284, 2778], [1170, 2532], [1125, 2436], [828, 1792], [750, 1334]]) {
  const sw = Math.round(w / 3), sh = Math.round(h / 3); const cv = new Canvas(sw, sh);
  cv.shape([0, 0, sw, sh], () => true, (x, y) => [...mix(INK1, INK2, y / sh), 1]);
  cv.glow(sw / 2, sh * 0.43, sw * 0.75, sw * 0.75, VIOLET, 0.55);
  cv.glow(sw * 0.15, sh * 0.95, sw * 0.6, sw * 0.6, CYAN, 0.16);
  gem(cv, sw / 2, sh * 0.43, sw * 0.2);
  // upscale 3× (nearest+blend is fine for smooth gradients; gem edges re-rendered at full size below)
  const full = new Canvas(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (Math.min(sh - 1, Math.floor(y / 3)) * sw + Math.min(sw - 1, Math.floor(x / 3))) * 4, o = (y * w + x) * 4; full.d[o] = cv.d[i]; full.d[o + 1] = cv.d[i + 1]; full.d[o + 2] = cv.d[i + 2]; full.d[o + 3] = 255; }
  gem(full, w / 2, h * 0.43, w * 0.2);
  writeFileSync(`public/splash/splash-${w}x${h}.png`, png(w, h, full.d));
}
// vector version for favicon / in-app use
const P = (r, k, cx = 32, cy = 31.4) => { const a = ((-90 + 60 * k) * Math.PI) / 180; return `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`; };
const facetFill = ['#c9bcff', '#8f74ff', '#5b3ad1', '#4a2bbd', '#6f8cf0', '#a996ff'];
let facets = ''; for (let k = 0; k < 6; k++) facets += `<polygon points="${P(19, k)} ${P(19, k + 1)} ${P(9.5, k + 1)} ${P(9.5, k)}" fill="${facetFill[k]}"/>`;
let table = ''; const tableFill = ['#ffffff', '#ece7ff', '#d9d0ff', '#cfc4ff', '#e0f7ff', '#f4f1ff']; for (let k = 0; k < 6; k++) table += `<polygon points="${P(9.5, k)} ${P(9.5, k + 1)} 32,30.8" fill="${tableFill[k]}"/>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2b1d86"/><stop offset=".55" stop-color="#120f3a"/><stop offset="1" stop-color="#07061c"/></linearGradient><radialGradient id="g" cx=".5" cy=".44" r=".55"><stop offset="0" stop-color="#8b5cf6" stop-opacity=".7"/><stop offset="1" stop-color="#8b5cf6" stop-opacity="0"/></radialGradient></defs><rect width="64" height="64" rx="14.4" fill="url(#b)"/><rect width="64" height="64" rx="14.4" fill="url(#g)"/>${facets}${table}<g fill="none" stroke="#fff" stroke-linejoin="round"><polygon points="${[0, 1, 2, 3, 4, 5].map((k) => P(19, k)).join(' ')}" stroke-opacity=".35" stroke-width=".7"/><polygon points="${[0, 1, 2, 3, 4, 5].map((k) => P(9.5, k)).join(' ')}" stroke-opacity=".55" stroke-width=".5"/></g><path d="M22.9 15.5l.9 3.6 3.6.9-3.6.9-.9 3.6-.9-3.6-3.6-.9 3.6-.9z" fill="#fff"/></svg>`;
writeFileSync('public/icons/icon.svg', svg);
console.log('icons and splash screens written');
