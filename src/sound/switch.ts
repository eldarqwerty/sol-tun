import { create } from 'zustand';

/** Выключатель звука. Он лежит в первой загрузке, сам звук приходит при первом включении. */
const Audio: typeof AudioContext | undefined = typeof window === 'undefined' ? undefined
  : window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

export const useSound = create<{ on: boolean; can: boolean }>(() => ({ on: false, can: !!Audio }));

let ac: AudioContext | null = null;
let sound: Promise<{ on: () => void; off: () => void }> | null = null;

/** Контекст создаём прямо в нажатии: позже Safari его не запустит. */
function open() {
  try {
    ac ??= new Audio!();
    return ac.resume().catch(() => {});
  } catch {
    useSound.setState({ on: false, can: false });
    return null;
  }
}
const keep = (on: boolean) => { try { localStorage.setItem('sound', on ? '1' : '0'); } catch { /* хранилище закрыто */ } };

function play() {
  useSound.setState({ on: true });
  sound ??= import('./steppe').then((m) => m.steppe(ac!));
  sound.then((s) => { if (useSound.getState().on) s.on(); }, () => { sound = null; useSound.setState({ on: false }); });
}

export function toggleSound() {
  forget();
  if (useSound.getState().on) {
    useSound.setState({ on: false });
    keep(false);
    void sound?.then((s) => s.off(), () => {});
  } else if (open()) { keep(true); play(); }
}

/* Звук был включён в прошлый раз. Сам он не начнётся: ждём первого действия на странице. */
const SIGNS = ['pointerup', 'keydown'] as const;
const first = (e: Event) => {
  // Нажатие на сам выключатель разберёт он сам.
  if ((e.target as Element | null)?.closest?.('[data-sound]')) return;
  void open()?.then(() => { if (ac?.state === 'running' && !useSound.getState().on) { forget(); play(); } });
};
const forget = () => SIGNS.forEach((s) => removeEventListener(s, first, true));
try { if (Audio && localStorage.getItem('sound') === '1') SIGNS.forEach((s) => addEventListener(s, first, true)); } catch { /* хранилище закрыто */ }
