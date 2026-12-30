/** Слово на горизонте: где ему хочется стоять, сколько места нужно и с какой стороны от взгляда оно лежит. */
export interface Side { rel: number; x: number; w: number }

/**
 * Расставить слова в ряд между краями: каждое как можно ближе к своему месту, но без наложений.
 * Порядок слева направо задаёт rel, угол от взгляда. Возвращает середины слов в исходном порядке.
 */
export function spread(items: Side[], left: number, right: number, gap = 0): number[] {
  const row = items.map((s, i) => ({ ...s, i })).sort((a, b) => a.rel - b.rel);
  const at = row.map((s) => Math.min(right - s.w / 2, Math.max(left + s.w / 2, s.x)));
  const need = (k: number) => (row[k - 1].w + row[k].w) / 2 + gap;
  for (let k = 1; k < row.length; k++) at[k] = Math.max(at[k], at[k - 1] + need(k));
  if (row.length) at[row.length - 1] = Math.min(at[row.length - 1], right - row[row.length - 1].w / 2);
  for (let k = row.length - 1; k > 0; k--) at[k - 1] = Math.min(at[k - 1], at[k] - need(k));
  const out: number[] = [];
  row.forEach((s, k) => { out[s.i] = at[k]; });
  return out;
}
