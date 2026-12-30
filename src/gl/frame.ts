import type { SkyBodies } from '../astro/bodies';
import type { Projection } from '../astro/project';
import type { Mat3, Vec3 } from '../astro/sky';
import type { RGB } from '../astro/skyColor';

/** Всё, что нужно, чтобы нарисовать один кадр. Собирает движок, рисует любой из двух рендеров. */
export interface Frame {
  width: number; height: number; dpr: number;
  proj: Projection;
  zoom: number;
  utc: number;
  lat: number; lon: number;
  M: Mat3;
  pole: Vec3;
  bodies: SkyBodies;
  /** Настоящая высота Солнца и та, по которой красим небо. */
  sunAlt: number; colorAlt: number;
  /** 0 Солнце на месте, 1 убрано. */
  cover: number;
  moonAlt: number;
  zenith: RGB; horizon: RGB;
  limit: number;
  /** Дуги: угол в градусах назад по времени и сила. */
  trail: number; trailAlpha: number;
  /** Смаз от быстрого вращения, градусы со знаком. */
  blur: number;
  bodyAlpha: number;
  /** Облака: сила 0..1, сколько проплыли и где за ними текст. */
  cloud: number; wind: [number, number]; quiet: number[]; warm: RGB;
  milky: number;
  /** Снег на степи и ёлка у юрты, 0..1. */
  snow: number; tree: number;
  seconds: number;
}

export interface Renderer {
  readonly full: boolean;
  setStars(data: Float32Array): void;
  setMilky(img: ImageBitmap | HTMLImageElement): void;
  resize(w: number, h: number): void;
  draw(f: Frame): void;
  dispose(): void;
}

export const PLANET_LOOK: Record<string, { color: string }> = {
  venus: { color: '#FFF4D6' }, jupiter: { color: '#FFE3B8' }, mars: { color: '#FF9A6B' },
  saturn: { color: '#F3DB9C' }, mercury: { color: '#D9D3CC' },
};
/** Диаметр планеты в пикселях по её блеску. */
export const planetSize = (mag: number) => 2.6 + 0.95 * Math.max(0, 2 - mag) ** 0.9;
/** Радиус диска Солнца и Луны на экране: настоящий, увеличенный в 2.5 раза, но не меньше 6 пикселей. */
export const discRadius = (S: number, k: number, floor = 6) => Math.max(floor, 0.262 * (Math.PI / 180) * 2.5 * S * k);
