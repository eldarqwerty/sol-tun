import { CRICKETS_FAR, NOTE_GAP, STRING, STRING_SOFT, TUNE, TUNE_BEAT, TUNE_DRONE, WIND_BREATH } from './levels';
import { DRONE, hz, type Phrase } from './tune';

/*
 * Ветер, сверчки и струна без единого звукового файла.
 * Основа взята из моего проекта kiiz-uy: функции pluck и soundscape.
 */

const noise = () => Math.random() * 2 - 1;

/** Петля, у которой конец перетекает в начало без щелчка. */
function loop(ac: BaseAudioContext, sec: number, fill: (d: Float32Array, rate: number) => void) {
  const sr = ac.sampleRate, n = Math.floor(sr * sec), x = Math.floor(sr * 0.25);
  const b = ac.createBuffer(1, n, sr), d = b.getChannelData(0), q = new Float32Array(n + x);
  fill(q, sr);
  for (let i = 0; i < n; i++) d[i] = i < x ? q[i] * Math.sqrt(i / x) + q[n + i] * Math.sqrt(1 - i / x) : q[i];
  return b;
}
/** Розовый шум: из него ветер. */
const pink = (ac: BaseAudioContext) => loop(ac, 7, (q) => {
  let a = 0, b = 0, c = 0;
  for (let i = 0; i < q.length; i++) {
    const w = noise();
    a = 0.99765 * a + w * 0.099; b = 0.963 * b + w * 0.2965; c = 0.57 * c + w * 1.0527;
    q[i] = (a + b + c + w * 0.1848) * 0.16;
  }
});
/** Три сверчка: высота голоса, трелей в секунду, сдвиг, сила. */
const SINGERS = [[4350, 2.1, 0, 0.5], [4720, 1.63, 0.31, 0.3], [3980, 2.6, 0.6, 0.22]];
const chirps = (ac: BaseAudioContext) => loop(ac, 6, (q, sr) => {
  for (const [f, rate, off, v] of SINGERS) for (let i = 0; i < q.length; i++) {
    const t = i / sr, u = (t * rate + off) % 1;
    if (u >= 0.42) continue;
    const p = ((u / 0.42) * 4) % 1;
    q[i] += v * Math.sin(2 * Math.PI * f * t) * Math.sin(Math.PI * p) ** 2 * Math.sin((Math.PI * u) / 0.42);
  }
});

/** Струна по Карплусу и Стронгу: шум бегает по кольцу и на каждом круге теряет верх. */
const RING = 3.2, SHORT = 2.4;
function string(ac: BaseAudioContext, f: number, sec: number) {
  const sr = ac.sampleRate, b = ac.createBuffer(1, Math.floor(sr * sec), sr), d = b.getChannelData(0);
  const n = Math.round(sr / f - 0.5), ring = new Float32Array(n), soft = sr * 0.004, tail = d.length * 0.45;
  for (let i = 0, q = 0; i < n; i++) { q = q * 0.62 + noise() * 0.38; ring[i] = q; }
  for (let i = 0, j = 0; i < d.length; i++) {
    const next = (j + 1) % n;
    // Края сведены к нулю: ни начала, ни конца не слышно щелчком.
    d[i] = ring[j] * 1.5 * Math.min(1, i / soft) * Math.min(1, (d.length - 1 - i) / tail);
    ring[j] = (ring[j] * 0.52 + ring[next] * 0.48) * 0.9955;
    j = next;
  }
  // Щипок случайный, а громкость нет: первые полсекунды у всех нот одинаковой силы.
  let sum = 0;
  const half = Math.floor(sr / 2);
  for (let i = 0; i < half; i++) sum += d[i] * d[i];
  const even = 0.2 / Math.sqrt(sum / half);
  for (let i = 0; i < d.length; i++) d[i] *= even;
  return b;
}

