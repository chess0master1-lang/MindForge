/** Small SVG drawing toolkit used by figural generators. Colours use currentColor so figures follow the theme. */
export type ShapeKind = 'circle' | 'square' | 'triangle' | 'pentagon' | 'hexagon' | 'diamond' | 'star' | 'cross' | 'arrow' | 'heart' | 'moon' | 'drop';
export const SHAPES: ShapeKind[] = ['circle', 'square', 'triangle', 'pentagon', 'hexagon', 'diamond', 'star', 'cross'];
export const SIDES: Record<string, number> = { triangle: 3, square: 4, diamond: 4, pentagon: 5, hexagon: 6, circle: 0, star: 10, cross: 12, arrow: 7 };
export const SHAPE_NAME: Record<string, string> = { circle: 'circle', square: 'square', triangle: 'triangle', pentagon: 'pentagon', hexagon: 'hexagon', diamond: 'diamond', star: 'star', cross: 'cross', arrow: 'arrow', heart: 'heart', moon: 'crescent', drop: 'drop' };

const f = (n: number) => +n.toFixed(2);
function poly(cx: number, cy: number, r: number, n: number, rot = -90) {
  const pts: string[] = [];
  for (let i = 0; i < n; i++) {
    const a = ((rot + (360 / n) * i) * Math.PI) / 180;
    pts.push(`${f(cx + r * Math.cos(a))},${f(cy + r * Math.sin(a))}`);
  }
  return `M${pts.join('L')}Z`;
}
function star(cx: number, cy: number, r: number) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * 0.45 : r;
    const a = ((-90 + 36 * i) * Math.PI) / 180;
    pts.push(`${f(cx + rr * Math.cos(a))},${f(cy + rr * Math.sin(a))}`);
  }
  return `M${pts.join('L')}Z`;
}
export function shapePath(kind: ShapeKind, cx: number, cy: number, r: number): string {
  switch (kind) {
    case 'circle': return `M${f(cx - r)},${f(cy)}a${f(r)},${f(r)} 0 1,0 ${f(2 * r)},0a${f(r)},${f(r)} 0 1,0 ${f(-2 * r)},0Z`;
    case 'square': { const s = r * 0.86; return `M${f(cx - s)},${f(cy - s)}h${f(2 * s)}v${f(2 * s)}h${f(-2 * s)}Z`; }
    case 'triangle': return poly(cx, cy + r * 0.15, r * 1.1, 3);
    case 'pentagon': return poly(cx, cy + r * 0.05, r, 5);
    case 'hexagon': return poly(cx, cy, r, 6, 0);
    case 'diamond': return poly(cx, cy, r * 1.05, 4);
    case 'star': return star(cx, cy, r * 1.1);
    case 'cross': { const a = r * 0.34, b = r * 0.95; return `M${f(cx - a)},${f(cy - b)}h${f(2 * a)}v${f(b - a)}h${f(b - a)}v${f(2 * a)}h${f(a - b)}v${f(b - a)}h${f(-2 * a)}v${f(a - b)}h${f(a - b)}v${f(-2 * a)}h${f(b - a)}Z`; }
    case 'arrow': { const w = r * 0.32; return `M${f(cx)},${f(cy - r)}L${f(cx + r * 0.8)},${f(cy - r * 0.1)}L${f(cx + w)},${f(cy - r * 0.1)}L${f(cx + w)},${f(cy + r)}L${f(cx - w)},${f(cy + r)}L${f(cx - w)},${f(cy - r * 0.1)}L${f(cx - r * 0.8)},${f(cy - r * 0.1)}Z`; }
    case 'heart': return `M${f(cx)},${f(cy + r * 0.85)}C${f(cx - r * 1.4)},${f(cy - r * 0.1)} ${f(cx - r * 0.6)},${f(cy - r * 1.2)} ${f(cx)},${f(cy - r * 0.45)}C${f(cx + r * 0.6)},${f(cy - r * 1.2)} ${f(cx + r * 1.4)},${f(cy - r * 0.1)} ${f(cx)},${f(cy + r * 0.85)}Z`;
    case 'moon': return `M${f(cx + r * 0.2)},${f(cy - r)}A${f(r)},${f(r)} 0 1,0 ${f(cx + r * 0.2)},${f(cy + r)}A${f(r * 0.75)},${f(r * 0.75)} 0 1,1 ${f(cx + r * 0.2)},${f(cy - r)}Z`;
    case 'drop': return `M${f(cx)},${f(cy - r)}C${f(cx + r * 0.2)},${f(cy - r * 0.4)} ${f(cx + r * 0.85)},${f(cy)} ${f(cx + r * 0.75)},${f(cy + r * 0.4)}A${f(r * 0.78)},${f(r * 0.78)} 0 1,1 ${f(cx - r * 0.75)},${f(cy + r * 0.4)}C${f(cx - r * 0.85)},${f(cy)} ${f(cx - r * 0.2)},${f(cy - r * 0.4)} ${f(cx)},${f(cy - r)}Z`;
  }
}
export const FILLS = ['none', 'tint', 'solid'] as const;
export type Fill = (typeof FILLS)[number];
export const FILL_NAME: Record<Fill, string> = { none: 'outlined', tint: 'shaded', solid: 'solid' };

