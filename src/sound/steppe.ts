import { clamp, HOUR, mix, SIDEREAL, smooth } from '../astro/sky';
import { engine } from '../gl/engine';
import type { Frame } from '../gl/frame';
import { named, useSky } from '../store/sky';
import * as L from './levels';
import { air, type Air } from './air';
import { birds, blend, dayShare } from './season';
import { build } from './synth';
import { PHRASES, VERSES } from './tune';

/** Звук слушает небо, но сам кадров не просит. Возвращает «включить» и «выключить». */
export function steppe(ac: AudioContext) {
  const g = build(ac);
  /** Имена, чья нота в эту ночь уже прозвучала. */
  const heard = new Set<string>();
  const set = new Map<AudioParam, number>();
  /** Плавно к новому уровню. Мелкие изменения пропускаем, чтобы не копить события. */
  const ease = (p: AudioParam, to: number, tau: number) => {
    const was = set.get(p);
    if (was !== undefined && Math.abs(to - was) <= Math.max(was, to) * 0.02) return;
    set.set(p, to);
    p.setTargetAtTime(to, ac.currentTime, tau);
  };

  let on = false, frame: Frame | null = null, from: { utc: number; t: number } | null = null, spin = 0, next = 0, asleep = 0;

  /** Запись грузим, когда её впервые должно быть слышно: ночью дневная не нужна. */
  const asked = new Set<Air>();
  const load = (kind: Air, share: number) => {
    if (!on || share < 0.01 || asked.has(kind)) return;
    asked.add(kind);
    // Не загрузилось: попробуем снова, когда небо сдвинется, но не раньше чем через пять секунд.
    air(ac, kind, g.into[kind]).catch(() => { window.setTimeout(() => asked.delete(kind), 5000); });
  };
  const mixdown = () => {
    if (!frame) return;
    // Пока страница открывается, небо красится сумерками. Высота Солнца не даёт принять их за день.
    const share = blend(dayShare(Math.min(frame.colorAlt, frame.sunAlt)));
    const loud = (useSky.getState().view === 'zenith' ? L.LIE : 1) * mix(1, L.SPIN_LOUD, spin);
    load('night', share.night); load('day', share.day);
    ease(g.night, L.NIGHT * share.night * loud, L.DRIFT);
    ease(g.day, L.DAY * share.day * loud, L.DRIFT);
    ease(g.birds, L.BIRDS_OFF * (L.BIRDS_ON / L.BIRDS_OFF) ** birds(frame.snow), L.DRIFT);
  };
  /** Не чаще десяти раз в секунду. Через четверть секунды после последнего кадра небо считаем стоящим. */
  const listen = (f: Frame) => {
    frame = f;
    const t = performance.now(), dt = t - (from?.t ?? t);
    if (from && dt < 100) { clearTimeout(next); next = window.setTimeout(rest, 250); return; }
    // Прыжок к другой ночи скоростью не считаем.
    const speed = from && dt < 400 ? (Math.abs(f.utc - from.utc) / HOUR) * SIDEREAL / (dt / 1000) : 0;
    spin = speed > 2000 ? 0 : clamp(smooth(L.SPIN_FROM, L.SPIN_FULL, speed), 0, 1);
    from = { utc: f.utc, t };
    clearTimeout(next); next = window.setTimeout(rest, 250);
    mixdown();
  };
  const rest = () => { spin = 0; from = null; mixdown(); };

  /* Наигрыш: фраза за фразой, между куплетами только степь. */
  let turn = 0, verse = 0, line = 0, quiet = 0;
  const play = () => {
    clearTimeout(turn);
    if (!on || document.hidden) return;
    const wait = quiet - performance.now();
    if (wait > 0) { turn = window.setTimeout(play, wait); return; }
    const sec = g.phrase(PHRASES[VERSES[verse][line]]), last = ++line === VERSES[verse].length;
    if (last) { line = 0; verse = (verse + 1) % VERSES.length; }
    turn = window.setTimeout(play, (sec + (last ? L.TUNE_REST : 0)) * 1000);
  };
  const begin = () => { clearTimeout(turn); line = 0; turn = window.setTimeout(play, L.TUNE_WAIT * 1000); };

  const fade = (to: number, tau: number) => {
    clearTimeout(asleep);
    g.master.setTargetAtTime(to, ac.currentTime, tau);
  };
  const wake = () => { void ac.resume().then(() => { if (on && !document.hidden) { fade(L.MASTER, L.FADE_IN); begin(); } }, () => {}); };
  const sleep = () => {
    clearTimeout(turn);
    fade(0, L.FADE_OUT);
    asleep = window.setTimeout(() => { if (!on || document.hidden) void ac.suspend(); }, L.SILENT_AFTER * 1000);
  };

  // Для проверок в браузере, как и __sky.
  (window as unknown as { __levels: () => number[] }).__levels = () => [g.night.value, g.day.value, g.birds.value];

  engine.onFrame((f) => { if (on) listen(f); });
  named.add((id) => {
    if (!L.NOTES[id] || heard.has(id)) return;
    heard.add(id);
    if (on && !document.hidden) { g.pluck(L.NOTES[id]); quiet = performance.now() + L.TUNE_GIVE_WAY * 1000; }
  });
  useSky.subscribe((s, was) => {
    // Новая ночь: имена проступят заново, и ноты вместе с ними.
    if (s.reveal < was.reveal) { heard.clear(); g.mute(); }
  });
  document.addEventListener('visibilitychange', () => { if (on) { if (document.hidden) sleep(); else wake(); } });

  return {
    on() {
      on = true;
      // Имена, которые уже на небе, не звучат: они проступили раньше.
      for (const e of document.querySelectorAll<HTMLElement>('[data-name][data-on]')) heard.add(e.dataset.name!);
      frame = engine.frame;
      rest();
      // Вкладку могли спрятать, пока звук загружался: контекст уже идёт, усыпляем его.
      if (document.hidden) sleep(); else wake();
    },
    off() { on = false; sleep(); },
  };
}