/** Все узлы звука. Громкости слоёв снаружи меняет steppe.ts, здесь только устройство. */
export function build(ac: BaseAudioContext) {
  const master = ac.createGain(), limit = ac.createDynamicsCompressor();
  master.gain.value = 0;
  limit.threshold.value = -14; limit.ratio.value = 6;
  master.connect(limit).connect(ac.destination);

  const layer = (buffer: AudioBuffer, ...chain: AudioNode[]) => {
    const s = ac.createBufferSource(), g = ac.createGain();
    s.buffer = buffer; s.loop = true;
    g.gain.value = 0;
    [...chain, g].reduce((a, b) => a.connect(b), s as AudioNode).connect(master);
    s.start(0, Math.random() * 5);
    return g.gain;
  };
  const filter = (type: BiquadFilterType, frequency: number, Q: number) => {
    const f = ac.createBiquadFilter();
    f.type = type; f.frequency.value = frequency; f.Q.value = Q;
    return f;
  };
  /** Медленное дыхание: три волны с несовпадающими периодами, поэтому повтора не слышно. */
  const breath = (tone: AudioParam, spread: number) => {
    const g = ac.createGain();
    for (const [hz, part] of [[0.043, 0.45], [0.071, 0.3], [0.17, 0.25]]) {
      const o = ac.createOscillator(), loud = ac.createGain(), high = ac.createGain();
      o.frequency.value = hz * (0.9 + Math.random() * 0.2);
      loud.gain.value = WIND_BREATH * part; high.gain.value = spread * part;
      o.connect(loud).connect(g.gain); o.connect(high).connect(tone);
      o.start();
    }
    return g;
  };

  const air = pink(ac), low = filter('lowpass', 380, 0.7), grass = filter('bandpass', 640, 1.1);
  const hum = layer(air, low, breath(low.frequency, 130)), rustle = layer(air, grass, breath(grass.frequency, 210));
  const far = filter('lowpass', CRICKETS_FAR, 0.5);
  const night = layer(chirps(ac), filter('highpass', 2500, 0.7), far);

  const strings = new Map<string, AudioBuffer>();
  let last: { gain: AudioParam; source: AudioBufferSourceNode; at: number } | null = null;
  let tune: { gain: AudioParam; source: AudioBufferSourceNode } | null = null;
  const strike = (f: number, at: number, loud: number, sec: number) => {
    const key = `${f.toFixed(2)}|${sec}`;
    let b = strings.get(key);
    if (!b) strings.set(key, (b = string(ac, f, sec)));
    const source = ac.createBufferSource(), body = filter('peaking', 310, 1.1), finger = filter('lowpass', STRING_SOFT, 0.5), g = ac.createGain();
    source.buffer = b;
    // Кольцо состоит из целого числа отсчётов, поэтому высоту доводим скоростью.
    source.playbackRate.value = (f * (Math.round(ac.sampleRate / f - 0.5) + 0.5)) / ac.sampleRate;
    body.gain.value = 7; // корпус домбры
    g.gain.value = loud;
    source.connect(body).connect(finger).connect(g).connect(master);
    source.start(at);
    return { gain: g.gain, source };
  };
  /** Прежняя нота уступает место. */
  const damp = (at: number) => {
    if (!last) return;
    last.gain.setTargetAtTime(0, at, 0.18);
    last.source.stop(Math.max(at, last.at) + 1.2);
  };
  return {
    master: master.gain, hum, rustle, night, near: far.frequency,
    pluck(f: number) {
      const at = Math.max(ac.currentTime + 0.02, last ? last.at + NOTE_GAP : 0);
      damp(at);
      last = { ...strike(f, at, STRING, RING), at };
    },
    /** Сыграть фразу наигрыша. Возвращает её длину в секундах. */
    phrase(p: Phrase) {
      const from = ac.currentTime + 0.06;
      let beat = 0;
      p.forEach(([len, step], i) => {
        const at = from + beat * TUNE_BEAT + Math.random() * 0.012, strong = beat % 2 === 0;
        // Прежний звук той же струны гаснет под пальцем.
        if (tune) { tune.gain.setTargetAtTime(0, at, 0.07); tune.source.stop(at + 0.5); }
        tune = strike(hz(step), at, TUNE * (strong ? 1 : 0.8) * (0.92 + Math.random() * 0.16), SHORT);
        if (strong || i === 0) strike(DRONE, at + 0.014, TUNE * TUNE_DRONE, SHORT);
        beat += len;
      });
      return beat * TUNE_BEAT;
    },
    /** Струна замолкает: началась другая ночь. */
    mute() { damp(ac.currentTime); last = last && last.at > ac.currentTime ? last : null; },
  };
}
export type Graph = ReturnType<typeof build>;
