/** Скачать все виды плаката и посмотреть на них: node scripts/poster-check.mjs имя "#хэш" [night|snow|cinnabar] [строка] [рисунки 1] [png,svg,story] */
import { createRequire } from 'node:module';
const { chromium } = createRequire('/')('playwright');
const [name, hash, ed = 'night', line = '', fig = '', kinds = 'png,svg,story'] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const c = await b.newContext({ locale: 'ru-RU', reducedMotion: 'reduce', acceptDownloads: true, viewport: { width: 1440, height: 900 } });
const p = await c.newPage();
p.on('console', (m) => { if (m.type() === 'error') console.log('ошибка', m.text()); });
p.on('pageerror', (e) => console.log('pageerror', e.message));
await p.goto('http://localhost:4173/sol-tun/' + hash);
await p.waitForTimeout(1200);
await p.evaluate(() => { window.__sky.renderer.draw = () => {}; });
await p.getByRole('button', { name: 'Сделать плакат' }).click();
await p.waitForSelector('.poster');
if (ed !== 'night') await p.locator('.edition').nth(ed === 'snow' ? 1 : 2).click();
if (line) await p.locator('#own-line').fill(line);
if (fig) await p.getByLabel('Рисунки вместо линий').check();
await p.waitForTimeout(500);
await p.screenshot({ path: `shots/${name}-ui.png` });
for (const [k, label] of [['png', 'Скачать PNG для печати'], ['svg', 'SVG для типографии'], ['story', 'PNG для сторис']]) {
  if (!kinds.includes(k)) continue;
  const t = Date.now(), [d] = await Promise.all([p.waitForEvent('download', { timeout: 25000 }), p.getByRole('button', { name: label }).click()]);
  await d.saveAs(`shots/${name}-${k}.${k === 'svg' ? 'svg' : 'png'}`);
  console.log(name, k, d.suggestedFilename(), Date.now() - t, 'мс');
}
await b.close();
