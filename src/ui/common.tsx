import { useEffect, useLayoutEffect, useState, useRef } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { createPortal } from 'preact/compat';
import { getProfile, subscribe, type Profile } from '../core/profile';
import { CAT } from '../exercises/categories';
import type { CategoryId, Evidence } from '../core/types';
import { CatIcon } from './icons';

/** Subscribe a component to the profile store. */
export function useProfile(): Profile {
  const [, set] = useState(0);
  useEffect(() => subscribe(() => set((x) => x + 1)), []);
  return getProfile();
}

/* ── hash router ── */
export function useRoute() {
  const [r, setR] = useState(currentRoute());
  // listen before paint, then re-sync: a hash change between the first render and this effect would otherwise be lost
  useLayoutEffect(() => { const f = () => setR(currentRoute()); addEventListener('hashchange', f); f(); return () => removeEventListener('hashchange', f); }, []);
  return r;
}
/** Routes are plain hash names (#today, #library, #progress, #research, #prefs) so deep links survive hosts that only pass simple fragments. */
export function currentRoute() { const h = location.hash.replace(/^#\/?/, '').split('?')[0]; const r = h === 'settings' ? 'prefs' : h; return r || 'today'; }
export const go = (name: string) => { const n = name.replace(/^\//, ''); if (currentRoute() !== n) location.hash = n; };

/* ── toast ── */
let toastFn: ((m: string) => void) | null = null;
export const toast = (m: string) => toastFn?.(m);
export function ToastHost() {
  const [m, setM] = useState<string | null>(null);
  const t = useRef<any>();
  useEffect(() => { toastFn = (x) => { setM(x); clearTimeout(t.current); t.current = setTimeout(() => setM(null), 2600); }; }, []);
  return m ? <div class="toast" role="status">{m}</div> : null;
}

export function Sheet({ onClose, children, label }: { onClose: () => void; children: ComponentChildren; label: string }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); document.body.style.overflow = 'hidden'; return () => { removeEventListener('keydown', k); document.body.style.overflow = ''; }; }, []);
  // swipe down to dismiss
  const start = useRef<number | null>(null); const ref = useRef<HTMLDivElement>(null);
  return createPortal(
    <div class="scrim" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sheet" role="dialog" aria-modal="true" aria-label={label} ref={ref}
        onTouchStart={(e) => { if ((ref.current?.scrollTop || 0) <= 0) start.current = e.touches[0].clientY; }}
        onTouchMove={(e) => { if (start.current !== null && ref.current) { const dy = e.touches[0].clientY - start.current; if (dy > 0) ref.current.style.transform = `translateY(${dy}px)`; } }}
        onTouchEnd={(e) => { if (start.current !== null && ref.current) { const dy = e.changedTouches[0].clientY - start.current; ref.current.style.transform = ''; if (dy > 110) onClose(); } start.current = null; }}>
        <div class="grab" />
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function Ring({ value, size = 68, stroke = 7, label }: { value: number; size?: number; stroke?: number; label?: string }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return (
    <div style={{ position: 'relative', width: size + 'px', height: size + 'px' }} role="img" aria-label={label || `${Math.round(value * 100)}% complete`}>
      <svg class="ring" width={size} height={size}><defs><linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff" /><stop offset=".5" stop-color="#c9bcff" /><stop offset="1" stop-color="#67e8f9" /></linearGradient></defs><circle class="track" cx={size / 2} cy={size / 2} r={r} stroke-width={stroke} /><circle class="val" cx={size / 2} cy={size / 2} r={r} stroke-width={stroke} stroke-dasharray={c} stroke-dashoffset={c * (1 - Math.min(1, value))} /></svg>
      <div class="ringlabel">{label ?? Math.round(value * 100) + '%'}</div>
    </div>
  );
}
export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button class="switch" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />;
}
export function Seg<T extends string | number>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return <div class="seg" role="group" aria-label={label}>{options.map(([v, l]) => <button aria-pressed={v === value} onClick={() => onChange(v)}>{l}</button>)}</div>;
}
export const catStyle = (c: CategoryId) => ({ '--h': String(CAT[c].hue) }) as any;
export function CatBadge({ c }: { c: CategoryId }) { return <span class="cat pill" style={catStyle(c)}>{CatIcon[c]({ size: 14 })}{CAT[c].short}</span>; }
export const EV_LABEL: Record<Evidence, string> = { strong: 'Strong', moderate: 'Moderate', mixed: 'Mixed', specific: 'Task-specific' };
export function EvBadge({ e, prefix }: { e: Evidence; prefix?: string }) { return <span class={'badge-ev ev-' + e}>{prefix ? prefix + ': ' : ''}{EV_LABEL[e]}</span>; }
export const fmtMin = (ms: number) => { const m = Math.round(ms / 60000); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
export const levelText = (l: number) => (l < 1.5 ? '1' : String(Math.floor(l)));
export function tierName(l: number) { return l <= 10 ? 'Foundations' : l <= 25 ? 'Intermediate' : l <= 50 ? 'Advanced' : l <= 75 ? 'Expert' : l <= 100 ? 'Master' : 'Extended mastery'; }