export function shape(kind: ShapeKind, cx: number, cy: number, r: number, fill: Fill = 'none', rot = 0, extra = ''): string {
  const fa = fill === 'solid' ? 'fill="currentColor"' : fill === 'tint' ? 'fill="currentColor" fill-opacity="0.28"' : 'fill="none"';
  const tr = rot ? ` transform="rotate(${rot} ${f(cx)} ${f(cy)})"` : '';
  return `<path d="${shapePath(kind, cx, cy, r)}" ${fa} stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"${tr}${extra}/>`;
}
export const svgWrap = (inner: string, w = 100, h = 100, cls = 'fig') =>
  `<svg class="${cls}" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" role="img" aria-hidden="true">${inner}</svg>`;

/** positions for n objects inside a 100×100 panel */
export function layout(n: number): [number, number][] {
  const L: Record<number, [number, number][]> = {
    1: [[50, 50]],
    2: [[30, 50], [70, 50]],
    3: [[50, 28], [28, 70], [72, 70]],
    4: [[30, 30], [70, 30], [30, 70], [70, 70]],
    5: [[25, 25], [75, 25], [50, 50], [25, 75], [75, 75]],
    6: [[25, 30], [50, 30], [75, 30], [25, 70], [50, 70], [75, 70]],
    7: [[25, 22], [50, 22], [75, 22], [37, 50], [63, 50], [37, 78], [63, 78]],
    8: [[20, 30], [40, 30], [60, 30], [80, 30], [20, 70], [40, 70], [60, 70], [80, 70]],
    9: [[25, 25], [50, 25], [75, 25], [25, 50], [50, 50], [75, 50], [25, 75], [50, 75], [75, 75]],
  };
  return L[n] || L[1];
}
export const radiusFor = (n: number, size: number) => (n <= 1 ? 30 : n <= 2 ? 17 : n <= 4 ? 14 : n <= 6 ? 10.5 : 8.5) * [0.6, 0.8, 1][size];

/** Grid of square cells (for binary patterns) */
export function cellGrid(cells: number[][], opts: { size?: number; gap?: number; hidden?: (r: number, c: number) => boolean; mark?: (r: number, c: number) => string | null } = {}) {
  const rows = cells.length, cols = cells[0].length, s = opts.size ?? 20, g = opts.gap ?? 2;
  let out = '';
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = c * (s + g), y = r * (s + g);
    if (opts.hidden?.(r, c)) { out += `<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="3" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-dasharray="3 3"/>`; continue; }
    const val = cells[r][c];
    const mk = opts.mark?.(r, c);
    out += `<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="3" ${val ? 'fill="currentColor"' + (val === 2 ? ' fill-opacity=".45"' : '') : 'fill="currentColor" fill-opacity=".07"'} />`;
    if (mk) out += mk.replace(/\$x/g, String(x)).replace(/\$y/g, String(y));
  }
  const W = cols * (s + g) - g, H = rows * (s + g) - g;
  return svgWrap(out, W, H);
}
