import { useEffect, useState } from 'preact/hooks';
import { useProfile, Switch, Seg, toast, go, Sheet } from '../ui/common';
import { Icon, Brand } from '../ui/icons';
import { mutate, emptyProfile, replaceProfile, getProfile } from '../core/profile';
import { exportJSON, importJSON, configure, signIn, signUp, signOut, syncNow, syncState, onSync, signedIn, SYNC_SQL, builtInConfig } from '../core/sync';
import { requestPersistence } from '../core/db';
import { startSession } from '../ui/session-store';
import { AssessmentDriver } from '../core/drivers';
import { canPrompt, promptInstall } from '../ui/install';

/** A settings row; `ic` + `h` add an iOS-style coloured icon tile (h = OKLCH hue). */
const Row = ({ t, d, ic, h, children }: { t: string; d?: string; ic?: string; h?: number; children: any }) => <div class="listrow" style={{ gap: '14px' }}>{ic && <span class="sico" style={{ '--h': h ?? 280 } as any}>{Icon[ic]({ size: 17 })}</span>}<div class="t"><b style={{ whiteSpace: 'normal' }}>{t}</b>{d && <span style={{ whiteSpace: 'normal' }}>{d}</span>}</div>{children}</div>;

export function Settings() {
  const p = useProfile(); const s = p.settings;
  const [ss, setSs] = useState(syncState()); useEffect(() => onSync(() => setSs(syncState())), []);
  const [url, setUrl] = useState(p.sync?.url || builtInConfig()?.url || ''); const [anon, setAnon] = useState(p.sync?.anon || builtInConfig()?.anon || '');
  const [email, setEmail] = useState(p.sync?.email || ''); const [pw, setPw] = useState(''); const [busy, setBusy] = useState(false); const [showSql, setShowSql] = useState(false);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [armed, setArmed] = useState(false); const [paste, setPaste] = useState<string | null>(null);
  useEffect(() => { navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null)); }, []);
  const set = (k: keyof typeof s, v: any) => mutate((x) => { (x.settings as any)[k] = v; x.settings.updatedAt = Date.now(); });
  const download = () => { const blob = new Blob([exportJSON()], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `mindforge-backup-${new Date().toISOString().slice(0, 10)}.json`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); toast('Backup downloaded'); };
  const upload = () => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'application/json,.json'; i.onchange = async () => { const f = i.files?.[0]; if (!f) return; const r = importJSON(await f.text()); toast(r.message); }; i.click(); };
  const authed = signedIn();
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent); const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone;
  return (
    <div class="page">
      <header class="topbar"><div class="row"><button class="iconbtn" aria-label="Back" onClick={() => history.length > 1 ? history.back() : go('today')}>{Icon.back()}</button><h1 class="display">Settings</h1></div></header>
      <div class="section"><h2>Training</h2><div class="card">
        <Row ic="clock" h={280} t="Daily duration" d="Default routine length"><Seg value={[30, 45, 60].includes(s.minutes) ? s.minutes : 0} options={[[30, '30'], [45, '45'], [60, '60']]} onChange={(v) => set('minutes', v)} label="Duration" /></Row>
        <Row ic="coffee" h={55} t="Optional breaks" d="Offer a 2-minute break in longer sessions"><Switch on={s.breaks} onChange={(v) => set('breaks', v)} label="Breaks" /></Row>
        <Row ic="voice" h={200} t="Spoken stimuli" d="Use on-device speech for auditory memory tasks"><Switch on={s.speech} onChange={(v) => set('speech', v)} label="Speech" /></Row>
        <Row ic="target" h={250} t="Baseline assessment" d="Re-measure your starting levels"><button class="btn sm" onClick={() => startSession(new AssessmentDriver(p.assessments.length ? 'benchmark' : 'baseline'))}>{p.assessments.length ? 'Benchmark' : 'Start'}</button></Row>
      </div></div>
      <div class="section"><h2>Appearance & feedback</h2><div class="card">
        <Row ic="moon" h={265} t="Theme"><Seg value={s.theme} options={[['system', 'Auto'], ['light', 'Light'], ['dark', 'Dark']]} onChange={(v) => set('theme', v)} label="Theme" /></Row>
        <Row ic="vibrate" h={320} t="Haptics" d="Subtle vibration on supported devices"><Switch on={s.haptics} onChange={(v) => set('haptics', v)} label="Haptics" /></Row>
        <Row ic="sound" h={170} t="Sounds" d="Soft tones for feedback"><Switch on={s.sound} onChange={(v) => set('sound', v)} label="Sounds" /></Row>
      </div></div>

      <div class="section"><h2>Sync across devices</h2><div class="card stack">
        <p class="muted" style={{ fontSize: '14px' }}>Without an account, progress is stored only on this device (in its browser storage). To use the same progress on your iPhone and computer, connect a free Supabase project you own — or move progress manually with a backup file.</p>
        {(window as any).__MF_HOSTED_ARTIFACT ? <p class="note">This preview runs inside claude.ai, which blocks connections to sync services. Use the installed web version for cloud sync, or move progress with Copy / Paste backup below.</p> : authed ? <>
          <Row t={`Signed in as ${p.sync?.email || 'you'}`} d={ss.status === 'syncing' ? 'Syncing…' : ss.status === 'error' ? ss.message : ss.status === 'offline' ? ss.message : p.sync?.lastSync ? `Last synced ${new Date(p.sync.lastSync).toLocaleString()}` : 'Not yet synced'}><button class="btn sm" onClick={() => void syncNow()} disabled={ss.status === 'syncing'}>{Icon.refresh()}Sync now</button></Row>
          <button class="btn ghost sm" onClick={() => { signOut(); toast('Signed out. Local progress is kept.'); }}>Sign out</button>
        </> : <>
          {!builtInConfig() && <>
            <input class="input" placeholder="Supabase project URL (https://xxxx.supabase.co)" value={url} onInput={(e) => setUrl((e.target as HTMLInputElement).value)} autoCapitalize="off" autoCorrect="off" aria-label="Supabase URL" />
            <input class="input" placeholder="Public anon key" value={anon} onInput={(e) => setAnon((e.target as HTMLInputElement).value)} autoCapitalize="off" autoCorrect="off" aria-label="Supabase anon key" />
          </>}
          <input class="input" type="email" placeholder="Email" value={email} onInput={(e) => setEmail((e.target as HTMLInputElement).value)} autoComplete="email" aria-label="Email" />
          <input class="input" type="password" placeholder="Password (min. 6 characters)" value={pw} onInput={(e) => setPw((e.target as HTMLInputElement).value)} autoComplete="current-password" aria-label="Password" />
          <div class="row wrap">
            <button class="btn primary" disabled={busy || !email || pw.length < 6 || (!builtInConfig() && (!url || !anon))} onClick={async () => { setBusy(true); try { if (!builtInConfig()) configure(url, anon); await signIn(email, pw); setPw(''); toast('Signed in and synced'); } catch (e: any) { toast(e.message); } setBusy(false); }}>Sign in</button>
            <button class="btn" disabled={busy || !email || pw.length < 6 || (!builtInConfig() && (!url || !anon))} onClick={async () => { setBusy(true); try { if (!builtInConfig()) configure(url, anon); const r = await signUp(email, pw); toast(r === 'confirm-email' ? 'Check your email to confirm, then sign in.' : 'Account created'); if (r !== 'confirm-email') await syncNow(); } catch (e: any) { toast(e.message); } setBusy(false); }}>Create account</button>
            {!builtInConfig() && <button class="btn ghost sm" onClick={() => setShowSql(true)}>Setup guide</button>}
          </div>
        </>}
        <div class="row wrap" style={{ borderTop: '1px solid var(--line)', paddingTop: '12px' }}>
          <button class="btn sm" onClick={download}>{Icon.download()}Export backup</button>
          <button class="btn sm" onClick={upload}>{Icon.upload()}Import & merge backup</button>
          <button class="btn sm" onClick={async () => { try { await navigator.clipboard.writeText(exportJSON()); toast('Backup copied to the clipboard'); } catch { setPaste(exportJSON()); } }}>Copy backup</button>
          <button class="btn sm ghost" onClick={() => setPaste(paste === null ? '' : null)}>Paste backup</button>
        </div>
        {paste !== null && <div class="stack"><textarea class="input" id="backup-text" value={paste} onInput={(e) => setPaste((e.target as HTMLTextAreaElement).value)} placeholder="Paste a MindForge backup here, or copy the text shown" aria-label="Backup text" style={{ minHeight: '110px', fontFamily: 'var(--font-mono)', fontSize: '12px' }} /><button class="btn sm primary" disabled={!paste.trim()} onClick={() => { const r = importJSON(paste); toast(r.message); if (r.ok) setPaste(null); }}>Merge pasted backup</button></div>}
        <p class="note">Imports merge with existing progress (nothing is overwritten). Transfer a backup between devices via iCloud Drive, AirDrop or email.</p>
      </div></div>

      <div class="section"><h2>Install & storage</h2><div class="card stack">
        {!standalone && canPrompt() && <button class="btn primary" onClick={() => void promptInstall()}>{Icon.download()}Install MindForge</button>}
        {!standalone && <p class="muted" style={{ fontSize: '14px' }}>{isIOS ? <>Install on your iPhone: tap <b>Share</b> → <b>Add to Home Screen</b>. MindForge then opens full-screen and works offline.</> : <>Install from your browser’s menu (“Install MindForge” / “Install app”) for a full-screen, offline-capable app.</>}</p>}
        <Row ic="shield" h={150} t="Persistent storage" d={persisted ? 'Granted — the browser will not clear your data under storage pressure.' : 'Ask the browser to protect your local data from automatic clean-up.'}>{!persisted && <button class="btn sm" onClick={async () => { const ok = await requestPersistence(); setPersisted(ok); toast(ok ? 'Storage protected' : 'The browser declined; installing to the home screen usually helps.'); }}>Request</button>}</Row>
        <p class="note">Everything — exercise generation, scoring, adaptive difficulty and routines — runs on your device. No data leaves it unless you turn on sync.</p>
      </div></div>

      <div class="section"><h2>Data</h2><div class="card">
        <Row ic="trash" h={22} t="Reset all progress" d={armed ? 'This permanently deletes all progress on this device and cannot be undone. Export a backup first if you might want it.' : 'Permanently deletes local progress on this device'}>{armed ? <span class="row"><button class="btn sm" onClick={() => setArmed(false)}>Cancel</button><button class="btn sm" style={{ background: 'var(--bad)', color: '#fff' }} onClick={() => { const e = emptyProfile(); e.sync = getProfile().sync; replaceProfile(e); setArmed(false); toast('Progress reset'); go('today'); }}>Delete everything</button></span> : <button class="btn sm" style={{ color: 'var(--bad)' }} onClick={() => setArmed(true)}>Reset…</button>}</Row>
      </div></div>
      <div class="section" style={{ textAlign: 'center', paddingBottom: '20px' }}><Brand size={40} /><p class="faint" style={{ fontSize: '13px', marginTop: '6px' }}>MindForge · free, offline-first cognitive training · version {(import.meta as any).env?.VITE_VERSION || '1.0'}</p></div>
      {showSql && <Sheet onClose={() => setShowSql(false)} label="Sync setup"><h2 class="display" style={{ fontSize: '24px' }}>Set up free sync</h2><div class="prose" style={{ marginTop: '10px' }}><p>1. Create a free project at supabase.com (no billing needed for personal use).</p><p>2. In the project’s <b>SQL editor</b>, run:</p><pre class="code" style={{ fontSize: '12px', whiteSpace: 'pre-wrap' }}>{SYNC_SQL}</pre><p>3. Copy the <b>Project URL</b> and the public <b>anon</b> key from Project Settings → API, paste them here, then create an account. Never paste the secret <i>service_role</i> key.</p><p>4. On your other device, enter the same URL, key, email and password.</p><p>Row Level Security ensures each account can read and write only its own progress.</p></div><button class="btn block" style={{ marginTop: '12px' }} onClick={() => { navigator.clipboard?.writeText(SYNC_SQL); toast('SQL copied'); }}>Copy SQL</button></Sheet>}
    </div>
  );
}
