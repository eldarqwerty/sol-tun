/** Считаем и режем текст по буквам, какими их видит человек: эмодзи и «й» не рвутся. */
const seg = new Intl.Segmenter();
const split = (s: string) => [...seg.segment(s)].map((x) => x.segment);
export const count = (s: string) => split(s).length;
export const cut = (s: string, max: number) => split(s).slice(0, max).join('');
