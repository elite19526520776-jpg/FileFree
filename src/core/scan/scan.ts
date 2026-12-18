import { fail } from '../errors';
import { decodeImageSource, encodeCanvas } from '../image';
import { fitTarget } from '../image-plan';
import type { Paper } from '../pdf';
import { limits, MiB, readImage, validateDimensions } from '../validation';
import { detectDocument } from './detect';
import { enhance } from './enhance';
import type { Filter } from './enhance';
import { rectify } from './geometry';
import type { Quad, Raster, Turn } from './geometry';

export const scanLimits = { pages: 16, input: 64 * MiB, edge: 2400, preview: 900 };
export type ScanEdits = { quad: Quad; turn: Turn; filter: Filter; brightness: number; contrast: number };
/** Line bounds are fractions of the corrected, rotated image, measured from the top left. */
export type OcrLine = {
  text: string; x: number; y: number; width: number; height: number;
  /** Original engine score from 0 to 100. Older scans may not include a score. */
  confidence?: number;
};
export type ScanSource = { original: Blob; edits: ScanEdits; lines?: readonly OcrLine[] };
export type ScanSample = { preview: Blob; thumb: Blob; quad: Quad | null };
export type ScanOptions = {
  format: 'pdf' | 'image/jpeg' | 'image/png'; paper: Paper; quality: number; targetBytes?: number; searchable?: boolean;
};
type Encoded = { blob: Blob; width: number; height: number; targetMet: boolean };
type RasterCanvas = HTMLCanvasElement | OffscreenCanvas;

function canvas(): RasterCanvas {
  if (typeof document !== 'undefined') return document.createElement('canvas');
  if (typeof OffscreenCanvas === 'undefined' || typeof OffscreenCanvas.prototype.convertToBlob !== 'function') fail('unsupported');
  return new OffscreenCanvas(1, 1);
}

function drawContext(surface: RasterCanvas) {
  const context = surface.getContext('2d', { alpha: false, willReadFrequently: true });
  if (!context) fail('unsupported');
  return context;
}

function shrink(surface: RasterCanvas) {
  surface.width = surface.height = 1;
}

export function checkScanBatch(inputs: readonly Blob[]) {
  if (!inputs.length) fail('empty');
  if (inputs.length > scanLimits.pages || inputs.reduce((total, item) => total + item.size, 0) > scanLimits.input) fail('scanBatchLimit');
  if (inputs.some(item => item.size > limits.imageBytes)) fail('size');
}

async function readRaster<T>(file: Blob, visit: (surface: RasterCanvas) => Promise<T>, signal?: AbortSignal) {
  const html = typeof document !== 'undefined';
  if (!html && typeof createImageBitmap !== 'function') fail('unsupported');
  const surface = canvas();
  try {
    const { blob, info } = await readImage(file);
    if (html && info.width * info.height > 16_000_000) fail('fallbackPixels');
    signal?.throwIfAborted();
    const input = await decodeImageSource(blob, html, signal);
    try {
      validateDimensions(input.width, input.height);
      const scale = Math.min(1, scanLimits.edge / Math.max(input.width, input.height));
      surface.width = Math.max(1, Math.round(input.width * scale));
      surface.height = Math.max(1, Math.round(input.height * scale));
      const context = drawContext(surface);
      context.fillStyle = '#fff';
      context.fillRect(0, 0, surface.width, surface.height);
      context.drawImage(input.source, 0, 0, surface.width, surface.height);
    } finally { input.release(); }
    signal?.throwIfAborted();
    return await visit(surface);
  } finally { shrink(surface); }
}

function resized(source: RasterCanvas, output: RasterCanvas, edge: number) {
  const scale = Math.min(1, edge / Math.max(source.width, source.height));
  output.width = Math.max(1, Math.round(source.width * scale));
  output.height = Math.max(1, Math.round(source.height * scale));
  drawContext(output).drawImage(source, 0, 0, output.width, output.height);
  return output;
}

async function jpeg(surface: RasterCanvas, quality: number) {
  const blob = await encodeCanvas(surface, 'image/jpeg', quality).catch(() => fail('encode'));
  if (blob.type !== 'image/jpeg' || !blob.size) fail('encode');
  return blob;
}

