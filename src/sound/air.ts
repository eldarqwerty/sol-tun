import day from './files/day.mp3?url';
import night from './files/night.mp3?url';

/** Ночь и день степи: готовые записи по 90 секунд, сделаны для этого сайта. */
const FILES = { night, day };
export type Air = keyof typeof FILES;
/**
 * Сжатие добавляет тишину по краям, и петля щёлкала бы. Поэтому в файле к 90 секундам
 * с обеих сторон приклеено по полсекунды той же петли, а крутим мы ровно 90 секунд внутри.
 */
const EDGE = 0.25;
export const LAP = 90;

/** Загрузить запись и пустить её по кругу в выход. Обещание падает, если сети нет. */
export async function air(ac: BaseAudioContext, kind: Air, out: AudioNode) {
  const r = await fetch(FILES[kind]);
  if (!r.ok) throw new Error(`звук ${r.status}`);
  const source = ac.createBufferSource(), soft = ac.createGain();
  source.buffer = await ac.decodeAudioData(await r.arrayBuffer());
  source.loop = true; source.loopStart = EDGE; source.loopEnd = EDGE + LAP;
  soft.gain.value = 0;
  soft.gain.setTargetAtTime(1, ac.currentTime, 0.8);
  source.connect(soft).connect(out);
  source.start(0, EDGE + Math.random() * LAP);
}
