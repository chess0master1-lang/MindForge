import { useEffect, useState } from 'preact/hooks';
import { useProfile, useRoute, ToastHost, toast } from './ui/common';
import { Icon, Brand } from './ui/icons';
import { Today } from './pages/Today';
import { Library } from './pages/Library';
import { Progress } from './pages/Progress';
import { Research } from './pages/Research';
import { Settings } from './pages/Settings';
import { Gallery } from './pages/Gallery';
import { Player } from './ui/Player';
import { getSession, endSession, onSession, sessionId } from './ui/session-store';
import { scheduleSync } from './core/sync';

const TABS = [
  { path: '/today', label: 'Today', icon: Icon.today },
  { path: '/library', label: 'Library', icon: Icon.library },
  { path: '/progress', label: 'Progress', icon: Icon.progress },
  { path: '/research', label: 'Research', icon: Icon.research },
];

export function App() {
  const p = useProfile();
  const route = useRoute();
  const [session, setSession] = useState(getSession());
  useEffect(() => onSession(() => setSession(getSession())), []);
  useEffect(() => {
    const t = p.settings.theme; const root = document.documentElement;
    if (t === 'system') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', t);
    const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0c0e14' : '#f5f4ef');
  }, [p.settings.theme]);
  useEffect(() => { document.body.style.overflow = session ? 'hidden' : ''; }, [session]);
  const path = '/' + (route.split('?')[0].split('/')[1] || 'today');
  const page = path === '/library' ? <Library /> : path === '/progress' ? <Progress /> : path === '/research' ? <Research /> : path === '/settings' ? <Settings /> : path === '/gallery' ? <Gallery /> : <Today />;
  useEffect(() => { window.scrollTo(0, 0); }, [path]);
  return (
    <div class="shell">
      <nav class="side" aria-label="Primary">
        <div class="brand"><Brand size={30} />MindForge</div>
        {TABS.map((t) => <a class="sidelink" href={'#' + t.path} aria-current={path === t.path ? 'page' : undefined}>{t.icon()}{t.label}</a>)}
        <div class="spacer" />
        <a class="sidelink" href="#/settings" aria-current={path === '/settings' ? 'page' : undefined}>{Icon.settings()}Settings</a>
        <div class="foot">Free · offline-first · private</div>
      </nav>
      <main class="main" id="main">{page}</main>
      <nav class="tabbar" aria-label="Primary">{TABS.map((t) => <a class="tab" href={'#' + t.path} aria-current={path === t.path ? 'page' : undefined}>{t.icon()}<span>{t.label}</span></a>)}</nav>
      {session && <Player key={sessionId()} driver={session} onExit={() => { endSession(); scheduleSync(2000); }} />}
      <ToastHost />
    </div>
  );
}
export { toast };
