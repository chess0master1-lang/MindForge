import type { JSX } from 'preact';
import type { CategoryId } from '../core/types';

const S = (p: { children: any; size?: number; class?: string; sw?: number }) => (
  <svg viewBox="0 0 24 24" width={p.size || 24} height={p.size || 24} fill="none" stroke="currentColor" stroke-width={p.sw || 1.8} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class={p.class}>{p.children}</svg>
);
export const Icon: Record<string, (p?: { size?: number; class?: string }) => JSX.Element> = {
  today: (p) => <S {...p}><path d="M12 3a9 9 0 1 0 9 9" /><path d="M12 7v5l3 2" /><path d="M17 3l4 4-4 4" /></S>,
  library: (p) => <S {...p}><rect x="3.5" y="3.5" width="7" height="7" rx="2" /><rect x="13.5" y="3.5" width="7" height="7" rx="2" /><rect x="3.5" y="13.5" width="7" height="7" rx="2" /><rect x="13.5" y="13.5" width="7" height="7" rx="3.5" /></S>,
  progress: (p) => <S {...p}><path d="M4 20V10" /><path d="M10 20V4" /><path d="M16 20v-7" /><path d="M22 20H2" /></S>,
  research: (p) => <S {...p}><path d="M9 3h6" /><path d="M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3" /><path d="M7.5 15h9" /></S>,
  settings: (p) => <S {...p}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></S>,
  play: (p) => <S {...p}><path d="M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.8l-12-7.5A1 1 0 0 0 7 4.5z" fill="currentColor" stroke="none" /></S>,
  pause: (p) => <S {...p}><rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" /><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" /></S>,
  close: (p) => <S {...p}><path d="M6 6l12 12M18 6L6 18" /></S>,
  check: (p) => <S {...p} sw={2.6}><path d="M5 12.5l4.5 4.5L19 7.5" /></S>,
  x: (p) => <S {...p} sw={2.6}><path d="M7 7l10 10M17 7L7 17" /></S>,
  chev: (p) => <S {...p}><path d="M9 6l6 6-6 6" /></S>,
  back: (p) => <S {...p}><path d="M15 6l-6 6 6 6" /></S>,
  search: (p) => <S {...p}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></S>,
  star: (p) => <S {...p}><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" /></S>,
  starFill: (p) => <S {...p}><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" fill="currentColor" /></S>,
  up: (p) => <S {...p}><path d="M12 19V5M6 11l6-6 6 6" /></S>,
  down: (p) => <S {...p}><path d="M12 5v14M6 13l6 6 6-6" /></S>,
  skip: (p) => <S {...p}><path d="M5 5l9 7-9 7z" /><path d="M19 5v14" /></S>,
  swap: (p) => <S {...p}><path d="M4 8h14l-3-3M20 16H6l3 3" /></S>,
  clock: (p) => <S {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></S>,
  bulb: (p) => <S {...p}><path d="M9 18h6M10 21h4" /><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" /></S>,
  refresh: (p) => <S {...p}><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></S>,
  cloud: (p) => <S {...p}><path d="M7 18h10a4 4 0 0 0 .6-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18z" /></S>,
  download: (p) => <S {...p}><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></S>,
  upload: (p) => <S {...p}><path d="M12 20V9M7 14l5-5 5 5M5 4h14" /></S>,
  spark: (p) => <S {...p}><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z" /></S>,
  target: (p) => <S {...p}><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1" fill="currentColor" /></S>,
  flame: (p) => <S {...p}><path d="M12 21a6 6 0 0 0 6-6c0-4-3-6-4-9-2 2-3 3.5-3 5.5-1-1-1.5-2-1.5-3C7 10 6 12.5 6 15a6 6 0 0 0 6 6z" /></S>,
  info: (p) => <S {...p}><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></S>,
  link: (p) => <S {...p}><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></S>,
  coffee: (p) => <S {...p}><path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z" /><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17" /><path d="M8 3v3M12 3v3" /></S>,
  undo: (p) => <S {...p}><path d="M9 14L4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></S>,
  pen: (p) => <S {...p}><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" /></S>,
  sun: (p) => <S {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></S>,
  moon: (p) => <S {...p}><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></S>,
};

/** Custom category icons — each a small geometric emblem of the domain. */
export const CatIcon: Record<CategoryId, (p?: { size?: number }) => JSX.Element> = {
  fluid: (p) => <S {...p}><rect x="3.5" y="3.5" width="5" height="5" rx="1.2" /><rect x="9.5" y="3.5" width="5" height="5" rx="2.5" /><path d="M18 3.5l3 5h-6z" /><rect x="3.5" y="9.5" width="5" height="5" rx="2.5" /><path d="M12 9.5l3 5H9z" /><rect x="15.5" y="9.5" width="5" height="5" rx="1.2" /><path d="M6 15.5l3 5H3z" /><rect x="9.5" y="15.5" width="5" height="5" rx="1.2" /><path d="M18 16.5v3M16.5 18h3" /></S>,
  deductive: (p) => <S {...p}><circle cx="6" cy="5" r="2.2" /><circle cx="18" cy="5" r="2.2" /><circle cx="12" cy="19" r="2.2" /><path d="M7.3 6.8l3.6 10M16.7 6.8l-3.6 10" /><path d="M9 13h6" /></S>,
  inductive: (p) => <S {...p}><circle cx="5" cy="17" r="1.6" /><circle cx="9" cy="13" r="1.6" /><circle cx="13" cy="14" r="1.6" /><circle cx="16" cy="9" r="1.6" /><path d="M3 20L21 4" stroke-dasharray="2 2.5" /><path d="M19 4h2v2" /></S>,
  wm: (p) => <S {...p}><rect x="3" y="3" width="5" height="5" rx="1.3" /><rect x="9.5" y="3" width="5" height="5" rx="1.3" fill="currentColor" /><rect x="16" y="3" width="5" height="5" rx="1.3" /><rect x="3" y="9.5" width="5" height="5" rx="1.3" /><rect x="9.5" y="9.5" width="5" height="5" rx="1.3" /><rect x="16" y="9.5" width="5" height="5" rx="1.3" fill="currentColor" /><rect x="3" y="16" width="5" height="5" rx="1.3" fill="currentColor" /><rect x="9.5" y="16" width="5" height="5" rx="1.3" /><rect x="16" y="16" width="5" height="5" rx="1.3" /></S>,
  math: (p) => <S {...p}><path d="M4 6h6M7 3v6" /><path d="M14 6h6" /><path d="M4.5 15.5l5 5M9.5 15.5l-5 5" /><path d="M14 16h6M14 20h6" /></S>,
  spatial: (p) => <S {...p}><path d="M12 2.8l8 4.6v9.2l-8 4.6-8-4.6V7.4z" /><path d="M12 12l8-4.6M12 12v9.2M12 12L4 7.4" /></S>,
  speed: (p) => <S {...p}><path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z" /></S>,
  exec: (p) => <S {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3" /><circle cx="12" cy="12" r="2.5" fill="currentColor" /></S>,
  verbal: (p) => <S {...p}><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5z" /><path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H13v16h5.5a1.5 1.5 0 0 0 1.5-1.5z" /><path d="M6.5 8h2.5M6.5 11h2.5M15 8h2.5M15 11h2.5" /></S>,
  critical: (p) => <S {...p}><path d="M12 3v18M5 21h14" /><path d="M4 8h16" /><path d="M4 8l-2.5 6a3 3 0 0 0 5 0z" /><path d="M20 8l-2.5 6a3 3 0 0 0 5 0z" /></S>,
  ltm: (p) => <S {...p}><path d="M12 4.5C9 2.5 4.5 3.6 4 7.6c-2 .9-2.4 4-.6 5.4-.6 2.5 1.5 4.7 4 4.2.8 2 3.4 2.7 5 1.3" /><path d="M12 4.5c3-2 7.5-.9 8 3.1 2 .9 2.4 4 .6 5.4.6 2.5-1.5 4.7-4 4.2-.8 2-3.4 2.7-5 1.3" /><path d="M12 4.5v14" /></S>,
  strategy: (p) => <S {...p}><path d="M8 20h8" /><path d="M9 20l.8-5h4.4l.8 5" /><path d="M9.8 15c-2-1.5-2.6-3.7-1.8-5.6L12 4l4 5.4c.8 1.9.2 4.1-1.8 5.6" /><circle cx="12" cy="9.5" r="1.4" /></S>,
  creativity: (p) => <S {...p}><path d="M9 18h6M10 21h4" /><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" /><path d="M12 7v3M10.5 8.5h3" /></S>,
};

/** Brand mark: an isometric cube on a deep indigo–violet tile — reasoning made solid. Matches the app icon. */
let brandSeq = 0;
export const Brand = (p: { size?: number; class?: string }) => { const id = 'bm' + (++brandSeq); return (
  <svg viewBox="0 0 64 64" width={p.size || 32} height={p.size || 32} class={p.class} aria-hidden="true">
    <defs><linearGradient id={id + "g"} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4f46e5" /><stop offset="1" stop-color="#7c3aed" /></linearGradient><radialGradient id={id + "r"} cx=".85" cy=".1" r=".8"><stop offset="0" stop-color="#c084fc" stop-opacity=".5" /><stop offset="1" stop-color="#c084fc" stop-opacity="0" /></radialGradient></defs>
    <rect width="64" height="64" rx="14.4" fill={`url(#${id}g)`} /><rect width="64" height="64" rx="14.4" fill={`url(#${id}r)`} />
    <g transform="translate(32 32.6)"><path d="M0-18L15.6-9 0 0-15.6-9z" fill="#fff" fill-opacity=".97" /><path d="M-15.6-9L0 0V18L-15.6 9z" fill="#fff" fill-opacity=".58" /><path d="M0 0L15.6-9V9L0 18z" fill="#fff" fill-opacity=".78" /><path d="M0-16.6L6.6-12.8 0-9-6.6-12.8z" fill="#6d5ce8" fill-opacity=".55" /></g>
  </svg>
); };
