import { fail } from './errors';
import { validateDimensions } from './validation';
import type { ImageFormat } from './validation';

export type Region = { x: number; y: number; width: number; height: number };
export type ImageOptions = {
  format?: ImageFormat;
  quality?: number;
  width?: number;
  height?: number;
  targetBytes?: number;
  regions?: Region[];
};

export function imageSize(width: number, height: number, options: ImageOptions) {
  const targetWidth = options.width ?? (options.height ? Math.round(width * options.height / height) : width);
  const targetHeight = options.height ?? (options.width ? Math.round(height * options.width / width) : height);
  const size = { width: Math.max(1, targetWidth), height: Math.max(1, targetHeight) };
  for (const value of [options.width, options.height]) {
    if (value !== undefined && (!Number.isInteger(value) || value < 1)) fail('settings');
  }
  validateDimensions(size.width, size.height);
  return size;
}

export function checkImageOptions(options: ImageOptions) {
  if (options.format && !['image/jpeg', 'image/png', 'image/webp'].includes(options.format)) fail('settings');
  if (options.quality !== undefined && (!Number.isFinite(options.quality) || options.quality < 0.01 || options.quality > 1)) fail('settings');
  if (options.targetBytes !== undefined && (!Number.isSafeInteger(options.targetBytes) || options.targetBytes < 1)) fail('settings');
  if (options.regions && (options.regions.length > 100 || options.regions.some(region =>
    Object.values(region).some(value => !Number.isFinite(value) || value < 0 || value > 1) ||
    region.width <= 0 || region.height <= 0 ||
    region.x + region.width > 1.00000001 || region.y + region.height > 1.00000001))) fail('settings');
}

export function normalizeRegion(a: { x: number; y: number }, b: { x: number; y: number }): Region {
  const clamp = (value: number) => Math.min(1, Math.max(0, value));
  const x = Math.min(clamp(a.x), clamp(b.x));
  const y = Math.min(clamp(a.y), clamp(b.y));
  return { x, y, width: Math.max(clamp(a.x), clamp(b.x)) - x, height: Math.max(clamp(a.y), clamp(b.y)) - y };
}

export function cover(context: Pick<OffscreenCanvasRenderingContext2D, 'fillStyle' | 'fillRect'>,
  regions: readonly Region[], width: number, height: number) {
  context.fillStyle = '#000';
  for (const region of regions) {
    const left = Math.floor(region.x * width);
    const top = Math.floor(region.y * height);
    context.fillRect(left, top, Math.ceil((region.x + region.width) * width) - left,
      Math.ceil((region.y + region.height) * height) - top);
  }
}

export async function fitTarget<T extends { size: number }>(
  initial: { width: number; height: number }, quality: number, lossless: boolean,
  target: number | undefined, encode: (width: number, height: number, quality: number) => Promise<T>,
  minimum = { longEdge: 1, quality: 0.05 },
) {
  let { width, height } = initial;
  let smallest: { blob: T; width: number; height: number } | undefined;
  const attempt = async (value: number) => {
    const blob = await encode(width, height, value);
    if (!smallest || blob.size < smallest.blob.size) smallest = { blob, width, height };
    return { blob, width, height };
  };
  for (let scale = 0; scale < 9; scale++) {
    const full = await attempt(quality);
    if (target === undefined || full.blob.size <= target) return { ...full, targetMet: true };
    if (!lossless && quality > minimum.quality) {
      let low = minimum.quality;
      let high = quality;
      let best = await attempt(low);
      if (best.blob.size <= target) {
        for (let round = 0; round < 5; round++) {
          const mid = (low + high) / 2;
          const result = await attempt(mid);
          if (result.blob.size <= target) { low = mid; best = result; }
          else high = mid;
        }
        return { ...best, targetMet: true };
      }
    }
    const edge = Math.max(width, height);
    if (edge <= minimum.longEdge) break;
    const factor = scale === 7 ? 0 :
      Math.max(0.35, Math.min(0.85, Math.sqrt(target / (smallest?.blob.size ?? full.blob.size)) * 0.94));
    if (Math.floor(edge * factor) <= minimum.longEdge) {
      width = Math.max(1, Math.round(width * minimum.longEdge / edge));
      height = Math.max(1, Math.round(height * minimum.longEdge / edge));
    } else {
      width = Math.max(1, Math.floor(width * factor));
      height = Math.max(1, Math.floor(height * factor));
    }
  }
  return { ...smallest!, targetMet: false };
}
