import { FileFreeError, fail } from './errors';
import { checkImageOptions, cover, fitTarget, imageSize } from './image-plan';
import type { ImageOptions } from './image-plan';
import { readImage, validateDimensions } from './validation';
import type { ImageFormat } from './validation';

type Canvas = HTMLCanvasElement | OffscreenCanvas;

export async function decodeImageSource(blob: Blob, html: boolean, signal?: AbortSignal) {
  if (!html) {
    const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' }).catch(() => fail('decode'));
    return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() };
  }

  const image = new Image();
  const url = URL.createObjectURL(blob);
  const release = () => { image.removeAttribute('src'); URL.revokeObjectURL(url); };
  try {
    await new Promise<void>((resolve, reject) => {
      const finish = (error?: unknown) => {
        signal?.removeEventListener('abort', abort);
        image.onload = image.onerror = null;
        if (error) reject(error);
        else resolve();
      };
      const abort = () => finish(signal?.reason);
      signal?.addEventListener('abort', abort, { once: true });
      image.onload = () => finish();
      image.onerror = () => finish(new FileFreeError('decode'));
      image.src = url;
      if (signal?.aborted) abort();
    });
    return { source: image, width: image.naturalWidth, height: image.naturalHeight, release };
  } catch (error) {
    release();
    throw error;
  }
}

export function encodeCanvas(canvas: Canvas, type: ImageFormat, quality: number) {
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type, quality });
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error());
    }, type, quality);
  });
}

export async function processImage(file: Blob, options: ImageOptions = {}, thumbnail = false, signal?: AbortSignal) {
  checkImageOptions(options);
  signal?.throwIfAborted();
  const html = typeof document !== 'undefined';
  if (!html && (typeof OffscreenCanvas === 'undefined' || typeof OffscreenCanvas.prototype.convertToBlob !== 'function' ||
    typeof createImageBitmap !== 'function')) fail('unsupported');
  const { blob, info } = await readImage(file);
  if (html && info.width * info.height > 16_000_000) fail('fallbackPixels');
  signal?.throwIfAborted();
  const bitmap = await decodeImageSource(blob, html, signal);
  const makeCanvas = (): Canvas => html ? document.createElement('canvas') : new OffscreenCanvas(1, 1);
  const canvas = makeCanvas();
  const output = makeCanvas();
  try {
    signal?.throwIfAborted();
    validateDimensions(bitmap.width, bitmap.height);
    const format = options.format ?? info.format;
    const ratio = Math.min(1, 700 / Math.max(bitmap.width, bitmap.height));
    const initial = thumbnail ? { width: Math.max(1, Math.round(bitmap.width * ratio)),
      height: Math.max(1, Math.round(bitmap.height * ratio)) } : imageSize(bitmap.width, bitmap.height, options);
    if (html && initial.width * initial.height > 16_000_000) fail('fallbackPixels');
    if (options.regions?.length) {
      // Flatten masks at full resolution before any interpolation uses the source.
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const source = canvas.getContext('2d');
      if (!source) fail('unsupported');
      source.drawImage(bitmap.source, 0, 0);
      cover(source, options.regions, bitmap.width, bitmap.height);
    }

    const context = output.getContext('2d', { alpha: format !== 'image/jpeg' });
    if (!context) fail('unsupported');
    const result = await fitTarget(initial, options.quality ?? 0.85, format === 'image/png', options.targetBytes,
      async (width, height, quality) => {
        signal?.throwIfAborted();
        if (output.width !== width || output.height !== height) {
          output.width = width;
          output.height = height;
        }
        context.clearRect(0, 0, width, height);
        if (format === 'image/jpeg') {
          context.fillStyle = '#fff';
          context.fillRect(0, 0, width, height);
        }
        context.imageSmoothingQuality = 'high';
        context.drawImage(options.regions?.length ? canvas : bitmap.source, 0, 0, width, height);
        if (options.regions?.length) cover(context, options.regions, width, height);
        const encoded = await encodeCanvas(output, format, quality).catch(() => fail('encode'));
        signal?.throwIfAborted();
        if (encoded.type !== format || !encoded.size) fail('encode');
        return encoded;
      });
    return { ...result, format, sourceFormat: info.format, originalBytes: file.size };
  } finally {
    canvas.width = canvas.height = output.width = output.height = 1;
    bitmap.release();
  }
}
