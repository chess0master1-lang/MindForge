/** Install prompt support: Chromium's beforeinstallprompt, plus iOS Safari detection for manual instructions. */
let deferred: any = null;
const subs = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; subs.forEach((f) => f()); });
  window.addEventListener('appinstalled', () => { deferred = null; subs.forEach((f) => f()); });
}
export const canPrompt = () => !!deferred;
export const onInstallChange = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export async function promptInstall() { if (!deferred) return false; deferred.prompt(); const r = await deferred.userChoice.catch(() => null); deferred = null; subs.forEach((f) => f()); return r?.outcome === 'accepted'; }
export const isStandalone = () => typeof window !== 'undefined' && (matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true);
export const isIOS = () => typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent);
const KEY = 'mf-install-dismissed';
export function installDismissed() { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } }
export function dismissInstall() { try { localStorage.setItem(KEY, '1'); } catch { /* storage unavailable */ } }
