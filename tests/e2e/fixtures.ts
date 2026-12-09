import type { Download, Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

export async function photo(page: Page, width = 320, height = 180, mime = 'image/png') {
  const url = await page.evaluate(({ width, height, mime }) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d')!;
    const data = context.createImageData(width, height);
    let state = 37;
    for (let i = 0; i < data.data.length; i += 4) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      data.data[i] = state >>> 24;
      data.data[i + 1] = state >>> 16;
      data.data[i + 2] = state >>> 8;
      data.data[i + 3] = 255;
    }
    context.putImageData(data, 0, 0);
    return canvas.toDataURL(mime, .95);
  }, { width, height, mime });
  return Buffer.from(url.split(',')[1]!, 'base64');
}

export async function fixturePdf(name: string, ...widths: number[]) {
  const pdf = await PDFDocument.create();
  for (const width of widths) pdf.addPage([width, 400]);
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) };
}

export async function downloaded(download: Download) {
  const chunks: Buffer[] = [];
  const readable = await download.createReadStream();
  for await (const chunk of readable) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

export async function output(page: Page, button = 'Download') {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: button, exact: true }).click();
  return downloaded(await pending);
}

export async function pixels(page: Page, buffer: Buffer, type: string, x: number, y: number) {
  return page.evaluate(async ({ base64, type, x, y }) => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(base64), c => c.charCodeAt(0))], { type }));
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    return Array.from(context.getImageData(x, y, 1, 1).data);
  }, { base64: buffer.toString('base64'), type, x, y });
}

export function addExif(jpg: Buffer) {
  const comment = Buffer.from('FILEFREE-PRIVATE-SAMPLE\0');
  const tiff = Buffer.alloc(26 + comment.length);
  tiff.write('II', 0);
  tiff.writeUInt16LE(42, 2);
  tiff.writeUInt32LE(8, 4);
  tiff.writeUInt16LE(1, 8);
  tiff.writeUInt16LE(0x010e, 10);
  tiff.writeUInt16LE(2, 12);
  tiff.writeUInt32LE(comment.length, 14);
  tiff.writeUInt32LE(26, 18);
  comment.copy(tiff, 26);
  const payload = Buffer.concat([Buffer.from('Exif\0\0'), tiff]);
  const marker = Buffer.from([0xff, 0xe1, (payload.length + 2) >> 8, (payload.length + 2) & 255]);
  return Buffer.concat([jpg.subarray(0, 2), marker, payload, jpg.subarray(2)]);
}
