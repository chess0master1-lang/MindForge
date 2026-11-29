import { getProfile } from '../core/profile';

/* Haptics: Vibration API where available; on iOS Safari 18+, toggling a native switch input produces a light system haptic. */
let iosSwitch: HTMLInputElement | null = null;
const isIOS = typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent);
export function haptic(kind: 'light' | 'success' | 'error' = 'light') {
  if (!getProfile().settings.haptics) return;
  try {
    if (navigator.vibrate && !isIOS) { navigator.vibrate(kind === 'error' ? [18, 40, 18] : kind === 'success' ? 14 : 8); return; }
    if (isIOS) {
      if (!iosSwitch) {
        const label = document.createElement('label'); label.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;pointer-events:none';
        iosSwitch = document.createElement('input'); iosSwitch.type = 'checkbox'; iosSwitch.setAttribute('switch', ''); iosSwitch.setAttribute('aria-label', 'Haptic feedback helper'); iosSwitch.tabIndex = -1; label.setAttribute('aria-hidden', 'true'); label.appendChild(iosSwitch); document.body.appendChild(label);
        (label as any)._l = label;
      }
      iosSwitch.parentElement!.click();
      if (kind === 'error') setTimeout(() => iosSwitch?.parentElement?.click(), 90);
    }
  } catch { /* unsupported */ }
}

/* Gentle synthesized tones (off by default). */
let ctx: AudioContext | null = null;
export function tone(kind: 'good' | 'bad' | 'tick' | 'done') {
  if (!getProfile().settings.sound) return;
  try {
    ctx ||= new (window.AudioContext || (window as any).webkitAudioContext)();
    const now = ctx.currentTime;
    const notes = kind === 'good' ? [660, 880] : kind === 'bad' ? [330, 247] : kind === 'done' ? [523, 659, 784] : [1000];
    notes.forEach((f, i) => {
      const o = ctx!.createOscillator(), g = ctx!.createGain();
      o.type = 'sine'; o.frequency.value = f;
      const t = now + i * 0.09;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(kind === 'tick' ? 0.03 : 0.06, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g).connect(ctx!.destination); o.start(t); o.stop(t + 0.25);
    });
  } catch { /* ignore */ }
}

/* Speech for auditory stimuli (on-device voices; works offline on iOS and Windows). */
let voice: SpeechSynthesisVoice | null = null;
export function speak(text: string, rate = 1.05) {
  try {
    if (!('speechSynthesis' in window)) return false;
    const s = window.speechSynthesis;
    if (!voice) { const vs = s.getVoices(); voice = vs.find((v) => /en[-_](US|GB)/i.test(v.lang) && v.localService) || vs.find((v) => /^en/i.test(v.lang)) || null; }
    s.cancel();
    const u = new SpeechSynthesisUtterance(text); u.rate = rate; u.pitch = 1; if (voice) u.voice = voice; u.lang = voice?.lang || 'en-US';
    s.speak(u); return true;
  } catch { return false; }
}
export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window;
