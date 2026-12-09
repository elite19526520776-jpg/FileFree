import { fail } from './errors';
import { checkImageOptions, cover, fitTarget, imageSize } from './image-plan';
import type { ImageOptions } from './image-plan';
import { readImage, validateDimensions } from './validation';

export async function processImage(file: Blob, options: ImageOptions = {}, thumbnail = false) {
  checkImageOptions(options);
  if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap !== 'function') fail('unsupported');
  const { blob, info } = await readImage(file);
  const bitmap = await createImageBitmap(blob).catch(() => fail('decode'));
  const canvas = new OffscreenCanvas(1, 1);
  try {
    validateDimensions(bitmap.width, bitmap.height);
    const format = options.format ?? info.format;
    const ratio = Math.min(1, 700 / Math.max(bitmap.width, bitmap.height));
    const initial = thumbnail ? { width: Math.max(1, Math.round(bitmap.width * ratio)),
      height: Math.max(1, Math.round(bitmap.height * ratio)) } : imageSize(bitmap.width, bitmap.height, options);
    if (options.regions?.length) {
      // Flatten masks at full resolution before any interpolation uses the source.
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const source = canvas.getContext('2d');
      if (!source) fail('unsupported');
      source.drawImage(bitmap, 0, 0);
      cover(source, options.regions, bitmap.width, bitmap.height);
    }

    const output = new OffscreenCanvas(1, 1);
    try {
      const context = output.getContext('2d', { alpha: format !== 'image/jpeg' });
      if (!context) fail('unsupported');
      const result = await fitTarget(initial, options.quality ?? 0.85, format === 'image/png', options.targetBytes,
        async (width, height, quality) => {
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
          context.drawImage(options.regions?.length ? canvas : bitmap, 0, 0, width, height);
          if (options.regions?.length) cover(context, options.regions, width, height);
          const encoded = await output.convertToBlob({ type: format, quality }).catch(() => fail('encode'));
          if (encoded.type !== format || !encoded.size) fail('encode');
          return encoded;
        });
      return { ...result, format, sourceFormat: info.format, originalBytes: file.size };
    } finally {
      output.width = output.height = 1;
    }
  } finally {
    bitmap.close();
    canvas.width = canvas.height = 1;
  }
}
