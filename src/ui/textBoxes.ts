import { engine } from '../gl/engine';

/** Где на небе лежит текст: здесь линии фигур бледнеют, а облака уходят в тень. */
export type Box = [number, number, number, number];
export let textBoxes: Box[] = [];
const PARTS = '.brand, .langs, .question, .s-pre, .s-date, .s-line, .under, .unwrap [data-on] :is(h1, p, .unwrap-acts)';
let at = 0;

/** Меряем не чаще раза в 400 мс: чтение размеров дорогое. */
export function measureText(now: number) {
  if (now - at < 400) return;
  at = now;
  const box = (e: Element | null): Box | null => { const r = e?.getBoundingClientRect(); return r?.width ? [r.left, r.top, r.right, r.bottom] : null; };
  // У заголовка коробка шире строк: берём сами строки.
  const words = (e: Element) => { const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(); return b.width ? [b.left, b.top, b.right, b.bottom] as Box : null; };
  textBoxes = [...document.querySelectorAll(PARTS)].map(words).filter((b) => b !== null).map(([a, b, c, d]) => [a - 6, b - 2, c + 6, d + 2]);
  engine.setQuiet(box(document.querySelector('.top')), box(document.querySelector('.form, .unwrap')));
}
export const onText = (x: number, y: number) => textBoxes.some((b) => x > b[0] && x < b[2] && y > b[1] && y < b[3]);
