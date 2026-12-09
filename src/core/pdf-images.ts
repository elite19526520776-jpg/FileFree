import { fail } from './errors';
import { stem } from './names';
import { parsePages } from './pages';
import { openPdfRender } from './pdf-render';
import { limits } from './validation';

export type PdfImageFormat = 'image/jpeg' | 'image/png';

function encode(canvas: HTMLCanvasElement, format: PdfImageFormat) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob?.type === format && blob.size) resolve(blob);
      else reject(new Error('PDF raster encoding failed'));
    }, format, 0.92);
  }).catch(() => fail('encode'));
}

export async function pdfToImages(file: File, range: string, format: PdfImageFormat, edge: number,
  signal: AbortSignal, progress?: (done: number, total: number) => void) {
  if (!['image/jpeg', 'image/png'].includes(format) || ![720, 1440, 2400].includes(edge)) fail('settings');
  const viewer = await openPdfRender(file, signal);
  const canvas = document.createElement('canvas');
  const preview = document.createElement('canvas');
  try {
    const pages = parsePages(range, viewer.count);
    if (pages.length > 40) fail('pdfExportLimit');
    const outputs = [];
    let total = 0;
    for (const [index, page] of pages.entries()) {
      await viewer.render(page, 0, canvas, edge, signal);
      signal.throwIfAborted();
      const blob = await encode(canvas, format);
      total += blob.size;
      if (total > limits.outputBytes) fail('size');

      const scale = Math.min(1, 420 / Math.max(canvas.width, canvas.height));
      preview.width = Math.max(1, Math.floor(canvas.width * scale));
      preview.height = Math.max(1, Math.floor(canvas.height * scale));
      const context = preview.getContext('2d');
      context?.drawImage(canvas, 0, 0, preview.width, preview.height);
      const after = context ? await encode(preview, 'image/jpeg') : undefined;
      signal.throwIfAborted();
      const extension = format === 'image/jpeg' ? 'jpg' : 'png';
      outputs.push({ name: stem(file.name) + '-page-' + (page + 1) + '.' + extension,
        blob, after, width: canvas.width, height: canvas.height });
      progress?.(index + 1, pages.length);
    }
    return outputs;
  } finally {
    canvas.width = canvas.height = preview.width = preview.height = 1;
    viewer.close();
  }
}