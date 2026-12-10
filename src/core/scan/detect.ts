import { area, clamp, cross, validQuad } from './geometry';
import type { Point, Quad, Raster } from './geometry';

function convexHull(points: Point[]) {
  points.sort((a, b) => a.x - b.x || a.y - b.y);
  function half(items: readonly Point[]) {
    const result: Point[] = [];
    for (const p of items) {
      while (result.length > 1 && cross(result.at(-2)!, result.at(-1)!, p) <= 0) result.pop();
      result.push(p);
    }
    return result.slice(0, -1);
  }
  return half(points).concat(half(points.reverse()));
}

function simplify(hull: Point[]) {
  while (hull.length > 4) {
    let index = 0, least = Infinity;
    for (let i = 0; i < hull.length; i++) {
      const weight = Math.abs(cross(hull[(i + hull.length - 1) % hull.length]!, hull[i]!, hull[(i + 1) % hull.length]!));
      if (weight < least) { index = i; least = weight; }
    }
    hull.splice(index, 1);
  }
  const start = hull.reduce((best, p, i) => p.x + p.y < hull[best]!.x + hull[best]!.y ? i : best, 0);
  return hull.slice(start).concat(hull.slice(0, start));
}

export function detectDocument({ width, height, data }: Raster): Quad | null {
  // Callers downsample before detection. Limit work even when called independently.
  if (width < 24 || height < 24 || width * height > 520 * 520 || data.length !== width * height * 4) return null;
  const luminance = new Uint8Array(width * height);
  for (let i = 0; i < luminance.length; i++) {
    luminance[i] = (data[4 * i]! * 77 + data[4 * i + 1]! * 150 + data[4 * i + 2]! * 29) / 256;
  }

  const edges = new Uint8Array(luminance.length);
  const blurred = new Uint8Array(luminance.length);
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    const i = y * width + x;
    blurred[i] = (luminance[i]! * 4 + luminance[i - 1]! + luminance[i + 1]! + luminance[i - width]! + luminance[i + width]!) / 8;
  }
  for (let y = 3; y < height - 3; y++) for (let x = 3; x < width - 3; x++) {
    const i = y * width + x;
    edges[i] = Math.min(255, Math.abs(blurred[i - 1]! - blurred[i + 1]!) +
      Math.abs(blurred[i - width]! - blurred[i + width]!));
  }

  let best: Quad | null = null;
  let bestScore = 0;
  const queue = new Int32Array(luminance.length);
  const frameArea = (width - 1) * (height - 1);
  for (const threshold of [34, 16]) {
    const mask = new Uint8Array(luminance.length);
    for (let y = 3; y < height - 3; y++) for (let x = 3; x < width - 3; x++) {
      const i = y * width + x;
      if (edges[i]! >= threshold) {
        mask[i] = mask[i - 1] = mask[i + 1] = mask[i - width] = mask[i + width] = 1;
      }
    }
    for (let seed = 0; seed < mask.length; seed++) {
      if (!mask[seed]) continue;
      let head = 0, tail = 1;
      queue[0] = seed;
      mask[seed] = 0;
      while (head < tail) {
        const i = queue[head++]!;
        for (const neighbor of [i - 1, i + 1, i - width, i + width]) {
          if (mask[neighbor]) { mask[neighbor] = 0; queue[tail++] = neighbor; }
        }
      }
      if (tail < (width + height) * 0.55) continue;
      // The two horizontal extremes of each row preserve the component's hull.
      const left = new Int32Array(height).fill(width);
      const right = new Int32Array(height).fill(-1);
      for (let j = 0; j < tail; j++) {
        const i = queue[j]!, y = Math.floor(i / width), x = i % width;
        left[y] = Math.min(left[y]!, x);
        right[y] = Math.max(right[y]!, x);
      }
      const extremes: Point[] = [];
      for (let y = 0; y < height; y++) {
        if (right[y]! >= 0) extremes.push({ x: left[y]!, y }, { x: right[y]!, y });
      }
      const hull = convexHull(extremes);
      if (hull.length < 4) continue;
      const hullArea = area(hull);
      const points = simplify(hull);
      const surface = area(points) / frameArea;
      if (surface < 0.13 || surface > 0.95 || area(points) / hullArea < 0.77) continue;
      let support = 0;
      let weakest = 1;
      for (let side = 0; side < 4; side++) {
        const a = points[side]!, b = points[(side + 1) % 4]!;
        let matched = 0;
        for (let j = 0; j < 28; j++) {
          const t = (j + 0.5) / 28;
          const px = Math.round(a.x + (b.x - a.x) * t), py = Math.round(a.y + (b.y - a.y) * t);
          let peak = 0;
          for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
            peak = Math.max(peak, edges[(py + dy) * width + px + dx] ?? 0);
          }
          if (peak >= threshold) matched++;
        }
        support += matched;
        weakest = Math.min(weakest, matched / 28);
      }
      const score = surface * support / 112;
      if (weakest < 0.33 || support < 67 || score <= bestScore) continue;
      const normalized = points.map(({ x, y }) => ({ x: clamp(x / (width - 1)), y: clamp(y / (height - 1)) }));
      const quad: Quad = [normalized[0]!, normalized[1]!, normalized[2]!, normalized[3]!];
      if (validQuad(quad)) { best = quad; bestScore = score; }
    }
  }
  return best;
}
