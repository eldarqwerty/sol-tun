/**
 * Кадры для анимации в README: node scripts/film.mjs сцена
 * Время в странице идёт по нашим часам, поэтому кадры ровные, даже если рисуются медленно.
 */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire('/')('playwright');
const scene = process.argv[2], W = 1120, H = 700, STEP = 1000 / 15, dir = `shots/film/${scene}`;
mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ locale: 'ru-RU', viewport: { width: W, height: H } })).newPage();
await p.clock.install({ time: new Date('2026-12-23T12:00:00Z') });
const day = '#d=2010-06-21T14:00&at=47.783,67.767&n=Z&v=north', night = '#d=1996-08-15T01:00&at=47.783,67.767&n=Z&v=north';
await p.goto('http://localhost:4173/sol-tun/' + (scene === 'sun' ? day : night));
await p.waitForTimeout(900);
await p.clock.pauseAt(new Date('2026-12-23T12:01:00Z'));
await p.waitForTimeout(500);
for (let i = 0; i < 30; i++) { await p.clock.runFor(200); await p.waitForTimeout(30); }
let n = 0;
const roll = async (sec, each) => {
  const total = Math.round(sec * 15);
  for (let i = 0; i < total; i++) {
    if (each) await each((i + 1) / total);
    await p.clock.runFor(STEP);
    await p.screenshot({ path: `${dir}/${String(n++).padStart(4, '0')}.jpg`, quality: 92, type: 'jpeg' });
  }
};
const e = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
if (scene === 'hand') {
  await roll(0.6);
  const pole = await p.evaluate(() => { const q = window.__sky.where(window.__sky.under(0, 0)); const f = window.__sky.frame, P = f.proj, d = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2], k = 2 / (1 + d(f.pole, P.F)); return [P.cx + P.S * k * d(f.pole, P.R), P.cy - P.S * k * d(f.pole, P.U), !!q]; });
  const at = (t) => { const a = 0.35 - e(t) * 1.45; return [pole[0] + 290 * Math.cos(a), pole[1] + 270 * Math.sin(a) * 0.9]; };
  await p.mouse.move(...at(0)); await p.mouse.down();
  await roll(2.8, async (t) => { await p.mouse.move(...at(t)); });
  await p.mouse.up(); await roll(1);
} else if (scene === 'sun') {
  await roll(0.8); await p.getByRole('button', { name: 'Убрать Солнце' }).click(); await p.mouse.move(700, 500); await roll(4.2);
} else if (scene === 'chase') {
  await p.getByRole('button', { name: 'Показать погоню' }).click(); await p.mouse.move(700, 100); await roll(5.5);
} else {
  await p.getByRole('button', { name: 'Сделать плакат' }).click(); await p.mouse.move(1110, 690); await roll(3.6);
}
console.log(scene, n);
await b.close();
