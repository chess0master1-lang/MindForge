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
  { path: 'today', label: 'Today', icon: Icon.today },
  { path: 'library', label: 'Library', icon: Icon.library },
  { path: 'progress', label: 'Progress', icon: Icon.progress },
  { path: 'research', label: 'Research', icon: Icon.research },
];

export function App() {
  const p = useProfile();
  const route = useRoute();
  const [session, setSession] = useState(getSession());
  useEffect(() => onSession(() => setSession(getSession())), []);
  useEffect(() => {
    const t = p.settings.theme; const root = document.documentElement;
    if (t === 'system') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', t);
    // one meta per scheme: follow the OS when "system", otherwise pin both to the chosen theme
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
      const dark = t === 'system' ? (m.getAttribute('media') || '').includes('dark') : t === 'dark';
      m.setAttribute('content', dark ? '#07081a' : '#f3f4f9');
    });
  }, [p.settings.theme]);
  useEffect(() => { document.body.style.overflow = session ? 'hidden' : ''; }, [session]);
  const path = route;
  const page = path === 'library' ? <Library /> : path === 'progress' ? <Progress /> : path === 'research' ? <Research /> : path === 'prefs' ? <Settings /> : path === 'gallery' ? <Gallery /> : <Today />;
  useEffect(() => { window.scrollTo(0, 0); }, [path]);
  return (
    <div class="shell">
      <nav class="side" aria-label="Primary">
        <div class="brand"><Brand size={30} />MindForge</div>
        {TABS.map((t) => <a class="sidelink" href={'#' + t.path} aria-current={path === t.path ? 'page' : undefined}>{t.icon()}{t.label}</a>)}
        <div class="spacer" />
        <a class="sidelink" href="#prefs" aria-current={path === 'prefs' ? 'page' : undefined}>{Icon.settings()}Settings</a>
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
