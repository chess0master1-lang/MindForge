import { render } from 'preact';
import './styles.css';
import './theme.css';
import { App } from './app';
import { loadProfile } from './core/profile';
import { initSync } from './core/sync';
import { requestPersistence } from './core/db';
import { toast } from './ui/common';
import './ui/install';

async function boot() {
  await loadProfile();
  const root = document.getElementById('app')!;
  root.innerHTML = '';
  render(<App />, root);
  initSync();
  // installed PWAs get persistent storage more readily; ask quietly
  if (matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone) void requestPersistence();
}
void boot();

// Service worker: offline support + update notification
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js');
      reg.addEventListener('updatefound', () => {
        const w = reg.installing; if (!w) return;
        w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) toast('MindForge updated — it will refresh next time you open it.'); });
      });
      setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
    } catch { /* offline or unsupported */ }
  });
}
