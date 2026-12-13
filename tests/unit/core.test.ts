import { describe, expect, it, vi } from 'vitest';
import { unzipSync } from 'fflate';
import { checkImageOptions, cover, fitTarget, imageSize, normalizeRegion } from '../../src/core/image-plan';
import { archiveNames, safeName, stem, zipFiles } from '../../src/core/names';
import { parsePages, validateEdits } from '../../src/core/pages';
import { imageInfo, limits, readImage, readPdf, validateBatch } from '../../src/core/validation';
import { browserLanguage, dictionary, printBytes } from '../../src/i18n';

function pngHeader(width: number, height: number, animation = false) {
  const buffer = new ArrayBuffer(animation ? 45 : 33);
  const view = new DataView(buffer);
  view.setUint32(0, 0x89504e47);
  view.setUint32(4, 0x0d0a1a0a);
  view.setUint32(8, 13);
  view.setUint32(12, 0x49484452);
  view.setUint32(16, width);
  view.setUint32(20, height);
  if (animation) view.setUint32(37, 0x6163544c);
  return buffer;
}

describe('input validation', () => {
  it('identifies PNG based on bytes and normalizes spoofed MIME types', async () => {
    const valid = await readImage(new Blob([pngHeader(40, 22)], { type: 'text/html' }));
    expect(valid.info).toEqual({ format: 'image/png', width: 40, height: 22 });
    expect(valid.blob.type).toBe('image/png');
    await expect(readImage(new Blob(['<html>fake</html>'], { type: 'image/jpeg' }))).rejects.toMatchObject({ code: 'type' });
  });
  it('rejects oversize raster dimensions before decoding', () => {
    expect(() => imageInfo(pngHeader(10000, 1))).toThrow('pixels');
    expect(() => imageInfo(pngHeader(5000, 5000))).toThrow('pixels');
    expect(() => imageInfo(pngHeader(0, 1))).toThrow('pixels');
  });
  it('rejects animated PNG', () => expect(() => imageInfo(pngHeader(5, 5, true))).toThrow('unsupported'));
  it('validates JPEG and WebP dimensions and rejects animated WebP', () => {
    const jpeg = Uint8Array.of(0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, 0, 20, 0, 30, 1, 1, 17, 0);
    expect(imageInfo(jpeg.buffer)).toEqual({ format: 'image/jpeg', width: 30, height: 20 });
    const webp = new ArrayBuffer(26);
    const vp8l = new DataView(webp);
    vp8l.setUint32(0, 0x52494646);
    vp8l.setUint32(4, 18, true);
    vp8l.setUint32(8, 0x57454250);
    vp8l.setUint32(12, 0x5650384c);
    vp8l.setUint32(16, 5, true);
    vp8l.setUint8(20, 0x2f);
    vp8l.setUint32(21, (19 << 14) | 29, true);
    expect(imageInfo(webp)).toEqual({ format: 'image/webp', width: 30, height: 20 });
    vp8l.setUint32(4, 20, true);
    expect(() => imageInfo(webp)).toThrow('decode');

    const extended = new Uint8Array(30);
    extended.set(new Uint8Array(webp).slice(0, 16));
    const vp8x = new DataView(extended.buffer);
    vp8x.setUint32(4, 22, true);
    vp8x.setUint32(12, 0x56503858);
    vp8x.setUint32(16, 10, true);
    vp8x.setUint8(20, 2);
    expect(() => imageInfo(extended.buffer)).toThrow('unsupported');
  });
  it('checks PDF magic and rejects empty and excessive batches', async () => {
    await expect(readPdf(new Blob(['not a pdf']))).rejects.toMatchObject({ code: 'type' });
    await expect(readPdf(new Blob(['%PDF-2.0 test']))).resolves.toBeInstanceOf(ArrayBuffer);
    await expect(readImage(new Blob())).rejects.toMatchObject({ code: 'empty' });
    expect(() => validateBatch([])).toThrow('empty');
    expect(() => validateBatch(Array.from({ length: limits.files + 1 }, () => new Blob(['x'])))).toThrow('count');
    expect(() => validateBatch([{ size: limits.batchBytes + 1 } as Blob])).toThrow('size');
  });
});

