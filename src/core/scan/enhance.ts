import { fail } from '../errors';
import { clamp } from './geometry';
import type { Raster } from './geometry';

export const filters = ['scanOriginal', 'scanAuto', 'scanColor', 'scanGray', 'scanBW', 'scanText', 'scanShadow'] as const;
export type Filter = (typeof filters)[number];

const light = (r: number, g: number, b: number) => (r * 77 + g * 150 + b * 29) / 256;

function paperLight({ data, width, height }: Raster) {
  const step = Math.max(8, Math.round(Math.max(width, height) / 24));
  const cols = Math.ceil(width / step), rows = Math.ceil(height / step);
  const peaks = new Float32Array(cols * rows);
  for (let y = 0; y < height; y += 2) for (let x = 0; x < width; x += 2) {
    const i = 4 * (y * width + x);
    const cell = Math.floor(y / step) * cols + Math.floor(x / step);
    peaks[cell] = Math.max(peaks[cell]!, light(data[i]!, data[i + 1]!, data[i + 2]!));
  }

  const grid = new Float32Array(peaks.length);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    let sum = 0, count = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const cx = clamp(x + dx, 0, cols - 1), cy = clamp(y + dy, 0, rows - 1);
      const weight = dx === 0 && dy === 0 ? 4 : 1;
      sum += Math.max(105, peaks[cy * cols + cx]!) * weight;
      count += weight;
    }
    grid[y * cols + x] = sum / count;
  }
  return (x: number, y: number) => {
    const gx = clamp(x / step - 0.5, 0, cols - 1), gy = clamp(y / step - 0.5, 0, rows - 1);
    const left = Math.floor(gx), top = Math.floor(gy);
    const right = Math.min(cols - 1, left + 1), bottom = Math.min(rows - 1, top + 1);
    const u = gx - left, v = gy - top;
    return (grid[top * cols + left]! * (1 - u) + grid[top * cols + right]! * u) * (1 - v) +
      (grid[bottom * cols + left]! * (1 - u) + grid[bottom * cols + right]! * u) * v;
  };
}

export function enhance(raster: Raster, filter: Filter, brightness: number, contrast: number, signal?: AbortSignal) {
  if (!filters.includes(filter) || ![brightness, contrast].every(value => Number.isFinite(value) && Math.abs(value) <= 50)) {
    fail('settings');
  }
  if (filter === 'scanOriginal' && !brightness && !contrast) return;
  const { width, height, data } = raster;
  const local = filter === 'scanAuto' || filter === 'scanBW' || filter === 'scanText' || filter === 'scanShadow'
    ? paperLight(raster) : undefined;
  const gain = 1 + contrast / 70;
  for (let y = 0; y < height; y++) {
    signal?.throwIfAborted();
    for (let x = 0; x < width; x++) {
      const i = 4 * (y * width + x);
      const r = data[i]!, g = data[i + 1]!, b = data[i + 2]!;
      const gray = light(r, g, b);
      let adjusted = gray;
      if (local) {
        const background = local(x, y);
        if (filter === 'scanBW') adjusted = gray > background - 21 ? 255 : 0;
        else {
          const correction = clamp(246 - background, -14, 125);
          const ink = Math.max(0, background - gray);
          adjusted += correction * (filter === 'scanAuto' ? 0.77 : 1) - ink * (filter === 'scanText' ? 0.27 : 0);
        }
      } else if (filter === 'scanColor') adjusted = gray + 7 + (gray - 128) * 0.11;
      adjusted = (adjusted - 128) * gain + 128 + brightness;
      const color = filter !== 'scanGray' && filter !== 'scanBW';
      data[i] = adjusted + (color ? r - gray : 0);
      data[i + 1] = adjusted + (color ? g - gray : 0);
      data[i + 2] = adjusted + (color ? b - gray : 0);
    }
  }
}
