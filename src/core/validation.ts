import { fail } from './errors';

export const MiB = 1024 * 1024;
export const limits = {
  imageBytes: 24 * MiB,
  pdfBytes: 32 * MiB,
  batchBytes: 80 * MiB,
  outputBytes: 96 * MiB,
  files: 24,
  pixels: 24_000_000,
  side: 8192,
  pages: 300,
} as const;

export type ImageFormat = 'image/jpeg' | 'image/png' | 'image/webp';
export type ImageInfo = { format: ImageFormat; width: number; height: number };

export function validateBatch(files: readonly Blob[]) {
  if (!files.length) fail('empty');
  if (files.length > limits.files) fail('count');
  if (files.reduce((sum, file) => sum + file.size, 0) > limits.batchBytes) fail('size');
}

export function validateDimensions(width: number, height: number) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 ||
    width > limits.side || height > limits.side || width * height > limits.pixels) fail('pixels');
}

function ascii(view: DataView, offset: number, length: number) {
  return Array.from({ length }, (_, index) => String.fromCharCode(view.getUint8(offset + index))).join('');
}

export function imageInfo(buffer: ArrayBuffer): ImageInfo {
  const view = new DataView(buffer);
  const length = view.byteLength;
  if (length < 12) fail('type');
  let info: ImageInfo | undefined;

  if (length >= 33 && view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a &&
    view.getUint32(8) === 13 && ascii(view, 12, 4) === 'IHDR') {
    let offset = 33;
    while (offset + 12 <= length) {
      const size = view.getUint32(offset);
      const tag = ascii(view, offset + 4, 4);
      if (tag === 'acTL') fail('unsupported');
      if (size > length - offset - 12) fail('decode');
      if (tag === 'IEND') break;
      offset += size + 12;
    }
    info = { format: 'image/png', width: view.getUint32(16), height: view.getUint32(20) };
  } else if (view.getUint16(0) === 0xffd8) {
    let offset = 2;
    while (offset < length) {
      if (view.getUint8(offset++) !== 0xff) break;
      while (offset < length && view.getUint8(offset) === 0xff) offset++;
      if (offset + 3 > length) break;
      const marker = view.getUint8(offset++);
      if (marker === 0xda || marker === 0xd9) break;
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      const size = view.getUint16(offset);
      if (size < 2 || offset + size > length) break;
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker) && size >= 8) {
        info = { format: 'image/jpeg', width: view.getUint16(offset + 5), height: view.getUint16(offset + 3) };
        break;
      }
      offset += size;
    }
  } else if (length >= 25 && ascii(view, 0, 4) === 'RIFF' && ascii(view, 8, 4) === 'WEBP') {
    const tag = ascii(view, 12, 4);
    const chunkSize = view.getUint32(16, true);
    if (view.getUint32(4, true) + 8 !== length || chunkSize > length - 20) fail('decode');
    if (tag === 'VP8X' && chunkSize >= 10) {
      if (view.getUint8(20) & 2) fail('unsupported');
      info = { format: 'image/webp', width: (view.getUint32(23, true) & 0xffffff) + 1,
        height: (view.getUint8(26) | view.getUint8(27) << 8 | view.getUint8(28) << 16) + 1 };
      // Verify the dimensions of the compressed frame as well as the extended canvas.
      for (let offset = 30; offset + 8 <= length;) {
        const size = view.getUint32(offset + 4, true);
        if (size > length - offset - 8) fail('decode');
        const frameTag = ascii(view, offset, 4);
        if (frameTag === 'ANIM' || frameTag === 'ANMF') fail('unsupported');
        const frame = webpFrame(view, frameTag, offset + 8, size);
        if (frame && (frame.width !== info.width || frame.height !== info.height)) fail('decode');
        offset += 8 + size + (size & 1);
      }
    } else {
      const frame = webpFrame(view, tag, 20, chunkSize);
      if (frame) info = { format: 'image/webp', ...frame };
    }
  }

  if (!info) fail('type');
  validateDimensions(info.width, info.height);
  return info;
}

function webpFrame(view: DataView, tag: string, offset: number, size: number) {
  if (tag === 'VP8L' && size >= 5 && view.getUint8(offset) === 0x2f) {
    const bits = view.getUint32(offset + 1, true);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (tag === 'VP8 ' && size >= 10 && view.getUint8(offset + 3) === 0x9d &&
    view.getUint16(offset + 4) === 0x012a) {
    return { width: view.getUint16(offset + 6, true) & 0x3fff, height: view.getUint16(offset + 8, true) & 0x3fff };
  }
}

export async function readImage(file: Blob) {
  if (!file.size) fail('empty');
  if (file.size > limits.imageBytes) fail('size');
  const bytes = await file.arrayBuffer();
  const info = imageInfo(bytes);
  return { info, blob: new Blob([bytes], { type: info.format }) };
}

export async function readPdf(file: Blob) {
  if (!file.size) fail('empty');
  if (file.size > limits.pdfBytes) fail('size');
  const header = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (!/^%PDF-[12]\.\d$/.test(String.fromCharCode(...header))) fail('type');
  return file.arrayBuffer();
}
