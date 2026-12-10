import { fail } from '../errors';

export type Point = { x: number; y: number };
export type Quad = readonly [Point, Point, Point, Point];
export type Turn = 0 | 90 | 180 | 270;
export type Raster = { width: number; height: number; data: Uint8ClampedArray<ArrayBuffer> };

export const fullQuad: Quad = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
export const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));
export const cross = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

export function area(points: readonly Point[]) {
  return points.reduce((sum, p, i) => {
    const next = points[(i + 1) % points.length]!;
    return sum + p.x * next.y - p.y * next.x;
  }, 0) / 2;
}

export function validQuad(quad: Quad) {
  return quad.length === 4 && area(quad) >= 0.004 && quad.every(({ x, y }, i) =>
    Number.isFinite(x) && Number.isFinite(y) && x >= 0 && x <= 1 && y >= 0 && y <= 1 &&
    cross(quad[i]!, quad[(i + 1) % 4]!, quad[(i + 2) % 4]!) >= 0.0005);
}

// Maps the four corners of a unit rectangle to an arbitrary convex quadrilateral.
export function homography([p, q, r, s]: Quad) {
  const dx1 = q.x - r.x, dx2 = s.x - r.x, dx3 = p.x - q.x + r.x - s.x;
  const dy1 = q.y - r.y, dy2 = s.y - r.y, dy3 = p.y - q.y + r.y - s.y;
  const determinant = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(determinant) < 1e-9) fail('scanCorners');
  const g = (dx3 * dy2 - dx2 * dy3) / determinant;
  const h = (dx1 * dy3 - dx3 * dy1) / determinant;
  const a = q.x - p.x + g * q.x, b = s.x - p.x + h * s.x;
  const d = q.y - p.y + g * q.y, e = s.y - p.y + h * s.y;
  return (u: number, v: number) => {
    const w = g * u + h * v + 1;
    return { x: (a * u + b * v + p.x) / w, y: (d * u + e * v + p.y) / w };
  };
}

export function rectify(source: Raster, quad: Quad, turn: Turn, maxEdge: number, signal?: AbortSignal): Raster {
  if (!validQuad(quad) || ![0, 90, 180, 270].includes(turn) || !Number.isFinite(maxEdge) || maxEdge < 2 || maxEdge > 2600) {
    fail('scanCorners');
  }
  const [a, b, c, d] = quad;
  const distance = (p: Point, q: Point) => Math.hypot((p.x - q.x) * source.width, (p.y - q.y) * source.height);
  const w = Math.max(distance(a, b), distance(d, c));
  const h = Math.max(distance(a, d), distance(b, c));
  const scale = Math.min(1, maxEdge / Math.max(w, h));
  const sideways = turn === 90 || turn === 270;
  const width = Math.max(2, Math.round((sideways ? h : w) * scale));
  const height = Math.max(2, Math.round((sideways ? w : h) * scale));
  const data = new Uint8ClampedArray(width * height * 4);
  const project = homography(quad);
  for (let y = 0; y < height; y++) {
    signal?.throwIfAborted();
    const dy = y / (height - 1);
    for (let x = 0; x < width; x++) {
      const dx = x / (width - 1);
      const u = turn === 90 ? dy : turn === 180 ? 1 - dx : turn === 270 ? 1 - dy : dx;
      const v = turn === 90 ? 1 - dx : turn === 180 ? 1 - dy : turn === 270 ? dx : dy;
      const point = project(u, v);
      const sx = clamp(point.x) * (source.width - 1), sy = clamp(point.y) * (source.height - 1);
      const left = Math.floor(sx), top = Math.floor(sy);
      const ax = sx - left, ay = sy - top;
      const i = (top * source.width + left) * 4;
      const right = left + 1 < source.width ? 4 : 0;
      const down = top + 1 < source.height ? source.width * 4 : 0;
      const target = (y * width + x) * 4;
      for (let channel = 0; channel < 3; channel++) {
        const offset = i + channel;
        data[target + channel] =
          (source.data[offset]! * (1 - ax) + source.data[offset + right]! * ax) * (1 - ay) +
          (source.data[offset + down]! * (1 - ax) + source.data[offset + down + right]! * ax) * ay;
      }
      data[target + 3] = 255;
    }
  }
  return { width, height, data };
}
