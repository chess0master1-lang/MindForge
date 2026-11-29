import type { Driver } from '../core/drivers';
let current: Driver | null = null; let seq = 0;
export const sessionId = () => seq;
const subs = new Set<() => void>();
export const getSession = () => current;
export function startSession(d: Driver) { current = d; seq++; subs.forEach((f) => f()); }
export function endSession() { current = null; subs.forEach((f) => f()); }
export function onSession(f: () => void) { subs.add(f); return () => { subs.delete(f); }; }