describe('image planning', () => {
  it('keeps proportions for one dimension and applies explicit pairs', () => {
    expect(imageSize(400, 200, { width: 100 })).toEqual({ width: 100, height: 50 });
    expect(imageSize(400, 200, { height: 45 })).toEqual({ width: 90, height: 45 });
    expect(imageSize(400, 200, { width: 100, height: 99 })).toEqual({ width: 100, height: 99 });
    expect(() => imageSize(400, 200, { width: -1 })).toThrow('settings');
    expect(() => checkImageOptions({ quality: NaN })).toThrow('settings');
    expect(() => checkImageOptions({ targetBytes: 0 })).toThrow('settings');
  });
  it('honors a lossy target at the original dimensions if possible', async () => {
    const result = await fitTarget({ width: 400, height: 200 }, .9, false, 100,
      async (_width, _height, quality) => ({ size: Math.floor(quality * 400) }));
    expect(result).toMatchObject({ width: 400, height: 200, targetMet: true });
    expect(result.blob.size).toBeLessThanOrEqual(100);
    expect(result.blob.size).toBeGreaterThan(85);
  });
  it('reduces raster dimensions for a lossless target', async () => {
    const result = await fitTarget({ width: 90, height: 45 }, .9, true, 800,
      async (width, height) => ({ size: 20 + width * height }));
    expect(result).toMatchObject({ targetMet: true });
    expect(result.width).toBeLessThan(90);
    expect(result.blob.size).toBeLessThanOrEqual(800);
  });
  it('limits automatic downsampling for document scans without enlarging small inputs', async () => {
    for (const edge of [320, 2400]) {
      const result = await fitTarget({ width: edge / 2, height: edge }, .9, false, 1,
        async (width, height, quality) => ({ size: width * height * quality, quality }),
        { longEdge: 960, quality: .48 });
      expect(result).toMatchObject({ targetMet: false, height: Math.min(960, edge), blob: { quality: .48 } });
      expect(result.width * 2).toBe(result.height);
    }
  });

  it('returns honest failure when encoding cannot produce a small enough file', async () => {
    const result = await fitTarget({ width: 400, height: 200 }, .8, false, 1,
      async (width, height) => ({ size: 32 + width * height }));
    expect(result).toEqual({ blob: { size: 33 }, width: 1, height: 1, targetMet: false });
  });
  it('clips a reverse drag and fills all intersecting pixels with black', () => {
    const region = normalizeRegion({ x: .41, y: 1.2 }, { x: -.2, y: .33 });
    expect(region).toMatchObject({ x: 0, y: .33, width: .41 });
    const rect = vi.fn();
    const context = { fillStyle: '', fillRect: rect };
    cover(context, [region], 10, 10);
    expect(context.fillStyle).toBe('#000');
    expect(rect).toHaveBeenCalledWith(0, 3, 5, 7);
    expect(() => checkImageOptions({ regions: [{ x: .8, y: 0, width: .8, height: .1 }] })).toThrow('settings');
  });
});

describe('PDF page selection', () => {
  it('accepts order, ranges, Chinese commas and overlapping selections', () => {
    expect(parsePages('5，1-3, 2', 5)).toEqual([4, 0, 1, 2]);
  });
  it.each(['', '1,', '0', '4-2', '1-9', 'a', '1.1', '1e1'])('rejects malformed range %o', range => {
    expect(() => parsePages(range, 5)).toThrow('pages');
  });
  it('rejects duplicate indices and accepts independent page rotation', () => {
    expect(() => validateEdits([{ index: 1, turn: 90 }, { index: 1, turn: 180 }], 2)).toThrow('pages');
    expect(() => validateEdits([{ index: 1, turn: 270 }], 2)).not.toThrow();
  });
});

describe('ZIP output', () => {
  it('uses safe flat names, resolves case collisions, and preserves bytes', async () => {
    expect(safeName('../unsafe\\path\x00')).toBe('_unsafe_path_');
    expect(stem('image.png')).toBe('image');
    expect(archiveNames(['photo.jpg', 'Photo.jpg', 'photo-2.jpg'])).toEqual(['photo.jpg', 'Photo-2.jpg', 'photo-2-2.jpg']);
    const zip = await zipFiles([{ name: 'same.txt', blob: new Blob(['first']) },
      { name: 'Same.txt', blob: new Blob(['second']) }, { name: '__proto__', blob: new Blob(['third']) }]);
    const contents = unzipSync(new Uint8Array(await zip.arrayBuffer()));
    expect(new TextDecoder().decode(contents['same.txt'])).toBe('first');
    expect(new TextDecoder().decode(contents['Same-2.txt'])).toBe('second');
    expect(new TextDecoder().decode(contents['_file-__proto__'])).toBe('third');
  });
});

describe('translations', () => {
  it('keeps catalogs in sync and respects ordered browser preferences', () => {
    expect(Object.keys(dictionary.en).sort()).toEqual(Object.keys(dictionary['zh-CN']).sort());
    expect(Object.values(dictionary['zh-CN']).every(Boolean)).toBe(true);
    expect(browserLanguage(['fr', 'zh-TW'])).toBe('zh-CN');
    expect(browserLanguage(['en-GB', 'zh-CN'])).toBe('en');
    expect(browserLanguage(['fr'])).toBe('en');
    expect(printBytes(1500, 'en')).toBe('1.5 KB');
  });
});
