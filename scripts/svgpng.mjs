/** Отрисовать SVG в PNG для сравнения: svgpng.mjs in.svg out.png ширина */
import sharp from 'sharp';
const [i, o, w] = process.argv.slice(2);
await sharp(i, { density: 72, limitInputPixels: false, unlimited: true }).resize(+w).png().toFile(o);
