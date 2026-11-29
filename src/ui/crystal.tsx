/** The MindForge crystal: a cut gem seen from above (6 crown facets around a faceted table). */
let seq = 0;
const P = (r: number, k: number, cx: number, cy: number) => { const a = ((-90 + 60 * k) * Math.PI) / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const; };
const pts = (xs: (readonly [number, number])[]) => xs.map((p) => p.map((v) => v.toFixed(2)).join(',')).join(' ');
// crown facet colours, top-left lit
const CROWN = [['#d9d0ff', '#9f88ff'], ['#9479ff', '#5f3fe0'], ['#5232cc', '#2f1890'], ['#4428b8', '#24137a'], ['#7f9bf5', '#4b39c9'], ['#bcadff', '#7c62f0']];
const TABLE = ['#ffffff', '#efebff', '#ddd5ff', '#d2c8ff', '#e4f8ff', '#f6f3ff'];

export function Crystal({ size = 120, class: cls, sparkle = true, halo = true }: { size?: number; class?: string; sparkle?: boolean; halo?: boolean }) {
  const id = 'cr' + ++seq; const cx = 50, cy = 50, R = 34, r = 17;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} class={cls} aria-hidden="true">
      <defs>
        {CROWN.map(([a, b], k) => <linearGradient id={`${id}f${k}`} gradientUnits="userSpaceOnUse" x1={P(R, k + 0.5, cx, cy)[0]} y1={P(R, k + 0.5, cx, cy)[1]} x2={cx} y2={cy}><stop offset="0" stop-color={b} /><stop offset="1" stop-color={a} /></linearGradient>)}
        <radialGradient id={`${id}h`} cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#8b5cf6" stop-opacity=".55" /><stop offset="1" stop-color="#8b5cf6" stop-opacity="0" /></radialGradient>
        <radialGradient id={`${id}s`} cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".9" /><stop offset="1" stop-color="#fff" stop-opacity="0" /></radialGradient>
      </defs>
      {halo && <circle cx={cx} cy={cy} r="49" fill={`url(#${id}h)`} />}
      {CROWN.map((_, k) => <polygon points={pts([P(R, k, cx, cy), P(R, k + 1, cx, cy), P(r, k + 1, cx, cy), P(r, k, cx, cy)])} fill={`url(#${id}f${k})`} />)}
      {TABLE.map((c, k) => <polygon points={pts([P(r, k, cx, cy), P(r, k + 1, cx, cy), [cx, cy - 0.8]])} fill={c} />)}
      <g fill="none" stroke="#fff" stroke-linejoin="round">
        <polygon points={pts([0, 1, 2, 3, 4, 5].map((k) => P(R, k, cx, cy)))} stroke-opacity=".45" stroke-width="0.9" />
        <polygon points={pts([0, 1, 2, 3, 4, 5].map((k) => P(r, k, cx, cy)))} stroke-opacity=".7" stroke-width="0.6" />
        {[0, 1, 2, 3, 4, 5].map((k) => { const [a, b] = P(R, k, cx, cy), [c, d] = P(r, k, cx, cy); return <line x1={a} y1={b} x2={c} y2={d} stroke-opacity=".35" stroke-width="0.6" />; })}
      </g>
      {sparkle && <g transform="translate(33 27)"><circle r="7" fill={`url(#${id}s)`} /><path d="M0-7L1 0 0 7-1 0zM-7 0L0-1 7 0 0 1z" fill="#fff" /></g>}
    </svg>
  );
}

/** App mark: the crystal on a night tile (matches the home-screen icon). */
export function BrandMark({ size = 32, class: cls }: { size?: number; class?: string }) {
  const id = 'bm' + ++seq;
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} class={cls} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2b1d86" /><stop offset=".55" stop-color="#120f3a" /><stop offset="1" stop-color="#07061c" /></linearGradient>
        <radialGradient id={`${id}g`} cx=".5" cy=".46" r=".55"><stop offset="0" stop-color="#8b5cf6" stop-opacity=".85" /><stop offset="1" stop-color="#8b5cf6" stop-opacity="0" /></radialGradient>
      </defs>
      <rect width="64" height="64" rx="14.4" fill={`url(#${id}b)`} />
      <rect width="64" height="64" rx="14.4" fill={`url(#${id}g)`} />
      <g transform="translate(2.6 2.2) scale(.588)"><Crystal size={100} halo={false} sparkle={false} /></g>
      <path d="M21.6 15.2l.8 3.3 3.3.8-3.3.8-.8 3.3-.8-3.3-3.3-.8 3.3-.8z" fill="#fff" />
    </svg>
  );
}
