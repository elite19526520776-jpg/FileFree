import { readFileSync } from 'node:fs';
import { Canvas, ImageData, loadImage } from '@napi-rs/canvas';
import { PDFArray, PDFDict, PDFName } from 'pdf-lib';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createImagePdf, openPdf } from '../../src/core/pdf';
import { fullQuad } from '../../src/core/scan/geometry';
import { exportScans } from '../../src/core/scan/scan';
import type { OcrLine, ScanSource } from '../../src/core/scan/scan';

const path = 'pdf-assets/text/unifont-15.0.06.ttf.gz';
const font = readFileSync('public/' + path);
const line: OcrLine = { x: .15, y: .2, width: .6, height: .06, text: '中文测试 繁體 ABC' };
const edits = { turn: 0, brightness: 0, contrast: 0, filter: 'scanOriginal', quad: fullQuad } as const;
const options = { format: 'pdf', quality: .9, paper: 'a4', searchable: true } as const;

function provideFont() {
  const fetch = vi.fn(async (url: string) => {
    expect(url).toBe('/' + path);
    return new Response(new Uint8Array(font));
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

function pageImage() {
  const canvas = new Canvas(200, 400);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = 'black';
  ctx.fillRect(30, 80, 120, 24);
  return new Blob([new Uint8Array(canvas.toBuffer('image/jpeg'))], { type: 'image/jpeg' });
}

afterEach(() => vi.unstubAllGlobals());

describe('searchable scan export', () => {
  it('embeds one subset, fits rotated pages and recovers both Chinese scripts and English in scan order', async () => {
    const fetch = provideFont();
    vi.stubGlobal('OffscreenCanvas', new Canvas(1, 1).constructor);
    vi.stubGlobal('ImageData', ImageData);
    vi.stubGlobal('createImageBitmap', async (blob: Blob) =>
      Object.assign(await loadImage(Buffer.from(await blob.arrayBuffer())), { close() {} }));
    const original = pageImage();
    const pages: ScanSource[] = [
      { original, edits: { ...edits, turn: 90 }, lines: [line] },
      { original, edits, lines: [] },
      { original, edits, lines: [{ ...line, text: 'Page 3' }] },
    ];
    const [result] = await exportScans(pages, options);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(result!.blob.size).toBeLessThan(100_000);
    const source = await openPdf(result!.blob);
    const fontRefs = [0, 2].map(index => {
      const fonts = source.getPage(index).node.Resources()!.lookup(PDFName.of('Font'), PDFDict);
      const resource = fonts.lookup(fonts.keys()[0]!, PDFDict);
      expect(resource.has(PDFName.of('ToUnicode'))).toBe(true);
      const cid = resource.lookup(PDFName.of('DescendantFonts'), PDFArray).lookup(0, PDFDict);
      const descriptor = cid.lookup(PDFName.of('FontDescriptor'), PDFDict);
      return descriptor.get(PDFName.of('FontFile2'))?.toString();
    });
    expect(fontRefs[0]).toBeTruthy();
    expect(fontRefs[1]).toBe(fontRefs[0]);

    const task = getDocument({ data: new Uint8Array(await result!.blob.arrayBuffer()), verbosity: 0 });
    try {
      const document = await task.promise;
      expect(document.numPages).toBe(3);
      for (const [index, expected] of [line.text, '', 'Page 3'].entries()) {
        const page = await document.getPage(index + 1);
        const { items, styles } = await page.getTextContent();
        const text = items.filter(item => 'str' in item);
        expect(text.map(item => item.str).join('')).toBe(expected);
        if (!expected) continue;
        const operations = await page.getOperatorList();
        const mode = operations.fnArray.indexOf(OPS.setTextRenderingMode);
        expect(operations.argsArray[mode]).toEqual([3]);
        const landscape = index === 0;
        const [width, height] = landscape ? [841.89, 595.28] : [595.28, 841.89];
        const [imageWidth, imageHeight] = landscape ? [811.89, 405.945] : [405.945, 811.89];
        expect(page.view[2]).toBeCloseTo(width);
        expect(page.view[3]).toBeCloseTo(height);
        const item = text[0]!;
        expect(item.transform[4]).toBeCloseTo((width - imageWidth) / 2 + imageWidth * line.x);
        const expectedTop = (height + imageHeight) / 2 - imageHeight * line.y;
        // Unifont's ascent is 896/1024.
        expect(item.transform[5]).toBeCloseTo(expectedTop - line.height * imageHeight * 896 / 1024);
        const top = item.transform[5] + item.height * styles[item.fontName]!.ascent;
        expect(top).toBeCloseTo(expectedTop);
        expect(item.width).toBeCloseTo(imageWidth * line.width);
        expect(item.height).toBeCloseTo(imageHeight * line.height);
      }
    } finally { await task.destroy(); }
  });

  it('excludes text and avoids the font request for ordinary image PDFs', async () => {
    const fetch = provideFont();
    const composer = await createImagePdf();
    await composer.add(pageImage(), [line]);
    const pdf = await openPdf(await composer.save());
    const fonts = pdf.getPage(0).node.Resources()!.lookup(PDFName.of('Font'), PDFDict);
    expect(fonts.keys()).toHaveLength(0);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('rejects missing positions, unsupported glyphs, unreasonable amounts of text and empty documents', async () => {
    provideFont();
    const image = pageImage();
    const composer = await createImagePdf('original', true);
    await composer.add(image, []);
    await expect(composer.save()).rejects.toMatchObject({ code: 'scanTextError' });
    for (const lines of [undefined, [{ ...line, width: NaN }], [{ ...line, x: .8 }],
      [{ ...line, text: '🪐' }], [{ ...line, text: 'x'.repeat(4097) }], Array(1025).fill(line)]) {
      await expect(composer.add(image, lines)).rejects.toMatchObject({ code: 'scanTextError' });
    }
  });

  it('handles unavailable resources and aborts before fetching the font', async () => {
    const fetch = vi.fn(async () => new Response('not found', { status: 404 }));
    vi.stubGlobal('fetch', fetch);
    await expect(createImagePdf('letter', true, AbortSignal.abort())).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetch).not.toHaveBeenCalled();
    const composer = await createImagePdf('letter', true);
    await expect(composer.add(pageImage(), [line])).rejects.toMatchObject({ code: 'scanFontError' });
  });
});