export async function inspectScan(file: Blob, signal?: AbortSignal): Promise<ScanSample> {
  return readRaster(file, async source => {
    const small = canvas();
    try {
      resized(source, small, 420);
      const quad = detectDocument(drawContext(small).getImageData(0, 0, small.width, small.height));
      const preview = await jpeg(resized(source, small, scanLimits.preview), 0.83);
      signal?.throwIfAborted();
      const thumb = await jpeg(resized(source, small, 190), 0.75);
      return { preview, thumb, quad };
    } finally { shrink(small); }
  }, signal);
}

export async function importScans(files: readonly Blob[], progress?: (done: number, total: number) => void, signal?: AbortSignal) {
  checkScanBatch(files);
  const pages: ScanSample[] = [];
  for (const [index, file] of files.entries()) {
    pages.push(await inspectScan(file, signal));
    progress?.(index + 1, files.length);
  }
  return pages;
}

async function transformed(page: ScanSource, edge: number, signal?: AbortSignal) {
  return readRaster<Raster>(page.original, async source => {
    const original = drawContext(source).getImageData(0, 0, source.width, source.height);
    const corrected = rectify(original, page.edits.quad, page.edits.turn, edge, signal);
    enhance(corrected, page.edits.filter, page.edits.brightness, page.edits.contrast, signal);
    return corrected;
  }, signal);
}

async function render(page: ScanSource, format: 'image/jpeg' | 'image/png', quality: number, edge: number,
  targetBytes?: number, signal?: AbortSignal): Promise<Encoded> {
  const raster = await transformed(page, edge, signal);
  const source = canvas();
  const target = canvas();
  try {
    source.width = raster.width;
    source.height = raster.height;
    drawContext(source).putImageData(new ImageData(raster.data, raster.width, raster.height), 0, 0);
    return await fitTarget(raster, quality, format === 'image/png', targetBytes, async (width, height, strength) => {
      signal?.throwIfAborted();
      const output = width === source.width && height === source.height ? source : target;
      if (output === target) {
        target.width = width;
        target.height = height;
        const context = drawContext(target);
        context.imageSmoothingQuality = 'high';
        context.drawImage(source, 0, 0, width, height);
      }
      const blob = await encodeCanvas(output, format, strength).catch(() => fail('encode'));
      signal?.throwIfAborted();
      if (blob.type !== format || !blob.size) fail('encode');
      return blob;
    }, { longEdge: 960, quality: 0.48 });
  } finally { shrink(source); shrink(target); }
}

export async function previewScan(page: ScanSource, signal?: AbortSignal) {
  return (await render(page, 'image/jpeg', 0.86, scanLimits.preview, undefined, signal)).blob;
}

export async function exportScans(pages: readonly ScanSource[], options: ScanOptions,
  progress?: (done: number, total: number) => void, signal?: AbortSignal) {
  checkScanBatch(pages.map(page => page.original));
  const { format, quality, targetBytes, paper } = options;
  if (!['pdf', 'image/jpeg', 'image/png'].includes(format) || !Number.isFinite(quality) || quality < 0.01 || quality > 1 ||
    (targetBytes !== undefined && (!Number.isSafeInteger(targetBytes) || targetBytes < 1))) fail('settings');

  if (options.searchable && format !== 'pdf') fail('settings');
  if (format === 'pdf') {
    const { createImagePdf } = await import('../pdf');
    const pdf = await createImagePdf(paper, options.searchable, signal);
    const budget = targetBytes === undefined ? undefined : Math.max(1, Math.floor((targetBytes - 1600) / pages.length) - 650);
    for (const [index, page] of pages.entries()) {
      const result = await render(page, 'image/jpeg', quality, scanLimits.edge, budget, signal);
      await pdf.add(result.blob, page.lines);
      progress?.(index + 1, pages.length);
    }
    signal?.throwIfAborted();
    const blob = await pdf.save();
    return [{ name: 'filefree-scan.pdf', blob, targetMet: targetBytes === undefined ? undefined : blob.size <= targetBytes }];
  }

  const outputs = [];
  let total = 0;
  for (const [index, page] of pages.entries()) {
    const { blob, width, height, targetMet } = await render(page, format, quality, scanLimits.edge, targetBytes, signal);
    total += blob.size;
    if (total > scanLimits.input) fail('scanBatchLimit');
    outputs.push({ name: 'scan-' + (index + 1) + (format === 'image/jpeg' ? '.jpg' : '.png'), blob, width, height,
      targetMet: targetBytes === undefined ? undefined : targetMet });
    progress?.(index + 1, pages.length);
  }
  return outputs;
}
